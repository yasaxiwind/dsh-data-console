#!/usr/bin/env python3
"""Standalone renderer used by exported Figure Studio reproduction bundles.

The module is copied into a bundle next to ``figure-spec.json`` and
``source.csv``. It intentionally depends only on pandas, numpy and matplotlib,
so the bundle can be run outside Data Console.
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import numpy as np
import pandas as pd
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

PALETTE = ["#0F4D92", "#8BCF8B", "#B64342", "#42949E", "#9A4D8E", "#CFCECE"]


def style(font_size):
    matplotlib.rcParams.update({
        "font.family": "sans-serif",
        "font.sans-serif": ["Arial", "Helvetica", "DejaVu Sans"],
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
    "nature-single": 89.0, "nature-double": 183.0, "nature-120": 120.0,
    "science-single": 57.0, "cell-single": 85.0, "cell-double": 174.0,
    "ieee-single": 88.9, "ieee-double": 180.0,
}
PRESET_MAX_HEIGHT_MM = {"nature-single": 170.0, "nature-double": 170.0, "nature-120": 170.0}


def height_qa(height_mm, preset):
    limit = PRESET_MAX_HEIGHT_MM.get(str(preset or ""))
    return {"heightLimitMm": limit, "heightSeverity": "warn" if limit is not None and height_mm > limit else "ok"}


def printed_size(font_size, width_mm, preset):
    target = PRESET_WIDTH_MM.get(str(preset or ""))
    printed = float(font_size) * target / float(width_mm) if target and width_mm > 0 else float(font_size)
    severity = "error" if printed < 5 else "warn" if printed < 6 else "ok"
    return {"printedPt": round(printed, 2), "printedSeverity": severity, "printedTargetMm": target}


def colorblind_qa():
    palette = ["#0F4D92", "#8BCF8B", "#B64342", "#42949E", "#9A4D8E", "#CFCECE"]
    def rgb(value):
        value = value.lstrip("#")
        return tuple(int(value[index:index + 2], 16) / 255 for index in (0, 2, 4))
    def deuter(value):
        r, g, b = rgb(value)
        return (0.625 * r + 0.375 * g, 0.7 * r + 0.3 * g, 0.3 * g + 0.7 * b)
    colors = [deuter(value) for value in palette]
    risks = []
    for left in range(len(palette)):
        for right in range(left + 1, len(palette)):
            distance = sum((colors[left][index] - colors[right][index]) ** 2 for index in range(3)) ** 0.5
            if distance < 0.16:
                risks.append({"from": palette[left], "to": palette[right], "distance": round(distance, 3)})
    grayscale = []
    for value in palette:
        r, g, b = rgb(value)
        grayscale.append((0.2126 * r + 0.7152 * g + 0.0722 * b, value))
    gray_risks = []
    for left in range(len(palette)):
        for right in range(left + 1, len(palette)):
            distance = abs(grayscale[left][0] - grayscale[right][0])
            if distance < 0.12:
                gray_risks.append({"from": grayscale[left][1], "to": grayscale[right][1], "distance": round(distance, 3)})
    return {"checked": True, "cvd": "deuteranopia", "riskPairs": risks,
            "grayscaleRiskPairs": gray_risks, "status": "warn" if risks or gray_risks else "ok"}


def pdf_qa(path):
    data = Path(path).read_bytes()
    images = data.count(b"/Subtype /Image")
    fonts = data.count(b"/BaseFont")
    embedded = data.count(b"/FontFile") + data.count(b"/FontFile2") + data.count(b"/FontFile3")
    return {"pdfImages": images, "pdfFonts": fonts, "pdfEmbeddedFonts": embedded,
            "pdfVectorText": images == 0 and (fonts == 0 or embedded > 0)}


def svg_qa(path):
    text = Path(path).read_text(encoding="utf-8", errors="ignore")
    return {"svgTextElements": text.count("<text"), "svgEditableText": "<text" in text}


def panel_data(frame, panel, index):
    label = str(panel.get("label") or chr(ord("a") + index))
    if "panel" in frame.columns:
        part = frame[frame["panel"] == label]
        if len(part):
            return part, label
    return frame, label


def draw_bar(ax, data, panel):
    x, y = panel["x"], panel["y"]
    group = panel.get("group") or None
    agg = panel.get("agg", "mean")
    if group:
        table = data.groupby([x, group], dropna=True)[y].agg(agg).unstack(group)
        table.plot(kind="bar", ax=ax, edgecolor="black", linewidth=0.3)
    else:
        table = data.groupby(x, dropna=True)[y].agg(agg)
        table.plot(kind="bar", ax=ax, color=PALETTE[0], edgecolor="black", linewidth=0.3)
    ax.set_xlabel(panel.get("xLabel") or x)
    ax.set_ylabel(panel.get("yLabel") or y)


def draw_line(ax, data, panel):
    x, y = panel["x"], panel["y"]
    group = panel.get("group") or None
    agg = panel.get("agg", "mean")
    if group:
        table = data.groupby([x, group], dropna=True)[y].agg(agg).unstack(group)
        table.plot(ax=ax, marker="o", markersize=2.5, linewidth=1)
    else:
        table = data.groupby(x, dropna=True)[y].agg(agg)
        table.plot(ax=ax, marker="o", markersize=2.5, linewidth=1, color=PALETTE[0])
    ax.set_xlabel(panel.get("xLabel") or x)
    ax.set_ylabel(panel.get("yLabel") or y)


def draw_scatter(ax, data, panel):
    x, y = panel["x"], panel["y"]
    group = panel.get("group") or None
    if group:
        for name, part in data.groupby(group):
            ax.scatter(part[x], part[y], s=9, label=str(name), alpha=0.8)
        ax.legend(frameon=False)
    else:
        ax.scatter(data[x], data[y], s=9, color=PALETTE[0], alpha=0.8)
    ax.set_xlabel(panel.get("xLabel") or x)
    ax.set_ylabel(panel.get("yLabel") or y)


def draw_box(ax, data, panel):
    x, y = panel["x"], panel["y"]
    grouped = list(data.groupby(x, dropna=True))
    values = [part[y].dropna().to_numpy() for _, part in grouped]
    labels = [str(name) for name, _ in grouped]
    ax.boxplot(values, showfliers=False)
    ax.set_xticks(range(1, len(labels) + 1))
    ax.set_xticklabels(labels)
    ax.set_xlabel(panel.get("xLabel") or x)
    ax.set_ylabel(panel.get("yLabel") or y)


def draw_heatmap(ax, data, panel):
    x, y, group = panel["x"], panel["y"], panel.get("group")
    if not group:
        raise ValueError("heatmap needs a group column")
    table = data.pivot_table(index=group, columns=x, values=y, aggfunc=panel.get("agg", "mean"))
    image = ax.imshow(table.to_numpy(), aspect="auto", cmap="viridis")
    ax.set_xticks(range(len(table.columns)))
    ax.set_xticklabels([str(value) for value in table.columns], rotation=30, ha="right")
    ax.set_yticks(range(len(table.index)))
    ax.set_yticklabels([str(value) for value in table.index])
    plt.colorbar(image, ax=ax, fraction=0.046, pad=0.04)


def draw_volcano(ax, data, panel):
    x, y = panel["x"], panel["y"]
    p = pd.to_numeric(data[y], errors="coerce")
    fc = pd.to_numeric(data[x], errors="coerce")
    valid = (p > 0) & p.notna() & fc.notna()
    p, fc = p[valid], fc[valid]
    neg = -np.log10(p)
    fc_cut = abs(float(panel.get("thresholdFc", 1)))
    p_cut = abs(float(panel.get("thresholdP", 0.05)))
    sig = (neg >= -math.log10(p_cut)) & (np.abs(fc) >= fc_cut)
    ax.scatter(fc[~sig], neg[~sig], s=8, color="#9CA3AF", label="ns")
    ax.scatter(fc[sig & (fc > 0)], neg[sig & (fc > 0)], s=10, color="#B64342", label="up")
    ax.scatter(fc[sig & (fc < 0)], neg[sig & (fc < 0)], s=10, color="#0F4D92", label="down")
    ax.axvline(-fc_cut, color="#6B7280", linestyle="--", linewidth=0.6)
    ax.axvline(fc_cut, color="#6B7280", linestyle="--", linewidth=0.6)
    ax.axhline(-math.log10(p_cut), color="#6B7280", linestyle="--", linewidth=0.6)
    ax.set_xlabel(panel.get("xLabel") or "log2 fold change")
    ax.set_ylabel(panel.get("yLabel") or "-log10(p)")
    ax.legend(frameon=False)


def draw_roc(ax, data, panel):
    score = pd.to_numeric(data[panel["x"]], errors="coerce")
    outcome = pd.to_numeric(data[panel["y"]], errors="coerce")
    valid = score.notna() & outcome.notna()
    score, outcome = score[valid], outcome[valid]
    positive = max(outcome.unique())
    binary = (outcome == positive).astype(int).to_numpy()
    order = np.argsort(-score.to_numpy())
    binary = binary[order]
    tpr = np.concatenate([[0], np.cumsum(binary) / binary.sum()])
    fpr = np.concatenate([[0], np.cumsum(1 - binary) / (1 - binary).sum()])
    auc = float(np.trapezoid(tpr, fpr) if hasattr(np, "trapezoid") else np.trapz(tpr, fpr))
    ax.step(fpr, tpr, where="post", color=PALETTE[0], label=f"AUC {auc:.2f}")
    ax.plot([0, 1], [0, 1], "--", color="#9CA3AF", linewidth=0.7)
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1.02)
    ax.set_xlabel(panel.get("xLabel") or "False positive rate")
    ax.set_ylabel(panel.get("yLabel") or "True positive rate")
    ax.legend(frameon=False, loc="lower right")


def draw_forest(ax, data, panel):
    effect = pd.to_numeric(data[panel["x"]], errors="coerce")
    low = pd.to_numeric(data[panel["low"]], errors="coerce")
    high = pd.to_numeric(data[panel["high"]], errors="coerce")
    labels = data[panel["y"]].astype(str).to_list() if panel.get("y") else [str(index + 1) for index in range(len(data))]
    positions = np.arange(len(data))
    ax.errorbar(effect, positions, xerr=[np.maximum(effect - low, 0), np.maximum(high - effect, 0)],
                fmt="o", color=PALETTE[0], ecolor=PALETTE[0], elinewidth=0.8, capsize=2, markersize=3.5)
    ax.axvline(float(panel.get("nullValue", 0)), color="#6B7280", linestyle="--", linewidth=0.7)
    ax.set_yticks(positions)
    ax.set_yticklabels(labels)
    ax.invert_yaxis()
    ax.set_xlabel(panel.get("xLabel") or "Effect (95% CI)")
    ax.set_ylabel(panel.get("yLabel") or "")


def draw_survival(ax, data, panel):
    group = panel.get("group") or None
    parts = [(None, data)] if not group else list(data.groupby(group))
    for index, (name, part) in enumerate(parts):
        time = pd.to_numeric(part[panel["x"]], errors="coerce")
        event = (pd.to_numeric(part[panel["y"]], errors="coerce") > 0).astype(int)
        valid = time.notna() & event.notna()
        time, event = time[valid].to_numpy(), event[valid].to_numpy()
        order = np.argsort(time)
        time, event = time[order], event[order]
        times = [0.0]
        survival = [1.0]
        current = 1.0
        for event_time in np.unique(time[event == 1]):
            at_risk = int((time >= event_time).sum())
            deaths = int(((time == event_time) & (event == 1)).sum())
            if at_risk:
                current *= 1 - deaths / at_risk
                times.append(float(event_time))
                survival.append(float(current))
        ax.step(times, survival, where="post", color=PALETTE[index % len(PALETTE)],
                label=str(name) if name is not None else "All")
    ax.set_ylim(0, 1.02)
    ax.set_xlabel(panel.get("xLabel") or "Time")
    ax.set_ylabel(panel.get("yLabel") or "Survival probability")
    if group:
        ax.legend(frameon=False)


def draw_manual_significance(ax, data, panel):
    if panel.get("sigMode") == "auto":
        return
    source = str(panel.get("sigFrom") or "")
    target = str(panel.get("sigTo") or "")
    text = str(panel.get("sigText") or "")
    if not source or not target or source == target:
        return
    categories = [str(value) for value in pd.unique(data[panel["x"]].dropna())]
    if source not in categories or target not in categories:
        return
    left, right = sorted((categories.index(source), categories.index(target)))
    ax.plot([left, left, right, right], [0.922, 0.94, 0.94, 0.922],
            transform=ax.get_xaxis_transform(), color="#374151", linewidth=0.7, clip_on=False)
    ax.text((left + right) / 2, 0.946, text or "significance",
            transform=ax.get_xaxis_transform(), ha="center", va="bottom", clip_on=False)


def adjust_pvalues(pairs, method):
    if not pairs or method in (None, "", "none"):
        return pairs
    if method == "bonferroni":
        return [(left, right, min(1.0, p * len(pairs))) for left, right, p in pairs]
    order = sorted(range(len(pairs)), key=lambda index: pairs[index][2])
    adjusted = [0.0] * len(pairs)
    if method == "holm":
        running = 0.0
        for rank, index in enumerate(order):
            running = max(running, min(1.0, (len(pairs) - rank) * pairs[index][2]))
            adjusted[index] = running
    elif method == "bh":
        running = 1.0
        for rank in range(len(order) - 1, -1, -1):
            index = order[rank]
            running = min(running, min(1.0, pairs[index][2] * len(pairs) / (rank + 1)))
            adjusted[index] = running
    else:
        return pairs
    return [(left, right, adjusted[index]) for index, (left, right, _) in enumerate(pairs)]


def auto_significance(data, panel):
    """Deterministic permutation test with control/all/selected strategies."""
    x, y = panel["x"], panel["y"]
    all_categories = [
        category for category in pd.unique(data[x].dropna())
        if len(data.loc[data[x] == category, y].dropna()) >= 3
    ]
    if len(all_categories) < 2:
        return {"tests": 0, "significant": 0, "pairs": [], "limited": False, "strategy": "control", "adjust": "none"}
    strategy = panel.get("sigStrategy") or "control"
    if strategy not in ("control", "all", "selected"):
        strategy = "control"
    if strategy == "all":
        categories = all_categories[:12]
    elif strategy == "selected":
        selected = [str(panel.get("sigFrom") or ""), str(panel.get("sigTo") or "")]
        categories = [value for value in all_categories if str(value) in selected]
    else:
        categories = all_categories[:20]
    limited = len(categories) < len(all_categories)
    if len(categories) < 2:
        return {"tests": 0, "significant": 0, "pairs": [], "limited": limited, "strategy": strategy, "adjust": "none"}
    values = {
        category: pd.to_numeric(data.loc[data[x] == category, y], errors="coerce").dropna().to_numpy(dtype=float)
        for category in categories
    }
    if strategy == "all":
        indexes = [(left, right) for left in range(len(categories)) for right in range(left + 1, len(categories))]
    elif strategy == "selected":
        indexes = [(0, 1)]
    else:
        control = str(panel.get("sigControl") or categories[0])
        control_index = categories.index(control) if control in categories else 0
        indexes = [(control_index, index) for index in range(len(categories)) if index != control_index]
    rng = np.random.default_rng(20261212)
    iterations = max(200, min(int(panel.get("sigPermutations") or 800), 3000))
    alpha = float(panel.get("sigAlpha") or 0.05)
    adjust = panel.get("sigAdjust")
    if isinstance(adjust, bool):
        adjust = "bonferroni" if adjust else "none"
    adjust = str(adjust or "none")
    raw = []
    for left_index, right_index in indexes:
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
        raw.append((categories[left_index], categories[right_index], (hits + 1) / (iterations + 1)))
    pairs = adjust_pvalues(raw, adjust)
    significant = [(left, right, p) for left, right, p in pairs if p < alpha]
    return {
        "tests": len(pairs),
        "significant": len(significant),
        "limited": limited,
        "strategy": strategy,
        "adjust": adjust,
        "pairs": [
            {"from": str(left), "to": str(right), "p": round(float(p), 6)}
            for left, right, p in significant[:12]
        ],
    }


def draw_auto_significance(ax, result, categories, font_size):
    for index, pair in enumerate(result.get("pairs", [])[:6]):
        left = categories.index(pair["from"])
        right = categories.index(pair["to"])
        y = 0.94 - (index % 4) * 0.055
        ax.plot([left, left, right, right], [y - 0.018, y, y, y - 0.018],
                transform=ax.get_xaxis_transform(), color="#374151", linewidth=0.7, clip_on=False)
        p_value = pair["p"]
        label = "***" if p_value < 0.001 else "**" if p_value < 0.01 else "*"
        ax.text((left + right) / 2, y + 0.006, label,
                transform=ax.get_xaxis_transform(), ha="center", va="bottom",
                fontsize=max(5, font_size - 1), clip_on=False)


def draw_panel(ax, data, panel, font_size):
    kind = panel.get("kind", "bar")
    draw = {
        "bar": draw_bar, "line": draw_line, "scatter": draw_scatter,
        "box": draw_box, "heatmap": draw_heatmap, "volcano": draw_volcano,
        "roc": draw_roc, "forest": draw_forest, "survival": draw_survival,
    }.get(kind, draw_bar)
    draw(ax, data, panel)
    auto = None
    if kind in ("bar", "line", "box") and panel.get("sigMode") == "auto":
        auto = auto_significance(data, panel)
        categories = [str(value) for value in pd.unique(data[panel["x"]].dropna())][:8]
        draw_auto_significance(ax, auto, categories, font_size)
    elif kind in ("bar", "line", "box"):
        draw_manual_significance(ax, data, panel)
    return auto


def latex_escape(value):
    text = str(value)
    replacements = {
        "\\": r"\textbackslash{}", "&": r"\&", "%": r"\%", "$": r"\$", "#": r"\#",
        "_": r"\_", "{": r"\{", "}": r"\}", "~": r"\textasciitilde{}", "^": r"\textasciicircum{}",
    }
    return "".join(replacements.get(char, char) for char in text)


def write_pgf(spec, data, out_dir):
    """Write the same limited one-panel PGF source as the interactive exporter."""
    panels = spec.get("panels") or [spec]
    if len(panels) != 1:
        return None
    panel = panels[0]
    kind = panel.get("kind", "bar")
    if kind not in ("bar", "line", "scatter"):
        return None
    x, y = panel.get("x"), panel.get("y")
    if not x or not y or x not in data.columns or y not in data.columns:
        return None
    if kind == "scatter":
        if panel.get("group"):
            return None
        part = data[[x, y]].dropna()
        if not len(part):
            return None
        table = pd.DataFrame({"x": part[x].astype(float), "y": part[y].astype(float)})
        series = ["y"]
    else:
        group = panel.get("group")
        part = data[[x, y] + ([group] if group else [])].dropna(subset=[x, y])
        if not len(part):
            return None
        agg = panel.get("agg", "mean")
        if group:
            table = part.groupby([x, group], dropna=True)[y].agg(agg).unstack(group)
        else:
            table = part.groupby(x, dropna=True)[y].agg(agg).to_frame("series1")
        table = table.reset_index().rename(columns={x: "category"})
        series = [str(column) for column in table.columns if column != "category"]
    data_path = out_dir / "figure-data.csv"
    table.to_csv(data_path, index=False, encoding="utf-8")
    width = round(float(spec.get("widthMm") or 89) / 25.4, 3)
    height = round(float(spec.get("heightMm") or 65) / 25.4, 3)
    options = [
        f"width={width}in", f"height={height}in",
        f"xlabel={{{latex_escape(panel.get('xLabel') or x)}}}",
        f"ylabel={{{latex_escape(panel.get('yLabel') or y)}}}",
        r"tick label style={font=\footnotesize}",
        r"label style={font=\footnotesize}",
        r"legend style={font=\footnotesize,draw=none}",
    ]
    if kind in ("bar", "line"):
        options.extend([
            "symbolic x coords={" + ",".join(latex_escape(value) for value in table["category"].astype(str)) + "}",
            "xtick=data",
        ])
    if kind == "bar":
        options.extend(["ybar", "bar width=6pt", "enlarge x limits=0.08", "ymin=0"])
    lines = [
        "% Generated by dsh-data-console Figure Studio reproduction bundle.",
        "% Limited PGFPlots: one bar/line/scatter panel, no error bars or significance.",
        r"\documentclass[tikz,border=2pt]{standalone}",
        r"\usepackage[utf8]{inputenc}",
        r"\usepackage{pgfplots}",
        r"\pgfplotsset{compat=1.18}",
        r"\begin{document}",
        r"\begin{tikzpicture}",
        r"\begin{axis}[",
        *[f"  {option}," for option in options],
        "]",
    ]
    if kind == "scatter":
        lines.append(r"\addplot table[x=x,y=y,col sep=comma] {figure-data.csv};")
    else:
        for index, label in enumerate(series):
            lines.append(f"\\addplot table[x=category,y=series{index + 1},col sep=comma] {{figure-data.csv}};")
            if len(series) > 1:
                lines.append(f"\\addlegendentry{{{latex_escape(label)}}}")
    lines.extend([r"\end{axis}", r"\end{tikzpicture}", r"\end{document}", ""])
    (out_dir / "figure.tex").write_text("\n".join(lines), encoding="utf-8", newline="\n")
    return "figure.tex"


def render(spec_path, data_path, out_dir):
    spec = json.loads(Path(spec_path).read_text(encoding="utf-8"))
    data = pd.read_csv(data_path)
    out_dir = Path(out_dir)
    layout = spec.get("layout", "1x1")
    panels = spec.get("panels") or [spec]
    if layout == "hero":
        rows, cols, slots = 2, 2, [(0, slice(None)), (1, 0), (1, 1)]
    else:
        rows, cols = {"1x1": (1, 1), "1x2": (1, 2), "2x1": (2, 1), "2x2": (2, 2), "1x3": (1, 3), "2x3": (2, 3)}.get(layout, (1, 1))
        slots = [(index // cols, index % cols) for index in range(rows * cols)]
    width_mm = float(spec.get("widthMm") or 89)
    height_mm = float(spec.get("heightMm") or 65)
    font_size = float(spec.get("fontSize") or 7)
    dpi = int(spec.get("dpi") or 600)
    style(font_size)
    fig = plt.figure(figsize=(width_mm / 25.4, height_mm / 25.4), facecolor="white")
    grid = fig.add_gridspec(rows, cols, wspace=0.32, hspace=0.36)
    shared_x = spec.get("sharedX") is True and layout != "hero"
    shared_y = spec.get("sharedY") is True and layout != "hero"
    if shared_x and len({str(panel.get("x")) for panel in panels[:len(slots)]}) > 1:
        shared_x = False
    if shared_y and len({str(panel.get("y")) for panel in panels[:len(slots)]}) > 1:
        shared_y = False
    first_x = None
    first_y = None
    handles = []
    labels = []
    panel_auto = []
    panel_labels = []
    for index, panel in enumerate(panels[:len(slots)]):
        row, col = slots[index]
        kwargs = {}
        if shared_x and first_x is not None:
            kwargs["sharex"] = first_x
        if shared_y and first_y is not None:
            kwargs["sharey"] = first_y
        ax = fig.add_subplot(grid[row, col], **kwargs)
        if shared_x and first_x is not None and rows > 1 and row < rows - 1:
            ax.tick_params(labelbottom=False)
        if shared_y and first_y is not None and cols > 1 and col > 0:
            ax.tick_params(labelleft=False)
        if first_x is None:
            first_x = ax
        if first_y is None:
            first_y = ax
        part, label = panel_data(data, panel, index)
        panel_labels.append(label)
        auto = draw_panel(ax, part, panel, font_size)
        panel_auto.append(auto)
        for handle, legend_label in zip(*ax.get_legend_handles_labels()):
            if legend_label not in labels:
                handles.append(handle)
                labels.append(legend_label)
        if spec.get("sharedLegend") is True:
            legend = ax.get_legend()
            if legend is not None:
                legend.remove()
        ax.text(-0.11, 1.07, label, transform=ax.transAxes, fontweight="bold", va="top", clip_on=False)
    if spec.get("sharedLegend") is True and handles:
        fig.tight_layout(rect=[0, 0.08, 1, 1], pad=0.45)
        fig.legend(handles, labels, loc="lower center", bbox_to_anchor=(0.5, 0.01),
                   ncol=min(4, max(1, len(labels))), frameon=False)
    else:
        fig.tight_layout(pad=0.45)
    fig.savefig(out_dir / "figure.svg", bbox_inches=None, facecolor="white")
    fig.savefig(out_dir / "figure.pdf", bbox_inches=None, facecolor="white")
    fig.savefig(out_dir / "figure.png", dpi=dpi, bbox_inches=None, facecolor="white")
    plt.close(fig)
    pgf_path = None
    try:
        pgf_path = write_pgf(spec, data, out_dir)
    except Exception:
        pgf_path = None
    printed = printed_size(font_size, width_mm, spec.get("preset"))
    height = height_qa(height_mm, spec.get("preset"))
    cvd = colorblind_qa()
    pdf = pdf_qa(out_dir / "figure.pdf")
    svg = svg_qa(out_dir / "figure.svg")
    lines = [
        "# Figure QA (generated bundle)",
        "",
        f"- Layout: {layout}",
        f"- Size: {width_mm} × {height_mm} mm",
        f"- Font: {font_size} pt (printed {printed['printedPt']} pt, {printed['printedSeverity']})",
        f"- Height: {height['heightSeverity']}" + (f" (limit {height['heightLimitMm']} mm)" if height['heightLimitMm'] is not None else ""),
        f"- Color-blind preflight: {cvd['status']}" + (f" ({len(cvd['riskPairs'])} CVD, {len(cvd['grayscaleRiskPairs'])} grayscale risky pairs)" if cvd["riskPairs"] or cvd["grayscaleRiskPairs"] else ""),
        f"- PDF raster objects: {pdf['pdfImages']}; embedded font files: {pdf['pdfEmbeddedFonts']}",
        f"- SVG editable text elements: {svg['svgTextElements']}",
        f"- PGF source: {pgf_path or 'not available for this panel shape/type'}",
        f"- Bitmap dpi: {dpi}",
        f"- Panels: {len(panels[:len(slots)])} ({'/'.join(panel_labels)})",
        f"- Shared X: {'yes' if shared_x else 'no'}",
        f"- Shared Y: {'yes' if shared_y else 'no'}",
        f"- Shared legend: {'yes' if spec.get('sharedLegend') is True else 'no'}",
        "",
        "## Automatic significance",
        "",
    ]
    for index, result in enumerate(panel_auto):
        if result is None:
            continue
        lines.append(f"- {panel_labels[index]}: {result['significant']}/{result['tests']} pairs"
                     + (" (first 8 categories)" if result.get("limited") else ""))
    if not any(result is not None for result in panel_auto):
        lines.append("- none")
    (out_dir / "QA.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    return {"svg": str(out_dir / "figure.svg"), "pdf": str(out_dir / "figure.pdf"),
            "png": str(out_dir / "figure.png"), "qa": str(out_dir / "QA.md")}
