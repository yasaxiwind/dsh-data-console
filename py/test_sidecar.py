"""Sidecar protocol smoke tests for the data console plugin.

Run with the Python that has pandas installed, for example:

    python py/test_sidecar.py -v

The tests spawn py/sidecar.py, build fixtures in a temporary directory and
exercise every operation the Host relies on.
"""

import json
import importlib.util
import os
import pathlib
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import pandas as pd

HERE = pathlib.Path(__file__).resolve().parent
SIDECAR = HERE / "sidecar.py"


class SidecarProcess:
    """One sidecar subprocess speaking JSON-lines over stdio."""

    def __init__(self):
        self.proc = subprocess.Popen(
            [sys.executable, str(SIDECAR)],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            encoding="utf-8",
            bufsize=1,
        )
        self.seq = 0

    def call(self, op, **kwargs):
        self.seq += 1
        payload = {"id": self.seq, "op": op}
        payload.update(kwargs)
        self.proc.stdin.write(json.dumps(payload, ensure_ascii=False) + "\n")
        self.proc.stdin.flush()
        line = self.proc.stdout.readline()
        if not line:
            raise AssertionError(f"sidecar died: {self.proc.stderr.read()}")
        return json.loads(line)

    def ok(self, op, **kwargs):
        reply = self.call(op, **kwargs)
        if not reply.get("ok"):
            raise AssertionError(f"{op} failed: {reply.get('error')}")
        return reply["data"]

    def close(self):
        try:
            self.proc.stdin.close()
            self.proc.wait(timeout=10)
            self.proc.stdout.close()
            self.proc.stderr.close()
        except Exception:
            self.proc.kill()


class SidecarTests(unittest.TestCase):
    """Protocol-level behaviour shared by the panel and the agent tools."""

    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory(prefix="dc-sidecar-")
        cls.dir = pathlib.Path(cls.tmp.name)
        rows = 200
        frame = pd.DataFrame({
            "time": pd.date_range("2026-01-01", periods=rows, freq="10s").astype(str),
            "channel": ["A" if i % 2 == 0 else "B" for i in range(rows)],
            "value": [float(i) for i in range(rows)],
            "code": ["M1" if i % 3 == 0 else "M2" for i in range(rows)],
        })
        frame.loc[3, "value"] = None
        frame.to_csv(cls.dir / "sensor.csv", index=False)
        pd.DataFrame({
            "供应商": ["甲", "乙", "丙"],
            "物料": ["M1", "M1", "M2"],
            "单价": [10.5, 12.0, 8.5],
            "数量": [100, 200, 50],
        }).to_excel(cls.dir / "quote.xlsx", index=False)
        big = pd.DataFrame({"x": range(500)})
        big.to_csv(cls.dir / "big.csv", index=False)
        (cls.dir / "gbk.csv").write_bytes("名称,值\n温度,1.5\n压力,2.5\n".encode("gb18030"))
        pd.DataFrame({
            "date": pd.date_range("2026-01-01", periods=8, freq="D").astype(str),
            "open": [10.0, 10.5, 10.2, 11.0, 11.4, 11.1, 11.8, 12.0],
            "high": [10.8, 10.9, 10.7, 11.5, 11.8, 11.6, 12.1, 12.4],
            "low": [9.8, 10.2, 10.0, 10.8, 11.2, 10.9, 11.5, 11.8],
            "close": [10.6, 10.3, 10.9, 11.4, 11.3, 11.5, 12.0, 12.2],
        }).to_csv(cls.dir / "prices.csv", index=False)
        pd.DataFrame({
            "gene": [f"G{i}" for i in range(12)],
            "log2fc": [-2.4, -1.5, -1.1, 0.2, 0.4, 1.3, 2.2, 2.8, 0.1, -0.5, 1.7, -1.9],
            "pvalue": [0.001, 0.02, 0.3, 0.8, 0.5, 0.03, 0.0004, 0.0001, 0.6, 0.2, 0.01, 0.04],
        }).to_csv(cls.dir / "genes.csv", index=False)
        pd.DataFrame({
            "score": [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.95, 0.15, 0.35],
            "outcome": [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 1],
        }).to_csv(cls.dir / "roc.csv", index=False)
        pd.DataFrame({
            "study": ["A", "B", "C", "D"],
            "effect": [0.3, 0.5, 0.1, 0.7],
            "low": [0.1, 0.2, -0.2, 0.3],
            "high": [0.5, 0.8, 0.4, 1.1],
        }).to_csv(cls.dir / "forest.csv", index=False)
        pd.DataFrame({
            "time": [1, 2, 3, 4, 5, 6, 7, 8, 2, 4, 6, 8, 1, 3, 5, 7],
            "event": [1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 0, 1, 1, 0, 1],
            "group": ["A"] * 8 + ["B"] * 8,
        }).to_csv(cls.dir / "survival.csv", index=False)

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def setUp(self):
        self.side = SidecarProcess()

    def tearDown(self):
        self.side.close()

    def open(self, name, **kwargs):
        return self.side.ok("open", path=str(self.dir / name), **kwargs)

    def test_ping(self):
        data = self.side.ok("ping")
        self.assertIn("pandas", data)
        self.assertTrue(data["python"])

    def test_open_profile_and_dtypes(self):
        opened = self.open("sensor.csv")
        dataset = opened["dataset"]
        self.assertEqual(dataset["rows"], 200)
        self.assertEqual(dataset["cols"], 4)
        self.assertGreater(dataset["memoryBytes"], 0)
        self.assertFalse(dataset["truncated"])
        by_name = {column["name"]: column for column in opened["profile"]["columns"]}
        self.assertTrue(by_name["time"]["dtype"].startswith("datetime64"))
        # M1/M2 must stay strings, not be coerced into dates.
        self.assertEqual(by_name["code"]["dtype"], "str")
        self.assertEqual(by_name["value"]["missing"], 1)

    def test_excel_sheet_and_columns(self):
        opened = self.open("quote.xlsx")
        dataset = opened["dataset"]
        self.assertIsNotNone(dataset["sheet"])
        names = [column["name"] for column in opened["profile"]["columns"]]
        self.assertEqual(names, ["供应商", "物料", "单价", "数量"])

    def test_preview_paging_and_sort(self):
        dataset_id = self.open("sensor.csv")["dataset"]["id"]
        page = self.side.ok("preview", dataset=dataset_id, offset=0, limit=10)
        self.assertEqual(page["total"], 200)
        self.assertEqual(len(page["rows"]), 10)
        desc = self.side.ok("preview", dataset=dataset_id, offset=0, limit=5, sort="value", desc=True)
        values = [row[2] for row in desc["rows"]]
        self.assertEqual(values, sorted(values, reverse=True))

    def test_preview_filter_and_sort(self):
        dataset_id = self.open("sensor.csv")["dataset"]["id"]
        filtered = self.side.ok("preview", dataset=dataset_id, offset=0, limit=5, where="value > 50", sort="value", desc=False)
        self.assertTrue(filtered.get("filtered"))
        self.assertEqual(filtered["total"], sum(1 for i in range(200) if i > 50))
        values = [row[2] for row in filtered["rows"]]
        self.assertEqual(values, sorted(values))

    def test_preview_filter_error(self):
        dataset_id = self.open("sensor.csv")["dataset"]["id"]
        reply = self.side.call("preview", dataset=dataset_id, offset=0, limit=5, where="nope > 1")
        self.assertFalse(reply["ok"])
        self.assertIn("no such column", reply["error"]["message"])

    def test_query_aggregate_and_error(self):
        dataset_id = self.open("sensor.csv")["dataset"]["id"]
        result = self.side.ok("query", datasets=[dataset_id], sql="select channel, count(*) n from data group by channel order by channel")
        self.assertEqual(result["rows"], [["A", 100], ["B", 100]])
        bad = self.side.call("query", datasets=[dataset_id], sql="select nope from data")
        self.assertFalse(bad["ok"])
        self.assertIn("no such column", bad["error"]["message"])

    def test_multi_table_join_and_readonly(self):
        sensor_id = self.open("sensor.csv")["dataset"]["id"]
        quote_id = self.open("quote.xlsx")["dataset"]["id"]
        joined = self.side.ok(
            "query",
            datasets=[sensor_id, quote_id],
            sql=f"select count(*) c from data cross join {quote_id}",
        )
        self.assertEqual(joined["rows"], [[600]])
        blocked = self.side.call("query", datasets=[sensor_id, quote_id], sql=f"delete from {quote_id}")
        self.assertFalse(blocked["ok"])
        self.assertIn("readonly", blocked["error"]["message"].lower())

    def test_charts(self):
        dataset_id = self.open("sensor.csv")["dataset"]["id"]
        line = self.side.ok("chart", dataset=dataset_id, spec={"type": "bar", "x": "channel", "y": "value", "agg": "mean"})
        self.assertEqual(line["kind"], "bar")
        self.assertEqual(len(line["series"]), 1)
        self.assertEqual(len(line["series"][0]["points"]), 2)
        box = self.side.ok("chart", dataset=dataset_id, spec={"type": "box", "y": "value", "group": "channel"})
        self.assertEqual(len(box["boxes"]), 2)
        hist = self.side.ok("chart", dataset=dataset_id, spec={"type": "histogram", "y": "value", "bins": 50})
        self.assertLessEqual(len(hist["series"][0]["points"]), 50)
        heat = self.side.ok("chart", dataset=dataset_id, spec={"type": "heatmap", "x": "channel", "group": "code", "y": "value", "agg": "mean"})
        self.assertEqual(heat["rows"], ["A", "B"])
        area = self.side.ok("chart", dataset=dataset_id, spec={"type": "area", "x": "channel", "y": "value", "group": "code", "agg": "mean"})
        self.assertEqual(area["kind"], "area")
        stacked = self.side.ok("chart", dataset=dataset_id, spec={"type": "stackedBar", "x": "channel", "y": "value", "group": "code", "agg": "sum"})
        self.assertEqual(stacked["kind"], "stackedBar")
        pie = self.side.ok("chart", dataset=dataset_id, spec={"type": "pie", "x": "channel", "y": "value", "agg": "sum"})
        self.assertEqual(pie["kind"], "pie")
        self.assertEqual(len(pie["slices"]), 2)
        doughnut = self.side.ok("chart", dataset=dataset_id, spec={"type": "doughnut", "x": "channel", "y": "value", "agg": "sum"})
        self.assertEqual(doughnut["kind"], "doughnut")
        radar = self.side.ok("chart", dataset=dataset_id, spec={"type": "radar", "x": "channel", "y": "value", "group": "code", "agg": "mean"})
        self.assertEqual(radar["kind"], "radar")
        bubble = self.side.ok("chart", dataset=dataset_id, spec={"type": "bubble", "x": "time", "y": "value", "size": "value", "group": "channel"})
        self.assertEqual(bubble["kind"], "bubble")
        waterfall = self.side.ok("chart", dataset=dataset_id, spec={"type": "waterfall", "x": "channel", "y": "value", "agg": "sum"})
        self.assertEqual(len(waterfall["points"]), 2)
        pareto = self.side.ok("chart", dataset=dataset_id, spec={"type": "pareto", "x": "channel", "y": "value", "agg": "sum"})
        self.assertEqual(len(pareto["points"]), 2)
        combo = self.side.ok("chart", dataset=dataset_id, spec={"type": "combo", "x": "channel", "y": "value", "y2": "value", "agg": "mean"})
        self.assertEqual(len(combo["series"]), 2)
        self.assertEqual(combo["series"][0]["type"], "bar")
        self.assertEqual(combo["series"][1]["type"], "line")
        treemap = self.side.ok("chart", dataset=dataset_id, spec={"type": "treemap", "x": "channel", "y": "value", "group": "code", "agg": "sum"})
        self.assertEqual(treemap["kind"], "treemap")
        self.assertGreaterEqual(len(treemap["groups"]), 1)
        sunburst = self.side.ok("chart", dataset=dataset_id, spec={"type": "sunburst", "x": "channel", "y": "value", "group": "code", "agg": "sum"})
        self.assertEqual(sunburst["kind"], "sunburst")
        self.assertGreaterEqual(len(sunburst["groups"]), 1)
        funnel = self.side.ok("chart", dataset=dataset_id, spec={"type": "funnel", "x": "channel", "y": "value", "agg": "sum"})
        self.assertEqual(len(funnel["points"]), 2)
        bad_combo = self.side.call("chart", dataset=dataset_id, spec={"type": "combo", "x": "channel", "y": "value"})
        self.assertFalse(bad_combo["ok"])
        bad_bubble = self.side.call("chart", dataset=dataset_id, spec={"type": "bubble", "x": "channel", "y": "value", "size": "value"})
        self.assertFalse(bad_bubble["ok"])
        bad_radar = self.side.call("chart", dataset=dataset_id, spec={"type": "radar", "x": "value", "y": "value"})
        self.assertFalse(bad_radar["ok"])
        bad = self.side.call("chart", dataset=dataset_id, spec={"type": "scatter", "x": "channel", "y": "value"})
        self.assertFalse(bad["ok"])

    def test_stock_chart(self):
        prices_id = self.open("prices.csv")["dataset"]["id"]
        stock = self.side.ok("chart", dataset=prices_id, spec={
            "type": "stock", "x": "date", "open": "open", "high": "high", "low": "low", "close": "close",
        })
        self.assertEqual(stock["kind"], "stock")
        self.assertEqual(len(stock["points"]), 8)
        self.assertEqual(stock["xType"], "time")
        self.assertIn("high", stock["points"][0])
        bad_stock = self.side.call("chart", dataset=prices_id, spec={
            "type": "stock", "x": "date", "open": "open", "high": "high", "low": "low",
        })
        self.assertFalse(bad_stock["ok"])

    @unittest.skipUnless(importlib.util.find_spec("matplotlib"), "matplotlib is not installed")
    def test_scientific_figure(self):
        dataset_id = self.open("sensor.csv")["dataset"]["id"]
        spec = {
            "kind": "bar", "x": "channel", "y": "value", "group": "code",
            "agg": "mean", "spread": "sem", "showPoints": True,
            "widthMm": 89, "heightMm": 65, "fontSize": 7,
        }
        preview = self.side.ok("figure", dataset=dataset_id, spec=spec, format="svg")
        self.assertEqual(preview["format"], "svg")
        self.assertGreater(len(preview["data"]), 1000)
        self.assertEqual(preview["widthMm"], 89)
        pdf_path = self.dir / "figure.pdf"
        exported = self.side.ok("figure", dataset=dataset_id, spec=spec, format="pdf", path=str(pdf_path))
        self.assertTrue(pdf_path.exists())
        self.assertTrue(exported["sourcePath"].endswith("-source.csv"))
        self.assertTrue(pathlib.Path(exported["sourcePath"]).exists())

    @unittest.skipUnless(importlib.util.find_spec("matplotlib"), "matplotlib is not installed")
    def test_multi_panel_figure(self):
        dataset_id = self.open("sensor.csv")["dataset"]["id"]
        spec = {
            "layout": "1x2", "widthMm": 183, "heightMm": 75, "fontSize": 7, "sharedLegend": True,
            "sharedX": True, "sharedY": True,
            "panels": [
                {"kind": "bar", "x": "channel", "y": "value", "group": "code", "label": "a", "sigFrom": "A", "sigTo": "B", "sigText": "*"},
                {"kind": "line", "x": "channel", "y": "value", "group": "code", "label": "b"},
            ],
        }
        preview = self.side.ok("figure", dataset=dataset_id, spec=spec, format="svg")
        self.assertEqual(preview["stats"]["qa"]["panelCount"], 2)
        self.assertEqual(preview["stats"]["qa"]["labels"], ["a", "b"])
        self.assertTrue(preview["stats"]["qa"]["sharedLegend"])
        self.assertEqual(preview["stats"]["qa"]["sharedAxes"], {"x": True, "y": True})
        self.assertTrue(preview["stats"]["qa"]["aligned"])
        self.assertEqual(preview["stats"]["qa"]["clippedText"], 0)
        self.assertEqual(preview["stats"]["qa"]["textCollisions"], 0)
        self.assertEqual(preview["stats"]["qa"]["tickCollisions"], 0)
        self.assertIn("printedPt", preview["stats"]["qa"])
        self.assertTrue(preview["stats"]["qa"]["colorblind"]["checked"])
        pdf_path = self.dir / "multi.pdf"
        exported = self.side.ok("figure", dataset=dataset_id, spec=spec, format="pdf", path=str(pdf_path))
        self.assertIn("pdfImages", exported["stats"]["qa"])
        self.assertIn("pdfEmbeddedFonts", exported["stats"]["qa"])
        self.assertTrue(pdf_path.exists())
        source = pathlib.Path(exported["sourcePath"]).read_text(encoding="utf-8-sig")
        self.assertIn("panel", source.splitlines()[0])
        self.assertIn("a", source)
        self.assertIn("b", source)

    @unittest.skipUnless(importlib.util.find_spec("matplotlib"), "matplotlib is not installed")
    def test_m3_specialized_figures(self):
        cases = [
            ("genes.csv", {"kind": "volcano", "x": "log2fc", "y": "pvalue", "labelCol": "gene"}, "up"),
            ("roc.csv", {"kind": "roc", "x": "score", "y": "outcome"}, "auc"),
            ("forest.csv", {"kind": "forest", "x": "effect", "y": "study", "low": "low", "high": "high"}, "effects"),
            ("survival.csv", {"kind": "survival", "x": "time", "y": "event", "group": "group"}, "medianSurvival"),
        ]
        for filename, spec, key in cases:
            dataset_id = self.open(filename)["dataset"]["id"]
            spec.update({"widthMm": 89, "heightMm": 65, "fontSize": 7})
            preview = self.side.ok("figure", dataset=dataset_id, spec=spec, format="svg")
            self.assertIn(key, preview["stats"])

    @unittest.skipUnless(importlib.util.find_spec("matplotlib"), "matplotlib is not installed")
    def test_pgf_export(self):
        dataset_id = self.open("sensor.csv")["dataset"]["id"]
        spec = {
            "widthMm": 89, "heightMm": 65, "fontSize": 7, "preset": "nature-single",
            "panels": [{"kind": "bar", "x": "channel", "y": "value"}],
        }
        tex_path = self.dir / "figure.tex"
        result = self.side.ok("figure", dataset=dataset_id, spec=spec, format="pgf", path=str(tex_path))
        self.assertTrue(tex_path.exists())
        self.assertTrue(Path(result["sourcePath"]).exists())
        text = tex_path.read_text(encoding="utf-8")
        self.assertIn(r"\begin{axis}", text)
        self.assertIn(r"\addplot table", text)
        self.assertIn("symbolic x coords", text)
        data = Path(result["sourcePath"]).read_text(encoding="utf-8")
        self.assertIn("category", data.splitlines()[0])
        self.assertEqual(result["stats"]["qa"]["limited"], True)

    @unittest.skipUnless(importlib.util.find_spec("matplotlib"), "matplotlib is not installed")
    def test_figure_script_export(self):
        dataset_id = self.open("genes.csv")["dataset"]["id"]
        spec = {
            "kind": "volcano", "x": "log2fc", "y": "pvalue", "labelCol": "gene",
            "widthMm": 89, "heightMm": 65, "fontSize": 7,
            "panels": [{"kind": "volcano", "x": "log2fc", "y": "pvalue", "labelCol": "gene", "label": "a"}],
        }
        script = self.dir / "repro.py"
        result = self.side.ok("figure_script", dataset=dataset_id, spec=spec, path=str(script))
        self.assertTrue(Path(result["path"]).exists())
        self.assertTrue(Path(result["dataPath"]).exists())
        self.assertTrue(Path(result["specPath"]).exists())
        self.assertTrue(Path(result["rendererPath"]).exists())
        compile(Path(result["path"]).read_text(encoding="utf-8"), result["path"], "exec")
        compile(Path(result["rendererPath"]).read_text(encoding="utf-8"), result["rendererPath"], "exec")

    def test_export_csv_and_xlsx(self):
        dataset_id = self.open("sensor.csv")["dataset"]["id"]
        csv_path = self.dir / "out.csv"
        csv_result = self.side.ok("export", dataset=dataset_id, format="csv", path=str(csv_path))
        self.assertEqual(csv_result["rows"], 200)
        self.assertTrue(csv_path.exists())
        frame = pd.read_csv(csv_path)
        self.assertEqual(list(frame.columns), ["time", "channel", "value", "code"])
        xlsx_path = self.dir / "out.xlsx"
        xlsx_result = self.side.ok("export", dataset=dataset_id, format="xlsx", path=str(xlsx_path),
                                   sql="select channel, count(*) n from data group by channel")
        self.assertEqual(xlsx_result["rows"], 2)
        self.assertEqual(len(pd.read_excel(xlsx_path)), 2)

    def test_range_and_join_ops(self):
        quote = self.open("quote.xlsx")["dataset"]["id"]
        ranged = self.side.ok("range", path=str(self.dir / "quote.xlsx"), sheet="Sheet1", a1="A1:C4", header=True)
        self.assertEqual(len(ranged["rows"]), 3)
        self.assertEqual(ranged["rows"][0][0], "甲")

        left = pd.DataFrame({"key": ["a", "b"], "left": [1, 2]})
        right = pd.DataFrame({"key": ["a", "c"], "right": [3, 4]})
        left_path = self.dir / "join-left.csv"
        right_path = self.dir / "join-right.csv"
        left.to_csv(left_path, index=False)
        right.to_csv(right_path, index=False)
        left_id = self.open("join-left.csv")["dataset"]["id"]
        right_id = self.open("join-right.csv")["dataset"]["id"]
        target = self.dir / "joined.csv"
        joined = self.side.ok("join", left=left_id, right=right_id, leftKey="key", rightKey="key",
                              how="left", path=str(target), columns=["key", "left"])
        self.assertEqual(joined["rows"], 2)
        self.assertEqual(joined["columns"], ["key", "left"])
        self.assertTrue(target.exists())
        table = self.side.ok("table", dataset=quote, limit=10)
        self.assertEqual(table["columns"][0], "供应商")
        self.assertEqual(len(table["rows"]), 3)

    def test_max_rows_truncates(self):
        opened = self.open("big.csv", maxRows=100)
        self.assertEqual(opened["dataset"]["rows"], 100)
        self.assertTrue(opened["dataset"]["truncated"])

    def test_gb18030_csv(self):
        opened = self.open("gbk.csv")
        self.assertEqual(opened["dataset"]["rows"], 2)
        names = [column["name"] for column in opened["profile"]["columns"]]
        self.assertEqual(names, ["名称", "值"])

    def test_reopen_keeps_id(self):
        opened = self.open("sensor.csv")
        dataset_id = opened["dataset"]["id"]
        again = self.side.ok("reopen", dataset=dataset_id, path=str(self.dir / "sensor.csv"), maxRows=0)
        self.assertEqual(again["dataset"]["id"], dataset_id)
        self.assertEqual(again["dataset"]["rows"], 200)
        page = self.side.ok("preview", dataset=dataset_id, offset=0, limit=5)
        self.assertEqual(len(page["rows"]), 5)
        self.assertEqual(page["total"], 200)

    def test_materialize_filter_and_sql(self):
        dataset_id = self.open("sensor.csv")["dataset"]["id"]
        filtered = self.side.ok("materialize", dataset=dataset_id, where="channel = 'A'")
        self.assertEqual(filtered["profile"]["rows"], 100)
        self.assertEqual(filtered["dataset"]["rows"], 100)
        aggregated = self.side.ok("materialize", dataset=dataset_id, sql="SELECT channel, AVG(value) AS mean_value FROM data GROUP BY channel")
        self.assertEqual(aggregated["dataset"]["rows"], 2)
        self.assertIn("mean_value", [column["name"] for column in aggregated["profile"]["columns"]])
        self.side.ok("close", dataset=filtered["dataset"]["id"])
        self.side.ok("close", dataset=aggregated["dataset"]["id"])

    def test_unknown_dataset(self):
        reply = self.side.call("preview", dataset="ds999", offset=0, limit=5)
        self.assertFalse(reply["ok"])
        self.assertIn("unknown dataset", reply["error"]["message"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
