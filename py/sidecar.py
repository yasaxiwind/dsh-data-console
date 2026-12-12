#!/usr/bin/env python3
"""Data console sidecar.

Reads one JSON request per line from stdin and writes one JSON response per
line to stdout. Requests run sequentially in this process; the Host half
serializes them. The process exits when stdin closes (the Host process is
gone), so no orphan can survive a hard kill of DSH.

Ops:
  ping
  open     { path, sheet? }
  profile  { dataset, columns? }
  preview  { dataset, offset?, limit?, sort?, desc? }
  query    { dataset, sql, limit? }
  close    { dataset }
"""

from __future__ import annotations

import csv
import datetime as _datetime
import importlib.util
import json
import math
import os
import re
import shutil
import sqlite3
import sys
import time
import traceback
import warnings

import pandas as pd

MAX_CELL = 200
MAX_ROWS = 200
MAX_PROFILE_UNIQUE_ROWS = 2_000_000


class Dataset:
    """One loaded table plus its lazily built SQLite mirror."""

    def __init__(self, ds_id: str, path: str, frame: pd.DataFrame, sheet, truncated: bool):
        self.id = ds_id
        self.path = path
        self.frame = frame
        self.sheet = sheet
        self.truncated = truncated
        self.conn = None
        self.table_ready = False


DATASETS: dict[str, Dataset] = {}
COUNTER = 0


def column_index(name: str) -> int:
    """Convert an Excel column name (A, Z, AA) to a 1-based index."""
    index = 0
    for char in name.upper():
        if char < "A" or char > "Z":
            raise ValueError("bad column name")
        index = index * 26 + (ord(char) - 64)
    return index


def _json_cell(value):
    """Convert one openpyxl cell value to JSON-safe data."""
    if value is None:
        return None
    if isinstance(value, (_datetime.datetime, _datetime.date, _datetime.time)):
        return value.isoformat()
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        return None if isinstance(value, float) and (math.isnan(value) or math.isinf(value)) else value
    if isinstance(value, str):
        return value[:2000]
    return str(value)[:2000]


def to_py(value):
    """Convert one pandas/numpy cell into a JSON-safe value."""
    if value is None:
        return None
    try:
        if isinstance(value, float):
            if math.isnan(value) or math.isinf(value):
                return None
            return value
        if isinstance(value, (bool, int, str)):
            return value[:MAX_CELL] if isinstance(value, str) else value
        if isinstance(value, pd.Timestamp):
            return value.isoformat()
        if isinstance(value, bytes):
            return f"<{len(value)} bytes>"
        # numpy scalars and everything else
        text = str(value)
        return text[:MAX_CELL]
    except Exception:
        return "<unprintable>"


DATE_HINT = re.compile(
    r"^\s*\d{4}[-/.]\d{1,2}[-/.]\d{1,2}"
    r"(?:[ T]\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?\s*$"
)


def coerce_datetimes(frame: pd.DataFrame) -> pd.DataFrame:
    """Turn ISO-looking object columns into datetimes when a sample parses cleanly."""
    for name in list(frame.columns):
        series = frame[name]
        if not (getattr(series, "dtype", None) == object or pd.api.types.is_string_dtype(series)):
            continue
        sample = series.dropna().head(200)
        if len(sample) < 3:
            continue
        # Require a date-looking shape first: "M1"/"M2" parse as dates otherwise.
        if not all(DATE_HINT.match(str(value)) for value in sample):
            continue
        try:
            with warnings.catch_warnings():
                warnings.simplefilter("ignore")
                parsed = pd.to_datetime(sample, errors="raise")
        except Exception:
            continue
        if len(parsed) < len(sample):
            continue
        years = parsed.dt.year
        if years.min() < 1900 or years.max() > 2200:
            continue
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            frame[name] = pd.to_datetime(series, errors="coerce")
    return frame


def read_csv_limited(path: str, sep, encoding: str, max_rows: int):
    """Read a CSV in chunks, stopping at max_rows. Returns (frame, truncated)."""
    chunks = []
    total = 0
    truncated = False
    for chunk in pd.read_csv(path, sep=sep, encoding=encoding, low_memory=False, chunksize=200_000):
        if max_rows > 0 and total + len(chunk) > max_rows:
            chunks.append(chunk.iloc[: max_rows - total])
            total = max_rows
            truncated = True
            break
        chunks.append(chunk)
        total += len(chunk)
    frame = pd.concat(chunks, ignore_index=True) if chunks else pd.DataFrame()
    return frame, truncated


def read_frame(path: str, sheet, max_rows: int = 0):
    """Load a table from CSV/TSV/TXT, XLSX or JSON. Returns (frame, sheet, sheets, truncated)."""
    ext = os.path.splitext(path)[1].lower()
    if ext in (".csv", ".tsv", ".txt"):
        sep = "\t" if ext == ".tsv" else None
        if sep is None:
            with open(path, "rb") as handle:
                head = handle.read(8192)
            try:
                sep = csv.Sniffer().sniff(head.decode("utf-8", "ignore"), delimiters=",;\t|").delimiter
            except Exception:
                sep = ","
        failure = None
        for encoding in ("utf-8-sig", "utf-8", "gb18030"):
            try:
                frame, truncated = read_csv_limited(path, sep, encoding, max_rows)
                return coerce_datetimes(frame), None, None, truncated
            except UnicodeDecodeError as error:
                failure = error
                continue
        raise ValueError(f"could not decode {os.path.basename(path)} as UTF-8 or GB18030: {failure}")
    if ext in (".xlsx", ".xlsm"):
        workbook = pd.ExcelFile(path, engine="openpyxl")
        names = list(workbook.sheet_names)
        if isinstance(sheet, str) and sheet in names:
            chosen = sheet
        elif isinstance(sheet, int) and 0 <= sheet < len(names):
            chosen = names[sheet]
        else:
            chosen = names[0] if names else None
        frame = pd.read_excel(workbook, sheet_name=chosen)
        truncated = bool(max_rows > 0 and len(frame) > max_rows)
        if truncated:
            frame = frame.iloc[:max_rows]
        return coerce_datetimes(frame), chosen, names, truncated
    if ext == ".json":
        frame = pd.read_json(path)
        truncated = bool(max_rows > 0 and len(frame) > max_rows)
        if truncated:
            frame = frame.iloc[:max_rows]
        return coerce_datetimes(frame), None, None, truncated
    if ext == ".xls":
        raise ValueError("legacy .xls is not supported; save the workbook as .xlsx first")
    raise ValueError(f"unsupported file type: {ext or '(none)'}")


def memory_bytes(frame: pd.DataFrame) -> int:
    """Approximate in-memory footprint; deep counting is skipped for very large frames."""
    if len(frame.columns) == 0:
        return 0
    try:
        deep = len(frame) <= 500_000
        return int(frame.memory_usage(deep=deep).sum())
    except Exception:
        return 0


def profile_of(frame: pd.DataFrame) -> dict:
    """Column-level profile for one frame."""
    columns = []
    rows = len(frame)
    for name in list(frame.columns):
        series = frame[name]
        item = {
            "name": str(name),
            "dtype": str(series.dtype),
            "missing": int(series.isna().sum()),
        }
        try:
            item["unique"] = int(series.nunique(dropna=True)) if rows <= MAX_PROFILE_UNIQUE_ROWS else None
        except Exception:
            item["unique"] = None
        if pd.api.types.is_numeric_dtype(series):
            clean = series.dropna()
            if len(clean) > 0:
                item["min"] = to_py(clean.min())
                item["max"] = to_py(clean.max())
                try:
                    item["mean"] = round(float(clean.mean()), 6)
                except Exception:
                    item["mean"] = None
        elif pd.api.types.is_datetime64_any_dtype(series):
            item["min"] = to_py(series.min())
            item["max"] = to_py(series.max())
        else:
            unique = item.get("unique")
            if unique is None or unique <= 50:
                try:
                    counts = series.value_counts(dropna=True).head(5)
                    item["top"] = [{"value": to_py(key), "count": int(count)} for key, count in counts.items()]
                except Exception:
                    pass
        columns.append(item)
    return {"rows": int(rows), "cols": int(len(frame.columns)), "columns": columns}


def preview_of(dataset: Dataset, offset: int, limit: int, sort, desc: bool, where=None) -> dict:
    where = (where or "").strip() if isinstance(where, str) else ""
    if not where:
        frame = dataset.frame
        if isinstance(sort, str) and sort in [str(name) for name in frame.columns]:
            column = next(name for name in frame.columns if str(name) == sort)
            frame = frame.sort_values(by=column, ascending=not desc, kind="mergesort")
        total = len(frame)
        offset = max(0, min(offset, total))
        part = frame.iloc[offset:offset + limit]
        columns = [str(name) for name in frame.columns]
        rows = [[to_py(value) for value in record] for record in part.itertuples(index=False, name=None)]
        return {"columns": columns, "rows": rows, "total": int(total), "offset": int(offset), "limit": int(limit)}
    connection = ensure_sqlite(dataset)
    names = unique_columns(dataset.frame)
    order = ""
    if isinstance(sort, str) and sort:
        index = next((i for i, name in enumerate(dataset.frame.columns) if str(name) == str(sort)), None)
        if index is not None:
            quoted = names[index].replace('"', '""')
            order = f' ORDER BY "{quoted}" {"DESC" if desc else "ASC"}'
    try:
        cursor = connection.cursor()
        cursor.execute(f"SELECT COUNT(*) FROM data WHERE ({where})")
        total = int(cursor.fetchone()[0])
        offset = max(0, min(offset, total))
        cursor.execute(f"SELECT * FROM data WHERE ({where}){order} LIMIT ? OFFSET ?", (limit, offset))
        raw = cursor.fetchall()
    except sqlite3.Error as error:
        raise ValueError(f"filter error: {error}") from error
    columns = [str(name) for name in dataset.frame.columns]
    rows = [[to_py(value) for value in record] for record in raw]
    return {
        "columns": columns,
        "rows": rows,
        "total": total,
        "offset": int(offset),
        "limit": int(limit),
        "filtered": True,
    }


def sqlite_frame(frame: pd.DataFrame) -> pd.DataFrame:
    """Build a SQLite-bindable copy: unique names, datetimes as ISO text, JSON-safe cells."""
    names = []
    seen: dict[str, int] = {}
    for name in frame.columns:
        base = str(name) if str(name).strip() else "column"
        if base in seen:
            seen[base] += 1
            names.append(f"{base}_{seen[base]}")
        else:
            seen[base] = 0
            names.append(base)
    columns: dict[str, pd.Series] = {}
    for name, column_name in zip(frame.columns, names):
        series = frame[name]
        if pd.api.types.is_datetime64_any_dtype(series):
            columns[column_name] = series.dt.strftime("%Y-%m-%dT%H:%M:%S").where(series.notna(), None)
        elif pd.api.types.is_bool_dtype(series):
            columns[column_name] = series.map(lambda value: None if pd.isna(value) else int(value))
        elif pd.api.types.is_numeric_dtype(series):
            columns[column_name] = series
        else:
            columns[column_name] = series.map(
                lambda value: None if value is None else (
                    value if isinstance(value, (str, int, float, bool)) else str(value)
                )
            )
    return pd.DataFrame(columns)


def ensure_sqlite(dataset: Dataset):
    """Build (once) the in-memory SQLite mirror of one dataset."""
    if dataset.table_ready:
        return dataset.conn
    safe = sqlite_frame(dataset.frame)
    dataset.conn = sqlite3.connect(":memory:")
    try:
        safe.to_sql("data", dataset.conn, index=False, if_exists="replace", chunksize=10_000)
    except Exception as error:
        dataset.conn.close()
        dataset.conn = None
        raise RuntimeError(f"could not build the SQLite copy: {error}") from error
    dataset.conn.commit()
    dataset.table_ready = True
    try:
        dataset.conn.execute("PRAGMA query_only = ON")
    except sqlite3.Error:
        pass
    return dataset.conn


SHARED: dict[tuple, sqlite3.Connection] = {}


def shared_connection(dataset_ids: list[str]) -> sqlite3.Connection:
    """Build (and cache) one SQLite database with every listed dataset as a table."""
    primary = dataset_ids[0]
    key = (primary, *sorted(set(dataset_ids)))
    cached = SHARED.get(key)
    if cached is not None:
        return cached
    connection = sqlite3.connect(":memory:")
    try:
        for ds_id in [primary] + sorted(set(dataset_ids) - {primary}):
            dataset = DATASETS.get(ds_id)
            if dataset is None:
                raise KeyError(f"unknown dataset: {ds_id}")
            sqlite_frame(dataset.frame).to_sql(ds_id, connection, index=False, if_exists="replace", chunksize=10_000)
        connection.execute(f'CREATE VIEW data AS SELECT * FROM "{primary}"')
        connection.commit()
        connection.execute("PRAGMA query_only = ON")
    except Exception:
        connection.close()
        raise
    SHARED[key] = connection
    while len(SHARED) > 2:
        oldest = next(iter(SHARED))
        if oldest == key:
            break
        SHARED.pop(oldest).close()
    return connection


def drop_shared(dataset_id: str) -> None:
    """Close cached multi-table connections that include one dataset."""
    for key in [entry for entry in SHARED if dataset_id in entry]:
        try:
            SHARED.pop(key).close()
        except sqlite3.Error:
            pass


def connection_for(dataset_ids: list[str]) -> sqlite3.Connection:
    """Use the single-dataset mirror when possible, otherwise a shared database."""
    if len(dataset_ids) == 1:
        dataset = DATASETS.get(dataset_ids[0])
        if dataset is None:
            raise KeyError(f"unknown dataset: {dataset_ids[0]}")
        return ensure_sqlite(dataset)
    return shared_connection(dataset_ids)


def run_query(connection: sqlite3.Connection, sql: str, limit: int) -> dict:
    started = time.time()
    cursor = connection.cursor()
    try:
        cursor.execute(sql)
    except sqlite3.Error as error:
        raise ValueError(f"SQL error: {error}") from error
    if cursor.description is None:
        return {
            "columns": [],
            "rows": [],
            "rowCount": int(cursor.rowcount),
            "truncated": False,
            "ms": int((time.time() - started) * 1000),
            "message": "statement executed",
        }
    columns = [str(entry[0]) for entry in cursor.description]
    raw = cursor.fetchmany(limit + 1)
    truncated = len(raw) > limit
    rows = [[to_py(value) for value in record] for record in raw[:limit]]
    return {
        "columns": columns,
        "rows": rows,
        "rowCount": int(cursor.rowcount if cursor.rowcount >= 0 else len(raw)),
        "returned": len(rows),
        "truncated": truncated,
        "ms": int((time.time() - started) * 1000),
    }


def column_by_name(frame: pd.DataFrame, name):
    """Resolve a model/client column name against the frame's possibly non-string labels."""
    if name is None:
        return None
    for column in frame.columns:
        if str(column) == str(name):
            return column
    raise ValueError(f"unknown column: {name}")


def axis_value(value):
    """Convert one x value into a JSON axis value."""
    if value is None:
        return None
    if isinstance(value, pd.Timestamp):
        return value.isoformat()
    if isinstance(value, (int, float, bool)):
        if isinstance(value, float) and (math.isnan(value) or math.isinf(value)):
            return None
        return value
    return str(value)[:80]


def _x_kind(series: pd.Series) -> str:
    if pd.api.types.is_datetime64_any_dtype(series):
        return "time"
    if pd.api.types.is_numeric_dtype(series):
        return "number"
    return "category"


def _thinned(values: list, limit: int) -> tuple[list, bool]:
    if len(values) <= limit:
        return values, False
    step = max(1, math.ceil(len(values) / limit))
    return values[::step], True


def _grouped_chart(frame, kind, x_name, y_name, group_name, agg, max_points=400, max_categories=40):
    x_col = column_by_name(frame, x_name)
    y_col = column_by_name(frame, y_name)
    if x_col is None or y_col is None:
        raise ValueError("x and y columns are required")
    group_col = column_by_name(frame, group_name) if group_name else None
    x_type = _x_kind(frame[x_col])
    columns = [x_col, y_col] + ([group_col] if group_col is not None else [])
    subset = frame[columns].dropna(subset=[y_col])
    if len(subset) == 0:
        raise ValueError("no rows with both x and y present")
    keys = [x_col] + ([group_col] if group_col is not None else [])
    if agg == "count":
        grouped = subset.groupby(keys, dropna=False).size()
        grouped = grouped.rename("__value__").reset_index()
    else:
        grouped = subset.groupby(keys, dropna=False)[y_col].agg(agg).rename("__value__").reset_index()
    series = []
    groups = [(None, grouped)] if group_col is None else list(grouped.groupby(group_col, dropna=False))
    for group_value, part in groups:
        part = part.copy()
        if kind == "bar":
            part = part.sort_values("__value__", ascending=False, kind="mergesort").head(max_categories)
        elif x_type == "time":
            part = part.assign(__x__=pd.to_datetime(part[x_col], errors="coerce")).sort_values("__x__")
        else:
            part = part.sort_values(x_col, kind="mergesort")
        points = [
            {"x": axis_value(row[x_col]), "y": to_py(row["__value__"])}
            for _, row in part.iterrows()
        ]
        points, thinned = _thinned(points, max_points)
        series.append({
            "name": ("count" if agg == "count" else "value") if group_col is None else str(to_py(group_value)),
            "points": points,
            "truncated": thinned,
        })
    return {
        "kind": kind,
        "xType": x_type,
        "xLabel": str(x_col),
        "yLabel": f"{agg}({y_col})" if agg != "count" else f"count({y_col})",
        "series": series,
    }


def _value_label(agg: str, column: str) -> str:
    """Label for an aggregated value column."""
    return f"count({column})" if agg == "count" else f"{agg}({column})"


def _category_totals(frame, x_name, y_name, agg):
    """Aggregate one numeric column per category, descending, with non-null values."""
    x_col = column_by_name(frame, x_name)
    y_col = column_by_name(frame, y_name)
    if x_col is None or y_col is None:
        raise ValueError("x and y columns are required")
    subset = frame[[x_col, y_col]].dropna(subset=[y_col])
    if len(subset) == 0:
        raise ValueError("no rows with both x and y present")
    if agg == "count":
        grouped = subset.groupby(x_col, dropna=False).size().rename("__value__").reset_index()
    else:
        grouped = subset.groupby(x_col, dropna=False)[y_col].agg(agg).rename("__value__").reset_index()
    grouped = grouped.dropna(subset=["__value__"])
    return x_col, y_col, grouped.sort_values("__value__", ascending=False, kind="mergesort")


def _pie_chart(frame, kind, x_name, y_name, agg, max_categories=12):
    """Pie/doughnut: positive category totals, with the tail combined as Other."""
    x_col, y_col, grouped = _category_totals(frame, x_name, y_name, agg)
    grouped = grouped[grouped["__value__"] > 0]
    if len(grouped) == 0:
        raise ValueError("pie charts need positive values")
    slices = []
    for _, row in grouped.head(max_categories).iterrows():
        slices.append({"name": str(axis_value(row[x_col])), "value": to_py(row["__value__"])})
    rest = grouped.iloc[max_categories:]
    if len(rest) > 0:
        slices.append({"name": "Other", "value": to_py(rest["__value__"].sum())})
    total = to_py(sum(item["value"] for item in slices))
    return {
        "kind": kind,
        "xType": _x_kind(frame[x_col]),
        "xLabel": str(x_col),
        "yLabel": _value_label(agg, y_col),
        "slices": slices,
        "total": total,
    }


def _waterfall_chart(frame, x_name, y_name, agg, max_categories=40):
    """Running-total bars: each category contributes between two cumulative levels."""
    x_col, y_col, grouped = _category_totals(frame, x_name, y_name, agg)
    x_type = _x_kind(frame[x_col])
    if x_type == "time":
        grouped = grouped.assign(__x__=pd.to_datetime(grouped[x_col], errors="coerce")).sort_values("__x__")
    else:
        grouped = grouped.sort_values(x_col, kind="mergesort")
    grouped = grouped.head(max_categories)
    points = []
    running = 0.0
    for _, row in grouped.iterrows():
        value = float(row["__value__"])
        start = running
        running += value
        points.append({
            "name": str(axis_value(row[x_col])),
            "value": to_py(value),
            "start": to_py(start),
            "end": to_py(running),
        })
    return {
        "kind": "waterfall",
        "xType": x_type,
        "xLabel": str(x_col),
        "yLabel": _value_label(agg, y_col),
        "points": points,
        "total": to_py(running),
    }


def _pareto_chart(frame, x_name, y_name, agg, max_categories=20):
    """Sorted bars plus the cumulative percentage line."""
    x_col, y_col, grouped = _category_totals(frame, x_name, y_name, agg)
    grouped = grouped[grouped["__value__"] > 0].head(max_categories)
    if len(grouped) == 0:
        raise ValueError("Pareto charts need positive values")
    total = float(grouped["__value__"].sum())
    points = []
    running = 0.0
    for _, row in grouped.iterrows():
        value = float(row["__value__"])
        running += value
        points.append({
            "name": str(axis_value(row[x_col])),
            "value": to_py(value),
            "cumulative": round(running / total * 100, 4),
        })
    return {
        "kind": "pareto",
        "xType": _x_kind(frame[x_col]),
        "xLabel": str(x_col),
        "yLabel": _value_label(agg, y_col),
        "points": points,
    }


def _bubble_chart(frame, x_name, y_name, size_name, group_name, max_points=800):
    """Scatter with a third numeric value controlling the point radius."""
    x_col = column_by_name(frame, x_name)
    y_col = column_by_name(frame, y_name)
    size_col = column_by_name(frame, size_name)
    if x_col is None or y_col is None or size_col is None:
        raise ValueError("bubble charts need x, y and size columns")
    if _x_kind(frame[x_col]) == "category":
        raise ValueError("bubble charts need numeric or date x, y and size columns")
    if not pd.api.types.is_numeric_dtype(frame[y_col]) or not pd.api.types.is_numeric_dtype(frame[size_col]):
        raise ValueError("bubble charts need numeric y and size columns")
    group_col = column_by_name(frame, group_name) if group_name else None
    columns = list(dict.fromkeys([x_col, y_col, size_col] + ([group_col] if group_col is not None else [])))
    subset = frame[columns].dropna(subset=[x_col, y_col, size_col])
    sizes = pd.to_numeric(subset[size_col], errors="coerce").dropna()
    if len(sizes) == 0:
        raise ValueError("the size column has no numeric values")
    if len(subset) > max_points:
        subset = subset.sample(n=max_points, random_state=0)
    lo = float(sizes.min())
    hi = float(sizes.max())
    span = hi - lo or 1.0
    series = []
    groups = [(None, subset)] if group_col is None else list(subset.groupby(group_col, dropna=False))
    for group_value, part in groups:
        points = []
        for _, row in part.iterrows():
            size = float(row[size_col])
            points.append({
                "x": axis_value(row[x_col]),
                "y": to_py(row[y_col]),
                "size": to_py(size),
                "r": round(4.0 + (size - lo) / span * 14.0, 3),
            })
        series.append({"name": "points" if group_col is None else str(to_py(group_value)), "points": points})
    return {
        "kind": "bubble",
        "xType": _x_kind(frame[x_col]),
        "xLabel": str(x_col),
        "yLabel": str(y_col),
        "sizeLabel": str(size_col),
        "series": series,
    }


def _combo_chart(frame, x_name, y_name, y2_name, agg, max_points=400):
    """Column plus line on a secondary axis."""
    x_col = column_by_name(frame, x_name)
    y_col = column_by_name(frame, y_name)
    y2_col = column_by_name(frame, y2_name)
    if x_col is None or y_col is None or y2_col is None:
        raise ValueError("combo charts need x, bar value and line value columns")

    def aggregate(column):
        part = frame[[x_col, column]].dropna(subset=[column])
        if agg == "count":
            return part.groupby(x_col, dropna=False).size().rename("__value__").reset_index()
        return part.groupby(x_col, dropna=False)[column].agg(agg).rename("__value__").reset_index()

    left = aggregate(y_col).rename(columns={"__value__": "__bar__"})
    right = aggregate(y2_col).rename(columns={"__value__": "__line__"})
    merged = left.merge(right, on=x_col, how="inner").dropna(subset=["__bar__", "__line__"])
    if len(merged) == 0:
        raise ValueError("no rows with both bar and line values")
    x_type = _x_kind(frame[x_col])
    if x_type == "time":
        merged = merged.assign(__x__=pd.to_datetime(merged[x_col], errors="coerce")).sort_values("__x__")
    else:
        merged = merged.sort_values(x_col, kind="mergesort")
    merged = merged.head(max_points)
    points_bar = [{"x": axis_value(row[x_col]), "y": to_py(row["__bar__"])} for _, row in merged.iterrows()]
    points_line = [{"x": axis_value(row[x_col]), "y": to_py(row["__line__"])} for _, row in merged.iterrows()]
    return {
        "kind": "combo",
        "xType": x_type,
        "xLabel": str(x_col),
        "yLabel": _value_label(agg, y_col),
        "y2Label": _value_label(agg, y2_col),
        "series": [
            {"name": _value_label(agg, y_col), "type": "bar", "points": points_bar},
            {"name": _value_label(agg, y2_col), "type": "line", "points": points_line},
        ],
    }


def _treemap_chart(frame, x_name, y_name, group_name, agg, max_groups=8, max_leaves=30, kind="treemap"):
    """Two-level treemap or sunburst: optional parent groups with leaf categories."""
    x_col = column_by_name(frame, x_name)
    y_col = column_by_name(frame, y_name)
    if x_col is None or y_col is None:
        raise ValueError("treemaps need x and value columns")
    group_col = column_by_name(frame, group_name) if group_name else None
    keys = [group_col, x_col] if group_col is not None else [x_col]
    subset = frame[keys + [y_col]].dropna(subset=[y_col])
    if agg == "count":
        grouped = subset.groupby(keys, dropna=False).size().rename("__value__").reset_index()
    else:
        grouped = subset.groupby(keys, dropna=False)[y_col].agg(agg).rename("__value__").reset_index()
    grouped = grouped[grouped["__value__"] > 0]
    if len(grouped) == 0:
        raise ValueError("treemaps need positive values")
    groups = []
    if group_col is None:
        parts = [("All", grouped)]
    else:
        parts = list(grouped.groupby(group_col, dropna=False))
    for group_value, part in parts:
        leaves = part.sort_values("__value__", ascending=False, kind="mergesort").head(max_leaves)
        leaves = [
            {"name": str(axis_value(row[x_col])), "value": to_py(row["__value__"])}
            for _, row in leaves.iterrows()
        ]
        groups.append({
            "name": "All" if group_col is None else str(axis_value(group_value)),
            "value": to_py(sum(item["value"] for item in leaves)),
            "leaves": leaves,
        })
    groups.sort(key=lambda item: item["value"], reverse=True)
    if len(groups) > max_groups:
        rest = groups[max_groups:]
        groups = groups[:max_groups]
        groups.append({
            "name": "Other",
            "value": to_py(sum(item["value"] for item in rest)),
            "leaves": [{"name": "Other", "value": to_py(sum(item["value"] for item in rest))}],
        })
    return {
        "kind": kind,
        "xLabel": str(x_col),
        "yLabel": _value_label(agg, y_col),
        "groups": groups,
    }


def _funnel_chart(frame, x_name, y_name, agg, max_categories=20):
    """Ordered funnel stages, largest first."""
    x_col, y_col, grouped = _category_totals(frame, x_name, y_name, agg)
    grouped = grouped[grouped["__value__"] > 0].head(max_categories)
    if len(grouped) == 0:
        raise ValueError("funnels need positive values")
    total = to_py(grouped["__value__"].sum())
    points = [
        {"name": str(axis_value(row[x_col])), "value": to_py(row["__value__"])}
        for _, row in grouped.iterrows()
    ]
    return {
        "kind": "funnel",
        "xLabel": str(x_col),
        "yLabel": _value_label(agg, y_col),
        "points": points,
        "total": total,
    }


def _stock_chart(frame, x_name, open_name, high_name, low_name, close_name, max_points=300):
    """OHLC candlesticks from four numeric columns."""
    x_col = column_by_name(frame, x_name)
    columns = {
        "open": column_by_name(frame, open_name),
        "high": column_by_name(frame, high_name),
        "low": column_by_name(frame, low_name),
        "close": column_by_name(frame, close_name),
    }
    if x_col is None or any(value is None for value in columns.values()):
        raise ValueError("stock charts need x, open, high, low and close columns")
    selected = list(dict.fromkeys([x_col, *columns.values()]))
    subset = frame[selected].copy()
    for key, column in columns.items():
        subset[column] = pd.to_numeric(subset[column], errors="coerce")
    subset = subset.dropna(subset=[x_col, *columns.values()])
    if len(subset) == 0:
        raise ValueError("no rows with a date and four OHLC values")
    x_type = _x_kind(frame[x_col])
    if x_type == "time":
        subset = subset.assign(__x__=pd.to_datetime(subset[x_col], errors="coerce")).sort_values("__x__")
    else:
        subset = subset.sort_values(x_col, kind="mergesort")
    subset = subset.head(max_points)
    points = []
    for _, row in subset.iterrows():
        points.append({
            "x": axis_value(row[x_col]),
            "open": to_py(row[columns["open"]]),
            "high": to_py(row[columns["high"]]),
            "low": to_py(row[columns["low"]]),
            "close": to_py(row[columns["close"]]),
        })
    return {
        "kind": "stock",
        "xType": x_type,
        "xLabel": str(x_col),
        "yLabel": "OHLC",
        "points": points,
    }



def _scatter_chart(frame, x_name, y_name, group_name, max_points=1500):
    x_col = column_by_name(frame, x_name)
    y_col = column_by_name(frame, y_name)
    if x_col is None or y_col is None:
        raise ValueError("x and y columns are required")
    x_type = _x_kind(frame[x_col])
    if x_type == "category":
        raise ValueError("scatter needs numeric or date x and y columns")
    group_col = column_by_name(frame, group_name) if group_name else None
    columns = [x_col, y_col] + ([group_col] if group_col is not None else [])
    subset = frame[columns].dropna(subset=[x_col, y_col])
    if len(subset) > max_points:
        subset = subset.sample(n=max_points, random_state=0)
    series = []
    groups = [(None, subset)] if group_col is None else list(subset.groupby(group_col, dropna=False))
    for group_value, part in groups:
        points = [{"x": axis_value(row[x_col]), "y": to_py(row[y_col])} for _, row in part.iterrows()]
        series.append({"name": "points" if group_col is None else str(to_py(group_value)), "points": points})
    return {
        "kind": "scatter",
        "xType": x_type,
        "xLabel": str(x_col),
        "yLabel": str(y_col),
        "series": series,
    }


def _histogram_chart(frame, x_name, y_name, bins):
    column = column_by_name(frame, y_name) if y_name else column_by_name(frame, x_name)
    if column is None:
        raise ValueError("choose a numeric column for the histogram")
    series = pd.to_numeric(frame[column], errors="coerce").dropna()
    if len(series) == 0:
        raise ValueError("the chosen column has no numeric values")
    # Never ask for more bins than the values can populate.
    bins = max(3, min(bins, max(3, int(math.ceil(math.sqrt(len(series)))))))
    counts, edges = pd.cut(series, bins=bins, retbins=True, include_lowest=True)
    values = counts.value_counts(sort=False)
    points = []
    for interval, count in values.items():
        center = (interval.left + interval.right) / 2
        points.append({"x": round(float(center), 6), "y": int(count)})
    return {
        "kind": "histogram",
        "xType": "number",
        "xLabel": str(column),
        "yLabel": "count",
        "series": [{"name": f"count({column})", "points": points}],
    }


def _box_chart(frame, y_name, group_name):
    y_col = column_by_name(frame, y_name)
    if y_col is None or not pd.api.types.is_numeric_dtype(frame[y_col]):
        raise ValueError("box plots need a numeric y column")
    group_col = column_by_name(frame, group_name) if group_name else None
    subset = frame[[y_col] + ([group_col] if group_col is not None else [])].dropna(subset=[y_col])
    groups = [("all", subset)] if group_col is None else list(subset.groupby(group_col, dropna=False))
    groups.sort(key=lambda entry: len(entry[1]), reverse=True)
    boxes = []
    for group_value, part in groups[:12]:
        values = part[y_col]
        boxes.append({
            "name": "all" if group_col is None else str(to_py(group_value)),
            "min": to_py(values.min()),
            "q1": to_py(values.quantile(0.25)),
            "median": to_py(values.quantile(0.5)),
            "q3": to_py(values.quantile(0.75)),
            "max": to_py(values.max()),
            "count": int(len(values)),
        })
    return {
        "kind": "box",
        "xType": "category",
        "xLabel": str(group_col) if group_col is not None else "all",
        "yLabel": str(y_col),
        "boxes": boxes,
    }


def _heatmap_chart(frame, x_name, y_name, group_name, agg):
    row_col = column_by_name(frame, x_name)
    col_col = column_by_name(frame, group_name) if group_name else None
    value_col = column_by_name(frame, y_name) if y_name else None
    if row_col is None or col_col is None:
        raise ValueError("heatmaps need an x column and a group column")
    subset = frame[[row_col, col_col] + ([value_col] if value_col is not None else [])].copy()
    if value_col is None or agg == "count":
        grouped = subset.groupby([row_col, col_col], dropna=False).size().rename("__v__").reset_index()
    else:
        subset = subset.dropna(subset=[value_col])
        grouped = subset.groupby([row_col, col_col], dropna=False)[value_col].agg(agg).rename("__v__").reset_index()
    row_sizes = grouped.groupby(row_col, dropna=False).size()
    col_sizes = grouped.groupby(col_col, dropna=False).size()

    def busiest(sizes: pd.Series, limit: int) -> list:
        ordered = sorted(sizes.index, key=lambda value: (-int(sizes[value]), str(to_py(value))))
        return ordered[:limit]

    rows = [str(to_py(value)) for value in busiest(row_sizes, 20)]
    cols = [str(to_py(value)) for value in busiest(col_sizes, 12)]
    table = {}
    for _, row in grouped.iterrows():
        row_key = str(to_py(row[row_col]))
        col_key = str(to_py(row[col_col]))
        table[(row_key, col_key)] = to_py(row["__v__"])
    values = [[table.get((row, col)) for col in cols] for row in rows]
    return {
        "kind": "heatmap",
        "xType": "category",
        "xLabel": str(row_col),
        "yLabel": str(col_col),
        "rows": rows,
        "cols": cols,
        "values": values,
        "metric": "count" if value_col is None or agg == "count" else f"{agg}({value_col})",
    }


def _latex_escape(value):
    text = str(value)
    replacements = {
        "\\": r"\textbackslash{}",
        "&": r"\&",
        "%": r"\%",
        "$": r"\$",
        "#": r"\#",
        "_": r"\_",
        "{": r"\{",
        "}": r"\}",
        "~": r"\textasciitilde{}",
        "^": r"\textasciicircum{}",
    }
    return "".join(replacements.get(char, char) for char in text)


def _pgf_series(dataset: Dataset, spec: dict):
    """Build a simple PGFPlots data series for bar/line/scatter only."""
    frame = dataset.frame
    panel = spec
    panels = spec.get("panels")
    if isinstance(panels, list) and len(panels) > 0:
        if len(panels) > 1:
            raise ValueError("PGF export currently supports one panel; export panels separately or use SVG/PDF")
        panel = panels[0]
    kind = str(panel.get("kind") or "bar")
    if kind not in ("bar", "line", "scatter"):
        raise ValueError("PGF export supports bar, line and scatter figures only")
    x_col = column_by_name(frame, panel.get("x"))
    y_col = column_by_name(frame, panel.get("y"))
    group_col = column_by_name(frame, panel.get("group")) if panel.get("group") else None
    if x_col is None or y_col is None:
        raise ValueError("x and y columns are required")
    if kind == "scatter":
        if group_col is not None:
            raise ValueError("PGF export currently supports ungrouped scatter only")
        data = frame[[x_col, y_col]].dropna()
        if not pd.api.types.is_numeric_dtype(data[x_col]) or not pd.api.types.is_numeric_dtype(data[y_col]):
            raise ValueError("PGF scatter needs numeric x and y")
        return {
            "kind": "scatter",
            "columns": ["x", "y"],
            "rows": [[float(value) for value in row] for row in data.to_numpy()],
            "categories": [],
            "series": ["y"],
            "xLabel": str(panel.get("xLabel") or x_col),
            "yLabel": str(panel.get("yLabel") or y_col),
        }
    data = frame[[x_col, y_col] + ([group_col] if group_col is not None else [])].dropna(subset=[x_col, y_col])
    categories, series = _figure_aggregate(data, x_col, y_col, group_col, panel.get("agg") or "mean")
    if not categories or not series:
        raise ValueError("PGF export has no data")
    rows = []
    for index, category in enumerate(categories):
        values = []
        for _, group_rows in series:
            value = next((row[1] for row in group_rows if row[0] == category), None)
            values.append(value)
        rows.append([category] + values)
    return {
        "kind": kind,
        "columns": ["category"] + [f"series{index + 1}" for index in range(len(series))],
        "rows": rows,
        "categories": [str(category) for category in categories],
        "series": [str(group) if group is not None else str(y_col) for group, _ in series],
        "xLabel": str(panel.get("xLabel") or x_col),
        "yLabel": str(panel.get("yLabel") or y_col),
    }


def figure_pgf_of(dataset: Dataset, spec: dict, out_path: str) -> dict:
    """Write a limited, TeX-free PGFPlots source and its data table."""
    if not isinstance(out_path, str) or not out_path:
        raise ValueError("a PGF output path is required")
    series = _pgf_series(dataset, spec)
    width_mm = max(40.0, min(220.0, float(spec.get("widthMm") or 89)))
    height_mm = max(35.0, min(180.0, float(spec.get("heightMm") or 65)))
    os.makedirs(os.path.dirname(out_path) or ".", exist_ok=True)
    data_name = re.sub(r"[^A-Za-z0-9._-]+", "_", os.path.basename(os.path.splitext(out_path)[0])) + "-data.csv"
    data_path = os.path.join(os.path.dirname(out_path) or ".", data_name)
    with open(data_path, "w", encoding="utf-8", newline="") as handle:
        writer = csv.writer(handle)
        writer.writerow(series["columns"])
        writer.writerows(series["rows"])
    width = round(width_mm / 25.4, 3)
    height = round(height_mm / 25.4, 3)
    categories = ",".join(_latex_escape(value) for value in series["categories"])
    axis_options = [
        f"width={width}in",
        f"height={height}in",
        f"xlabel={{{_latex_escape(series['xLabel'])}}}",
        f"ylabel={{{_latex_escape(series['yLabel'])}}}",
        "tick label style={font=\\footnotesize}",
        "label style={font=\\footnotesize}",
        "legend style={font=\\footnotesize,draw=none}",
    ]
    if series["kind"] in ("bar", "line"):
        axis_options.extend([
            f"symbolic x coords={{{categories}}}",
            "xtick=data",
        ])
    if series["kind"] == "bar":
        axis_options.extend(["ybar", "bar width=6pt", "enlarge x limits=0.08", "ymin=0"])
    if series["kind"] == "line":
        axis_options.append("mark=*")
    lines = [
        "% Generated by dsh-data-console Figure Studio.",
        "% Limited PGFPlots export: one bar/line/scatter panel, no error bars,",
        "% no significance brackets and no automatic journal styling.",
        "\\documentclass[tikz,border=2pt]{standalone}",
        "\\usepackage[utf8]{inputenc}",
        "\\usepackage{pgfplots}",
        "\\pgfplotsset{compat=1.18}",
        "\\begin{document}",
        "\\begin{tikzpicture}",
        "\\begin{axis}[",
        *[f"  {option}," for option in axis_options],
        "]",
    ]
    if series["kind"] == "scatter":
        lines.append(f"\\addplot table[x=x,y=y,col sep=comma] {{{data_name}}};")
    else:
        for index, label in enumerate(series["series"]):
            lines.append(
                f"\\addplot table[x=category,y=series{index + 1},col sep=comma] {{{data_name}}};"
            )
            if len(series["series"]) > 1:
                lines.append(f"\\addlegendentry{{{_latex_escape(label)}}}")
    lines.extend([
        "\\end{axis}",
        "\\end{tikzpicture}",
        "\\end{document}",
        "",
    ])
    with open(out_path, "w", encoding="utf-8", newline="\n") as handle:
        handle.write("\n".join(lines))
    return {
        "format": "pgf",
        "path": out_path,
        "sourcePath": data_path,
        "bytes": os.path.getsize(out_path),
        "widthMm": width_mm,
        "heightMm": height_mm,
        "stats": {
            "kind": series["kind"],
            "n": len(series["rows"]),
            "qa": {
                "format": "pgf",
                "limited": True,
                "panelCount": 1,
                "warnings": [
                    "PGF export supports one bar/line/scatter panel; error bars and significance are not included",
                ],
            },
        },
    }


def _figure_style(font_size, font_family="Arial"):
    """Apply a compact, journal-oriented matplotlib style."""
    import matplotlib as mpl
    mpl.rcParams.update({
        "font.family": "sans-serif",
        "font.sans-serif": [font_family, "Arial", "Helvetica", "DejaVu Sans"],
        "font.size": font_size,
        "axes.titlesize": font_size,
        "axes.labelsize": font_size,
        "xtick.labelsize": max(5, font_size - 1),
        "ytick.labelsize": max(5, font_size - 1),
        "legend.fontsize": max(5, font_size - 1),
        "axes.linewidth": 0.7,
        "xtick.major.width": 0.6,
        "ytick.major.width": 0.6,
        "xtick.major.size": 2.5,
        "ytick.major.size": 2.5,
        "legend.frameon": False,
        "axes.spines.top": False,
        "axes.spines.right": False,
        "axes.grid": False,
        "figure.facecolor": "white",
        "axes.facecolor": "white",
        "svg.fonttype": "none",
        "pdf.fonttype": 42,
        "ps.fonttype": 42,
    })


PRESET_WIDTH_MM = {
    "nature-single": 89.0,
    "nature-double": 183.0,
    "nature-120": 120.0,
    "science-single": 57.0,
    "cell-single": 85.0,
    "cell-double": 174.0,
    "ieee-single": 88.9,
    "ieee-double": 180.0,
}

PRESET_MAX_HEIGHT_MM = {
    "nature-single": 170.0,
    "nature-double": 170.0,
    "nature-120": 170.0,
}


def _height_qa(height_mm, preset):
    limit = PRESET_MAX_HEIGHT_MM.get(str(preset or ""))
    severity = "ok"
    if limit is not None and height_mm > limit:
        severity = "warn"
    return {"heightLimitMm": limit, "heightSeverity": severity}


def _printed_size_qa(font_size, width_mm, preset):
    """Estimate effective printed font size when scaled to the preset width."""
    target = PRESET_WIDTH_MM.get(str(preset or ""))
    printed = float(font_size)
    if target is not None and width_mm > 0:
        printed = float(font_size) * target / float(width_mm)
    if printed < 5.0:
        severity = "error"
    elif printed < 6.0:
        severity = "warn"
    else:
        severity = "ok"
    return {
        "printedPt": round(printed, 2),
        "printedSeverity": severity,
        "printedTargetMm": target,
    }


def _hex_rgb(value):
    value = value.lstrip("#")
    return tuple(int(value[index:index + 2], 16) / 255.0 for index in (0, 2, 4))


def _deuteranopia(rgb):
    r, g, b = rgb
    return (0.625 * r + 0.375 * g, 0.7 * r + 0.3 * g, 0.3 * g + 0.7 * b)


def _colorblind_qa():
    """Preflight the fixed Figure Studio palette under deuteranopia."""
    palette = ["#0F4D92", "#8BCF8B", "#B64342", "#42949E", "#9A4D8E", "#CFCECE"]
    colors = [_deuteranopia(_hex_rgb(value)) for value in palette]
    risks = []
    for left in range(len(palette)):
        for right in range(left + 1, len(palette)):
            distance = sum((colors[left][index] - colors[right][index]) ** 2 for index in range(3)) ** 0.5
            if distance < 0.16:
                risks.append({"from": palette[left], "to": palette[right], "distance": round(distance, 3)})
    luminance = []
    for value in palette:
        r, g, b = _hex_rgb(value)
        luminance.append((0.2126 * r + 0.7152 * g + 0.0722 * b, value))
    grayscale_risks = []
    for left in range(len(luminance)):
        for right in range(left + 1, len(luminance)):
            distance = abs(luminance[left][0] - luminance[right][0])
            if distance < 0.12:
                grayscale_risks.append({
                    "from": luminance[left][1],
                    "to": luminance[right][1],
                    "distance": round(distance, 3),
                })
    return {
        "checked": True,
        "cvd": "deuteranopia",
        "palette": palette,
        "riskPairs": risks,
        "grayscaleRiskPairs": grayscale_risks,
        "status": "warn" if risks or grayscale_risks else "ok",
    }


def _pdf_vector_qa(path):
    """Check PDF for raster XObjects and embedded font files."""
    try:
        data = open(path, "rb").read()
    except OSError:
        return {"checked": False}
    image_objects = data.count(b"/Subtype /Image")
    font_objects = data.count(b"/BaseFont")
    font_files = (
        data.count(b"/FontFile")
        + data.count(b"/FontFile2")
        + data.count(b"/FontFile3")
    )
    return {
        "checked": True,
        "pdfImages": int(image_objects),
        "pdfFonts": int(font_objects),
        "pdfEmbeddedFonts": int(font_files),
        "pdfVectorText": image_objects == 0 and (font_objects == 0 or font_files > 0),
    }


def _svg_text_qa(path):
    """Check that SVG contains editable text elements."""
    try:
        text = open(path, encoding="utf-8", errors="ignore").read()
    except OSError:
        return {"checked": False}
    count = text.count("<text")
    return {"checked": True, "svgTextElements": int(count), "svgEditableText": count > 0}


def _figure_spread(values, spread):
    """Return an error-bar half-width for the requested spread."""
    import numpy as np
    clean = np.asarray([float(value) for value in values if value is not None and math.isfinite(float(value))])
    if len(clean) < 2 or spread == "none":
        return 0.0
    sd = float(np.std(clean, ddof=1))
    if spread == "sd":
        return sd
    if spread == "sem":
        return sd / math.sqrt(len(clean))
    if spread == "ci95":
        return 1.96 * sd / math.sqrt(len(clean))
    return 0.0


def _figure_aggregate(frame, x_col, y_col, group_col, agg):
    """Aggregate y per x (and optional group), preserving first-seen x order."""
    if agg not in ("mean", "median"):
        agg = "mean"
    groups = [None] if group_col is None else list(pd.unique(frame[group_col].dropna()))
    categories = list(pd.unique(frame[x_col].dropna()))
    result = []
    for group in groups:
        part = frame if group is None else frame[frame[group_col] == group]
        rows = []
        for category in categories:
            values = part.loc[part[x_col] == category, y_col].dropna()
            if len(values) == 0:
                rows.append((category, None, 0, 0.0))
                continue
            center = float(values.mean() if agg == "mean" else values.median())
            rows.append((category, center, int(len(values)), _figure_spread(values, "sd")))
        result.append((group, rows))
    return categories, result


def _figure_significance(ax, categories, spec, font_size):
    """Draw one simple significance bracket between two category labels."""
    source = str(spec.get("sigFrom") or "")
    target = str(spec.get("sigTo") or "")
    text = str(spec.get("sigText") or "")
    if not source or not target or source == target:
        return
    labels = [str(category) for category in categories]
    if source not in labels or target not in labels:
        return
    left, right = sorted((labels.index(source), labels.index(target)))
    y = 0.96
    height = 0.025
    ax.plot([left, left, right, right], [y - height, y, y, y - height],
            transform=ax.get_xaxis_transform(), color="#374151", linewidth=0.7, clip_on=False)
    ax.text((left + right) / 2, y + 0.012, text or "significance", transform=ax.get_xaxis_transform(),
            ha="center", va="bottom", fontsize=max(5, font_size - 1), clip_on=False)


def _adjust_pvalues(pairs, method):
    """Return pairs with adjusted p-values (Bonferroni, Holm or BH)."""
    if not pairs or method in (None, "", "none"):
        return pairs
    items = list(pairs)
    if method == "bonferroni":
        return [(left, right, min(1.0, p * len(items))) for left, right, p in items]
    order = sorted(range(len(items)), key=lambda index: items[index][2])
    adjusted = [0.0] * len(items)
    if method == "holm":
        running = 0.0
        for rank, index in enumerate(order):
            value = min(1.0, (len(items) - rank) * items[index][2])
            running = max(running, value)
            adjusted[index] = running
    elif method == "bh":
        running = 1.0
        for rank in range(len(order) - 1, -1, -1):
            index = order[rank]
            value = min(1.0, items[index][2] * len(items) / (rank + 1))
            running = min(running, value)
            adjusted[index] = running
    else:
        return items
    return [(left, right, adjusted[index]) for index, (left, right, _) in enumerate(items)]


def _auto_significance(ax, data, x_col, y_col, spec, font_size):
    """Compare categories with a deterministic permutation test and draw brackets."""
    import numpy as np
    all_categories = [category for category in pd.unique(data[x_col].dropna()) if len(data.loc[data[x_col] == category, y_col].dropna()) >= 3]
    if len(all_categories) < 2:
        return {"tests": 0, "significant": 0, "pairs": [], "limited": False, "strategy": "control", "adjust": "none"}
    strategy = str(spec.get("sigStrategy") or "control")
    if strategy not in ("control", "all", "selected"):
        strategy = "control"
    if strategy == "all":
        max_categories = 12
        categories = all_categories[:max_categories]
    elif strategy == "selected":
        selected = [str(spec.get("sigFrom") or ""), str(spec.get("sigTo") or "")]
        categories = [category for category in all_categories if str(category) in selected]
    else:
        max_categories = 20
        categories = all_categories[:max_categories]
    limited = len(categories) < len(all_categories)
    if len(categories) < 2:
        return {"tests": 0, "significant": 0, "pairs": [], "limited": limited, "strategy": strategy, "adjust": "none"}
    values = {
        category: pd.to_numeric(data.loc[data[x_col] == category, y_col], errors="coerce").dropna().to_numpy(dtype=float)
        for category in categories
    }
    pair_indexes = []
    if strategy == "all":
        pair_indexes = [(left, right) for left in range(len(categories)) for right in range(left + 1, len(categories))]
    elif strategy == "selected":
        pair_indexes = [(0, 1)]
    else:
        control = str(spec.get("sigControl") or categories[0])
        control_index = categories.index(control) if control in categories else 0
        pair_indexes = [(control_index, index) for index in range(len(categories)) if index != control_index]
    if not pair_indexes:
        return {"tests": 0, "significant": 0, "pairs": [], "limited": limited, "strategy": strategy, "adjust": "none"}
    iterations = max(200, min(int(spec.get("sigPermutations") or 800), 3000))
    rng = np.random.default_rng(20261212)
    alpha = float(spec.get("sigAlpha") or 0.05)
    raw_pairs = []
    for left_index, right_index in pair_indexes:
        left_values = values[categories[left_index]]
        right_values = values[categories[right_index]]
        observed = abs(float(np.mean(left_values)) - float(np.mean(right_values)))
        combined = np.concatenate([left_values, right_values])
        hits = 0
        for _ in range(iterations):
            rng.shuffle(combined)
            diff = abs(float(np.mean(combined[:len(left_values)])) - float(np.mean(combined[len(left_values):])))
            if diff >= observed - 1e-12:
                hits += 1
        raw_pairs.append((categories[left_index], categories[right_index], (hits + 1) / (iterations + 1)))
    adjust = spec.get("sigAdjust")
    if isinstance(adjust, bool):
        adjust = "bonferroni" if adjust else "none"
    adjust = str(adjust or "none")
    pairs = _adjust_pvalues(raw_pairs, adjust)
    significant = [(left, right, p) for left, right, p in pairs if p < alpha]
    significant.sort(key=lambda item: (categories.index(item[0]), categories.index(item[1])))
    for index, (left, right, p_value) in enumerate(significant[:6]):
        left_position = categories.index(left)
        right_position = categories.index(right)
        y = 0.94 - (index % 4) * 0.055
        ax.plot([left_position, left_position, right_position, right_position],
                [y - 0.018, y, y, y - 0.018], transform=ax.get_xaxis_transform(),
                color="#374151", linewidth=0.7, clip_on=False)
        label = "***" if p_value < 0.001 else "**" if p_value < 0.01 else "*"
        ax.text((left_position + right_position) / 2, y + 0.006, label,
                transform=ax.get_xaxis_transform(), ha="center", va="bottom",
                fontsize=max(5, font_size - 1), clip_on=False)
    return {
        "tests": len(pairs),
        "significant": len(significant),
        "limited": limited,
        "strategy": strategy,
        "adjust": adjust,
        "pairs": [
            {"from": str(left), "to": str(right), "p": round(float(p_value), 6)}
            for left, right, p_value in significant[:12]
        ],
    }


def figure_of(dataset: Dataset, spec: dict, out_path: str | None = None, ax=None, fig=None, render_only: bool = False) -> dict:
    """Render one publication-oriented figure with matplotlib.

    With ``ax`` provided this draws one panel into an existing figure and
    returns its stats; otherwise it creates the figure and optionally exports.
    """
    try:
        import base64
        import io
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
        import numpy as np
    except Exception as exc:  # pragma: no cover - depends on the local runtime
        raise RuntimeError("matplotlib is required for scientific figures; install it in the Python environment used by the plugin") from exc

    frame = dataset.frame
    spec = spec if isinstance(spec, dict) else {}
    kind = str(spec.get("kind") or "bar")
    if kind not in ("bar", "line", "scatter", "box", "heatmap", "volcano", "roc", "forest", "survival"):
        raise ValueError("unknown scientific figure kind")
    x_col = column_by_name(frame, spec.get("x"))
    y_col = column_by_name(frame, spec.get("y"))
    group_col = column_by_name(frame, spec.get("group")) if spec.get("group") else None
    low_col = column_by_name(frame, spec.get("low")) if spec.get("low") else None
    high_col = column_by_name(frame, spec.get("high")) if spec.get("high") else None
    label_col = column_by_name(frame, spec.get("labelCol")) if spec.get("labelCol") else None
    if kind == "forest":
        if x_col is None or low_col is None or high_col is None:
            raise ValueError("forest figures need effect, low and high columns")
        for column in (x_col, low_col, high_col):
            if not pd.api.types.is_numeric_dtype(frame[column]):
                raise ValueError("forest effect and confidence bounds must be numeric")
    else:
        if x_col is None or y_col is None:
            raise ValueError("x and y columns are required")
        if kind in ("bar", "line", "box", "heatmap", "volcano", "roc", "survival") and not pd.api.types.is_numeric_dtype(frame[y_col]):
            raise ValueError("the y column must be numeric")
        if kind in ("scatter", "volcano", "roc") and not pd.api.types.is_numeric_dtype(frame[x_col]):
            raise ValueError("the x column must be numeric for this figure")
        if kind == "survival" and not pd.api.types.is_numeric_dtype(frame[x_col]):
            raise ValueError("survival time must be numeric")
    width_mm = float(spec.get("widthMm") or 89)
    height_mm = float(spec.get("heightMm") or 65)
    width_mm = max(40.0, min(220.0, width_mm))
    height_mm = max(35.0, min(180.0, height_mm))
    font_size = float(spec.get("fontSize") or 7)
    font_size = max(5.0, min(12.0, font_size))
    dpi = int(spec.get("dpi") or 600)
    dpi = max(150, min(1200, dpi))
    agg = str(spec.get("agg") or "mean")
    spread = str(spec.get("spread") or "sem")
    show_points = spec.get("showPoints") is True
    palette = ["#0F4D92", "#8BCF8B", "#B64342", "#42949E", "#9A4D8E", "#CFCECE"]
    _figure_style(font_size)
    if ax is None:
        fig, ax = plt.subplots(figsize=(width_mm / 25.4, height_mm / 25.4), dpi=150)
    elif fig is None:
        raise ValueError("an axes requires its figure")
    stats = {"n": int(len(frame)), "kind": kind, "center": agg, "spread": spread}
    used_n = int(len(frame))

    def finalize(title):
        if title:
            ax.set_title(title, loc="left", pad=4, fontweight="bold")
        if not render_only:
            fig.tight_layout(pad=0.35)
        return fig

    if kind == "bar":
        data = frame[[x_col, y_col] + ([group_col] if group_col is not None else [])].dropna(subset=[x_col, y_col])
        used_n = int(len(data))
        categories, series = _figure_aggregate(data, x_col, y_col, group_col, agg)
        positions = np.arange(len(categories), dtype=float)
        count = max(1, len(series))
        width = 0.78 / count
        for series_index, (group, rows) in enumerate(series):
            offset = (series_index - (count - 1) / 2) * width
            values = [row[1] if row[1] is not None else 0.0 for row in rows]
            errors = []
            for row in rows:
                part = data if group is None else data[data[group_col] == group]
                values_for_cell = part.loc[part[x_col] == row[0], y_col].dropna()
                errors.append(_figure_spread(values_for_cell, spread))
            label = str(y_col) if group is None else str(group)
            ax.bar(positions + offset, values, width, label=label, color=palette[series_index % len(palette)],
                   edgecolor="black", linewidth=0.35, yerr=errors if spread != "none" else None,
                   error_kw={"elinewidth": 0.7, "capsize": 2, "capthick": 0.7})
            if show_points:
                for position, row in zip(positions + offset, rows):
                    part = data if group is None else data[data[group_col] == group]
                    raw = part.loc[part[x_col] == row[0], y_col].dropna().astype(float).to_numpy()
                    if len(raw):
                        rng = np.random.default_rng(17 + series_index)
                        ax.scatter(position + rng.uniform(-width * 0.28, width * 0.28, len(raw)), raw,
                                   s=3.0, color="black", alpha=0.55, linewidths=0, zorder=3)
        ax.set_xticks(positions)
        ax.set_xticklabels([str(category) for category in categories], rotation=30 if len(categories) > 6 else 0,
                           ha="right" if len(categories) > 6 else "center")
        if spec.get("sigMode") == "auto":
            stats["autoSignificance"] = _auto_significance(ax, data, x_col, y_col, spec, font_size)
        else:
            _figure_significance(ax, categories, spec, font_size)
        ax.set_xlabel(str(spec.get("xLabel") or x_col))
        ax.set_ylabel(str(spec.get("yLabel") or y_col))
        if len(series) > 1:
            ax.legend(loc="best")
        ax.axhline(0, color="black", linewidth=0.5, zorder=0)
    elif kind == "line":
        data = frame[[x_col, y_col] + ([group_col] if group_col is not None else [])].dropna(subset=[x_col, y_col])
        used_n = int(len(data))
        categories, series = _figure_aggregate(data, x_col, y_col, group_col, agg)
        positions = np.arange(len(categories), dtype=float)
        for series_index, (group, rows) in enumerate(series):
            values = [row[1] if row[1] is not None else np.nan for row in rows]
            errors = []
            for row in rows:
                part = data if group is None else data[data[group_col] == group]
                errors.append(_figure_spread(part.loc[part[x_col] == row[0], y_col].dropna(), spread))
            label = str(y_col) if group is None else str(group)
            color = palette[series_index % len(palette)]
            ax.plot(positions, values, color=color, linewidth=1.1, marker="o", markersize=2.6, label=label)
            if spread != "none":
                values_array = np.asarray(values, dtype=float)
                errors_array = np.asarray(errors, dtype=float)
                ax.fill_between(positions, values_array - errors_array, values_array + errors_array,
                                color=color, alpha=0.16, linewidth=0)
            if show_points:
                part = data if group is None else data[data[group_col] == group]
                for position, row in zip(positions, rows):
                    raw = part.loc[part[x_col] == row[0], y_col].dropna().astype(float).to_numpy()
                    if len(raw):
                        rng = np.random.default_rng(31 + series_index)
                        ax.scatter(position + rng.uniform(-0.08, 0.08, len(raw)), raw, s=3.0,
                                   color="black", alpha=0.5, linewidths=0, zorder=3)
        ax.set_xticks(positions)
        ax.set_xticklabels([str(category) for category in categories], rotation=30 if len(categories) > 6 else 0,
                           ha="right" if len(categories) > 6 else "center")
        if spec.get("sigMode") == "auto":
            stats["autoSignificance"] = _auto_significance(ax, data, x_col, y_col, spec, font_size)
        else:
            _figure_significance(ax, categories, spec, font_size)
        ax.set_xlabel(str(spec.get("xLabel") or x_col))
        ax.set_ylabel(str(spec.get("yLabel") or y_col))
        if len(series) > 1:
            ax.legend(loc="best")
    elif kind == "scatter":
        if not pd.api.types.is_numeric_dtype(frame[x_col]):
            raise ValueError("scatter figures need numeric x")
        data = frame[[x_col, y_col] + ([group_col] if group_col is not None else [])].dropna(subset=[x_col, y_col])
        used_n = int(len(data))
        groups = [None] if group_col is None else list(pd.unique(data[group_col].dropna()))
        for series_index, group in enumerate(groups):
            part = data if group is None else data[data[group_col] == group]
            x_values = part[x_col].astype(float).to_numpy()
            y_values = part[y_col].astype(float).to_numpy()
            color = palette[series_index % len(palette)]
            ax.scatter(x_values, y_values, s=10, color=color, alpha=0.78, edgecolors="white", linewidths=0.3,
                       label=str(y_col) if group is None else str(group))
            if len(x_values) >= 3 and float(np.ptp(x_values)) > 0:
                slope, intercept = np.polyfit(x_values, y_values, 1)
                line_x = np.linspace(float(x_values.min()), float(x_values.max()), 100)
                line_y = slope * line_x + intercept
                residual = y_values - (slope * x_values + intercept)
                residual_std = float(np.std(residual, ddof=2)) if len(x_values) > 2 else 0.0
                if residual_std > 0:
                    x_mean = float(np.mean(x_values))
                    ssx = float(np.sum((x_values - x_mean) ** 2))
                    band = 1.96 * residual_std * np.sqrt(1 / len(x_values) + (line_x - x_mean) ** 2 / ssx)
                    ax.fill_between(line_x, line_y - band, line_y + band, color=color, alpha=0.12, linewidth=0)
                ax.plot(line_x, line_y, color=color, linewidth=1.0)
        ax.set_xlabel(str(spec.get("xLabel") or x_col))
        ax.set_ylabel(str(spec.get("yLabel") or y_col))
        if group_col is not None:
            ax.legend(loc="best")
    elif kind == "box":
        data = frame[[x_col, y_col] + ([group_col] if group_col is not None else [])].dropna(subset=[x_col, y_col])
        used_n = int(len(data))
        categories = list(pd.unique(data[x_col].dropna()))
        groups = [None] if group_col is None else list(pd.unique(data[group_col].dropna()))
        positions = np.arange(len(categories), dtype=float)
        count = max(1, len(groups))
        width = 0.65 / count
        for series_index, group in enumerate(groups):
            part = data if group is None else data[data[group_col] == group]
            offset = (series_index - (count - 1) / 2) * width
            box_data = []
            box_positions = []
            for category_index, category in enumerate(categories):
                values = part.loc[part[x_col] == category, y_col].dropna().astype(float).to_numpy()
                if len(values) == 0:
                    continue
                box_data.append(values)
                box_positions.append(positions[category_index] + offset)
                if show_points:
                    rng = np.random.default_rng(53 + series_index + category_index)
                    ax.scatter(np.full(len(values), positions[category_index] + offset) + rng.uniform(-width * 0.25, width * 0.25, len(values)),
                               values, s=3.0, color="black", alpha=0.5, linewidths=0, zorder=3)
            if box_data:
                boxes = ax.boxplot(box_data, positions=box_positions, widths=width * 0.75, patch_artist=True,
                                   showfliers=False, medianprops={"color": "black", "linewidth": 0.9},
                                   whiskerprops={"linewidth": 0.7}, capprops={"linewidth": 0.7},
                                   boxprops={"linewidth": 0.7})
                for patch in boxes["boxes"]:
                    patch.set_facecolor(palette[series_index % len(palette)])
                    patch.set_alpha(0.65)
        ax.set_xticks(positions)
        ax.set_xticklabels([str(category) for category in categories], rotation=30 if len(categories) > 6 else 0,
                           ha="right" if len(categories) > 6 else "center")
        if spec.get("sigMode") == "auto":
            stats["autoSignificance"] = _auto_significance(ax, data, x_col, y_col, spec, font_size)
        else:
            _figure_significance(ax, categories, spec, font_size)
        ax.set_xlabel(str(spec.get("xLabel") or x_col))
        ax.set_ylabel(str(spec.get("yLabel") or y_col))
        if group_col is not None:
            for series_index, group in enumerate(groups):
                ax.scatter([], [], color=palette[series_index % len(palette)], label=str(group), s=12)
            ax.legend(loc="best")
    elif kind == "volcano":
        columns = [x_col, y_col] + ([label_col] if label_col is not None else [])
        data = frame[columns].dropna(subset=[x_col, y_col]).copy()
        data[y_col] = pd.to_numeric(data[y_col], errors="coerce")
        data[x_col] = pd.to_numeric(data[x_col], errors="coerce")
        data = data.dropna(subset=[x_col, y_col])
        data = data[data[y_col] > 0]
        used_n = int(len(data))
        if len(data) == 0:
            raise ValueError("volcano figures need positive p-values")
        fc_threshold = abs(float(spec.get("thresholdFc") or 1))
        p_threshold = abs(float(spec.get("thresholdP") or 0.05))
        neg_log = -np.log10(data[y_col].astype(float).to_numpy())
        fc = data[x_col].astype(float).to_numpy()
        significant = (neg_log >= -math.log10(p_threshold)) & (np.abs(fc) >= fc_threshold)
        up = significant & (fc > 0)
        down = significant & (fc < 0)
        ax.scatter(fc[~significant], neg_log[~significant], s=8, color="#9CA3AF", alpha=0.65, linewidths=0, label="ns")
        ax.scatter(fc[up], neg_log[up], s=10, color="#B64342", alpha=0.85, linewidths=0, label="up")
        ax.scatter(fc[down], neg_log[down], s=10, color="#0F4D92", alpha=0.85, linewidths=0, label="down")
        ax.axvline(-fc_threshold, color="#6B7280", linewidth=0.6, linestyle="--")
        ax.axvline(fc_threshold, color="#6B7280", linewidth=0.6, linestyle="--")
        ax.axhline(-math.log10(p_threshold), color="#6B7280", linewidth=0.6, linestyle="--")
        if label_col is not None:
            labels = data[label_col].astype(str).to_numpy()
            candidates = np.where(significant)[0]
            for row_index in candidates[:12]:
                ax.annotate(labels[row_index], (fc[row_index], neg_log[row_index]),
                            xytext=(2, 2), textcoords="offset points", fontsize=max(5, font_size - 2))
        ax.set_xlabel(str(spec.get("xLabel") or "log2 fold change"))
        ax.set_ylabel(str(spec.get("yLabel") or "-log10(p)"))
        ax.legend(loc="best")
        stats.update({"up": int(up.sum()), "down": int(down.sum()), "ns": int((~significant).sum())})
    elif kind == "roc":
        columns = [x_col, y_col] + ([group_col] if group_col is not None else [])
        data = frame[columns].dropna(subset=[x_col, y_col])
        groups = [None] if group_col is None else list(pd.unique(data[group_col].dropna()))
        auc_values = []
        for series_index, group in enumerate(groups):
            part = data if group is None else data[data[group_col] == group]
            scores = pd.to_numeric(part[x_col], errors="coerce").to_numpy(dtype=float)
            outcomes = pd.to_numeric(part[y_col], errors="coerce").to_numpy(dtype=float)
            valid = np.isfinite(scores) & np.isfinite(outcomes)
            scores = scores[valid]
            outcomes = outcomes[valid]
            classes = list(pd.unique(outcomes))
            if len(classes) != 2:
                raise ValueError("ROC outcome must have exactly two classes")
            positive = max(classes)
            binary = (outcomes == positive).astype(int)
            if binary.sum() == 0 or (1 - binary).sum() == 0:
                raise ValueError("ROC needs both positive and negative observations")
            order = np.argsort(-scores)
            binary = binary[order]
            tps = np.cumsum(binary)
            fps = np.cumsum(1 - binary)
            tpr = np.concatenate([[0.0], tps / tps[-1]])
            fpr = np.concatenate([[0.0], fps / fps[-1]])
            auc = float(np.trapezoid(tpr, fpr) if hasattr(np, "trapezoid") else np.trapz(tpr, fpr))
            auc_values.append(auc)
            label = f"AUC {auc:.2f}" if group is None else f"{group} (AUC {auc:.2f})"
            ax.step(fpr, tpr, where="post", color=palette[series_index % len(palette)], linewidth=1.1, label=label)
        ax.plot([0, 1], [0, 1], color="#9CA3AF", linewidth=0.7, linestyle="--")
        ax.set_xlim(0, 1)
        ax.set_ylim(0, 1.02)
        ax.set_xlabel(str(spec.get("xLabel") or "False positive rate"))
        ax.set_ylabel(str(spec.get("yLabel") or "True positive rate"))
        ax.legend(loc="lower right")
        stats.update({"auc": auc_values[0] if len(auc_values) == 1 else auc_values})
    elif kind == "forest":
        columns = [x_col, low_col, high_col] + ([y_col] if y_col is not None else []) + ([group_col] if group_col is not None else [])
        columns = list(dict.fromkeys(columns))
        data = frame[columns].dropna(subset=[x_col, low_col, high_col])
        used_n = int(len(data))
        if len(data) == 0:
            raise ValueError("no forest rows")
        effects = pd.to_numeric(data[x_col], errors="coerce").to_numpy(dtype=float)
        lows = pd.to_numeric(data[low_col], errors="coerce").to_numpy(dtype=float)
        highs = pd.to_numeric(data[high_col], errors="coerce").to_numpy(dtype=float)
        labels = (data[y_col] if y_col is not None else pd.Series([str(index + 1) for index in range(len(data))])).astype(str).to_list()
        positions = np.arange(len(data), dtype=float)
        ax.errorbar(effects, positions, xerr=[np.maximum(effects - lows, 0), np.maximum(highs - effects, 0)],
                    fmt="o", color="#0F4D92", ecolor="#0F4D92", elinewidth=0.8, capsize=2, markersize=3.5)
        ax.axvline(float(spec.get("nullValue") or 0), color="#6B7280", linewidth=0.7, linestyle="--")
        ax.set_yticks(positions)
        ax.set_yticklabels(labels)
        ax.invert_yaxis()
        ax.set_xlabel(str(spec.get("xLabel") or "Effect (95% CI)"))
        ax.set_ylabel(str(spec.get("yLabel") or ""))
        stats.update({"effects": len(effects)})
    elif kind == "survival":
        columns = [x_col, y_col] + ([group_col] if group_col is not None else [])
        data = frame[columns].dropna(subset=[x_col, y_col])
        groups = [None] if group_col is None else list(pd.unique(data[group_col].dropna()))
        medians = []
        for series_index, group in enumerate(groups):
            part = data if group is None else data[data[group_col] == group]
            times = pd.to_numeric(part[x_col], errors="coerce").to_numpy(dtype=float)
            events = pd.to_numeric(part[y_col], errors="coerce").to_numpy(dtype=float)
            valid = np.isfinite(times) & np.isfinite(events)
            times = times[valid]
            events = (events[valid] > 0).astype(int)
            order = np.argsort(times)
            times = times[order]
            events = events[order]
            event_times = np.unique(times[events == 1])
            survival = 1.0
            curve_t = [0.0]
            curve_s = [1.0]
            for event_time in event_times:
                at_risk = int(np.sum(times >= event_time))
                deaths = int(np.sum((times == event_time) & (events == 1)))
                if at_risk <= 0:
                    continue
                survival *= 1.0 - deaths / at_risk
                curve_t.append(float(event_time))
                curve_s.append(float(survival))
            color = palette[series_index % len(palette)]
            label = str(group) if group is not None else "All"
            ax.step(curve_t, curve_s, where="post", color=color, linewidth=1.1, label=label)
            censored = times[events == 0]
            if len(censored):
                censor_survival = []
                for censor_time in censored:
                    index = np.searchsorted(curve_t, censor_time, side="right") - 1
                    censor_survival.append(curve_s[max(0, index)])
                ax.scatter(censored, censor_survival, marker="|", s=14, color=color, linewidths=0.8)
            below = [t for t, s in zip(curve_t, curve_s) if s <= 0.5]
            medians.append(float(below[0]) if below else None)
        ax.set_ylim(0, 1.02)
        ax.set_xlabel(str(spec.get("xLabel") or "Time"))
        ax.set_ylabel(str(spec.get("yLabel") or "Survival probability"))
        if len(groups) > 1:
            ax.legend(loc="best")
        stats.update({"medianSurvival": medians[0] if len(medians) == 1 else medians})
    elif kind == "heatmap":
        if group_col is None:
            raise ValueError("heatmap figures need a group column for the rows")
        data = frame[[x_col, y_col, group_col]].dropna(subset=[x_col, y_col])
        used_n = int(len(data))
        pivot = data.pivot_table(index=group_col, columns=x_col, values=y_col, aggfunc=agg)
        if len(pivot) == 0 or len(pivot.columns) == 0:
            raise ValueError("no data for the heatmap")
        if spec.get("zscore") is True:
            values = pivot.astype(float)
            values = (values - values.mean(axis=0)) / values.std(axis=0, ddof=0).replace(0, 1)
            cmap = "RdBu_r"
            vmax = 2.5
            image = ax.imshow(values.to_numpy(), aspect="auto", cmap=cmap, vmin=-vmax, vmax=vmax)
        else:
            image = ax.imshow(pivot.to_numpy(), aspect="auto", cmap="viridis")
        ax.set_xticks(np.arange(len(pivot.columns)))
        ax.set_xticklabels([str(value) for value in pivot.columns], rotation=30, ha="right")
        ax.set_yticks(np.arange(len(pivot.index)))
        ax.set_yticklabels([str(value) for value in pivot.index])
        ax.set_xlabel(str(spec.get("xLabel") or x_col))
        ax.set_ylabel(str(spec.get("yLabel") or group_col))
        colorbar = fig.colorbar(image, ax=ax, fraction=0.046, pad=0.04)
        colorbar.ax.tick_params(labelsize=max(5, font_size - 1), width=0.5)
        colorbar.outline.set_linewidth(0.5)
        ax.tick_params(axis="both", length=0)
    stats["n"] = used_n
    finalize(str(spec.get("title") or ""))
    if render_only:
        return stats
    fmt = str(spec.get("format") or "svg").lower()
    if out_path is not None:
        extension = os.path.splitext(out_path)[1].lower().lstrip(".")
        if extension in ("svg", "pdf", "png", "tif", "tiff"):
            fmt = "tiff" if extension == "tif" else extension
    if fmt not in ("svg", "pdf", "png", "tiff"):
        raise ValueError("figure format must be svg, pdf, png or tiff")
    if out_path is not None:
        os.makedirs(os.path.dirname(out_path) or ".", exist_ok=True)
        fig.savefig(out_path, format=fmt, dpi=dpi, bbox_inches=None, facecolor="white")
        source_path = os.path.splitext(out_path)[0] + "-source.csv"
        columns = list(dict.fromkeys([column for column in [x_col, y_col, group_col, low_col, high_col, label_col] if column is not None]))
        data = frame[columns].dropna(subset=[y_col] if y_col is not None else [x_col])
        data.to_csv(source_path, index=False, encoding="utf-8-sig")
        plt.close(fig)
        return {
            "format": fmt,
            "path": out_path,
            "sourcePath": source_path,
            "bytes": os.path.getsize(out_path),
            "widthMm": width_mm,
            "heightMm": height_mm,
            "dpi": dpi,
            "stats": stats,
        }
    buffer = io.BytesIO()
    fig.savefig(buffer, format=fmt, dpi=dpi, bbox_inches=None, facecolor="white")
    plt.close(fig)
    return {
        "format": fmt,
        "data": base64.b64encode(buffer.getvalue()).decode("ascii"),
        "widthMm": width_mm,
        "heightMm": height_mm,
        "dpi": dpi,
        "stats": stats,
    }


def figure_document_of(dataset: Dataset, spec: dict, out_path: str | None = None) -> dict:
    """Render a one- to six-panel figure document with shared styling.

    Panel specs inherit x/y/kind/stats from their own object and shared
    width/height/font/format from the document spec. The layout is a fixed
    GridSpec template; panel letters are added automatically.
    """
    try:
        import base64
        import io
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
    except Exception as exc:  # pragma: no cover
        raise RuntimeError("matplotlib is required for scientific figures; install it in the Python environment used by the plugin") from exc
    spec = spec if isinstance(spec, dict) else {}
    panels = spec.get("panels")
    if not isinstance(panels, list) or len(panels) == 0:
        panels = [spec]
    panels = [panel if isinstance(panel, dict) else {} for panel in panels]
    layout = str(spec.get("layout") or "1x1")
    templates = {
        "1x1": (1, 1), "1x2": (1, 2), "2x1": (2, 1), "2x2": (2, 2),
        "1x3": (1, 3), "2x3": (2, 3),
    }
    if layout == "hero":
        rows, cols = 2, 2
        slots = [(0, slice(None)), (1, 0), (1, 1)]
    else:
        rows, cols = templates.get(layout, (1, 1))
        slots = [(index // cols, index % cols) for index in range(rows * cols)]
    width_mm = max(40.0, min(220.0, float(spec.get("widthMm") or 89)))
    height_mm = max(35.0, min(180.0, float(spec.get("heightMm") or 65)))
    font_size = max(5.0, min(12.0, float(spec.get("fontSize") or 7)))
    dpi = max(150, min(1200, int(spec.get("dpi") or 600)))
    _figure_style(font_size)
    fig = plt.figure(figsize=(width_mm / 25.4, height_mm / 25.4), dpi=150, facecolor="white")
    grid = fig.add_gridspec(rows, cols, wspace=0.32, hspace=0.36)
    panel_stats = []
    source_frames = []
    panel_labels = []
    warnings = []
    legend_handles = []
    legend_labels = []
    axes_positions = []
    text_artists = []
    qa_texts = []
    tick_texts = []
    shared_x_requested = spec.get("sharedX") is True and layout != "hero"
    shared_y_requested = spec.get("sharedY") is True and layout != "hero"
    if (spec.get("sharedX") is True or spec.get("sharedY") is True) and layout == "hero":
        warnings.append("shared axes are not applied to the hero layout")
    axis_conflicts = []
    panel_group = panels[:len(slots)]

    def axis_signature(column):
        if column is None or column not in dataset.frame.columns:
            return None
        series = dataset.frame[column].dropna()
        if pd.api.types.is_numeric_dtype(series):
            return ("numeric", float(series.min()), float(series.max()))
        return ("categorical", tuple(str(value) for value in pd.unique(series)[:40]))

    def inspect_group(panels_in_group, axis):
        fields = {str(panel.get(axis) or "") for panel in panels_in_group}
        if len(fields) > 1:
            axis_conflicts.append({"axis": axis, "severity": "error", "reason": "fields", "values": sorted(fields)})
            return False
        signatures = [axis_signature(panel.get(axis)) for panel in panels_in_group]
        signatures = [signature for signature in signatures if signature is not None]
        if len({signature[0] for signature in signatures}) > 1:
            axis_conflicts.append({"axis": axis, "severity": "error", "reason": "types"})
            return False
        if signatures and signatures[0][0] == "categorical":
            if len({signature[1] for signature in signatures}) > 1:
                axis_conflicts.append({"axis": axis, "severity": "error", "reason": "categories"})
                return False
        elif signatures:
            lows = [signature[1] for signature in signatures]
            highs = [signature[2] for signature in signatures]
            union = max(highs) - min(lows)
            overlap = max(0.0, min(highs) - max(lows))
            ratio = overlap / union if union > 0 else 1.0
            if ratio < 0.55:
                axis_conflicts.append({
                    "axis": axis, "severity": "warn", "reason": "range",
                    "overlap": round(ratio, 3),
                })
                if ratio <= 0.0:
                    return False
        return True

    # Sharing is all-panel: the checkbox means every panel uses one scale.
    # Incompatible panels fall back to aligned-only axes rather than a
    # misleading shared scale.
    shared_x_actual = shared_x_requested and len(panel_group) > 1 and inspect_group(panel_group, "x")
    shared_y_actual = shared_y_requested and len(panel_group) > 1 and inspect_group(panel_group, "y")
    if shared_x_requested and not shared_x_actual:
        warnings.append("shared X axis disabled for incompatible panels; axes are aligned only")
    if shared_y_requested and not shared_y_actual:
        warnings.append("shared Y axis disabled for incompatible panels; axes are aligned only")
    shared_x_axis = None
    shared_y_axis = None
    for index, panel in enumerate(panel_group):
        row, col = slots[index]
        share_kwargs = {}
        if shared_x_actual and shared_x_axis is not None:
            share_kwargs["sharex"] = shared_x_axis
        if shared_y_actual and shared_y_axis is not None:
            share_kwargs["sharey"] = shared_y_axis
        ax = fig.add_subplot(grid[row, col], **share_kwargs)
        if shared_x_actual and shared_x_axis is not None and rows > 1 and row < rows - 1:
            ax.tick_params(labelbottom=False)
        if shared_y_actual and shared_y_axis is not None and cols > 1 and col > 0:
            ax.tick_params(labelleft=False)
        if shared_x_axis is None:
            shared_x_axis = ax
        if shared_y_axis is None:
            shared_y_axis = ax
        merged = {
            **{key: spec.get(key) for key in ("agg", "spread", "showPoints", "zscore")},
            **panel,
            **{key: spec.get(key) for key in ("widthMm", "heightMm", "fontSize")},
        }
        merged["title"] = panel.get("title") or ""
        stats = figure_of(dataset, merged, ax=ax, fig=fig, render_only=True)
        panel_stats.append(stats)
        label = str(panel.get("label") or chr(ord("a") + index))
        panel_labels.append(label)
        label_artist = ax.text(-0.11, 1.07, label, transform=ax.transAxes, ha="left", va="top",
                               fontsize=font_size + 1, fontweight="bold", clip_on=False)
        text_artists.append(label_artist)
        annotation = str(panel.get("annotation") or "").strip()
        if annotation:
            annotation_artist = ax.text(0.98, 0.98, annotation, transform=ax.transAxes, ha="right", va="top",
                                        fontsize=max(5, font_size - 1), clip_on=False)
            text_artists.append(annotation_artist)
        for text in ax.texts:
            if str(text.get_text()).strip():
                qa_texts.append((f"{label}:text", text))
        for role, text in (("title", ax.title), ("xlabel", ax.xaxis.label), ("ylabel", ax.yaxis.label)):
            if str(text.get_text()).strip():
                qa_texts.append((f"{label}:{role}", text))
        for text in list(ax.get_xticklabels()) + list(ax.get_yticklabels()):
            if str(text.get_text()).strip():
                tick_texts.append((f"{label}:tick", text))
        handles, labels = ax.get_legend_handles_labels()
        for handle, legend_label in zip(handles, labels):
            if legend_label not in legend_labels:
                legend_handles.append(handle)
                legend_labels.append(legend_label)
        existing = ax.get_legend()
        if existing is not None:
            if spec.get("sharedLegend") is True:
                existing.remove()
            else:
                for text in existing.get_texts():
                    if str(text.get_text()).strip():
                        qa_texts.append((f"{label}:legend", text))
        axes_positions.append((row, col, ax.get_position()))
        x_col = column_by_name(dataset.frame, panel.get("x"))
        y_col = column_by_name(dataset.frame, panel.get("y"))
        group_col = column_by_name(dataset.frame, panel.get("group")) if panel.get("group") else None
        low_col = column_by_name(dataset.frame, panel.get("low")) if panel.get("low") else None
        high_col = column_by_name(dataset.frame, panel.get("high")) if panel.get("high") else None
        label_col = column_by_name(dataset.frame, panel.get("labelCol")) if panel.get("labelCol") else None
        if x_col is not None:
            columns = list(dict.fromkeys([column for column in [x_col, y_col, group_col, low_col, high_col, label_col] if column is not None]))
            part = dataset.frame[columns].dropna(subset=[y_col] if y_col is not None else [x_col]).copy()
            part.insert(0, "panel", label)
            source_frames.append(part)
    if len(panels) > len(slots):
        warnings.append(f"layout {layout} shows {len(slots)} panels; {len(panels) - len(slots)} ignored")
    if len(set(panel_labels)) != len(panel_labels):
        warnings.append("panel labels are not unique")
    if not panel_stats:
        raise ValueError("no panel could be rendered")
    if font_size < 5:
        warnings.append("font size is below 5 pt")
    if spec.get("sharedLegend") is True and legend_handles:
        fig.tight_layout(rect=[0, 0.08, 1, 1], pad=0.45)
        shared_legend = fig.legend(legend_handles, legend_labels, loc="lower center", bbox_to_anchor=(0.5, 0.01),
                                   ncol=min(4, max(1, len(legend_labels))), frameon=False,
                                   fontsize=max(5, font_size - 1))
        for text in shared_legend.get_texts():
            if str(text.get_text()).strip():
                qa_texts.append(("shared-legend", text))
    else:
        fig.tight_layout(pad=0.45)
    printed_qa = _printed_size_qa(font_size, width_mm, spec.get("preset"))
    height_qa = _height_qa(height_mm, spec.get("preset"))
    if printed_qa["printedSeverity"] == "warn":
        warnings.append(f"printed font is {printed_qa['printedPt']} pt; check the journal minimum")
    elif printed_qa["printedSeverity"] == "error":
        warnings.append(f"printed font is {printed_qa['printedPt']} pt; below the 5 pt floor")
    if height_qa["heightSeverity"] == "warn":
        warnings.append(f"height {height_mm:g} mm exceeds the journal limit of {height_qa['heightLimitMm']:g} mm")
    colorblind_qa = _colorblind_qa()
    if colorblind_qa["riskPairs"]:
        warnings.append("palette preflight found similar colors under deuteranopia")
    if colorblind_qa["grayscaleRiskPairs"]:
        warnings.append("palette preflight found similar grayscale luminances")
    fig.canvas.draw()
    renderer = fig.canvas.get_renderer()
    figure_box = fig.bbox
    clipped = 0
    for artist in text_artists:
        box = artist.get_window_extent(renderer=renderer)
        if box.x0 < -1 or box.y0 < -1 or box.x1 > figure_box.x1 + 1 or box.y1 > figure_box.y1 + 1:
            clipped += 1
    if clipped:
        warnings.append(f"{clipped} panel label/annotation text(s) extend outside the figure")
    text_boxes = []
    for text_label, text in qa_texts:
        try:
            if not text.get_visible():
                continue
            box = text.get_window_extent(renderer=renderer)
        except Exception:
            continue
        if box.width <= 0 or box.height <= 0:
            continue
        text_boxes.append((text_label, box))
    collision_pairs = []
    for left_index, (left_label, left_box) in enumerate(text_boxes):
        for right_label, right_box in text_boxes[left_index + 1:]:
            width = min(left_box.x1, right_box.x1) - max(left_box.x0, right_box.x0)
            height = min(left_box.y1, right_box.y1) - max(left_box.y0, right_box.y0)
            if width > 1 and height > 1 and width * height > 3.0:
                collision_pairs.append(f"{left_label} / {right_label}")
    if collision_pairs:
        warnings.append(f"{len(collision_pairs)} text collision(s) detected")
    tick_boxes = []
    for text_label, text in tick_texts:
        try:
            if text.get_visible():
                box = text.get_window_extent(renderer=renderer)
                if box.width > 0 and box.height > 0:
                    tick_boxes.append((text_label, box))
        except Exception:
            continue
    tick_collisions = 0
    for left_index, (_, left_box) in enumerate(tick_boxes):
        for _, right_box in tick_boxes[left_index + 1:]:
            width = min(left_box.x1, right_box.x1) - max(left_box.x0, right_box.x0)
            height = min(left_box.y1, right_box.y1) - max(left_box.y0, right_box.y0)
            if width > 1 and height > 1 and width * height > 3.0:
                tick_collisions += 1
    if tick_collisions:
        warnings.append(f"{tick_collisions} tick-label collision(s) detected")
    aligned = layout != "hero"
    if layout != "hero":
        for column in {item[1] for item in axes_positions}:
            group = [item[2] for item in axes_positions if item[1] == column]
            if len(group) > 1:
                if max(item.x0 for item in group) - min(item.x0 for item in group) > 0.03:
                    aligned = False
                if max(item.x1 for item in group) - min(item.x1 for item in group) > 0.03:
                    aligned = False
        for row in {item[0] for item in axes_positions}:
            group = [item[2] for item in axes_positions if item[0] == row]
            if len(group) > 1:
                if max(item.y0 for item in group) - min(item.y0 for item in group) > 0.03:
                    aligned = False
                if max(item.y1 for item in group) - min(item.y1 for item in group) > 0.03:
                    aligned = False
    if not aligned:
        warnings.append("panel axes are not aligned")
    qa = {
        "panelCount": len(panel_stats),
        "labels": panel_labels,
        "widthMm": width_mm,
        "heightMm": height_mm,
        "fontPt": font_size,
        "printedPt": printed_qa["printedPt"],
        "printedSeverity": printed_qa["printedSeverity"],
        "printedTargetMm": printed_qa["printedTargetMm"],
        "heightLimitMm": height_qa["heightLimitMm"],
        "heightSeverity": height_qa["heightSeverity"],
        "colorblind": colorblind_qa,
        "layout": layout,
        "aligned": aligned,
        "sharedLegend": spec.get("sharedLegend") is True and bool(legend_handles),
        "sharedAxes": {"x": shared_x_actual, "y": shared_y_actual},
        "axisConflicts": axis_conflicts,
        "clippedText": clipped,
        "textCollisions": len(collision_pairs),
        "tickCollisions": tick_collisions,
        "collisionPairs": collision_pairs[:12],
        "warnings": warnings,
    }
    stats = {
        "n": sum(item.get("n", 0) for item in panel_stats),
        "panels": panel_stats,
        "qa": qa,
    }
    fmt = str(spec.get("format") or "svg").lower()
    if out_path is not None:
        extension = os.path.splitext(out_path)[1].lower().lstrip(".")
        if extension in ("svg", "pdf", "png", "tif", "tiff"):
            fmt = "tiff" if extension == "tif" else extension
    if fmt not in ("svg", "pdf", "png", "tiff"):
        raise ValueError("figure format must be svg, pdf, png or tiff")
    if out_path is not None:
        os.makedirs(os.path.dirname(out_path) or ".", exist_ok=True)
        fig.savefig(out_path, format=fmt, dpi=dpi, bbox_inches=None, facecolor="white")
        source_path = os.path.splitext(out_path)[0] + "-source.csv"
        if source_frames:
            pd.concat(source_frames, ignore_index=True).to_csv(source_path, index=False, encoding="utf-8-sig")
        plt.close(fig)
        if fmt == "pdf":
            file_qa = _pdf_vector_qa(out_path)
            qa.update(file_qa)
            if file_qa.get("pdfImages", 0) > 0:
                warnings.append("PDF contains raster image objects")
            if file_qa.get("pdfFonts", 0) > 0 and file_qa.get("pdfEmbeddedFonts", 0) == 0:
                warnings.append("PDF fonts do not appear to be embedded")
        elif fmt == "svg":
            file_qa = _svg_text_qa(out_path)
            qa.update(file_qa)
            if file_qa.get("checked") is True and file_qa.get("svgTextElements", 0) == 0:
                warnings.append("SVG contains no editable text elements")
        return {
            "format": fmt, "path": out_path, "sourcePath": source_path,
            "bytes": os.path.getsize(out_path), "widthMm": width_mm,
            "heightMm": height_mm, "dpi": dpi, "stats": stats,
        }
    buffer = io.BytesIO()
    fig.savefig(buffer, format=fmt, dpi=dpi, bbox_inches=None, facecolor="white")
    plt.close(fig)
    return {
        "format": fmt, "data": base64.b64encode(buffer.getvalue()).decode("ascii"),
        "widthMm": width_mm, "heightMm": height_mm, "dpi": dpi, "stats": stats,
    }


def figure_script_of(dataset: Dataset, spec: dict, out_path: str) -> dict:
    """Write a self-contained reproduction bundle (runner, renderer, spec, data)."""
    spec = spec if isinstance(spec, dict) else {}
    panels = spec.get("panels")
    if not isinstance(panels, list) or len(panels) == 0:
        panels = [spec]
    panels = [panel if isinstance(panel, dict) else {} for panel in panels]
    frames = []
    for index, panel in enumerate(panels):
        label = str(panel.get("label") or chr(ord("a") + index))
        x_col = column_by_name(dataset.frame, panel.get("x"))
        y_col = column_by_name(dataset.frame, panel.get("y"))
        group_col = column_by_name(dataset.frame, panel.get("group")) if panel.get("group") else None
        low_col = column_by_name(dataset.frame, panel.get("low")) if panel.get("low") else None
        high_col = column_by_name(dataset.frame, panel.get("high")) if panel.get("high") else None
        label_col = column_by_name(dataset.frame, panel.get("labelCol")) if panel.get("labelCol") else None
        if x_col is None:
            continue
        columns = list(dict.fromkeys([column for column in [x_col, y_col, group_col, low_col, high_col, label_col] if column is not None]))
        part = dataset.frame[columns].dropna(subset=[y_col] if y_col is not None else [x_col]).copy()
        part.insert(0, "panel", label)
        frames.append(part)
    if not frames:
        raise ValueError("no panel data to export")
    bundle = os.path.splitext(out_path)[0] + "-bundle"
    os.makedirs(bundle, exist_ok=True)
    data_path = os.path.join(bundle, "source.csv")
    pd.concat(frames, ignore_index=True).to_csv(data_path, index=False, encoding="utf-8-sig")
    spec_path = os.path.join(bundle, "figure-spec.json")
    with open(spec_path, "w", encoding="utf-8") as handle:
        json.dump(spec, handle, ensure_ascii=False, indent=2)
    renderer_path = os.path.join(bundle, "renderer.py")
    source_renderer = os.path.join(os.path.dirname(__file__), "figure_renderer.py")
    if not os.path.isfile(source_renderer):
        raise FileNotFoundError("bundled figure_renderer.py is missing")
    shutil.copyfile(source_renderer, renderer_path)
    runner_path = os.path.join(bundle, "figure.py")
    runner = '''#!/usr/bin/env python3
"""Run the exported Figure Studio bundle."""
from pathlib import Path
from renderer import render

if __name__ == "__main__":
    here = Path(__file__).resolve().parent
    print(render(here / "figure-spec.json", here / "source.csv", here))
'''
    with open(runner_path, "w", encoding="utf-8", newline="\n") as handle:
        handle.write(runner)
    readme_path = os.path.join(bundle, "README.md")
    with open(readme_path, "w", encoding="utf-8", newline="\n") as handle:
        handle.write(
            "# Figure reproduction bundle\n\n"
            "This bundle was exported by dsh-data-console Figure Studio.\n\n"
            "- `figure.py` — runner\n"
            "- `renderer.py` — frozen standalone renderer\n"
            "- `figure-spec.json` — figure definition\n"
            "- `source.csv` — source data (including the `panel` column)\n"
            "- `QA.md` — generated after running the bundle\n\n"
            "Run with:\n\n"
            "```bash\npython figure.py\n```\n\n"
            "Outputs: `figure.svg`, `figure.pdf`, `figure.png`, `QA.md`; for a\n"
            "supported one-panel bar/line/scatter figure it also writes `figure.tex`\n"
            "and `figure-data.csv` (limited PGFPlots, no error bars/significance).\n"
            "Requires pandas, numpy and matplotlib.\n"
        )
    return {
        "path": runner_path,
        "bundlePath": bundle,
        "dataPath": data_path,
        "specPath": spec_path,
        "rendererPath": renderer_path,
        "readmePath": readme_path,
        "qaPath": os.path.join(bundle, "QA.md"),
    }

def chart_of(dataset: Dataset, spec: dict) -> dict:
    """Build a compact chart description; the browser renders it as SVG."""
    frame = dataset.frame
    spec = spec or {}
    kind = str(spec.get("type") or "line").lower()
    if kind == "stackedbar":
        kind = "stackedBar"
    x_name = spec.get("x")
    y_name = spec.get("y")
    group_name = spec.get("group") or None
    agg = str(spec.get("agg") or "sum").lower()
    if agg not in ("sum", "mean", "count", "min", "max"):
        agg = "sum"
    bins = max(3, min(int(spec.get("bins") or 20), 100))
    if kind == "scatter":
        return _scatter_chart(frame, x_name, y_name, group_name)
    if kind == "combo":
        return _combo_chart(frame, x_name, y_name, spec.get("y2"), agg)
    if kind == "treemap":
        return _treemap_chart(frame, x_name, y_name, group_name, agg)
    if kind == "sunburst":
        return _treemap_chart(frame, x_name, y_name, group_name, agg, kind="sunburst")
    if kind == "funnel":
        return _funnel_chart(frame, x_name, y_name, agg)
    if kind == "stock":
        return _stock_chart(frame, x_name, spec.get("open"), spec.get("high"), spec.get("low"), spec.get("close"))
    if kind == "bubble":
        return _bubble_chart(frame, x_name, y_name, spec.get("size"), group_name)
    if kind == "histogram":
        return _histogram_chart(frame, x_name, y_name, bins)
    if kind == "box":
        return _box_chart(frame, y_name, group_name)
    if kind == "heatmap":
        return _heatmap_chart(frame, x_name, y_name, group_name, agg)
    if kind in ("pie", "doughnut"):
        return _pie_chart(frame, kind, x_name, y_name, agg)
    if kind == "waterfall":
        return _waterfall_chart(frame, x_name, y_name, agg)
    if kind == "pareto":
        return _pareto_chart(frame, x_name, y_name, agg)
    if kind == "radar":
        result = _grouped_chart(frame, kind, x_name, y_name, group_name, agg)
        if result["xType"] != "category":
            raise ValueError("radar charts need a categorical x column")
        if not result["series"] or len(result["series"][0]["points"]) < 2:
            raise ValueError("radar charts need at least two categories")
        return result
    if kind not in ("line", "bar", "area", "stackedBar"):
        raise ValueError(f"unknown chart type: {kind}")
    return _grouped_chart(frame, kind, x_name, y_name, group_name, agg)


def unique_columns(frame: pd.DataFrame) -> list[str]:
    """Column labels made unique and stringified for CSV/Excel writers."""
    names = []
    seen: dict[str, int] = {}
    for name in frame.columns:
        base = str(name) if str(name).strip() else "column"
        if base in seen:
            seen[base] += 1
            names.append(f"{base}_{seen[base]}")
        else:
            seen[base] = 0
            names.append(base)
    return names


def export_of(dataset: Dataset, fmt: str, sql, path: str, dataset_ids=None) -> dict:
    """Write the dataset or one query result to CSV/XLSX."""
    fmt = str(fmt or "csv").lower()
    if sql:
        connection = connection_for(dataset_ids or [dataset.id])
        try:
            frame = pd.read_sql_query(sql, connection)
        except Exception as error:
            raise ValueError(f"SQL error: {error}") from error
    else:
        frame = dataset.frame
    frame = frame.copy()
    frame.columns = unique_columns(frame)
    directory = os.path.dirname(path)
    if directory:
        os.makedirs(directory, exist_ok=True)
    if fmt == "csv":
        frame.to_csv(path, index=False, encoding="utf-8-sig")
    elif fmt == "xlsx":
        frame.to_excel(path, index=False, engine="openpyxl")
    else:
        raise ValueError(f"unsupported export format: {fmt}")
    return {"path": path, "rows": int(len(frame)), "bytes": os.path.getsize(path), "format": fmt}


def query_of(dataset: Dataset, sql: str, limit: int) -> dict:
    """Run one query against a single dataset's mirror."""
    return run_query(ensure_sqlite(dataset), sql, limit)


def materialize_of(dataset: Dataset, request: dict) -> dict:
    """Build a temporary dataset from the current table filter or a SQL query."""
    sql = request.get("sql")
    where = request.get("where")
    if isinstance(sql, str) and sql.strip():
        ids = request.get("datasets")
        ids = [item for item in ids if isinstance(item, str)] if isinstance(ids, list) else [dataset.id]
        try:
            frame = pd.read_sql_query(sql, connection_for(ids))
        except (sqlite3.Error, pd.errors.DatabaseError) as error:
            raise ValueError(f"query error: {error}") from error
    elif isinstance(where, str) and where.strip():
        try:
            frame = pd.read_sql_query(f"SELECT * FROM data WHERE ({where})", connection_for([dataset.id]))
        except (sqlite3.Error, pd.errors.DatabaseError) as error:
            raise ValueError(f"filter error: {error}") from error
    else:
        frame = dataset.frame.copy()
    truncated = len(frame) > 200_000
    if truncated:
        frame = frame.iloc[:200_000].copy()
    global COUNTER
    COUNTER += 1
    temp_id = f"tmp{COUNTER}"
    temp = Dataset(temp_id, dataset.path, frame, dataset.sheet, truncated)
    DATASETS[temp_id] = temp
    return {
        "dataset": {
            "id": temp_id,
            "path": dataset.path,
            "name": os.path.basename(dataset.path),
            "rows": int(len(frame)),
            "cols": int(len(frame.columns)),
            "truncated": truncated,
        },
        "profile": profile_of(frame),
    }


def handle(request: dict) -> dict:
    op = request.get("op")
    if op == "ping":
        matplotlib_version = None
        if importlib.util.find_spec("matplotlib") is not None:
            try:
                from importlib.metadata import version
                matplotlib_version = version("matplotlib")
            except Exception:
                matplotlib_version = "unknown"
        return {
            "python": sys.version.split()[0],
            "pandas": pd.__version__,
            "matplotlib": {"available": matplotlib_version is not None, "version": matplotlib_version},
        }
    if op == "open":
        path = request.get("path")
        if not isinstance(path, str) or not path:
            raise ValueError("path is required")
        if not os.path.isfile(path):
            raise FileNotFoundError(path)
        max_rows = int(request.get("maxRows") or 0)
        frame, sheet, sheets, truncated = read_frame(path, request.get("sheet"), max_rows)
        global COUNTER
        COUNTER += 1
        ds_id = f"ds{COUNTER}"
        dataset = Dataset(ds_id, path, frame, sheet, truncated)
        DATASETS[ds_id] = dataset
        return {
            "dataset": {
                "id": ds_id,
                "path": path,
                "name": os.path.basename(path),
                "rows": int(len(frame)),
                "cols": int(len(frame.columns)),
                "sizeBytes": os.path.getsize(path),
                "sheet": sheet,
                "sheets": sheets,
                "truncated": truncated,
                "memoryBytes": memory_bytes(frame),
            },
            "profile": profile_of(frame),
        }
    if op == "reopen":
        # Re-register a dataset under its existing id after this process replaced
        # an earlier sidecar (idle shutdown or crash).
        ds_id = request.get("dataset")
        if not isinstance(ds_id, str) or not ds_id:
            raise ValueError("dataset is required")
        path = request.get("path")
        if not isinstance(path, str) or not path:
            raise ValueError("path is required")
        if not os.path.isfile(path):
            raise FileNotFoundError(path)
        drop_shared(ds_id)
        old = DATASETS.pop(ds_id, None)
        if old is not None and old.conn is not None:
            try:
                old.conn.close()
            except Exception:
                pass
        max_rows = int(request.get("maxRows") or 0)
        frame, sheet, sheets, truncated = read_frame(path, request.get("sheet"), max_rows)
        dataset = Dataset(ds_id, path, frame, sheet, truncated)
        DATASETS[ds_id] = dataset
        return {
            "dataset": {
                "id": ds_id,
                "path": path,
                "name": os.path.basename(path),
                "rows": int(len(frame)),
                "cols": int(len(frame.columns)),
                "sizeBytes": os.path.getsize(path),
                "sheet": sheet,
                "sheets": sheets,
                "truncated": truncated,
                "memoryBytes": memory_bytes(frame),
            },
            "profile": profile_of(frame),
        }
    if op == "profile":
        dataset = DATASETS.get(request.get("dataset"))
        if dataset is None:
            raise KeyError("unknown dataset")
        wanted = request.get("columns")
        result = profile_of(dataset.frame)
        if isinstance(wanted, list) and wanted:
            keep = {str(name) for name in wanted}
            result["columns"] = [column for column in result["columns"] if column["name"] in keep]
        return result
    if op == "preview":
        dataset = DATASETS.get(request.get("dataset"))
        if dataset is None:
            raise KeyError("unknown dataset")
        limit = request.get("limit", 50)
        limit = max(1, min(int(limit), MAX_ROWS))
        offset = max(0, int(request.get("offset", 0)))
        return preview_of(dataset, offset, limit, request.get("sort"), bool(request.get("desc")), request.get("where"))
    if op == "query":
        ids = request.get("datasets")
        if not isinstance(ids, list) or not ids:
            ds_id = request.get("dataset")
            ids = [ds_id] if ds_id else []
        ids = [ds_id for ds_id in ids if isinstance(ds_id, str)]
        if not ids:
            raise KeyError("unknown dataset")
        sql = request.get("sql")
        if not isinstance(sql, str) or not sql.strip():
            raise ValueError("sql is required")
        limit = max(1, min(int(request.get("limit", 50)), MAX_ROWS))
        return run_query(connection_for(ids), sql, limit)
    if op == "materialize":
        dataset = DATASETS.get(request.get("dataset"))
        if dataset is None:
            raise KeyError("unknown dataset")
        return materialize_of(dataset, request)
    if op == "chart":
        dataset = DATASETS.get(request.get("dataset"))
        if dataset is None:
            raise KeyError("unknown dataset")
        return chart_of(dataset, request.get("spec") or {})
    if op == "figure":
        dataset = DATASETS.get(request.get("dataset"))
        if dataset is None:
            raise KeyError("unknown dataset")
        spec = request.get("spec") or {}
        if not isinstance(spec, dict):
            raise ValueError("figure spec must be an object")
        spec = {**spec, "format": request.get("format") or spec.get("format") or "svg"}
        if str(spec.get("format") or "").lower() == "pgf":
            return figure_pgf_of(dataset, spec, request.get("path"))
        if isinstance(spec.get("panels"), list) and len(spec["panels"]) > 0:
            return figure_document_of(dataset, spec, request.get("path"))
        return figure_of(dataset, spec, request.get("path"))
    if op == "figure_script":
        dataset = DATASETS.get(request.get("dataset"))
        if dataset is None:
            raise KeyError("unknown dataset")
        path = request.get("path")
        if not isinstance(path, str) or not path:
            raise ValueError("path is required")
        spec = request.get("spec") or {}
        if not isinstance(spec, dict):
            raise ValueError("figure spec must be an object")
        return figure_script_of(dataset, spec, path)
    if op == "export":
        dataset = DATASETS.get(request.get("dataset"))
        if dataset is None:
            raise KeyError("unknown dataset")
        path = request.get("path")
        if not isinstance(path, str) or not path:
            raise ValueError("path is required")
        ids = request.get("datasets")
        ids = [ds_id for ds_id in ids if isinstance(ds_id, str)] if isinstance(ids, list) else None
        return export_of(dataset, request.get("format") or "csv", request.get("sql"), path, ids)
    if op == "range":
        path = request.get("path")
        sheet = request.get("sheet")
        a1 = request.get("a1")
        if not isinstance(path, str) or not path:
            raise ValueError("path is required")
        if not isinstance(a1, str) or not a1:
            raise ValueError("a1 is required")
        match = re.fullmatch(r"\$?([A-Za-z]+)\$?([0-9]+):\$?([A-Za-z]+)\$?([0-9]+)", a1.strip())
        if match is None:
            raise ValueError("a1 must look like A2:D5")
        try:
            from openpyxl import load_workbook
        except ImportError as error:
            raise ValueError("openpyxl is required to refresh a range") from error
        workbook = load_workbook(path, read_only=True, data_only=True)
        try:
            if isinstance(sheet, str) and sheet and sheet not in workbook.sheetnames:
                raise ValueError(f"sheet not found: {sheet}")
            worksheet = workbook[sheet] if isinstance(sheet, str) and sheet in workbook.sheetnames else workbook.worksheets[0]
            first_col = column_index(match.group(1))
            first_row = int(match.group(2))
            last_col = column_index(match.group(3))
            last_row = int(match.group(4))
            if first_row < 1 or last_row < first_row or first_col < 1 or last_col < first_col:
                raise ValueError("a1 range is invalid")
            rows = []
            for row in worksheet.iter_rows(min_row=first_row, max_row=last_row, min_col=first_col, max_col=last_col, values_only=True):
                rows.append([_json_cell(value) for value in row])
        finally:
            workbook.close()
        if len(rows) > 200_000:
            raise ValueError("range exceeds 200,000 rows")
        if request.get("header") is True and rows:
            rows = rows[1:]
        return {"rows": rows, "truncated": False}
    if op == "table":
        dataset = DATASETS.get(request.get("dataset"))
        if dataset is None:
            raise KeyError("unknown dataset")
        limit = max(1, min(int(request.get("limit", 200_000)), 200_000))
        frame = dataset.frame.head(limit)
        rows = [[to_py(value) for value in row] for row in frame.itertuples(index=False, name=None)]
        return {
            "columns": [str(column) for column in frame.columns],
            "rows": rows,
            "total": int(len(dataset.frame)),
            "truncated": len(dataset.frame) > limit,
        }
    if op == "join":
        left = DATASETS.get(request.get("left"))
        right = DATASETS.get(request.get("right"))
        if left is None or right is None:
            raise KeyError("unknown dataset")
        left_key = request.get("leftKey")
        right_key = request.get("rightKey")
        how = request.get("how") or "inner"
        if not isinstance(left_key, str) or not left_key or not isinstance(right_key, str) or not right_key:
            raise ValueError("leftKey and rightKey are required")
        if how not in ("inner", "left", "outer"):
            raise ValueError("how must be inner, left or outer")
        path = request.get("path")
        if not isinstance(path, str) or not path:
            raise ValueError("path is required")
        try:
            merged = left.frame.merge(
                right.frame,
                left_on=left_key,
                right_on=right_key,
                how=how,
                suffixes=("_left", "_right"),
            )
        except (KeyError, ValueError) as error:
            raise ValueError(f"join error: {error}") from error
        keep = request.get("columns")
        if isinstance(keep, list) and keep:
            keep = [str(column) for column in keep]
            missing = [column for column in keep if column not in merged.columns]
            if missing:
                raise ValueError(f"join result has no columns: {', '.join(missing)}")
            merged = merged[keep]
        if len(merged) > 200_000:
            raise ValueError("join result exceeds 200,000 rows")
        merged.to_csv(path, index=False)
        return {
            "columns": [str(column) for column in merged.columns],
            "rows": int(len(merged)),
            "truncated": False,
            "leftKey": left_key,
            "rightKey": right_key,
            "how": how,
        }
    if op == "close":
        ds_id = request.get("dataset")
        dataset = DATASETS.pop(ds_id, None)
        if ds_id:
            drop_shared(ds_id)
        if dataset is not None and dataset.conn is not None:
            try:
                dataset.conn.close()
            except Exception:
                pass
        return {"closed": ds_id}
    raise ValueError(f"unknown op: {op!r}")


def emit(payload: dict) -> None:
    sys.stdout.write(json.dumps(payload, ensure_ascii=False) + "\n")
    sys.stdout.flush()


def main() -> None:
    try:
        sys.stdin.reconfigure(encoding="utf-8")
        sys.stdout.reconfigure(encoding="utf-8", newline="\n")
    except Exception:
        pass
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        request = None
        try:
            request = json.loads(line)
            data = handle(request)
            emit({"id": request.get("id"), "ok": True, "data": data})
        except Exception as error:
            emit({
                "id": (request or {}).get("id"),
                "ok": False,
                "error": {
                    "code": type(error).__name__,
                    "message": str(error),
                    "trace": traceback.format_exc()[-1500:],
                },
            })


if __name__ == "__main__":
    main()
