# Changelog

## 1.2.0 — 2026-12-12

### Added

- Agent tools `data_figure` and `data_figure_script` render or export a
  Figure Studio figure from an open dataset and return bounded paths and QA
  metadata instead of image bytes.
- QA now reports effective printed font size, a deuteranopia and grayscale
  palette preflight, PDF raster-object/font-embedding checks, SVG editable-text
  counts, and the Nature 170 mm height limit.
- Limited PGFPlots export for one bar/line/scatter panel: a `.tex` source plus
  a data CSV, without requiring TeX at export time. The reproduction bundle
  emits the same PGF source when the panel shape is supported.
- Journal presets: corrected Science single-column width to 57 mm and added
  Nature 120 mm, Cell single/double and IEEE single-column presets.

## 1.1.1 — 2026-12-12

### Added

- **Multi-range Excel selection import** (roadmap v0.2): the selection route
  accepts a `blocks` array. In `separate` mode each contiguous block becomes
  its own dataset; in `append` mode blocks are concatenated after an exact
  column check. The legacy single `range`/`columns`/`rows` payload still works.
- **Worktable management** (roadmap v0.3): the worktable manager lists sources
  with row counts, supports rename, move up/down, remove, and mapped append
  from another open dataset. Column mapping is selected per target column; a
  row estimate is shown before appending. Existing export routes cover CSV and
  XLSX.
- **Dataset join** (roadmap v0.4): `POST /api/data-console/join` performs an
  inner, left or outer pandas merge on chosen keys and creates a derived
  dataset with `origin.kind = "join"` and both source descriptors. The join
  dialog can keep a comma-separated subset of result columns.
- **Source refresh** (roadmap v0.5): selection and worktable datasets now record
  the source A1 range and header flag. `POST /api/data-console/refresh`
  re-reads those ranges from the workbook (cached formula values) and replaces
  the dataset; ordinary file datasets are reopened from disk. Dataset cards
  mark a source as changed when the file mtime is newer than the snapshot.
- Worktable names and all derived datasets persist through the existing
  `datasets.json` restore path; renaming a worktable is the named-view label.
- Source row counts are stored per worktable source, enabling safe source
  removal and reordering. Selection limits stay at 50,000 rows, 200 columns and
  200,000 cells; joins and refreshes cap at 200,000 rows.
- New sidecar operations `table`, `range` and `join`; new routes
  `GET/POST /api/data-console/worktable`, `POST /api/data-console/join` and
  `POST /api/data-console/refresh`.

### Changed

- `publicDataset()` now adds `origin.stale` when a recorded source file is newer
  than the snapshot; the dataset list shows “来源已更新”.
- Worktable snapshots retain per-source `rowCount`, `a1` and `header` metadata.
- Route smoke coverage grew from 14 to 25 assertions; the Python sidecar suite
  from 20 to 21 tests (range, table, join, column subset).

### Fixed

- Join results are stored as CSV snapshots, so an empty join still keeps its
  result columns; mapped appends can also read a join source after the CSV
  change.
- The worktable and join tabs initialize their selectors when switched, and
  refresh/replacement actions reset stale table/figure state instead of
  leaving the previous dataset visible.
- Source-range refresh validates the requested sheet, rejects ranges above the
  200,000-row limit, and reports unreadable ranges as `REFRESH_UNAVAILABLE`.

### Limitations

- Worktables created before 1.2.0 have no per-source row counts and cannot be
  edited by the new source manager; re-send the selection to create a
  manageable worktable.
- Refresh needs the recorded A1 range and header flag. Older selection
  snapshots, mapped appends and joined datasets cannot be refreshed from a
  single source.
- Formula refresh reads Excel's cached value, not a live recalculation; the
  editor still warns to recalculate and save after changing inputs.

## 1.1.0 — 2026-12-12

### Added

- Local scientific figure workspace (`科研绘图` tab): one panel with grouped
  bars + error bars + raw points, trend lines + confidence bands, scatter +
  regression, box plots + points, and heatmaps/z-score heatmaps.
- Journal-oriented layout presets (Nature single/double, Science single, IEEE
  double), mm-based canvas, Arial/Helvetica fallback, editable SVG/PDF text,
  300/600 dpi PNG/TIFF export, source-data CSV and saved figure specs.
- Figure specs can be saved under `$DSH_HOME/data-console/figures/` and loaded
  from the workspace; the current exploratory chart can be sent to the figure
  workspace.
- Multi-panel figures: 1x1, 1x2, 2x1, 2x2, 1x3, 2x3 and hero+2 layouts, with
  automatic a/b/c labels, per-panel type/columns/statistics/annotation, a
  combined source CSV with a `panel` column, and basic QA metadata.
- Specialized scientific figures: volcano plot, ROC curve with AUC, forest plot
  with confidence intervals, and Kaplan-Meier survival curves.
- Shared multi-panel legend and optional shared X/Y axes with preflight conflict
  checks and aligned-only fallback; basic axes-alignment, clipped-text and
  text/tick-label overlap QA; optional significance brackets for
  bar/line/box panels; a permutation-based automatic significance option with
  control/all-pairwise strategies and Bonferroni/Holm/BH correction; and a
  Markdown QA report export with source/filter/SQL metadata.
- Pre-submission manual QA checklist with draft/ready status.
- The Python export is a self-contained reproduction bundle (`figure.py`,
  frozen `renderer.py`, `figure-spec.json`, `source.csv`, `README.md`); running
  it produces SVG/PDF/PNG and `QA.md`, including shared axes/legend and
  automatic/manual significance. Exports are validated by running the bundle
  once.
- Figure Studio can use the current table filter or SQL result as its source;
  the source descriptor is saved with the figure spec and restored on load,
  re-selecting the original dataset or reopening its saved path when needed.
- PNG/TIFF export can use 300 or 600 dpi; QA reports include source/filter/SQL
  metadata.
- matplotlib is optional: the Figure tab detects it, CI installs it for tests,
  and the rest of the data console works without it.

## 1.0.5 — 2026-12-11

### Added

- Excel selection import: `POST /api/data-console/selection` accepts a
  contiguous cell-range snapshot, stores it as a dataset with `origin`
  metadata, and supports separate datasets or vertical append into a worktable
  (`multiSelectionMode` setting, default `separate`). Append requires identical
  column names/order and rejects mismatches with `409 SCHEMA_MISMATCH`.
- Dataset cards show whether a dataset came from an Excel selection or is a
  worktable, including the number of sources.
- Excel-style chart types: area, stacked column, pie, doughnut, radar, bubble,
  waterfall, Pareto, combo, treemap, sunburst, funnel and stock. The chart tab
  now exposes 19 types in total.
- Combo charts put a column series and a line series on separate axes; treemaps
  group categories into a two-level rectangle layout; sunbursts use two rings;
  funnels show ordered stages with percentages; stock charts draw OHLC
  candlesticks.
- Bubble charts use a third numeric column for point size; pie/doughnut include
  an aggregated "Other" slice; Pareto adds a cumulative percentage line.

### Fixed

- Selection snapshots no longer appear under Recent; they are pruned on startup
  and removed when a selection or worktable is closed or replaced.
- Closing a selection dataset deletes its snapshot; append replaces and removes
  the previous worktable snapshot.

## 1.0.4 — 2026-11-27

Privacy and repository hygiene cleanup.

- Replaced historical screenshots that contained a user avatar, nickname,
  theme/skin artifacts and personal data with the synthetic example
  screenshots already used by the current README.
- Removed local Windows profile paths from `VERIFICATION.md`.
- Rebuilt the npm and GitHub Release artifacts from the cleaned tree.
- No runtime behavior changes versus 1.0.3 (the dark-theme fixes remain).

## 1.0.3 — 2026-11-26

Dark-theme fixes. The panel now follows DSH's light/dark theme instead of
falling back to a white surface with light text.

- Replaced the nonexistent `--dsw-alias-bg-l1/l2/l3` tokens with
  `--dsw-alias-bg-layer-1/2/3` and removed the light-only fallbacks.
- Primary buttons use `--dsw-alias-label-primary-inverted` for their label, so
  they stay readable when the brand color flips from near-black to near-white.
- Links, errors, warnings, the modal mask and input placeholders now use the
  matching theme tokens.
- Chart titles, axis labels, grid lines and axis rules follow the theme
  (`fill`/`stroke` overrides), so charts are readable on dark surfaces.
- Added dark-mode overrides for the amber session tag and the red error banner.

Screenshots were checked on the default light theme and on
`body[data-ds-dark-theme]`; no runtime or data behaviour changed.

## 1.0.2 — 2026-11-24

Screenshots refreshed on the default DSH theme with no third-party skin or
widgets, using a synthetic example dataset instead of a personal file. Added
`examples/regional-sales.csv` and `examples/README.md`. No runtime changes.

## 1.0.1 — 2026-11-24

Docs-only republish: final install links, npm/GitHub badges, the real repository
and jsDelivr URLs, storefront screenshots and the release checklist. No runtime
or manifest behaviour changed.

## 1.0.0 — 2026-11-24

First public release. `dsh-data-console` turns the conversation into a local
data workbench for DeepSeek Harness: open a file, understand it, query it,
chart it and export it, without uploading the data.

### Added

- **Composer panel** — a `数据` / `Data` button opens a console for the current
  session. The panel can be dragged, docks into a right sidebar near the right
  edge (or with the Dock button), resizes between 280 and 560 px, and remembers
  mode, position and width. In the desktop app it starts below the window title
  bar so the native window controls never cover its buttons.
- **Files** — CSV/TSV/TXT/XLSX/XLSM/JSON by path or through the OS file/folder
  dialogs, plus drag-and-drop import into a local content-addressed cache.
  Reopening the same path (and sheet) reuses one dataset.
- **Profile** — rows, columns, dtypes, missing values, unique counts,
  ranges/top values and in-memory size.
- **Table** — 50 rows per page, click-to-sort, and a SQL `WHERE` filter.
- **SQL** — the loaded table as `data`, every other open dataset as `ds<id>`,
  so multiple tables can be joined; results page in the panel.
- **Charts** — line, bar, scatter, histogram, box and heatmap, drawn as SVG and
  exportable as CSV or a 2× PNG.
- **Export** — CSV (UTF-8 with BOM) or XLSX for the table or a query result.
- **Agent tools** — `data_open`, `data_list`, `data_profile`, `data_query` and
  `data_export`, with bounded output.
- **Sessions, restore and recent** — per-session dataset ordering, automatic
  restore of open datasets after restart, and a 20-entry recent list.
- **Settings** — file-size and row limits, default chart type/aggregation and
  an optional Python path.
- **Resilience** — the Python sidecar may idle-exit; the Host reopens datasets
  under their existing ids on the next table/chart/SQL/export call.

### Verified

- 14 Python sidecar protocol tests.
- Route smoke checks for open, dedupe, meta, preview, filter, query, upload,
  settings and close.
- UI verification across profile, table, SQL, charts, export, settings,
  pickers, drag/drop, sidebar docking and idle sidecar recovery
  (see `VERIFICATION.md`).

### Known limits

- Datasets are held in memory; a restart clears the list (files are untouched).
- Legacy `.xls` is rejected; save it as `.xlsx`.
- SQL runs on an in-memory read-only SQLite copy, not the original file.
- Charts cap points per series; heatmaps and box plots cap groups.
- Python with `pandas` and `openpyxl` is required (the bundled DSH runtime is
  used when present).
