# dsh-data-console

[English](README.md) | [中文](README.zh.md)

[![npm](https://img.shields.io/npm/v/dsh-data-console)](https://www.npmjs.com/package/dsh-data-console)
[![license](https://img.shields.io/github/license/yasaxiwind/dsh-data-console)](LICENSE)
[![CI](https://github.com/yasaxiwind/dsh-data-console/actions/workflows/ci.yml/badge.svg)](https://github.com/yasaxiwind/dsh-data-console/actions/workflows/ci.yml)

在 [DeepSeek Harness](https://github.com/deepseek-ai) 内运行的本地数据工作台：从对话中打开 CSV/Excel 文件，查看数据、查询、绘图并导出，同时给 agent 提供一组有界的本地数据工具。新增 **科研绘图** 标签页，用于论文级单图/多面板图和 SVG/PDF 导出。

数据只在本机读取，不会上传到任何地方。

配套的 **`dsh-excel-limited-editor`** XLSX 编辑器可以把一块或多块选区发送到数据工作台，作为独立数据集或工作集来源。数据台可以管理来源、映射列、连接数据集，并从工作簿刷新选区。接口、元数据和列规则见 [docs/SELECTION-IMPORT.md](docs/SELECTION-IMPORT.md)。

当前版本：**1.2.0**。

![数据工作台：数据集列表、列画像、可排序表格和柱状图](docs/preview.svg)

## 截图

![停靠在对话右侧的数据工作台](docs/screenshots/sidebar.jpg)

![使用 SQL WHERE 表达式筛选表格](docs/screenshots/table-filter.jpg)

![从已加载数据集绘制的柱状图](docs/screenshots/chart.jpg)

![科研绘图：带共享图例和 QA 控制的双面板图](docs/screenshots/figure-studio.png)

截图使用仓库内的合成数据 [examples/regional-sales.csv](examples/regional-sales.csv)（240 行，不含真实客户数据）。

## 安装

### 从 npm 安装（推荐）

```sh
dsh plugin --profile <profile> add dsh-data-console
```

在 **DSH Desktop** 中打开 **设置 → 插件 → + 添加插件**，输入 `dsh-data-console`。桌面端会管理自己的 profile，请在那里安装，而不是另建 CLI profile。Host 提示需要重启时再重启。

### 从 tarball 安装

```sh
dsh plugin --profile <profile> add ./dsh-data-console-1.2.0.tgz
```

### 从本目录安装（开发）

在 **设置 → 插件 → + 添加插件** 中选择本目录。它以链接方式安装；修改 Host 文件后切换插件开关即可重载，修改 Client 文件后需要刷新窗口（`Ctrl+R`）。

兼容性：DSH 0.2.2-rc.5 或更新版本。已在 DSH Desktop 0.2.2-rc.5 和自带 Python 运行时上测试。

## 功能

- **面板** — 在输入框旁点击 `数据` 按钮，打开当前会话的数据工作台。
  - **移动与停靠** — 拖动标题栏移动窗口；靠近右侧释放，或点击 **侧栏**，会停靠为右侧栏并压缩对话区域。拖动侧栏左边缘可调整宽度（280–560 px），向左拖标题栏可取消停靠，双击标题栏可切换。模式、位置和宽度保存在 `localStorage`。桌面端会读取 `--dsh-windows-titlebar-height`，让侧栏按钮避开原生最小化/最大化/关闭按钮；浮窗也会被限制在该区域下方。
  - **打开数据** — 支持绝对/相对路径，也可以通过系统对话框选择文件夹或单个文件；把文件拖进面板也可以导入（面板会接管拖放并清除 DSH 的附件提示，不会把文件附加到对话）。相同路径和 sheet 会复用同一个数据集。
  - **导入副本** — 拖入或选择的文件会复制到 `$DSH_HOME/data-console/cache/<content-hash>/`，让 Python sidecar 拿到真实路径；相同内容复用副本和数据集。超过 7 天的副本在启动时清理；上传限制 100 MB，更大的文件请使用路径输入框。
  - **Excel 选区导入** — 配套 XLSX 编辑器通过 `POST /api/data-console/selection` 发送一块或多块选区。设置中的 **Excel 多选区处理方式** 决定默认行为（`separate` 或 `append`），发送面板可以对单次发送临时覆盖。独立模式每个连续块成为独立数据集；追加模式在列检查后按顺序拼接。快照保存在 `$DSH_HOME/data-console/selections/`，重启后可恢复，关闭数据集时删除。
- **工作集管理** — 来源列表显示行数，可重命名工作集、上移/下移/移除来源，并把另一个已打开数据集按列映射追加进来；追加前显示预计行数。CSV/XLSX 导出沿用现有导出接口。
- **数据集连接** — 选择两个已打开数据集、连接键、内/左/外连接和可选的保留列；结果成为派生数据集，`origin` 保留两侧来源。
- **刷新来源** — 选区/工作集快照记录 A1 范围和表头标记，可重新从工作簿读取；源文件比快照新时数据集列表显示“来源已更新”。普通文件数据集从磁盘重新打开。
  - **列画像** — 行数、列数、类型、缺失值、唯一值、范围/高频值，以及内存占用。超过行数上限的文件会明确提示。
  - **表格** — 每页 50 行；点击表头升序，再点降序，再点清除排序。
  - **SQL** — 已加载的表在内存 SQLite 中名为 `data`；其他打开的数据集按 id（`ds2`、`ds3`…）可用，因此可以 JOIN。结果在面板内分页。
  - **表格筛选** — 输入 SQL `WHERE` 表达式（例如 `value > 50 and channel = 'A1'`），应用到表格；筛选结果内仍可排序，也可清除。
  - **图表** — 折线、面积、柱状、堆积柱、组合、饼图、环形、散点、气泡、雷达、直方图、箱线、热力、瀑布、帕累托、树状、旭日、漏斗和股价（共 19 种）。由 Python sidecar 计算，Client 用 SVG 绘制（不依赖 matplotlib）；可导出 CSV 或 2 倍 PNG。
  - **科研绘图（Figure Studio）** — 论文级单图/多面板：分组柱 + 误差条、趋势线、散点/回归、箱线、热图、火山图、ROC、森林图和 Kaplan-Meier 生存曲线。支持 Nature/Science/Cell/IEEE 期刊宽度预设、SD/SEM/95% CI、原始点、共享图例/坐标轴、panel 标签、手动或置换检验显著性（Bonferroni/Holm/BH 校正）、投稿前 QA 清单、SVG/PDF/PNG/TIFF 导出、source data CSV、figure spec 保存/载入和独立 Python 复现包。QA 会报告印刷字号、红绿色盲与灰度预检、PDF 位图/字体嵌入、SVG 可编辑文字和 Nature 170 mm 高度上限；PGFPlots 导出支持单 panel 的 bar/line/scatter，生成 `.tex` 和数据 CSV，不含误差条或显著性括号；面板形状受支持时复现包也会生成该 PGF 源文件。Figure Studio 需要可选的 matplotlib；其余功能不依赖它。
  - **导出** — 整张表或 SQL 查询结果导出为 CSV（UTF-8 带 BOM）或 XLSX。
  - **会话** — 某个会话打开的数据集在该会话中排在最前；在其他会话中标记为 **其他会话**。同时打开多个数据集时，未显式指定 id 的工具会优先选择当前会话的数据集。
  - **恢复与最近打开** — 关闭时打开的数据集（最多 8 个）会在下次启动时后台恢复；最近打开的 20 个文件列在侧栏，可一键重开、可清空。记录保存在 `$DSH_HOME/data-console/datasets.json`；内部选区快照不会出现在「最近打开」。
  - **设置** — 齿轮按钮：文件大小上限、读入行数上限、默认图表类型/聚合方式、Excel 多选区处理方式，以及可选的 Python 路径。保存在 `$DSH_HOME/data-console/settings.json`。

## Agent 工具

| 工具 | 用途 |
|---|---|
| `data_open` | 打开 CSV/TSV/TXT/XLSX/XLSM/JSON 并返回列画像 |
| `data_list` | 列出已打开数据集（id、名称、形状、路径、所属会话） |
| `data_profile` | 查看一个数据集的列画像，可限定列 |
| `data_query` | 对已打开数据集执行 SQL（`data` 和 `ds<id>` 表）；最多返回 50 行、每格 80 字符 |
| `data_export` | 把表格或一条查询结果写入 CSV/XLSX，返回路径 |
| `data_figure` | 按 Figure Studio spec 渲染单图/多面板，返回文件路径和 QA 摘要；支持 SVG/PDF/PNG/TIFF 和有限的 PGFPlots 输出 |
| `data_figure_script` | 导出独立 Python 复现包；可选运行一次验证输出 |

工具输出刻意保持有界：模型拿到的是紧凑摘要，而不是整表转储；`data_figure` 不返回 base64 图片。

## 运行要求

- Python 及 `pandas`、`openpyxl`。插件按以下顺序查找：
  1. 设置中的 `pythonPath`；
  2. `DSH_PYTHON`；
  3. 自带 DSH 运行时（`$DSH_HOME/dsh-runtimes/*/dependencies/python`）；
  4. `PATH` 上的 `python` / `python3` / `py`。
- DSH 0.2.2-rc.5 或更新版本。
- **仅科研绘图需要：**同一 Python 环境中的 `matplotlib`。它是可选依赖，缺失不影响 CSV/Excel/SQL/探索图表；可用 `pip install -r requirements-figures.txt` 安装。科研绘图页会显示是否可用。

## 隐私与安全

- 文件由 Python sidecar 在本机读取；插件没有遥测，也没有上传路径。
- SQL 在内存中的只读 SQLite 副本上执行（`PRAGMA query_only = ON`）；源文件不会被修改。
- 选区快照只包含被选中的行，保存在 `$DSH_HOME/data-console/selections/`，关闭数据集时删除。
- 面板路由是 `/api/data-console/` 下的同源认证路由。
- 详见 [SECURITY.md](SECURITY.md)。

## 限制与说明

- 数据集保存在内存中；重启 DSH 会清空列表，源文件不受影响。
- 默认上限：单文件 256 MB、读入 5,000,000 行，均可在设置中修改（文件大小上限同时受 Host 的 `maxFileMB` 配置约束）。
- CSV/TSV/TXT 按 200k 行分块读取，到达行数上限后停止并设置 `truncated`；Excel/JSON 先整体读取再截断。
- 不支持旧版 `.xls`，请先另存为 `.xlsx`。
- SQL 结果在面板中最多取 200 行并分页；Agent 工具最多 50 行。
- 拖入/选择的文件会复制到缓存后打开；缓存在启动时清理 7 天前的目录，不做备份。
- 表格筛选是 Host 上执行的 SQL `WHERE` 片段；它与排序组合，但不会改变数据集画像或图表。
- 单个 Excel 选区限制为 50,000 行、200 列、200,000 个单元格。追加要求列名和顺序一致；工作集可跨多次发送增长。
- 图表上限：折线/柱状/组合每系列 400 点，散点 1,500 点，股价 300 根蜡烛，树状/旭日 8 组 × 30 叶，漏斗 20 阶段，热力 20×12 格，箱线 12 组。
- 科研绘图：单图最多 6 个 panel；自动显著性 control 策略最多 20 个类别，all-pairs 最多 12 个；SVG/PDF 文字保持可编辑；复现包可独立用 pandas/numpy/matplotlib 运行。
- 有限 PGFPlots：单 panel 的 bar/line/scatter，不含误差条或显著性括号；生成的 `.tex` 需要用户自己的 LaTeX 环境加载 `pgfplots`，本插件不安装 TeX。
- Python sidecar 空闲 10 分钟后退出。数据集元数据仍保留在 Host；下一次表格/图表/SQL/导出会按原 id 重新打开（文件已删除时会给出明确错误，而不是空视图）。
- 侧栏模式通过在对话列上设置 `margin-right` 预留宽度；窗口窄于 900 px 时变成全宽抽屉，数据集列表折叠为下拉框和打开按钮。
- 面板是框架浮层，不是对话标签页。

## 测试

- `npm test` — JavaScript 语法检查和 Python sidecar 测试（22 个协议测试：打开/画像/预览/筛选/查询/多表/只读/图表/导出/截断/GB18030/重开/股价/选区/范围/表格/连接、科研绘图、PGF 源码和复现包）。
- `npm run test:routes` — 对运行中的 Host 测试 `open`/去重/`meta`/`preview`/筛选/`query`/`settings`/选区导入/追加/列不匹配/多块/工作集管理/连接/快照清理/`close`（当前 25 条断言）；Host 不可达或没有浏览器会话凭据时会跳过。可用 `DSH_WEB_URL` 指定其他端口。运行前先关闭同一 Host 的其他 GUI 标签页：DSH 每个 authority 只保留一个浏览器会话，活跃标签页可能让新签发的 cookie 失效。
- `npm run verify:package` — 检查发布清单、locale、详情文档、图标、exports 和文件列表。
- `npm run market:build` — 重新生成 `market/index.json`（format-1 插件市场索引）。

验收记录见 [VERIFICATION.md](VERIFICATION.md)。

## 发布

npm、GitHub、插件市场和目录的步骤见 [RELEASE.md](RELEASE.md)。变更记录见 [CHANGELOG.md](CHANGELOG.md)。

## 分发

- **npm** — 公共 registry 上的 `dsh-data-console`（中文网络会自动走 npmmirror 镜像），用上面的命令安装。
- **DSH 插件市场索引** — [`market/index.json`](market/index.json) 是 format-1 索引。可托管在任意 https 地址（raw GitHub、jsDelivr 或 GitHub Pages），然后在 **插件 → 发现 → Index sources** 添加：
  `https://cdn.jsdelivr.net/gh/yasaxiwind/dsh-data-console@v1.2.0/market/index.json`。
- **awesome-dsh-plugin 目录** — [dsh-market](https://dshmarket.com) 和 [awesome-dsh-plugin.com](https://awesome-dsh-plugin.com) 使用的社区目录；收录后更容易在市场中被发现。
- **GitHub Release tarball** — `dsh-data-console-1.2.0.tgz`，附在 `v1.2.0` Release 上，可用 `dsh plugin add ./…tgz` 安装。

具体发布步骤见 [RELEASE.md](RELEASE.md)。

## 许可证

[MIT](LICENSE)
