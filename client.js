/**
 * Data console — Client half.
 *
 * A composer trigger plus a frame overlay: dataset list, column profile,
 * paginated table and SQL query surface. All data comes from the Host half over
 * the authenticated `/api/data-console/*` routes.
 */
window.__ModuleLoader__.load({
  id: 'dsh-data-console',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } = React

    const NS = 'dsh-data-console'
    const PAGE_SIZE = 50
const SUPPORTED_EXT = /\.(csv|tsv|txt|xlsx|xlsm|json)$/i
const MAX_UPLOAD_MB = 100

    const zh = {
      title: '数据工作台',
      open: '数据',
      openFile: '打开文件',
      pathPlaceholder: '绝对路径，例如 D:\\data\\sensor.csv',
      openHint: '相对路径按 {base} 解析',
      dataset: '数据集',
      noDatasets: '还没有打开的数据集',
      openFirst: '先在左侧打开一个 CSV / Excel 文件',
      profile: '画像',
      table: '表格',
      sql: 'SQL',
      rows: '行',
      cols: '列',
      column: '列名',
      dtype: '类型',
      missing: '缺失',
      missingCols: '带缺失的列',
      unique: '唯一',
      range: '范围 / 高频值',
      prev: '上一页',
      next: '下一页',
      pageInfo: '第 {page} / {total} 页',
      run: '运行',
      running: '运行中…',
      sqlPlaceholder: 'SELECT * FROM data LIMIT 50',
      error: '出错',
      close: '关闭',
      refresh: '刷新',
      noPython: '没有找到带 pandas 的 Python',
      selectDataset: '选择数据集',
      delete: '移除',
      queryOk: '{n} 行 · {ms} ms',
      truncated: '（已截断）',
      loading: '加载中…',
      meta: '{rows} 行 × {cols} 列',
      tableHint: '数据来自内存中的 SQLite 副本，表名为 data',
      sheet: '工作表',
      empty: '空',
      busy: '处理中…',
      unsupported: '支持 CSV / TSV / TXT / XLSX / XLSM / JSON',
      opened: '已打开 {name} · {rows} 行',
      browse: '浏览…',
      up: '上一级',
      emptyDir: '这个文件夹里没有数据文件',
      otherSession: '其他会话',
      chart: '图表',
      chartType: '图表类型',
      chartLine: '折线',
      chartArea: '面积',
      chartBar: '柱状',
      chartStackedBar: '堆积柱',
      chartCombo: '组合图',
      chartScatter: '散点',
      chartBubble: '气泡',
      chartHistogram: '直方图',
      chartBox: '箱线',
      chartHeatmap: '热力',
      chartPie: '饼图',
      chartDoughnut: '环形',
      chartRadar: '雷达',
      chartWaterfall: '瀑布',
      chartPareto: '帕累托',
      chartTreemap: '树状图',
      chartFunnel: '漏斗图',
      chartSunburst: '旭日图',
      chartStock: '股价图',
      figure: '科研绘图',
      sendToFigure: '发送到科研绘图',
      figureSourceLabel: '数据源',
      figureSourceDataset: '使用数据集',
      figureSourceTable: '使用表格筛选',
      figureSourceSql: '使用 SQL 结果',
      figureEnv: '渲染环境',
      figureEnvMissing: 'matplotlib 未安装；科研绘图不可用',
      figureEnvInstall: '请在 DSH 的 Python 环境安装 matplotlib',
      figureKind: '图型',
      figureBar: '分组柱 + 误差',
      figureLine: '趋势线 + 置信带',
      figureScatter: '散点 + 回归',
      figureBox: '箱线 + 散点',
      figureHeatmap: '热图 / z-score',
      figureVolcano: '火山图',
      figureRoc: 'ROC 曲线',
      figureForest: '森林图',
      figureSurvival: '生存曲线',
      figureLog2Fc: 'log2FC',
      figurePValue: 'p 值',
      figureScore: '评分',
      figureOutcome: '结局 (0/1)',
      figureTime: '时间',
      figureEvent: '事件 (1=事件)',
      figureEffect: '效应量',
      figureLow: 'CI 下限',
      figureHigh: 'CI 上限',
      figureLabelColumn: '标签列',
      figureThresholdP: 'p 阈值',
      figureThresholdFc: '|log2FC| 阈值',
      figureNullValue: '参考线',
      figureAgg: '统计量',
      figureSpread: '误差',
      figureSpreadNone: '不显示',
      figureSd: 'SD',
      figureSem: 'SEM',
      figureCi: '95% CI',
      figurePoints: '显示原始点',
      figureSharedLegend: '共享图例',
      figureSharedX: '共享 X 轴',
      figureSharedY: '共享 Y 轴',
      figureSigFrom: '比较起点',
      figureSigTo: '比较终点',
      figureSigText: '显著性标注',
      figureSigAuto: '自动显著性',
      figureSigStrategy: '比较策略',
      figureSigControl: '对照组',
      figureSigAll: '所有两两比较',
      figureSigAdjust: '多重比较',
      figureAutoSig: '自动显著性：{significant}/{tests} 对',
      figureAutoSigMeta: '策略 {strategy} · 校正 {adjust}',
      figureAutoSigLimited: '自动显著性只比较了部分类别',
      figureZscore: '按列 z-score',
      figurePreset: '版面预设',
      figureLayout: '版式',
      figurePanel: 'Panel',
      figureAddPanel: '添加 panel',
      figureRemovePanel: '删除当前 panel',
      figureHiddenPanels: '{n} 个 panel 超出当前版式，未显示',
      figureAnnotation: '标注',
      figureQA: '{n} 个 panel · 标签 {labels}',
      figureQAStatus: '对齐 {aligned} · 共享图例 {legend} · 越界文字 {clipped} · 重叠 {collisions} · 刻度重叠 {ticks}',
      figureQaPrinted: '印刷字号 {pt} pt',
      figureQaHeight: '高度 {height} mm · 上限 {limit} mm',
      figureQaColorblind: '色盲预检 {status}',
      figureQaPdf: 'PDF 位图 {images} · 嵌入字体 {fonts}',
      figureNatureSingle: 'Nature 单栏 89 mm',
      figureNatureDouble: 'Nature 双栏 183 mm',
      figureNature120: 'Nature 1.5 栏 120 mm',
      figureCellSingle: 'Cell 单栏 85 mm',
      figureCellDouble: 'Cell 双栏 174 mm',
      figureIeeeSingle: 'IEEE 单栏 88.9 mm',
      figureScienceSingle: 'Science 单栏 57 mm',
      figureIeeeDouble: 'IEEE 双栏 180 mm',
      figureCustom: '自定义',
      figureWidth: '宽 (mm)',
      figureHeight: '高 (mm)',
      figureFontSize: '字号 (pt)',
      figureDpi: '位图 dpi',
      figureTitle: '标题（可选）',
      figureName: '图版名',
      figureClaim: '一句话结论（可选）',
      figureGenerate: '生成预览',
      figureExportSvg: '导出 SVG',
      figureExportPdf: '导出 PDF',
      figureExportPng: '导出 PNG',
      figureExportTiff: '导出 TIFF 600 dpi',
      figureExportPgf: '导出 PGFPlots',
      figureExportScript: '导出复现包',
      figureScript: '复现包',
      figureBundleValidation: '复现包验收',
      figureBundleOk: '复现包运行通过',
      figureBundleFailed: '复现包运行失败',
      figureExportQa: '导出 QA 报告',
      figureQa: 'QA 报告',
      figureQaChecklist: '投稿前检查',
      figureQaManual: '人工确认',
      figureQaReady: 'QA 就绪',
      figureQaDraft: 'QA 未完成',
      figureQaItemClaim: '已填写一句话结论',
      figureQaItemRoles: '已确认每个 panel 的证据角色',
      figureQaItemStats: '已确认统计检验/误差条定义',
      figureQaItemExclusions: '已确认排除规则',
      figureQaItemColorblind: '已检查色盲友好性',
      figureQaItemIntegrity: '已检查图像完整性',
      figureQaItemJournal: '已核对目标期刊要求',
      figureQaItemSource: 'source data / 导出文件齐全',
      figureSave: '保存图版',
      figureSaved: '图版已保存',
      figureLoad: '载入图版',
      figureNoSaved: '暂无已保存图版',
      figureSource: '源数据',
      figureSpecPath: '图版规格',
      figureStats: 'n = {n} · {kind} · {spread}',
      figureSize: '{w} × {h} mm · {pt} pt',
      figurePreview: '预览',
      figureEmpty: '选好列后点「生成预览」',
      figureHint: 'SVG/PDF 保持矢量文字；PNG/TIFF 用于预览或期刊位图要求。',
      figureFromChart: '从当前图表带入',
      figureLoading: '渲染中…',
      chartX: 'X 轴',
      chartY: 'Y 轴',
      chartBarValue: '柱值',
      chartLineValue: '折线值',
      chartOpen: '开盘',
      chartHigh: '最高',
      chartLow: '最低',
      chartClose: '收盘',
      chartSize: '大小（可选）',
      chartValue: '数值（可选）',
      chartGroup: '分组（可选）',
      chartCols: '列（分组）',
      chartAgg: '聚合',
      chartBins: '分箱数',
      chartNone: '（无）',
      generate: '生成',
      exportCsv: '导出 CSV',
      exportPng: '导出 PNG',
      chartEmpty: '选好列后点「生成」',
      savedAt: '已保存',
      showAll: '显示全部',
      settings: '设置',
      sidebar: '停靠到侧边栏',
      sidebarShort: '侧栏',
      float: '切换为浮窗',
      floatShort: '浮窗',
      resizeSidebar: '拖动调整侧栏宽度',
      maxFileMB: '文件大小上限 (MB)',
      maxFileMBHint: '留空使用默认值 256',
      maxRows: '读入行数上限',
      maxRowsHint: '超出后只读前 N 行并提示（默认 5,000,000）',
      multiSelectionMode: 'Excel 多选区处理方式',
      multiSelectionHint: '从 Excel 发送选区时使用；发送面板可临时覆盖',
      multiSelectionSeparate: '各自成为独立数据集',
      multiSelectionAppend: '自动纵向拼成一张表',
      defaultChartType: '默认图表类型',
      defaultAgg: '默认聚合',
      pythonPath: 'Python 解释器',
      pythonPathHint: '留空自动探测；保存后重启 Python 进程',
      auto: '自动',
      save: '保存',
      cancel: '取消',
      settingsSaved: '设置已保存',
      selection: 'Excel 选区',
      worktable: '工作集',
      selectionSources: '{count} 个来源',
      workspace: '工作集 / 连接',
      worktableManager: '工作集管理',
      joinManager: '数据集连接',
      workspaceName: '名称',
      workspaceSources: '来源',
      workspaceAddSource: '追加数据集',
      workspaceMapping: '列映射',
      workspaceAppend: '追加',
      workspacePreview: '追加后预计 {rows} 行',
      workspaceMoveUp: '上移',
      workspaceMoveDown: '下移',
      workspaceRemove: '移除',
      workspaceNoWorktable: '还没有工作集；先从一个 Excel 选区追加一次。',
      joinLeft: '左数据集',
      joinRight: '右数据集',
      joinLeftKey: '左连接键',
      joinRightKey: '右连接键',
      joinHow: '连接方式',
      joinInner: '内连接',
      joinLeftJoin: '左连接',
      joinOuter: '外连接',
      joinCreate: '创建连接数据集',
      joinColumns: '保留列（逗号分隔，空为全部）',
      refreshSource: '刷新来源',
      refreshed: '来源已刷新',
      sourceStale: '来源已更新',
      memory: '内存',
      truncatedNote: '文件超过行数上限，只读取了前 {rows} 行。',
      filter: '筛选',
      filterPlaceholder: "筛选，例如 value > 50 and channel = 'A1'",
      apply: '应用',
      clear: '清除',
      filteredNote: '筛选后 {total} 行',
      tables: '可用表',
      primary: '主表',
      recent: '最近打开',
      clearRecent: '清空',
      fileMissing: '文件不存在',
      pickFolder: '选择文件夹',
      pickFile: '选择文件',
      dropHint: '也可以把文件直接拖进面板',
      folder: '文件夹',
      noSupportedFiles: '该文件夹里没有支持的文件',
      importing: '正在导入…',
      imported: '已导入 {name}',
      uploadUnsupported: '不支持的文件类型',
      uploadTooLarge: '文件超过 {mb} MB，请改用路径打开',
    }

    const en = {
      title: 'Data console',
      open: 'Data',
      openFile: 'Open file',
      pathPlaceholder: 'Absolute path, e.g. D:\\data\\sensor.csv',
      openHint: 'Relative paths resolve against {base}',
      dataset: 'Datasets',
      noDatasets: 'No dataset is open yet',
      openFirst: 'Open a CSV or Excel file on the left',
      profile: 'Profile',
      table: 'Table',
      sql: 'SQL',
      rows: 'rows',
      cols: 'cols',
      column: 'Column',
      dtype: 'Type',
      missing: 'Missing',
      missingCols: 'Columns with missing',
      unique: 'Unique',
      range: 'Range / top values',
      prev: 'Previous',
      next: 'Next',
      pageInfo: 'Page {page} / {total}',
      run: 'Run',
      running: 'Running…',
      sqlPlaceholder: 'SELECT * FROM data LIMIT 50',
      error: 'Error',
      close: 'Close',
      refresh: 'Refresh',
      noPython: 'No Python with pandas was found',
      selectDataset: 'Select dataset',
      delete: 'Remove',
      queryOk: '{n} row(s) · {ms} ms',
      truncated: '(truncated)',
      loading: 'Loading…',
      meta: '{rows} rows × {cols} cols',
      tableHint: 'SQL runs over an in-memory SQLite copy; the table is named data',
      sheet: 'Sheet',
      empty: 'Empty',
      busy: 'Working…',
      unsupported: 'CSV / TSV / TXT / XLSX / XLSM / JSON',
      opened: 'Opened {name} · {rows} rows',
      browse: 'Browse…',
      up: 'Up',
      emptyDir: 'No data files in this folder',
      otherSession: 'Other session',
      chart: 'Chart',
      chartType: 'Chart type',
      chartLine: 'Line',
      chartArea: 'Area',
      chartBar: 'Bar',
      chartStackedBar: 'Stacked column',
      chartCombo: 'Combo',
      chartScatter: 'Scatter',
      chartBubble: 'Bubble',
      chartHistogram: 'Histogram',
      chartBox: 'Box',
      chartHeatmap: 'Heatmap',
      chartPie: 'Pie',
      chartDoughnut: 'Doughnut',
      chartRadar: 'Radar',
      chartWaterfall: 'Waterfall',
      chartPareto: 'Pareto',
      chartTreemap: 'Treemap',
      chartFunnel: 'Funnel',
      chartSunburst: 'Sunburst',
      chartStock: 'Stock',
      figure: 'Figure',
      sendToFigure: 'Send to Figure Studio',
      figureSourceLabel: 'Data source',
      figureSourceDataset: 'Use dataset',
      figureSourceTable: 'Use table filter',
      figureSourceSql: 'Use SQL result',
      figureEnv: 'Render environment',
      figureEnvMissing: 'matplotlib is not installed; Figure Studio is unavailable',
      figureEnvInstall: 'Install matplotlib in the DSH Python environment',
      figureKind: 'Figure type',
      figureBar: 'Grouped bar + error',
      figureLine: 'Trend + CI',
      figureScatter: 'Scatter + regression',
      figureBox: 'Box + points',
      figureHeatmap: 'Heatmap / z-score',
      figureVolcano: 'Volcano plot',
      figureRoc: 'ROC curve',
      figureForest: 'Forest plot',
      figureSurvival: 'Survival curve',
      figureLog2Fc: 'log2FC',
      figurePValue: 'p value',
      figureScore: 'Score',
      figureOutcome: 'Outcome (0/1)',
      figureTime: 'Time',
      figureEvent: 'Event (1=event)',
      figureEffect: 'Effect',
      figureLow: 'CI low',
      figureHigh: 'CI high',
      figureLabelColumn: 'Label column',
      figureThresholdP: 'p threshold',
      figureThresholdFc: '|log2FC| threshold',
      figureNullValue: 'Null line',
      figureAgg: 'Statistic',
      figureSpread: 'Spread',
      figureSpreadNone: 'None',
      figureSd: 'SD',
      figureSem: 'SEM',
      figureCi: '95% CI',
      figurePoints: 'Show raw points',
      figureSharedLegend: 'Shared legend',
      figureSharedX: 'Shared X axis',
      figureSharedY: 'Shared Y axis',
      figureSigFrom: 'Compare from',
      figureSigTo: 'Compare to',
      figureSigText: 'Significance label',
      figureSigAuto: 'Automatic significance',
      figureSigStrategy: 'Comparison',
      figureSigControl: 'Control',
      figureSigAll: 'All pairwise',
      figureSigAdjust: 'Multiple testing',
      figureAutoSig: 'Automatic significance: {significant}/{tests} pairs',
      figureAutoSigMeta: 'Strategy {strategy} · adjustment {adjust}',
      figureAutoSigLimited: 'Automatic significance compared only a subset of categories',
      figureZscore: 'Column z-score',
      figurePreset: 'Layout preset',
      figureLayout: 'Layout',
      figurePanel: 'Panel',
      figureAddPanel: 'Add panel',
      figureRemovePanel: 'Remove current panel',
      figureHiddenPanels: '{n} panel(s) exceed the current layout and are hidden',
      figureAnnotation: 'Annotation',
      figureQA: '{n} panel(s) · labels {labels}',
      figureQAStatus: 'Aligned {aligned} · shared legend {legend} · clipped text {clipped} · overlaps {collisions} · tick overlaps {ticks}',
      figureQaPrinted: 'Printed font {pt} pt',
      figureQaHeight: 'Height {height} mm · limit {limit} mm',
      figureQaColorblind: 'Color-blind preflight {status}',
      figureQaPdf: 'PDF images {images} · embedded fonts {fonts}',
      figureNatureSingle: 'Nature single 89 mm',
      figureNatureDouble: 'Nature double 183 mm',
      figureNature120: 'Nature 1.5-column 120 mm',
      figureCellSingle: 'Cell single 85 mm',
      figureCellDouble: 'Cell double 174 mm',
      figureIeeeSingle: 'IEEE single 88.9 mm',
      figureScienceSingle: 'Science single 57 mm',
      figureIeeeDouble: 'IEEE double 180 mm',
      figureCustom: 'Custom',
      figureWidth: 'Width (mm)',
      figureHeight: 'Height (mm)',
      figureFontSize: 'Font (pt)',
      figureDpi: 'Bitmap dpi',
      figureTitle: 'Title (optional)',
      figureName: 'Figure name',
      figureClaim: 'One-sentence claim (optional)',
      figureGenerate: 'Render preview',
      figureExportSvg: 'Export SVG',
      figureExportPdf: 'Export PDF',
      figureExportPng: 'Export PNG',
      figureExportTiff: 'Export TIFF 600 dpi',
      figureExportPgf: 'Export PGFPlots',
      figureExportScript: 'Export bundle',
      figureScript: 'Reproduction bundle',
      figureBundleValidation: 'Bundle validation',
      figureBundleOk: 'Bundle run passed',
      figureBundleFailed: 'Bundle run failed',
      figureExportQa: 'Export QA report',
      figureQa: 'QA report',
      figureQaChecklist: 'Pre-submission checklist',
      figureQaManual: 'Manual confirmation',
      figureQaReady: 'QA ready',
      figureQaDraft: 'QA incomplete',
      figureQaItemClaim: 'One-sentence claim recorded',
      figureQaItemRoles: 'Each panel role confirmed',
      figureQaItemStats: 'Statistical test/error definition confirmed',
      figureQaItemExclusions: 'Exclusion rules confirmed',
      figureQaItemColorblind: 'Color-blind safety checked',
      figureQaItemIntegrity: 'Image integrity checked',
      figureQaItemJournal: 'Journal requirements checked',
      figureQaItemSource: 'Source data/export files complete',
      figureSave: 'Save figure',
      figureSaved: 'Figure saved',
      figureLoad: 'Load figure',
      figureNoSaved: 'No saved figures',
      figureSource: 'Source data',
      figureSpecPath: 'Figure spec',
      figureStats: 'n = {n} · {kind} · {spread}',
      figureSize: '{w} × {h} mm · {pt} pt',
      figurePreview: 'Preview',
      figureEmpty: 'Choose columns, then Render preview',
      figureHint: 'SVG/PDF keep vector text; PNG/TIFF are for previews or bitmap requirements.',
      figureFromChart: 'Use current chart',
      figureLoading: 'Rendering…',
      chartX: 'X axis',
      chartY: 'Y axis',
      chartBarValue: 'Bar value',
      chartLineValue: 'Line value',
      chartOpen: 'Open',
      chartHigh: 'High',
      chartLow: 'Low',
      chartClose: 'Close',
      chartSize: 'Size (optional)',
      chartValue: 'Value (optional)',
      chartGroup: 'Group by (optional)',
      chartCols: 'Column (group)',
      chartAgg: 'Aggregation',
      chartBins: 'Bins',
      chartNone: '(none)',
      generate: 'Generate',
      exportCsv: 'Export CSV',
      exportPng: 'Export PNG',
      chartEmpty: 'Choose columns, then Generate',
      savedAt: 'Saved',
      showAll: 'Show all',
      settings: 'Settings',
      sidebar: 'Dock to the right sidebar',
      sidebarShort: 'Dock',
      float: 'Switch to a floating window',
      floatShort: 'Float',
      resizeSidebar: 'Drag to resize the sidebar',
      maxFileMB: 'Max file size (MB)',
      maxFileMBHint: 'Empty uses the default, 256',
      maxRows: 'Max rows to load',
      maxRowsHint: 'Stops after N rows and says so (default 5,000,000)',
      multiSelectionMode: 'Excel multi-selection handling',
      multiSelectionHint: 'Used when sending an Excel selection; the send panel can override it for one send',
      multiSelectionSeparate: 'Separate datasets',
      multiSelectionAppend: 'Append into one table',
      defaultChartType: 'Default chart type',
      defaultAgg: 'Default aggregation',
      pythonPath: 'Python interpreter',
      pythonPathHint: 'Empty auto-detects; saving restarts the Python process',
      auto: 'Auto',
      save: 'Save',
      cancel: 'Cancel',
      settingsSaved: 'Settings saved',
      selection: 'Excel selection',
      worktable: 'Worktable',
      selectionSources: '{count} sources',
      workspace: 'Worktable / Join',
      worktableManager: 'Worktable manager',
      joinManager: 'Join datasets',
      workspaceName: 'Name',
      workspaceSources: 'Sources',
      workspaceAddSource: 'Append dataset',
      workspaceMapping: 'Column mapping',
      workspaceAppend: 'Append',
      workspacePreview: 'About {rows} rows after append',
      workspaceMoveUp: 'Move up',
      workspaceMoveDown: 'Move down',
      workspaceRemove: 'Remove',
      workspaceNoWorktable: 'No worktable yet; append an Excel selection first.',
      joinLeft: 'Left dataset',
      joinRight: 'Right dataset',
      joinLeftKey: 'Left key',
      joinRightKey: 'Right key',
      joinHow: 'Join type',
      joinInner: 'Inner',
      joinLeftJoin: 'Left',
      joinOuter: 'Outer',
      joinCreate: 'Create joined dataset',
      joinColumns: 'Keep columns (comma separated; empty = all)',
      refreshSource: 'Refresh source',
      refreshed: 'Source refreshed',
      sourceStale: 'source changed',
      memory: 'Memory',
      truncatedNote: 'The file exceeds the row limit; only the first {rows} rows are loaded.',
      filter: 'Filter',
      filterPlaceholder: "Filter, e.g. value > 50 and channel = 'A1'",
      apply: 'Apply',
      clear: 'Clear',
      filteredNote: '{total} rows after filtering',
      tables: 'Tables',
      primary: 'Primary',
      recent: 'Recent',
      clearRecent: 'Clear',
      fileMissing: 'Missing',
      pickFolder: 'Pick folder',
      pickFile: 'Pick file',
      dropHint: 'You can also drop a file onto this panel',
      folder: 'Folder',
      noSupportedFiles: 'No supported files in this folder',
      importing: 'Importing…',
      imported: 'Imported {name}',
      uploadUnsupported: 'Unsupported file type',
      uploadTooLarge: 'The file is larger than {mb} MB; open it by path instead',
    }

    const LAYOUT_KEY = 'dsh-data-console:layout'
    const SIDEBAR_MIN = 280
    const SIDEBAR_MAX = 560

    /**
     * Height reserved by the desktop window controls (0 on plain web).
     * @returns {number} inset in pixels.
     */
    function titlebarInset() {
      const candidates = [document.documentElement, document.body, document.querySelector('[data-windows-titlebar]')]
      const carrier = candidates.find(element => element !== null && element.hasAttribute('data-windows-titlebar'))
      if (carrier !== undefined) {
        const raw = getComputedStyle(carrier).getPropertyValue('--dsh-windows-titlebar-height').trim()
        const pixels = Number.parseFloat(raw)
        if (Number.isFinite(pixels) && pixels > 0) return pixels
        const area = navigator.windowControlsOverlay
        if (area !== undefined && typeof area.getTitlebarAreaRect === 'function') {
          const rect = area.getTitlebarAreaRect()
          if (rect !== null && rect.height > 0) return rect.height
        }
        return 42
      }
      return 0
    }

    /**
     * Keep the docked width usable on the current viewport.
     * @param {unknown} value - candidate width.
     * @returns {number} clamped width.
     */
    function clampSidebarWidth(value) {
      const max = Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, Math.round(window.innerWidth * 0.5)))
      return Math.max(Math.min(SIDEBAR_MIN, max), Math.min(max, Math.round(Number(value) || 380)))
    }

    /**
     * Read the persisted dialog/sidebar layout.
     * @returns {{mode: string, x: number|null, y: number|null, width: number}} layout.
     */
    function loadLayout() {
      const fallback = { mode: 'dialog', x: null, y: null, width: 380 }
      try {
        const raw = window.localStorage.getItem(LAYOUT_KEY)
        if (raw === null) return fallback
        const parsed = JSON.parse(raw)
        return {
          mode: parsed.mode === 'sidebar' ? 'sidebar' : 'dialog',
          x: Number.isFinite(parsed.x) ? parsed.x : null,
          y: Number.isFinite(parsed.y) ? parsed.y : null,
          width: clampSidebarWidth(parsed.width),
        }
      } catch {
        return fallback
      }
    }

    /**
     * Tiny external store with a hook face.
     * @param {object} initial - initial state.
     * @returns {{use: Function, get: Function, set: Function}} the store.
     */
    function createStore(initial) {
      let state = initial
      const listeners = new Set()
      const subscribe = (listener) => {
        listeners.add(listener)
        return () => listeners.delete(listener)
      }
      const use = () => useSyncExternalStore(subscribe, () => state, () => state)
      const set = (patch) => {
        state = typeof patch === 'function' ? patch(state) : { ...state, ...patch }
        for (const listener of listeners) listener()
      }
      return { use, get: () => state, set }
    }

    const store = createStore({
      open: false,
      sessionId: null,
      phase: 'idle',
      error: null,
      meta: null,
      layout: loadLayout(),
      datasets: [],
      selectedId: null,
      view: 'profile',
      profile: null,
      table: null,
      tableLoading: false,
      page: 0,
      sort: null,
      desc: false,
      filterDraft: '',
      tableWhere: '',
      filtered: false,
      query: { sql: 'SELECT * FROM data LIMIT 50', result: null, error: null, running: false },
      queryPage: 0,
      form: { path: '', busy: false, error: null },
      browser: { open: false, dir: null, parent: null, entries: [], loading: false, error: null },
      folder: { name: '', entries: [], error: null },
      dropBusy: false,
      chart: {
        spec: { type: 'line', x: '', y: '', y2: '', group: '', size: '', open: '', high: '', low: '', close: '', agg: 'mean', bins: 20 },
        data: null,
        loading: false,
        error: null,
        saved: null,
        hidden: [],
      },
      figure: {
        spec: {
          kind: 'bar', x: '', y: '', group: '', low: '', high: '', labelCol: '',
          thresholdP: 0.05, thresholdFc: 1, nullValue: 0,
          sigFrom: '', sigTo: '', sigText: '', sigMode: 'manual', sigStrategy: 'control', sigControl: '', sigAdjust: 'none',
          sharedLegend: false, sharedX: false, sharedY: false,
          qaManual: { claim: false, roles: false, stats: false, exclusions: false, colorblind: false, integrity: false, journal: false, source: false },
          agg: 'mean', spread: 'sem',
          showPoints: true, zscore: false, widthMm: 89, heightMm: 65,
          fontSize: 7, dpi: 600, title: '', name: 'Figure 1', claim: '', preset: 'nature-single',
        },
        data: null,
        loading: false,
        error: null,
        saved: null,
        source: { kind: 'dataset', where: '', sql: null, label: '' },
        sourceProfile: null,
        dataPath: null,
        script: null,
        scriptValidation: null,
        qaReport: null,
        specPath: null,
        library: [],
        capabilities: null,
        panels: [],
        activePanel: 0,
        layout: '1x1',
      },
      settingsView: { open: false, loading: false, data: null, draft: null, defaults: null, saving: false, error: null, saved: false },
      workspace: {
        open: false, tab: 'worktable', loading: false, error: null,
        worktableId: null, columns: [], sources: [], name: '',
        sourceId: '', sourceColumns: [], mapping: {},
        left: '', right: '', leftKey: '', rightKey: '', how: 'inner', joinName: '', joinColumns: '',
        leftColumns: [], rightColumns: [],
      },
      status: null,
    })

    /**
     * Update and persist the dialog/sidebar layout.
     * @param {object} patch - layout fields to merge.
     * @returns {void}
     */
    function setLayout(patch) {
      store.set(state => ({ ...state, layout: { ...state.layout, ...patch } }))
      try {
        window.localStorage.setItem(LAYOUT_KEY, JSON.stringify(store.get().layout))
      } catch {
        // Layout persistence is best effort.
      }
    }

    /**
     * Call one Host route and unwrap the { ok, ... } envelope.
     * @param {string} path - route path.
     * @param {object} [init] - fetch init.
     * @returns {Promise<object>} the response body.
     */
    async function api(path, init) {
      const response = await window.fetch(path, {
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        ...init,
      })
      let body = null
      try {
        body = await response.json()
      } catch {
        body = null
      }
      if (!response.ok || body === null || body.ok === false) {
        const message = body?.error?.message ?? `HTTP ${response.status}`
        throw new Error(message)
      }
      return body
    }

    /**
     * Reload the dataset list from the Host.
     * @returns {Promise<object | undefined>} the fresh meta.
     */
    async function refreshMeta() {
      try {
        const sessionId = store.get().sessionId
        const suffix = sessionId === null || sessionId === '' ? '' : `?sessionId=${encodeURIComponent(sessionId)}`
        const meta = await api(`/api/data-console/meta${suffix}`)
        store.set((state) => {
          const stillThere = meta.datasets.some(entry => entry.id === state.selectedId)
          const selectedId = stillThere ? state.selectedId : (meta.datasets[0]?.id ?? null)
          return {
            ...state,
            meta,
            datasets: meta.datasets,
            selectedId,
            phase: 'ready',
            error: null,
          }
        })
        return meta
      } catch (error) {
        store.set((state) => ({ ...state, phase: 'error', error: error.message }))
        return undefined
      }
    }

    /**
     * Load the profile of one dataset.
     * @param {string} id - dataset id.
     * @returns {Promise<void>}
     */
    async function loadProfile(id) {
      if (id === null) {
        store.set((state) => ({ ...state, profile: null }))
        return
      }
      try {
        const body = await api(`/api/data-console/profile?id=${encodeURIComponent(id)}`)
        store.set((state) => (state.selectedId === id ? { ...state, profile: body.profile } : state))
        ensureChartSpec(body.profile)
        ensureFigureSpec(body.profile)
      } catch (error) {
        store.set((state) => ({ ...state, status: error.message }))
      }
    }

    /**
     * Open a workbook handed over by another plugin (for example the XLSX
     * restricted editor). The editor may pass a dataset id it already opened,
     * or a path for this panel to open itself.
     * @param {object} detail - { sessionId, datasetId?, path?, baseDir?, sheet? }
     * @returns {Promise<void>}
     */
    async function openFromEditor(detail) {
      if (detail === null || typeof detail !== 'object') return
      const sessionId = typeof detail.sessionId === 'string' ? detail.sessionId : null
      let datasetId = typeof detail.datasetId === 'string' ? detail.datasetId : null
      store.set((state) => ({ ...state, open: true, sessionId, phase: 'loading', error: null, status: null }))
      if (datasetId === null && typeof detail.path === 'string' && detail.path !== '') {
        try {
          const body = await api('/api/data-console/open', {
            method: 'POST',
            body: JSON.stringify({
              path: detail.path,
              baseDir: detail.baseDir,
              sheet: detail.sheet,
              sessionId,
            }),
          })
          datasetId = body.dataset?.id ?? null
        } catch (error) {
          store.set((state) => ({ ...state, phase: 'error', error: error.message }))
          return
        }
      }
      await refreshMeta()
      if (datasetId !== null) {
        store.set((state) => ({ ...state, selectedId: datasetId }))
        await loadProfile(datasetId)
      }
    }

    /**
     * Load one page of rows, optionally filtered by a SQL WHERE clause.
     * @param {string} id - dataset id.
     * @param {number} page - zero-based page.
     * @param {string | null} sort - sort column.
     * @param {boolean} desc - descending order.
     * @param {string} [where] - filter expression; omit to keep the current one.
     * @returns {Promise<void>}
     */
    async function loadTable(id, page, sort, desc, where) {
      if (id === null) return
      const filter = where === undefined ? store.get().tableWhere : where
      store.set((state) => ({
        ...state,
        tableLoading: true,
        page,
        sort: sort ?? null,
        desc: Boolean(desc),
        tableWhere: filter,
      }))
      try {
        const params = new URLSearchParams({
          id,
          offset: String(page * PAGE_SIZE),
          limit: String(PAGE_SIZE),
        })
        if (sort) {
          params.set('sort', sort)
          params.set('dir', desc ? 'desc' : 'asc')
        }
        if (filter) params.set('where', filter)
        const body = await api(`/api/data-console/preview?${params.toString()}`)
        store.set((state) => (state.selectedId === id ? { ...state, table: body, tableLoading: false, filtered: Boolean(body.filtered) } : { ...state, tableLoading: false }))
      } catch (error) {
        store.set((state) => ({ ...state, tableLoading: false, status: error.message }))
      }
    }

    /**
     * Apply an opened/uploaded dataset to the panel state.
     * @param {{ dataset: object, profile: object }} body - Host response.
     * @returns {void}
     */
    function adoptOpened(body) {
      store.set((state) => ({
        ...state,
        form: { path: '', busy: false, error: null },
        selectedId: body.dataset.id,
        profile: body.profile,
        table: null,
        page: 0,
        view: 'profile',
        filterDraft: '',
        tableWhere: '',
        filtered: false,
        settingsView: { ...state.settingsView, open: false },
        chart: {
          ...state.chart,
          data: null,
          error: null,
          saved: null,
          hidden: [],
          spec: {
            ...state.chart.spec,
            type: state.meta?.settings?.defaultChartType ?? state.chart.spec.type,
            agg: state.meta?.settings?.defaultAgg ?? state.chart.spec.agg,
            group: '',
          },
        },
        figure: {
          ...state.figure,
          data: null,
          error: null,
          saved: null,
          source: { kind: 'dataset', where: '', sql: null, label: body.dataset.name },
          sourceProfile: null,
          dataPath: null,
          qaManual: { claim: false, roles: false, stats: false, exclusions: false, colorblind: false, integrity: false, journal: false, source: false },
          script: null,
          scriptValidation: null,
          qaReport: null,
          specPath: null,
          panels: [],
          activePanel: 0,
          layout: '1x1',
        },
        status: { key: 'opened', params: { name: body.dataset.name, rows: body.dataset.rows.toLocaleString() } },
        phase: 'ready',
      }))
      ensureChartSpec(body.profile)
      ensureFigureSpec(body.profile)
    }

    /**
     * Open one dataset by path.
     * @param {string} path - path typed in the panel.
     * @returns {Promise<void>}
     */
    async function openDataset(path) {
      if (path.trim() === '') return
      store.set((state) => ({ ...state, form: { ...state.form, busy: true, error: null } }))
      try {
        const baseDir = store.get().meta?.baseDir ?? ''
        const body = await api('/api/data-console/open', {
          method: 'POST',
          body: JSON.stringify({ path, baseDir, sessionId: store.get().sessionId }),
        })
        adoptOpened(body)
        await refreshMeta()
      } catch (error) {
        store.set((state) => ({ ...state, form: { ...state.form, busy: false, error: error.message } }))
      }
    }

    /**
     * List one directory in the picker.
     * @param {string} dir - absolute directory, or an empty string for the Host default.
     * @returns {Promise<void>}
     */
    async function browseTo(dir) {
      store.set((state) => ({ ...state, browser: { ...state.browser, open: true, loading: true, error: null } }))
      try {
        const body = await api(`/api/data-console/browse?dir=${encodeURIComponent(dir === null || dir === undefined ? '' : dir)}`)
        store.set((state) => ({
          ...state,
          browser: { open: true, dir: body.dir, parent: body.parent, entries: body.entries, loading: false, error: null },
        }))
      } catch (error) {
        store.set((state) => ({ ...state, browser: { ...state.browser, loading: false, error: error.message } }))
      }
    }

    /** Close the picker. */
    function closeBrowser() {
      store.set((state) => ({ ...state, browser: { ...state.browser, open: false, error: null } }))
    }

    /** Toggle the picker, starting from the Host base directory. */
    function toggleBrowser() {
      const state = store.get()
      if (state.browser.open) {
        closeBrowser()
        return
      }
      void browseTo(state.meta?.baseDir ?? '')
    }

    /**
     * @param {number} bytes - file size.
     * @returns {string} a short human size.
     */
    function formatSize(bytes) {
      if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return ''
      if (bytes < 1024) return `${bytes} B`
      if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
      return `${(bytes / 1048576).toFixed(1)} MB`
    }

    /**
     * Pick usable default axes for a profile without overwriting valid choices.
     * @param {object | null} profile - column profile.
     * @returns {void}
     */
    function ensureChartSpec(profile) {
      if (profile === null || profile === undefined) return
      const columns = profile.columns ?? []
      const names = columns.map(column => column.name)
      if (names.length === 0) return
      const numeric = columns.filter(column => /int|float|decimal|number/i.test(String(column.dtype))).map(column => column.name)
      const time = columns.find(column => /datetime/i.test(String(column.dtype)))
      const current = store.get().chart.spec
      const categorical = columns.filter(column => (
        column.unique !== null && column.unique !== undefined && column.unique > 1 && column.unique <= 30
        && !/int|float|decimal|number|datetime/i.test(String(column.dtype))
      )).map(column => column.name)
      const x = names.includes(current.x)
        ? current.x
        : (categorical[0] ?? (time !== undefined ? time.name : names[0]))
      const y = numeric.includes(current.y) && current.y !== x
        ? current.y
        : (numeric.find(name => name !== x) ?? '')
      const group = names.includes(current.group) ? current.group : ''
      const y2 = numeric.includes(current.y2) && current.y2 !== x && current.y2 !== y
        ? current.y2
        : (numeric.find(name => name !== x && name !== y) ?? '')
      const ohlc = {}
      for (const key of ['open', 'high', 'low', 'close']) {
        const used = Object.values(ohlc)
        ohlc[key] = numeric.includes(current[key])
          ? current[key]
          : (numeric.find(name => name !== x && name !== y && name !== y2 && !used.includes(name)) ?? '')
      }
      const size = numeric.includes(current.size) && current.size !== x && current.size !== y && current.size !== current.y2
        ? current.size
        : (numeric.find(name => name !== x && name !== y && name !== y2 && !Object.values(ohlc).includes(name)) ?? '')
      if (x !== current.x || y !== current.y || y2 !== current.y2 || group !== current.group
        || size !== current.size || Object.keys(ohlc).some(key => ohlc[key] !== current[key])) {
        store.set(state => ({ ...state, chart: { ...state.chart, spec: { ...state.chart.spec, x, y, y2, group, size, ...ohlc } } }))
      }
    }

    /**
     * Update one chart-spec field.
     * @param {object} patch - fields to merge.
     * @returns {void}
     */
    function setChartSpec(patch) {
      store.set(state => ({ ...state, chart: { ...state.chart, spec: { ...state.chart.spec, ...patch } } }))
    }

    const FIGURE_PANEL_KEYS = ['kind', 'x', 'y', 'group', 'low', 'high', 'labelCol', 'thresholdP', 'thresholdFc', 'nullValue', 'sigMode', 'sigStrategy', 'sigControl', 'sigAdjust', 'sigFrom', 'sigTo', 'sigText', 'agg', 'spread', 'showPoints', 'zscore', 'title', 'annotation']
    const FIGURE_SHARED_KEYS = new Set(['name', 'widthMm', 'heightMm', 'fontSize', 'dpi', 'preset', 'claim', 'layout', 'datasetId', 'datasetName', 'sharedLegend', 'sharedX', 'sharedY', 'qaManual'])

    /**
     * Strip document-level fields from a panel before merging it into the spec.
     * @param {object} panel - panel fields.
     * @returns {object} panel-only fields.
     */
    function panelOnly(panel) {
      return Object.fromEntries(Object.entries(panel ?? {}).filter(([key]) => !FIGURE_SHARED_KEYS.has(key)))
    }

    /**
     * Pick usable defaults for the active scientific figure panel.
     * @param {object | null} profile - column profile.
     * @returns {void}
     */
    function ensureFigureSpec(profile) {
      if (profile === null || profile === undefined) return
      const columns = profile.columns ?? []
      const names = columns.map(column => column.name)
      if (names.length === 0) return
      const numeric = columns.filter(column => /int|float|decimal|number/i.test(String(column.dtype))).map(column => column.name)
      const categorical = columns.filter(column => (
        column.unique !== null && column.unique !== undefined && column.unique > 1 && column.unique <= 30
        && !/int|float|decimal|number|datetime/i.test(String(column.dtype))
      )).map(column => column.name)
      store.set((state) => {
        const active = Math.min(state.figure.activePanel, Math.max(0, state.figure.panels.length - 1))
        const current = state.figure.panels[active] ?? state.figure.spec
        const x = names.includes(current.x) ? current.x : (categorical[0] ?? names[0])
        const y = numeric.includes(current.y) && current.y !== x ? current.y : (numeric.find(name => name !== x) ?? '')
        const group = names.includes(current.group) && current.group !== x && current.group !== y ? current.group : ''
        const low = numeric.includes(current.low) && current.low !== x ? current.low : (numeric.find(name => name !== x && name !== y) ?? '')
        const high = numeric.includes(current.high) && current.high !== x ? current.high : (numeric.find(name => name !== x && name !== y && name !== low) ?? '')
        const labelCol = names.includes(current.labelCol) ? current.labelCol : ''
        const panel = { ...current, x, y, group, low, high, labelCol, label: current.label ?? 'a' }
        const panels = state.figure.panels.length === 0
          ? [panel]
          : state.figure.panels.map((entry, index) => (index === active ? panel : entry))
        return {
          ...state,
          figure: {
            ...state.figure,
            activePanel: active,
            panels,
            spec: { ...state.figure.spec, ...panelOnly(panel) },
          },
        }
      })
    }

    /**
     * Update shared figure fields and the active panel.
     * @param {object} patch - fields to merge.
     * @returns {void}
     */
    function setFigureSpec(patch) {
      const panelPatch = Object.fromEntries(Object.entries(patch).filter(([key]) => FIGURE_PANEL_KEYS.includes(key)))
      store.set((state) => {
        const active = Math.min(state.figure.activePanel, Math.max(0, state.figure.panels.length - 1))
        const base = state.figure.panels[active] ?? { ...state.figure.spec, label: 'a' }
        const panels = state.figure.panels.length === 0
          ? [{ ...base, ...panelPatch }]
          : state.figure.panels.map((entry, index) => (index === active ? { ...entry, ...panelPatch } : entry))
        return {
          ...state,
          figure: {
            ...state.figure,
            activePanel: active,
            panels,
            spec: { ...state.figure.spec, ...patch },
          },
        }
      })
    }

    /**
     * Select the layout template and ensure enough panels exist.
     * @param {string} layout - 1x1, 1x2, 2x1, 2x2, 1x3, 2x3 or hero.
     * @returns {void}
     */
    function setFigureLayout(layout) {
      const counts = { '1x1': 1, '1x2': 2, '2x1': 2, '2x2': 4, '1x3': 3, '2x3': 6, hero: 3 }
      const count = counts[layout] ?? 1
      store.set((state) => {
        const current = state.figure.panels.length > 0 ? state.figure.panels : [{ ...state.figure.spec, label: 'a' }]
        const panels = [...current]
        while (panels.length < count) {
          const template = panels[panels.length - 1] ?? state.figure.spec
          panels.push({
            ...template,
            label: String.fromCharCode(97 + panels.length),
            title: '',
            annotation: '',
          })
        }
        const active = Math.min(state.figure.activePanel, panels.length - 1)
        const wide = count > 1 && Number(state.figure.spec.widthMm) <= 100
          ? { widthMm: 183, heightMm: 90, preset: 'nature-double' }
          : {}
        return {
          ...state,
          figure: {
            ...state.figure,
            layout,
            panels,
            activePanel: active,
            spec: { ...state.figure.spec, ...panelOnly(panels[active]), ...wide },
          },
        }
      })
    }

    /**
     * Select one panel for editing.
     * @param {number} index - panel index.
     * @returns {void}
     */
    function setActiveFigurePanel(index) {
      store.set((state) => {
        const panels = state.figure.panels
        if (panels.length === 0) return state
        const active = Math.max(0, Math.min(index, panels.length - 1))
        return {
          ...state,
          figure: { ...state.figure, activePanel: active, spec: { ...state.figure.spec, ...panelOnly(panels[active]) }, data: null },
        }
      })
    }

    /**
     * Add one panel and select a layout that fits it.
     * @returns {void}
     */
    function addFigurePanel() {
      store.set((state) => {
        const panels = state.figure.panels.length > 0 ? state.figure.panels : [{ ...state.figure.spec, label: 'a' }]
        const template = panels[state.figure.activePanel] ?? panels[panels.length - 1] ?? state.figure.spec
        const next = panels.concat([{
          ...template,
          label: String.fromCharCode(97 + panels.length),
          title: '',
          annotation: '',
        }])
        const layout = next.length <= 1 ? '1x1' : next.length === 2 ? '1x2' : next.length === 3 ? '1x3' : next.length === 4 ? '2x2' : '2x3'
        const wide = next.length > 1 && Number(state.figure.spec.widthMm) <= 100
          ? { widthMm: 183, heightMm: 90, preset: 'nature-double' }
          : {}
        return {
          ...state,
          figure: {
            ...state.figure,
            layout,
            panels: next,
            activePanel: next.length - 1,
            spec: { ...state.figure.spec, ...panelOnly(next[next.length - 1]), ...wide },
            data: null,
          },
        }
      })
    }

    /**
     * Remove the active panel, keeping at least one.
     * @returns {void}
     */
    function removeFigurePanel() {
      store.set((state) => {
        if (state.figure.panels.length <= 1) return state
        const panels = state.figure.panels.filter((_, index) => index !== state.figure.activePanel)
        const active = Math.min(state.figure.activePanel, panels.length - 1)
        return {
          ...state,
          figure: {
            ...state.figure,
            panels,
            activePanel: active,
            spec: { ...state.figure.spec, ...panelOnly(panels[active]) },
            data: null,
          },
        }
      })
    }

    /**
     * Apply a journal layout preset.
     * @param {string} preset - preset id.
     * @returns {void}
     */
    function setFigurePreset(preset) {
      const sizes = {
        'nature-single': { widthMm: 89, heightMm: 65, fontSize: 7 },
        'nature-double': { widthMm: 183, heightMm: 90, fontSize: 7 },
        'nature-120': { widthMm: 120, heightMm: 90, fontSize: 7 },
        'science-single': { widthMm: 57, heightMm: 60, fontSize: 7 },
        'cell-single': { widthMm: 85, heightMm: 60, fontSize: 7 },
        'cell-double': { widthMm: 174, heightMm: 90, fontSize: 7 },
        'ieee-single': { widthMm: 88.9, heightMm: 60, fontSize: 8 },
        'ieee-double': { widthMm: 180, heightMm: 100, fontSize: 8 },
      }
      const size = sizes[preset]
      if (size === undefined) {
        setFigureSpec({ preset })
        return
      }
      setFigureSpec({ preset, ...size })
    }

    /**
     * Load the profile for a table-filter/SQL figure source.
     * @param {object} source - source descriptor.
     * @returns {Promise<void>}
     */
    async function loadFigureSource(source) {
      const state = store.get()
      if (state.selectedId === null) return
      store.set(current => ({ ...current, figure: { ...current.figure, source, loading: true, error: null, data: null, dataPath: null, sourceProfile: null } }))
      try {
        const body = await api('/api/data-console/figure/source', {
          method: 'POST',
          body: JSON.stringify({ dataset: state.selectedId, sessionId: state.sessionId, source }),
        })
        store.set(current => ({ ...current, figure: { ...current.figure, loading: false, source, sourceProfile: body.profile, error: null } }))
        ensureFigureSpec(body.profile)
      } catch (error) {
        store.set(current => ({ ...current, figure: { ...current.figure, loading: false, error: error.message } }))
      }
    }

    /**
     * Use the whole selected dataset as the figure source.
     * @returns {void}
     */
    function useDatasetFigureSource() {
      const state = store.get()
      const selected = state.datasets.find(entry => entry.id === state.selectedId)
      store.set(current => ({
        ...current,
        figure: {
          ...current.figure,
          source: { kind: 'dataset', where: '', sql: null, label: selected?.name ?? '' },
          sourceProfile: null,
          data: null,
          dataPath: null,
          error: null,
        },
      }))
      ensureFigureSpec(state.profile)
    }

    /**
     * Use the table's applied filter as the figure source.
     * @returns {void}
     */
    function useTableFigureSource() {
      const state = store.get()
      const selected = state.datasets.find(entry => entry.id === state.selectedId)
      const source = {
        kind: state.tableWhere ? 'table' : 'dataset',
        where: state.tableWhere ?? '',
        sql: null,
        label: state.tableWhere ? `${selected?.name ?? ''} · filter: ${state.tableWhere}` : (selected?.name ?? ''),
      }
      store.set(current => ({ ...current, view: 'figure' }))
      if (source.kind === 'dataset') {
        store.set(current => ({ ...current, figure: { ...current.figure, source, sourceProfile: null, data: null, dataPath: null } }))
        ensureFigureSpec(state.profile)
      } else {
        void loadFigureSource(source)
      }
    }

    /**
     * Use the current SQL statement/result as the figure source.
     * @returns {void}
     */
    function useSqlFigureSource() {
      const state = store.get()
      const selected = state.datasets.find(entry => entry.id === state.selectedId)
      const source = {
        kind: 'sql',
        where: '',
        sql: state.query.sql,
        label: `${selected?.name ?? ''} · SQL`,
      }
      store.set(current => ({ ...current, view: 'figure' }))
      void loadFigureSource(source)
    }

    /**
     * Build the document payload sent to the renderer.
     * @param {object} figure - figure state.
     * @returns {object} shared spec plus panels.
     */
    function figureDocument(figure) {
      const source = figure.panels.length > 0 ? figure.panels : [figure.spec]
      const panels = source.map((panel, index) => ({ ...panel, label: panel.label ?? String.fromCharCode(97 + index) }))
      return { ...figure.spec, layout: figure.layout, panels }
    }

    /**
     * Render the current scientific figure preview.
     * @returns {Promise<void>}
     */
    async function generateFigure() {
      const state = store.get()
      if (state.selectedId === null) return
      store.set(current => ({ ...current, figure: { ...current.figure, loading: true, error: null, data: null, saved: null, dataPath: null } }))
      try {
        const data = await api('/api/data-console/figure/render', {
          method: 'POST',
          body: JSON.stringify({
            dataset: state.selectedId,
            sessionId: state.sessionId,
            source: state.figure.source,
            spec: figureDocument(state.figure),
          }),
        })
        store.set(current => ({ ...current, figure: { ...current.figure, loading: false, data, error: null } }))
      } catch (error) {
        store.set(current => ({ ...current, figure: { ...current.figure, loading: false, error: error.message, data: null } }))
      }
    }

    /**
     * Export the current figure and its source data.
     * @param {string} format - svg, pdf, png or tiff.
     * @returns {Promise<void>}
     */
    async function exportFigure(format) {
      const state = store.get()
      if (state.selectedId === null) return
      store.set(current => ({ ...current, figure: { ...current.figure, loading: true, error: null } }))
      try {
        const data = await api('/api/data-console/figure/export', {
          method: 'POST',
          body: JSON.stringify({
            dataset: state.selectedId,
            sessionId: state.sessionId,
            source: state.figure.source,
            spec: figureDocument(state.figure),
            format,
          }),
        })
        store.set(current => ({
          ...current,
          figure: {
            ...current.figure,
            loading: false,
            saved: data.path,
            dataPath: data.sourcePath,
            ...(data.stats?.qa?.pdfImages !== undefined && current.figure.data
              ? { data: { ...current.figure.data, stats: { ...current.figure.data.stats, qa: data.stats.qa } } }
              : {}),
            error: null,
          },
        }))
      } catch (error) {
        store.set(current => ({ ...current, figure: { ...current.figure, loading: false, error: error.message } }))
      }
    }

    /**
     * Save the current figure spec in the data-console state directory.
     * @returns {Promise<void>}
     */
    async function saveFigureSpec() {
      const state = store.get()
      if (state.selectedId === null) return
      const selected = state.datasets.find(entry => entry.id === state.selectedId)
      const spec = {
        ...figureDocument(state.figure),
        source: state.figure.source,
        datasetId: state.selectedId,
        datasetName: selected?.name ?? '',
        datasetPath: selected?.path ?? '',
        datasetSheet: selected?.sheet ?? null,
      }
      try {
        const saved = await api('/api/data-console/figure/save', {
          method: 'POST',
          body: JSON.stringify({ name: state.figure.spec.name, spec }),
        })
        store.set(current => ({ ...current, figure: { ...current.figure, specPath: saved.path, error: null } }))
        await loadFigureLibrary()
      } catch (error) {
        store.set(current => ({ ...current, figure: { ...current.figure, error: error.message } }))
      }
    }

    /**
     * Export a standalone Python reproduction script.
     * @returns {Promise<void>}
     */
    async function exportFigureScript() {
      const state = store.get()
      if (state.selectedId === null) return
      store.set(current => ({ ...current, figure: { ...current.figure, loading: true, error: null } }))
      try {
        const data = await api('/api/data-console/figure/script', {
          method: 'POST',
          body: JSON.stringify({
            dataset: state.selectedId,
            sessionId: state.sessionId,
            source: state.figure.source,
            spec: figureDocument(state.figure),
          }),
        })
        store.set(current => ({ ...current, figure: { ...current.figure, loading: false, script: data.path, dataPath: data.dataPath, scriptValidation: null, error: null } }))
        try {
          const validation = await api('/api/data-console/figure/validate', {
            method: 'POST',
            body: JSON.stringify({ path: data.path }),
          })
          store.set(current => ({ ...current, figure: { ...current.figure, scriptValidation: validation } }))
        } catch (error) {
          store.set(current => ({ ...current, figure: { ...current.figure, scriptValidation: { ok: false, stderr: error.message } } }))
        }
      } catch (error) {
        store.set(current => ({ ...current, figure: { ...current.figure, loading: false, error: error.message } }))
      }
    }

    /**
     * Export a Markdown QA report for the last render.
     * @returns {Promise<void>}
     */
    async function exportFigureQa() {
      const state = store.get()
      const data = state.figure.data
      const qa = data?.stats?.qa
      if (!data || !qa) return
      const panels = data.stats?.panels ?? []
      const manual = state.figure.spec.qaManual ?? {}
      const manualLabels = [
        ['claim', '一句话结论'], ['roles', 'panel 证据角色'], ['stats', '统计检验/误差条'],
        ['exclusions', '排除规则'], ['colorblind', '色盲友好'], ['integrity', '图像完整性'],
        ['journal', '期刊要求'], ['source', 'source data/导出文件'],
      ]
      const manualReady = manualLabels.every(([key]) => manual[key] === true)
      const autoReady = qa.aligned === true && (qa.clippedText ?? 0) === 0
        && (qa.textCollisions ?? 0) === 0 && (qa.tickCollisions ?? 0) === 0
        && (qa.axisConflicts ?? []).every(item => item.severity !== 'error')
        && qa.printedSeverity !== 'error'
        && panels.every(panel => (panel.n ?? 0) > 0)
        && (state.figure.script === null || state.figure.scriptValidation?.ok === true)
      const lines = [
        `# Figure QA — ${state.figure.spec.name || 'Figure'}`,
        '',
        `- QA status: ${autoReady && manualReady ? 'ready' : 'draft'}`,
        `- Automated checks: ${autoReady ? 'passed' : 'not passed'}`,
        `- Manual checklist: ${manualLabels.filter(([key]) => manual[key] === true).length}/${manualLabels.length}`,
        `- Generated: ${new Date().toLocaleString('zh-CN', { hour12: false })}`,
        `- Source: ${state.figure.source?.kind ?? 'dataset'}${state.figure.source?.label ? ` — ${state.figure.source.label}` : ''}`,
        ...(state.figure.source?.where ? [`- Filter: ${state.figure.source.where}`] : []),
        ...(state.figure.source?.sql ? [`- SQL: ${state.figure.source.sql}`] : []),
        `- Layout: ${state.figure.layout}`,
        `- Size: ${data.widthMm} × ${data.heightMm} mm`,
        `- Font: ${state.figure.spec.fontSize} pt`,
        `- Printed font: ${qa.printedPt ?? state.figure.spec.fontSize} pt (${qa.printedSeverity ?? 'unknown'})`,
        `- Height limit: ${qa.heightLimitMm ?? 'none'} mm (${qa.heightSeverity ?? 'unknown'})`,
        `- Color-blind preflight: ${qa.colorblind?.status ?? 'not checked'}${qa.colorblind?.riskPairs?.length ? ` (${qa.colorblind.riskPairs.length} CVD risky pairs)` : ''}${qa.colorblind?.grayscaleRiskPairs?.length ? ` (${qa.colorblind.grayscaleRiskPairs.length} grayscale risky pairs)` : ''}`,
        ...(qa.pdfImages !== undefined ? [`- PDF raster objects: ${qa.pdfImages}; embedded font files: ${qa.pdfEmbeddedFonts ?? 0}`] : []),
        `- Bitmap dpi: ${state.figure.spec.dpi ?? 600}`,
        `- Panels: ${qa.panelCount} (${(qa.labels ?? []).join('/')})`,
        `- Aligned: ${qa.aligned ? 'yes' : 'no'}`,
        `- Shared legend: ${qa.sharedLegend ? 'yes' : 'no'}`,
        `- Shared axes: X=${qa.sharedAxes?.x ? 'yes' : 'no'}, Y=${qa.sharedAxes?.y ? 'yes' : 'no'}`,
        `- Clipped text: ${qa.clippedText ?? 0}`,
        `- Text collisions: ${qa.textCollisions ?? 0}`,
        `- Tick collisions: ${qa.tickCollisions ?? 0}`,
        `- Bundle validation: ${state.figure.scriptValidation?.ok ? 'passed' : 'not run/failed'}`,
        '',
        '## Warnings',
        '',
        ...(qa.warnings?.length ? qa.warnings.map(item => `- ${item}`) : ['- none']),
        '',
        '## Axis conflicts',
        '',
        ...(qa.axisConflicts?.length
          ? qa.axisConflicts.map(item => `- ${item.axis}: ${item.reason} (${item.severity})`)
          : ['- none']),
        '',
        '## Manual checklist',
        '',
        ...manualLabels.map(([key, label]) => `- [${manual[key] === true ? 'x' : ' '}] ${label}`),
        '',
        '## Panels',
        '',
        ...panels.flatMap((panel, index) => [
          `### ${(qa.labels ?? [])[index] ?? index + 1}`,
          '',
          `- Kind: ${panel.kind}`,
          `- n: ${panel.n}`,
          `- Center/spread: ${panel.center} / ${panel.spread}`,
          `- Automatic significance: ${panel.autoSignificance.significant}/${panel.autoSignificance.tests} pairs (${panel.autoSignificance.strategy ?? 'control'}, ${panel.autoSignificance.adjust ?? 'none'})`,
          ...(panel.autoSignificance.limited ? ['- Category subset used for automatic significance'] : []),
          '',
        ]),
      ]
      try {
        const result = await api('/api/data-console/save-text', {
          method: 'POST',
          body: JSON.stringify({
            text: lines.join('\n'),
            name: `${state.figure.spec.name || 'figure'}-QA`,
            extension: 'md',
          }),
        })
        store.set(current => ({ ...current, figure: { ...current.figure, qaReport: result.path } }))
      } catch (error) {
        store.set(current => ({ ...current, figure: { ...current.figure, error: error.message } }))
      }
    }

    /**
     * Refresh the Python figure-rendering capability status.
     * @returns {Promise<void>}
     */
    async function loadFigureCapabilities() {
      try {
        const capabilities = await api('/api/data-console/figure/capabilities')
        store.set(current => ({ ...current, figure: { ...current.figure, capabilities } }))
      } catch {
        // Capability status is advisory; the render call still reports its own error.
      }
    }

    /**
     * Refresh the saved-figure list.
     * @returns {Promise<void>}
     */
    async function loadFigureLibrary() {
      try {
        const data = await api('/api/data-console/figure/list')
        store.set(current => ({ ...current, figure: { ...current.figure, library: data.figures ?? [] } }))
      } catch (error) {
        store.set(current => ({ ...current, figure: { ...current.figure, error: error.message } }))
      }
    }

    /**
     * Load one saved figure spec.
     * @param {string} id - figure id.
     * @returns {Promise<void>}
     */
    async function loadSavedFigure(id) {
      if (!id) return
      try {
        const data = await api(`/api/data-console/figure/load?id=${encodeURIComponent(id)}`)
        const loaded = data.spec ?? {}
        const current = store.get()
        let targetId = typeof loaded.datasetId === 'string' && loaded.datasetId
          ? loaded.datasetId
          : current.selectedId
        let target = current.datasets.find(entry => entry.id === targetId)
        let profile = current.profile
        if (target === undefined && typeof loaded.datasetPath === 'string' && loaded.datasetPath) {
          try {
            const opened = await api('/api/data-console/open', {
              method: 'POST',
              body: JSON.stringify({
                path: loaded.datasetPath,
                baseDir: current.meta?.baseDir ?? '',
                sheet: loaded.datasetSheet ?? null,
                sessionId: current.sessionId,
              }),
            })
            await refreshMeta()
            targetId = opened.dataset.id
            target = store.get().datasets.find(entry => entry.id === targetId)
            profile = opened.profile
          } catch (error) {
            throw new Error(`cannot reopen ${loaded.datasetPath}: ${error.message}`)
          }
        }
        if (target === undefined) {
          throw new Error(`dataset is not open: ${loaded.datasetName ?? targetId}`)
        }
        if (targetId !== current.selectedId || profile === null) {
          const body = await api(`/api/data-console/profile?id=${encodeURIComponent(targetId)}`)
          profile = body.profile
        }
        const panels = Array.isArray(loaded.panels) && loaded.panels.length > 0
          ? loaded.panels.map((panel, index) => ({ ...panel, label: panel.label ?? String.fromCharCode(97 + index) }))
          : [{ ...current.figure.spec, ...loaded, label: 'a' }]
        const layout = loaded.layout ?? (panels.length === 1 ? '1x1' : panels.length === 2 ? '1x2' : panels.length === 3 ? '1x3' : '2x2')
        const source = loaded.source ?? { kind: 'dataset', where: '', sql: null, label: loaded.datasetName ?? '' }
        store.set((state) => ({
          ...state,
          selectedId: targetId,
          profile,
          table: null,
          page: 0,
          view: 'figure',
          figure: {
            ...state.figure,
            spec: { ...state.figure.spec, ...loaded, datasetId: targetId, ...panelOnly(panels[0]) },
            panels,
            layout,
            activePanel: 0,
            data: null,
            saved: null,
            source,
            sourceProfile: null,
            dataPath: null,
            script: null,
            scriptValidation: null,
            qaReport: null,
            specPath: data.path ?? null,
            error: null,
          },
        }))
        ensureFigureSpec(profile)
        if (source.kind !== 'dataset') {
          void loadFigureSource(source)
        }
      } catch (error) {
        store.set(current => ({ ...current, figure: { ...current.figure, error: error.message } }))
      }
    }

    /**
     * Copy the current exploratory chart columns into the figure workspace.
     * @returns {void}
     */
    function sendChartToFigure() {
      const state = store.get()
      const chart = state.chart.spec
      const selected = state.datasets.find(entry => entry.id === state.selectedId)
      setFigureSpec({ x: chart.x, y: chart.y, group: chart.group, agg: chart.agg })
      store.set(current => ({
        ...current,
        view: 'figure',
        figure: {
          ...current.figure,
          source: { kind: 'dataset', where: '', sql: null, label: selected?.name ?? '' },
          sourceProfile: null,
        },
      }))
      void loadFigureLibrary()
      if (chart.x && chart.y) void generateFigure()
    }

    /**
     * Hide or show one chart series; `null` shows all.
     * @param {string | null} name - series name.
     * @returns {void}
     */
    function toggleSeries(name) {
      store.set((state) => {
        const hidden = new Set(state.chart.hidden ?? [])
        if (name === null) hidden.clear()
        else if (hidden.has(name)) hidden.delete(name)
        else hidden.add(name)
        return { ...state, chart: { ...state.chart, hidden: [...hidden] } }
      })
    }

    /**
     * Ask the Host for chart data for the current dataset.
     * @returns {Promise<void>}
     */
    async function generateChart() {
      const state = store.get()
      if (state.selectedId === null) return
      store.set(current => ({ ...current, chart: { ...current.chart, loading: true, error: null, saved: null, hidden: [] } }))
      try {
        const data = await api('/api/data-console/chart', {
          method: 'POST',
          body: JSON.stringify({
            dataset: state.selectedId,
            sessionId: state.sessionId,
            spec: store.get().chart.spec,
          }),
        })
        store.set(current => ({ ...current, chart: { ...current.chart, loading: false, data, error: null } }))
      } catch (error) {
        store.set(current => ({ ...current, chart: { ...current.chart, loading: false, error: error.message, data: null } }))
      }
    }

    /**
     * Serialize chart data as long-format CSV.
     * @param {object} data - chart payload.
     * @returns {string} the CSV text.
     */
    function chartCsv(data) {
      const rows = []
      if (data.kind === 'box') {
        rows.push(['name', 'min', 'q1', 'median', 'q3', 'max', 'count'])
        for (const box of data.boxes) rows.push([box.name, box.min, box.q1, box.median, box.q3, box.max, box.count])
      } else if (data.kind === 'heatmap') {
        rows.push(['row', ...data.cols])
        data.rows.forEach((row, index) => rows.push([row, ...data.values[index]]))
      } else if (data.kind === 'pie' || data.kind === 'doughnut') {
        const total = data.total || data.slices.reduce((sum, slice) => sum + slice.value, 0)
        rows.push(['name', 'value', 'percent'])
        for (const slice of data.slices) rows.push([slice.name, slice.value, total ? Math.round((slice.value / total) * 10000) / 100 : 0])
      } else if (data.kind === 'waterfall') {
        rows.push(['name', 'value', 'start', 'end'])
        for (const point of data.points) rows.push([point.name, point.value, point.start, point.end])
      } else if (data.kind === 'pareto') {
        rows.push(['name', 'value', 'cumulativePercent'])
        for (const point of data.points) rows.push([point.name, point.value, point.cumulative])
      } else if (data.kind === 'bubble') {
        rows.push(['series', 'x', 'y', 'size'])
        for (const series of data.series) {
          for (const point of series.points) rows.push([series.name, point.x, point.y, point.size])
        }
      } else if (data.kind === 'treemap') {
        rows.push(['group', 'name', 'value'])
        for (const group of data.groups) {
          for (const leaf of group.leaves) rows.push([group.name, leaf.name, leaf.value])
        }
      } else if (data.kind === 'sunburst') {
        rows.push(['group', 'name', 'value'])
        for (const group of data.groups) {
          for (const leaf of group.leaves) rows.push([group.name, leaf.name, leaf.value])
        }
      } else if (data.kind === 'stock') {
        rows.push(['x', 'open', 'high', 'low', 'close'])
        for (const point of data.points) rows.push([point.x, point.open, point.high, point.low, point.close])
      } else if (data.kind === 'funnel') {
        const total = data.total || data.points.reduce((sum, point) => sum + point.value, 0)
        rows.push(['name', 'value', 'percent'])
        for (const point of data.points) rows.push([point.name, point.value, total ? Math.round((point.value / total) * 10000) / 100 : 0])
      } else {
        rows.push(['series', 'x', 'y'])
        for (const series of data.series) {
          for (const point of series.points) rows.push([series.name, point.x, point.y])
        }
      }
      const escape = (value) => {
        const text = value === null || value === undefined ? '' : String(value)
        return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
      }
      return rows.map(row => row.map(escape).join(',')).join('\n')
    }

    /**
     * Render the chart's SVG to a PNG data URL.
     * @param {SVGSVGElement} svg - live chart node.
     * @returns {Promise<string>} the PNG data URL.
     */
    async function svgToPng(svg) {
      const clone = svg.cloneNode(true)
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
      const xml = new XMLSerializer().serializeToString(clone)
      const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }))
      try {
        const image = new Image()
        await new Promise((resolveImage, rejectImage) => {
          image.onload = resolveImage
          image.onerror = () => rejectImage(new Error('could not rasterize the chart'))
          image.src = url
        })
        const scale = 2
        const width = (svg.viewBox?.baseVal?.width ?? 760) * scale
        const height = (svg.viewBox?.baseVal?.height ?? 360) * scale
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const context = canvas.getContext('2d')
        context.fillStyle = '#ffffff'
        context.fillRect(0, 0, width, height)
        context.drawImage(image, 0, 0, width, height)
        return canvas.toDataURL('image/png')
      } finally {
        URL.revokeObjectURL(url)
      }
    }

    /**
     * Save the current chart as a CSV file in the last folder.
     * @returns {Promise<void>}
     */
    async function saveChartCsv() {      const state = store.get()
      if (state.chart.data === null) return
      const dataset = state.datasets.find(entry => entry.id === state.selectedId)
      const name = `${(dataset?.name ?? 'chart').replace(/\.[^.]+$/, '')}-${state.chart.data.kind}`
      try {
        const body = await api('/api/data-console/save-text', {
          method: 'POST',
          body: JSON.stringify({ name, text: chartCsv(state.chart.data), extension: 'csv' }),
        })
        store.set(current => ({ ...current, chart: { ...current.chart, saved: body.path } }))
      } catch (error) {
        store.set(current => ({ ...current, chart: { ...current.chart, error: error.message } }))
      }
    }

    /**
     * Save the rendered SVG as a PNG file in the last folder.
     * @param {SVGSVGElement | null} svg - live chart node.
     * @returns {Promise<void>}
     */
    async function saveChartPng(svg) {
      if (svg === null || svg === undefined) return
      const state = store.get()
      const dataset = state.datasets.find(entry => entry.id === state.selectedId)
      const name = `${(dataset?.name ?? 'chart').replace(/\.[^.]+$/, '')}-${state.chart.data?.kind ?? 'chart'}`
      try {
        const dataUrl = await svgToPng(svg)
        const body = await api('/api/data-console/save-image', {
          method: 'POST',
          body: JSON.stringify({ name, dataUrl }),
        })
        store.set(current => ({ ...current, chart: { ...current.chart, saved: body.path } }))
      } catch (error) {
        store.set(current => ({ ...current, chart: { ...current.chart, error: error.message } }))
      }
    }

    /**
     * Remove one dataset from the Host registry.
     * @param {string} id - dataset id.
     * @returns {Promise<void>}
     */
    async function closeDataset(id) {
      try {
        await api('/api/data-console/close', { method: 'POST', body: JSON.stringify({ dataset: id }) })
      } catch {
        // A vanished dataset is already closed.
      }
      const meta = await refreshMeta()
      if (meta?.datasets.length === 0) {
        store.set((state) => ({ ...state, profile: null, table: null, selectedId: null }))
      } else {
        await loadProfile(store.get().selectedId)
      }
    }

    /**
     * Clear the recent-files list on the Host.
     * @returns {Promise<void>}
     */
    async function clearRecent() {
      try {
        await api('/api/data-console/recent/clear', { method: 'POST', body: JSON.stringify({}) })
        await refreshMeta()
      } catch (error) {
        store.set((state) => ({ ...state, status: error.message }))
      }
    }

    /**
     * @param {number} ms - epoch milliseconds.
     * @returns {string} a short local date/time label.
     */
    function formatRecentTime(ms) {
      const date = new Date(Number(ms))
      if (Number.isNaN(date.getTime())) return ''
      const pad = (value) => String(value).padStart(2, '0')
      return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
    }

    /**
     * Encode bytes as base64 without a giant spread call.
     * @param {ArrayBuffer} buffer - file bytes.
     * @returns {string} base64 text.
     */
    function toBase64(buffer) {
      const bytes = new Uint8Array(buffer)
      let binary = ''
      const chunk = 0x8000
      for (let index = 0; index < bytes.length; index += chunk) {
        binary += String.fromCharCode(...bytes.subarray(index, index + chunk))
      }
      return btoa(binary)
    }

    /**
     * Upload one browser File to the Host and open the resulting dataset.
     * @param {File} file - dropped or selected file.
     * @returns {Promise<void>}
     */
    async function uploadFile(file) {
      if (file.size > MAX_UPLOAD_MB * 1024 * 1024) {
        store.set(state => ({ ...state, status: t('uploadTooLarge', { mb: MAX_UPLOAD_MB }) }))
        return
      }
      store.set(state => ({ ...state, dropBusy: true, status: { key: 'importing', params: { name: file.name } } }))
      try {
        const buffer = await file.arrayBuffer()
        const body = await api('/api/data-console/upload', {
          method: 'POST',
          body: JSON.stringify({
            name: file.name,
            data: toBase64(buffer),
            sessionId: store.get().sessionId,
          }),
        })
        adoptOpened(body)
        await refreshMeta()
        store.set(state => ({
          ...state,
          dropBusy: false,
          status: { key: 'imported', params: { name: body.dataset.name } },
        }))
      } catch (error) {
        store.set(state => ({ ...state, dropBusy: false, status: error.message }))
      }
    }

    /**
     * Import the first supported file of a drop or picker selection.
     * @param {FileList | File[] | null} files - dropped files.
     * @returns {Promise<void>}
     */
    async function importFiles(files) {
      const list = Array.from(files ?? [])
      const file = list.find(entry => SUPPORTED_EXT.test(entry.name))
      if (file === undefined) {
        if (list.length > 0) store.set(state => ({ ...state, status: t('uploadUnsupported') }))
        return
      }
      await uploadFile(file)
    }

    /**
     * Remember the files of a picked folder for the sidebar list.
     * @param {FileList} files - files from a webkitdirectory input.
     * @returns {void}
     */
    function setFolder(files) {
      const list = Array.from(files ?? [])
      if (list.length === 0) return
      const root = String(list[0].webkitRelativePath ?? '').split('/')[0] || list[0].name
      const entries = list
        .filter(file => SUPPORTED_EXT.test(file.name))
        .map((file) => {
          const parts = String(file.webkitRelativePath ?? file.name).split('/')
          return { file, name: file.name, path: parts.slice(1).join('/') || file.name, size: file.size }
        })
        .sort((left, right) => left.path.localeCompare(right.path))
        .slice(0, 800)
      store.set(state => ({
        ...state,
        folder: { name: root, entries, error: entries.length === 0 ? 'noSupported' : null },
      }))
    }

    /**
     * Show the OS folder picker; the chosen folder's files list in the sidebar.
     * @returns {void}
     */
    function pickFolder() {
      const input = document.createElement('input')
      input.type = 'file'
      input.webkitdirectory = true
      input.multiple = true
      input.addEventListener('change', () => setFolder(input.files), { once: true })
      input.click()
    }

    /**
     * Show the OS file picker and open the chosen file.
     * @returns {void}
     */
    function pickFile() {
      const input = document.createElement('input')
      input.type = 'file'
      input.accept = '.csv,.tsv,.txt,.xlsx,.xlsm,.json'
      input.addEventListener('change', () => { void importFiles(input.files) }, { once: true })
      input.click()
    }

    /**
     * Run the SQL currently in the editor.
     * @returns {Promise<void>}
     */
    async function runQuery() {
      const id = store.get().selectedId
      const sql = store.get().query.sql
      if (id === null || sql.trim() === '') return
      store.set((state) => ({ ...state, query: { ...state.query, running: true, error: null } }))
      try {
        const body = await api('/api/data-console/query', {
          method: 'POST',
          body: JSON.stringify({ dataset: id, sql, limit: 200 }),
        })
        store.set((state) => ({ ...state, queryPage: 0, query: { ...state.query, running: false, result: body, error: null } }))
      } catch (error) {
        store.set((state) => ({ ...state, query: { ...state.query, running: false, error: error.message, result: null } }))
      }
    }

    /**
     * Select a dataset and show its profile.
     * @param {string} id - dataset id.
     * @returns {void}
     */
    function selectDataset(id) {
      store.set((state) => ({
        ...state,
        selectedId: id,
        profile: null,
        table: null,
        page: 0,
        view: 'profile',
        status: null,
        filterDraft: '',
        tableWhere: '',
        filtered: false,
        settingsView: { ...state.settingsView, open: false },
        chart: {
          ...state.chart,
          data: null,
          error: null,
          saved: null,
          hidden: [],
          spec: {
            ...state.chart.spec,
            type: state.meta?.settings?.defaultChartType ?? state.chart.spec.type,
            agg: state.meta?.settings?.defaultAgg ?? state.chart.spec.agg,
            group: '',
          },
        },
        figure: {
          ...state.figure,
          data: null,
          source: { kind: 'dataset', where: '', sql: null, label: state.datasets.find(entry => entry.id === id)?.name ?? '' },
          sourceProfile: null,
          dataPath: null,
          script: null,
          scriptValidation: null,
          qaReport: null,
          qaManual: { claim: false, roles: false, stats: false, exclusions: false, colorblind: false, integrity: false, journal: false, source: false },
          panels: [],
          activePanel: 0,
          layout: '1x1',
          specPath: null,
          error: null,
        },
      }))
      void loadProfile(id)
    }

    // ------------------------------------------------------------- styling

    const CSS = [
      '.dc-trigger{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 8px;border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.12));',
      'border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary,#5b6472);font:inherit;font-size:12px;cursor:pointer}',
      '.dc-trigger:hover{color:var(--dsw-alias-label-primary,#161616);background:var(--dsw-alias-bg-layer-2)}',
      '.dc-trigger:focus-visible{outline:2px solid var(--dsw-alias-link,#4d6bfe);outline-offset:2px}',
      '.dc-backdrop{position:fixed;inset:0;z-index:70;display:flex;align-items:center;justify-content:center;padding:24px;',
      'background:var(--dsw-alias-bg-mask-3,rgba(15,23,42,.48))}',
      '.dc-panel{width:min(1180px,96vw);height:min(780px,88vh);display:flex;flex-direction:column;overflow:hidden;',
      'background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary,#161616);border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.1));',
      'border-radius:14px;box-shadow:0 24px 80px rgba(0,0,0,.28);font-size:13px}',
      '.dc-panel,.dc-panel *{-webkit-app-region:no-drag}',
      '.dc-panel.dc-floating{position:fixed;margin:0;z-index:71}',
      '.dc-panel.dc-sidebar{position:fixed;top:0;right:0;bottom:0;width:380px;height:auto;max-height:100vh;',
      'border-radius:14px 0 0 14px;box-shadow:-18px 0 50px rgba(0,0,0,.2);z-index:71}',
      '.dc-panel.dc-dragging{user-select:none;transition:none}',
      '.dc-panel.dc-near-right{box-shadow:0 0 0 3px rgba(77,107,254,.5),0 24px 80px rgba(0,0,0,.28)}',
      '.dc-backdrop.dc-backdrop-sidebar{background:transparent;pointer-events:none;padding:0}',
      '.dc-backdrop.dc-backdrop-sidebar .dc-panel{pointer-events:auto}',
      '.dc-sidebar-resizer{position:absolute;left:0;top:0;bottom:0;width:6px;cursor:ew-resize;z-index:2}',
      '.dc-sidebar-resizer:hover{background:var(--dsw-alias-link,#4d6bfe);opacity:.4}',
      '.dc-panel.dc-sidebar .dc-head{padding:10px 12px;gap:8px}',
      '.dc-panel.dc-sidebar .dc-headmeta{display:none}',
      '.dc-panel.dc-sidebar .dc-body{flex-direction:column}',
      '.dc-panel.dc-sidebar .dc-tabs{padding:6px 8px 0;overflow-x:auto}',
      '.dc-panel.dc-sidebar .dc-tab{padding:0 9px}',
      '.dc-panel.dc-sidebar .dc-content{padding:10px 12px}',
      '.dc-panel.dc-sidebar .dc-cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}',
      '.dc-panel.dc-sidebar .dc-card{padding:8px 10px}',
      '.dc-panel.dc-sidebar{container-type:inline-size}',
      '@container (max-width: 360px){.dc-title{display:none}.dc-head{gap:6px;padding:8px 10px}}',
      '.dc-sidebar-tools{display:flex;align-items:center;gap:6px;padding:8px 10px;',
      'border-bottom:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.09))}',
      '.dc-sidebar-select{flex:1;min-width:0}',
      '@media (max-width:900px){.dc-panel.dc-sidebar{width:100vw !important;border-radius:0;box-shadow:none}}',
      '.dc-head{display:flex;align-items:center;gap:10px;padding:12px 16px;cursor:grab;user-select:none;',
      'border-bottom:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.09))}',
      '.dc-panel.dc-dragging .dc-head{cursor:grabbing}',
      '.dc-title{font-size:14px;font-weight:600;margin:0}',
      '.dc-headmeta{color:var(--dsw-alias-label-secondary,#6b7280);font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dc-spacer{flex:1}',
      '.dc-btn{height:28px;padding:0 10px;border-radius:8px;border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.12));',
      'background:transparent;color:inherit;font:inherit;font-size:12px;cursor:pointer}',
      '.dc-btn:hover{background:var(--dsw-alias-bg-layer-2)}',
      '.dc-btn:disabled{opacity:.5;cursor:default}',
      '.dc-btn.primary{background:var(--dsw-alias-brand-primary,#4d6bfe);border-color:transparent;color:var(--dsw-alias-label-primary-inverted,#fff)}',
      '.dc-body{display:flex;flex:1;min-height:0}',
      '.dc-side{width:270px;flex:none;display:flex;flex-direction:column;border-right:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.09));',
      'background:var(--dsw-alias-bg-layer-2)}',
      '.dc-sidelabel{padding:10px 12px 6px;font-size:11px;letter-spacing:.04em;text-transform:uppercase;color:var(--dsw-alias-label-secondary,#6b7280)}',
      '.dc-datasets{flex:1;overflow:auto;padding:0 8px 8px}',
      '.dc-dataset{display:flex;align-items:center;gap:8px;width:100%;padding:8px 10px;border:none;border-radius:8px;',
      'background:transparent;color:inherit;text-align:left;cursor:pointer;font:inherit}',
      '.dc-dataset:hover{background:var(--dsw-alias-bg-layer-3)}',
      '.dc-dataset[data-active="true"]{background:var(--dsw-alias-bg-layer-3);box-shadow:inset 0 0 0 1px var(--dsw-alias-link,#4d6bfe)}',
      '.dc-dsname{font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dc-dsmeta{font-size:11px;color:var(--dsw-alias-label-secondary,#6b7280)}',
      '.dc-open{border-top:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.09));padding:10px 12px;display:flex;flex-direction:column;gap:6px}',
      '.dc-input{width:100%;height:30px;padding:0 8px;border-radius:8px;border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.14));',
      'background:var(--dsw-alias-bg-layer-1);color:inherit;font:inherit;font-size:12px;box-sizing:border-box}',
      '.dc-hint{font-size:11px;color:var(--dsw-alias-label-secondary,#6b7280);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.dc-err{color:var(--dsw-alias-state-error-primary,#c0392b);font-size:12px}',
      '.dc-main{flex:1;display:flex;flex-direction:column;min-width:0}',
      '.dc-tabs{display:flex;gap:4px;padding:8px 12px 0;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.09))}',
      '.dc-tab{height:30px;padding:0 12px;border:none;border-radius:8px 8px 0 0;background:transparent;color:var(--dsw-alias-label-secondary,#6b7280);',
      'font:inherit;font-size:12.5px;cursor:pointer}',
      '.dc-tab[data-active="true"]{color:var(--dsw-alias-label-primary,#161616);background:var(--dsw-alias-bg-layer-2);font-weight:600}',
      '.dc-content{flex:1;overflow:auto;padding:14px 16px}',
      '.dc-cards{display:flex;gap:10px;margin-bottom:12px;flex-wrap:wrap}',
      '.dc-card{min-width:110px;padding:10px 12px;border-radius:10px;border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.09));',
      'background:var(--dsw-alias-bg-layer-2)}',
      '.dc-cardv{font-size:18px;font-weight:600}',
      '.dc-cardl{font-size:11px;color:var(--dsw-alias-label-secondary,#6b7280)}',
      '.dc-tablewrap{overflow:auto;border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.09));border-radius:10px;max-height:100%}',
      'table.dc-table{width:100%;border-collapse:collapse;font-size:12px}',
      'table.dc-table th,table.dc-table td{padding:6px 10px;text-align:left;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.06));white-space:nowrap}',
      'table.dc-table th{position:sticky;top:0;background:var(--dsw-alias-bg-layer-1);font-weight:600;z-index:1}',
      'table.dc-table td.dc-num{text-align:right;font-variant-numeric:tabular-nums}',
      'table.dc-table td.dc-null{color:var(--dsw-alias-label-secondary,#9aa1ab)}',
      'table.dc-table th.dc-sortable{cursor:pointer;user-select:none}',
      'table.dc-table th.dc-sortable:hover{color:var(--dsw-alias-link,#4d6bfe)}',
      '.dc-sortmark{font-size:9px;margin-left:4px;opacity:.75}',
      '.dc-toolbar{display:flex;align-items:center;gap:8px;margin-bottom:10px;flex-wrap:wrap}',
      '.dc-status{font-size:12px;color:var(--dsw-alias-label-secondary,#6b7280)}',
      '.dc-empty{padding:40px 12px;text-align:center;color:var(--dsw-alias-label-secondary,#6b7280)}',
      '.dc-sqlbox{display:flex;flex-direction:column;gap:8px;margin-bottom:12px}',
      '.dc-sql{width:100%;min-height:84px;padding:10px;border-radius:10px;border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.14));',
      'background:var(--dsw-alias-bg-layer-1);color:inherit;font-family:ui-monospace,Consolas,monospace;font-size:12.5px;resize:vertical;box-sizing:border-box}',
      '.dc-banner{margin:0 0 10px;padding:8px 10px;border-radius:8px;background:rgba(192,57,43,.08);color:var(--dsw-alias-state-error-primary,#c0392b);font-size:12px;white-space:pre-wrap}',
      '.dc-note{margin:0 0 10px;padding:7px 10px;border-radius:8px;background:var(--dsw-alias-bg-layer-2);',
      'color:var(--dsw-alias-label-secondary,#5b6472);font-size:12px}',
      '.dc-browser{border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.1));border-radius:10px;overflow:hidden;margin-top:2px}',
      '.dc-browserhead{display:flex;align-items:center;gap:6px;padding:6px;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.08))}',
      '.dc-browserdir{flex:1;font-size:11px;color:var(--dsw-alias-label-secondary,#6b7280);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.dc-browserlist{max-height:190px;overflow:auto;padding:4px}',
      '.dc-browserrow{display:flex;align-items:center;gap:8px;width:100%;padding:5px 6px;border:none;border-radius:6px;background:transparent;',
      'color:inherit;font:inherit;font-size:12px;cursor:pointer;text-align:left}',
      '.dc-browserrow:hover{background:var(--dsw-alias-bg-layer-3)}',
      '.dc-browsericon{width:16px;flex:none;text-align:center}',
      '.dc-browsername{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dc-browsersize{font-size:10px;color:var(--dsw-alias-label-secondary,#9aa1ab)}',
      '.dc-openrow{display:flex;gap:6px}',
      '.dc-openrow .dc-btn.primary{flex:1}',
      '.dc-chartform{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:flex-end;margin-bottom:12px}',
      '.dc-field{display:flex;flex-direction:column;gap:3px}',
      '.dc-fieldlabel{font-size:11px;color:var(--dsw-alias-label-secondary,#6b7280)}',
      '.dc-select{height:28px;padding:0 6px;border-radius:8px;border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.14));',
      'background:var(--dsw-alias-bg-layer-1);color:inherit;font:inherit;font-size:12px;min-width:100px;box-sizing:border-box}',
      '.dc-chartactions{display:flex;gap:6px;margin-left:auto;align-items:center}',
      '.dc-chartbox{margin-top:4px;border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.09));border-radius:10px;padding:8px;',
      'background:var(--dsw-alias-bg-layer-1);overflow:auto}',
      '.dc-figure{display:flex;flex-direction:column;gap:10px;min-height:0}',
      '.dc-figurepanels{display:flex;flex-wrap:wrap;gap:6px;align-items:center}',
      '.dc-figuresource{display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:11px;color:var(--dsw-alias-label-secondary,#6b7280)}',
      '.dc-figuresource strong{color:var(--dsw-alias-label-primary,#161616);font-weight:600}',
      '.dc-qa{border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.09));border-radius:9px;padding:6px 9px;font-size:11px}',
      '.dc-qa summary{cursor:pointer;color:var(--dsw-alias-label-secondary,#6b7280)}',
      '.dc-qachecks{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:2px 12px;padding:6px 0}',
      '.dc-figureenv{font-size:11px;color:var(--dsw-alias-label-secondary,#6b7280)}',
      '.dc-panelchip{height:26px;min-width:30px;border-radius:7px;border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.14));background:transparent;',
      'color:var(--dsw-alias-label-secondary,#6b7280);font-size:11px;cursor:pointer}',
      '.dc-panelchip[data-active="true"]{background:var(--dsw-alias-label-primary,#161616);color:#fff;border-color:transparent}',
      '.dc-figurecontrols{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:flex-end}',
      '.dc-figureactions{display:flex;flex-wrap:wrap;gap:6px;margin-left:auto;align-items:center}',
      '.dc-figurebody{display:grid;grid-template-columns:minmax(0,1fr) 230px;gap:12px;align-items:start}',
      '.dc-figurepreview{border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.09));border-radius:10px;padding:12px;',
      'background:#fff;overflow:auto;min-height:280px;display:flex;align-items:center;justify-content:center}',
      '.dc-figurepreview img{max-width:100%;height:auto;display:block}',
      '.dc-figuremeta{border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.09));border-radius:10px;padding:10px;',
      'display:flex;flex-direction:column;gap:8px;font-size:11px;color:var(--dsw-alias-label-secondary,#6b7280);word-break:break-all}',
      '.dc-figurelib{display:flex;gap:6px;align-items:center}',
      '.dc-check{display:flex;align-items:center;gap:4px;font-size:11px;color:var(--dsw-alias-label-secondary,#6b7280);height:28px}',
      '@media (max-width: 760px){.dc-figurebody{grid-template-columns:1fr}}',
      '.dc-chartbox svg text[fill="#374151"]{fill:var(--dsw-alias-label-primary)}',
      '.dc-chartbox svg text[fill="#4b5563"],.dc-chartbox svg text[fill="#6b7280"]{fill:var(--dsw-alias-label-secondary)}',
      '.dc-chartbox svg line[stroke="#e5e7eb"]{stroke:var(--dsw-alias-border-l1)}',
      '.dc-chartbox svg line[stroke="#9ca3af"]{stroke:var(--dsw-alias-border-l2)}',
      '.dc-chartbox svg line[stroke="#6b7280"]{stroke:var(--dsw-alias-label-secondary)}',
      '.dc-chartbox svg polygon[stroke="#e5e7eb"]{stroke:var(--dsw-alias-border-l1)}',
      '.dc-chartbox svg polygon[stroke="#9ca3af"]{stroke:var(--dsw-alias-border-l2)}',
      '.dc-chartbox svg circle[fill="#f3f4f6"]{fill:var(--dsw-alias-bg-layer-2)}',
      '.dc-chartbox svg path[stroke="#ffffff"]{stroke:var(--dsw-alias-bg-layer-1)}',
      '.dc-settings{max-width:680px}',
      '.dc-settingstitle{font-size:14px;margin:0 0 14px}',
      '.dc-settingsrow{display:flex;gap:12px;align-items:flex-start;margin-bottom:12px}',
      '.dc-settingslabel{width:150px;flex:none;font-size:12px;color:var(--dsw-alias-label-secondary,#6b7280);padding-top:6px}',
      '.dc-settingscontrol{flex:1;display:flex;flex-direction:column;gap:4px;min-width:0}',
      '.dc-settingscontrol .dc-input,.dc-settingscontrol .dc-select{max-width:240px}',
      '.dc-workspace{border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.12));border-radius:10px;padding:12px;margin-bottom:12px;background:var(--dsw-alias-bg-layer-2,transparent)}',
      '.dc-workspacehead{display:flex;justify-content:space-between;gap:12px;align-items:flex-start;flex-wrap:wrap}',
      '.dc-workspacebody{display:flex;flex-direction:column;gap:10px;margin-top:8px}',
      '.dc-workspacesources{display:flex;flex-direction:column;gap:4px;max-height:220px;overflow:auto}',
      '.dc-workspacesource{display:flex;gap:4px;align-items:center;font-size:12px}',
      '.dc-workspacesourcetext{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dc-workspaceappend{display:flex;flex-direction:column;gap:6px;border-top:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.08));padding-top:8px}',
      '.dc-workspacemapping{display:flex;flex-direction:column;gap:4px}',
      '.dc-workspacemaprow{display:flex;gap:8px;align-items:center;font-size:12px}',
      '.dc-workspacemaprow span{min-width:120px;overflow:hidden;text-overflow:ellipsis}',
      '.dc-workspacejoin{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px}',
      '.dc-workspacejoin label{display:flex;flex-direction:column;gap:3px;font-size:11px;color:var(--dsw-alias-label-secondary,#6b7280)}',
      '.dc-filters{display:flex;gap:6px;align-items:center;margin:2px 0 8px}',
      '.dc-filters .dc-input{flex:1}',
      '.dc-sqlhint{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:11px;margin:-2px 0 8px}',
      '.dc-pillbtn{cursor:pointer;border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.12));background:transparent}',
      '.dc-recent{margin-top:14px;border-top:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.06));padding-top:8px}',
      '.dc-recenthead{display:flex;justify-content:space-between;align-items:center;font-size:11px;margin-bottom:4px;',
      'color:var(--dsw-alias-label-secondary,#6b7280)}',
      '.dc-recentrow{display:flex;justify-content:space-between;gap:6px;width:100%;border:0;background:transparent;',
      'text-align:left;padding:4px 2px;border-radius:6px;cursor:pointer;font:inherit;font-size:11px;color:inherit}',
      '.dc-recentrow:hover{background:var(--dsw-alias-bg-layer-2)}',
      '.dc-recentrow:disabled{opacity:.45;cursor:default}',
      '.dc-recentname{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dc-recenttime{flex:none;color:var(--dsw-alias-label-secondary,#6b7280)}',
      '.dc-linkbtn{border:0;background:transparent;color:var(--dsw-alias-link,#4d6bfe);font:inherit;font-size:11px;cursor:pointer;padding:0}',
      '.dc-folder{margin-top:12px;border-top:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.06));padding-top:8px}',
      '.dc-folderhead{font-size:11px;color:var(--dsw-alias-label-secondary,#6b7280);margin-bottom:4px;overflow:hidden;',
      'text-overflow:ellipsis;white-space:nowrap}',
      '.dc-folderlist{max-height:170px;overflow:auto;display:flex;flex-direction:column;gap:2px}',
      '.dc-folderrow{display:flex;justify-content:space-between;gap:6px;border:0;background:transparent;font:inherit;',
      'font-size:11px;color:inherit;text-align:left;padding:3px 2px;border-radius:5px;cursor:pointer}',
      '.dc-folderrow:hover{background:var(--dsw-alias-bg-layer-2)}',
      '.dc-folderrow:disabled{opacity:.5;cursor:default}',
      '.dc-folderpath{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dc-foldersize{flex:none;color:var(--dsw-alias-label-secondary,#6b7280)}',
      '.dc-tag{margin-left:6px;font-size:10px;color:var(--dsw-alias-state-warn-primary,#b45309);background:rgba(180,83,9,.1);padding:1px 5px;border-radius:999px}',
      '.dc-pill{display:inline-flex;align-items:center;height:20px;padding:0 8px;border-radius:999px;font-size:11px;',
      'background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-secondary,#6b7280)}',
      '.dc-input::placeholder,.dc-sql::placeholder{color:var(--dsw-alias-label-tertiary,#9aa1ab);opacity:1}',
      'body[data-ds-dark-theme] .dc-tag{background:rgba(245,158,11,.16);color:#fbbf24}',
      'body[data-ds-dark-theme] .dc-banner{background:rgba(239,68,68,.16);color:#fca5a5}',
      '@media (max-width:760px){.dc-panel{height:94vh}.dc-side{width:190px}.dc-content{padding:10px}}',
    ].join('')

    /** @returns {object} the style element. */
    function Styles() {
      return h('style', null, CSS)
    }

    /**
     * Small table/grid glyph.
     * @param {object} props - `size` edge length.
     * @returns {object} the svg element.
     */
    function GridIcon({ size }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 16 16', fill: 'none',
        'aria-hidden': 'true', focusable: 'false',
      },
      h('rect', { x: 2, y: 3, width: 12, height: 10, rx: 1.6, stroke: 'currentColor', strokeWidth: 1.2 }),
      h('path', { d: 'M2 6.4h12M6.2 6.4V13', stroke: 'currentColor', strokeWidth: 1.1, opacity: 0.8 }),
      h('rect', { x: 8.4, y: 8, width: 4.4, height: 2.6, rx: 0.8, fill: 'currentColor', opacity: 0.85 }))
    }

    /**
     * Composer-row trigger.
     * @param {object} props - injected open action and translator.
     * @returns {object} the button.
     */
    function Trigger(props) {
      const { open, t, sessionId } = props
      return h(React.Fragment, null,
        h(Styles),
        h('button', {
          type: 'button',
          className: 'dc-trigger',
          title: t('title'),
          'aria-haspopup': 'dialog',
          onClick: () => open(sessionId ?? null),
        }, h(GridIcon, { size: 14 }), h('span', null, t('open'))))
    }

    /**
     * Format one cell for display.
     * @param {unknown} value - cell value.
     * @returns {string} display text.
     */
    function display(value) {
      if (value === null || value === undefined) return '—'
      if (typeof value === 'number') return Number.isInteger(value) ? String(value) : String(Math.round(value * 1000) / 1000)
      const text = String(value)
      return text.length > 120 ? `${text.slice(0, 119)}…` : text
    }

    /**
     * Render a data grid.
     * @param {object} props - columns, rows and numeric-column hints.
     * @returns {object} the table element.
     */
    function Grid({ columns, rows, sort, desc, onSort }) {
      const numeric = useMemo(() => columns.map((_, index) => (
        rows.length > 0 && rows.slice(0, 20).every(row => row[index] === null || typeof row[index] === 'number')
      )), [columns, rows])
      return h('div', { className: 'dc-tablewrap' },
        h('table', { className: 'dc-table' },
          h('thead', null, h('tr', null, columns.map((column, index) => h('th', {
            key: `${column}-${index}`,
            className: onSort === undefined ? undefined : 'dc-sortable',
            onClick: onSort === undefined ? undefined : () => onSort(String(column)),
          },
          h('span', null, String(column)),
          onSort !== undefined && sort === String(column)
            ? h('span', { className: 'dc-sortmark' }, desc ? '▼' : '▲')
            : null)))),
          h('tbody', null, rows.length === 0
            ? h('tr', null, h('td', { colSpan: Math.max(1, columns.length), className: 'dc-empty' }, '—'))
            : rows.map((row, rowIndex) => h('tr', { key: rowIndex }, row.map((cell, cellIndex) => h('td', {
              key: cellIndex,
              className: cell === null || cell === undefined ? 'dc-null' : (numeric[cellIndex] ? 'dc-num' : undefined),
            }, display(cell))))))))
    }

    /**
     * Profile view: summary cards plus the per-column table.
     * @param {object} props - profile and translator.
     * @returns {object} the section.
     */
    function ProfileView({ profile, dataset, t }) {
      if (profile === null) return h('div', { className: 'dc-empty' }, t('loading'))
      const rows = profile.columns.map((column) => {
        let extra = ''
        if (column.min !== undefined && column.max !== undefined) extra = `${display(column.min)} … ${display(column.max)}`
        else if (Array.isArray(column.top) && column.top.length > 0) {
          extra = column.top.slice(0, 3).map(entry => `${display(entry.value)} (${entry.count})`).join('  ')
        }
        return [column.name, column.dtype, column.missing, column.unique ?? '—', extra]
      })
      return h('div', null,
        h('div', { className: 'dc-cards' },
          h('div', { className: 'dc-card' }, h('div', { className: 'dc-cardv' }, profile.rows.toLocaleString()), h('div', { className: 'dc-cardl' }, t('rows'))),
          h('div', { className: 'dc-card' }, h('div', { className: 'dc-cardv' }, String(profile.cols)), h('div', { className: 'dc-cardl' }, t('cols'))),
          h('div', { className: 'dc-card' },
            h('div', { className: 'dc-cardv' }, String(profile.columns.filter(column => column.missing > 0).length)),
            h('div', { className: 'dc-cardl' }, t('missingCols'))),
          dataset !== null && dataset !== undefined && dataset.memoryBytes > 0
            ? h('div', { className: 'dc-card' },
              h('div', { className: 'dc-cardv' }, formatSize(dataset.memoryBytes)),
              h('div', { className: 'dc-cardl' }, t('memory')))
            : null),
        dataset !== null && dataset !== undefined && dataset.truncated === true
          ? h('div', { className: 'dc-note' }, t('truncatedNote', { rows: profile.rows.toLocaleString() }))
          : null,
        h(Grid, { columns: [t('column'), t('dtype'), t('missing'), t('unique'), t('range')], rows }))
    }

    /**
     * Paginated table view with an optional SQL WHERE filter.
     * @param {object} props - table page, filter state, actions and translator.
     * @returns {object} the section.
     */
    function TableView({ table, loading, page, sort, desc, filterDraft, appliedFilter, filtered, onFilter, onApplyFilter, onClearFilter, onPrev, onNext, onSort, onFigure, t }) {
      if (table === null) return h('div', { className: 'dc-empty' }, loading ? t('loading') : t('openFirst'))
      const totalPages = Math.max(1, Math.ceil((table.total ?? 0) / PAGE_SIZE))
      return h('div', null,
        h('div', { className: 'dc-filters' },
          h('input', {
            className: 'dc-input',
            type: 'text',
            value: filterDraft,
            placeholder: t('filterPlaceholder'),
            onChange: event => onFilter(event.target.value),
            onKeyDown: event => {
              if (event.key === 'Enter') onApplyFilter()
            },
          }),
          h('button', { type: 'button', className: 'dc-btn primary', disabled: loading, onClick: onApplyFilter }, t('apply')),
          h('button', {
            type: 'button',
            className: 'dc-btn',
            disabled: loading || (filterDraft === '' && appliedFilter === ''),
            onClick: onClearFilter,
          }, t('clear'))),
        filtered ? h('div', { className: 'dc-note' }, t('filteredNote', { total: (table.total ?? 0).toLocaleString() })) : null,
        h('div', { className: 'dc-toolbar' },
          h('button', { type: 'button', className: 'dc-btn', disabled: page <= 0 || loading, onClick: onPrev }, t('prev')),
          h('button', { type: 'button', className: 'dc-btn', disabled: page + 1 >= totalPages || loading, onClick: onNext }, t('next')),
          h('span', { className: 'dc-status' }, t('pageInfo', { page: page + 1, total: totalPages })),
          h('span', { className: 'dc-spacer' }),
          h('button', { type: 'button', className: 'dc-btn', onClick: onFigure }, t('sendToFigure')),
          h('span', { className: 'dc-pill' }, `${(table.total ?? 0).toLocaleString()} ${t('rows')}`)),
        h(Grid, { columns: table.columns ?? [], rows: table.rows ?? [], sort, desc, onSort }))
    }

    /**
     * SQL view.
     * @param {object} props - query state, tables, editor, run action and result paging.
     * @returns {object} the section.
     */
    function QueryView({ query, tables, page, onPrev, onNext, onSql, onRun, onFigure, t }) {
      const allRows = query.result?.rows ?? []
      const totalPages = Math.max(1, Math.ceil(allRows.length / PAGE_SIZE))
      const current = Math.min(page, totalPages - 1)
      const visibleRows = allRows.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE)
      return h('div', null,
        h('div', { className: 'dc-sqlbox' },
          h('textarea', {
            className: 'dc-sql',
            value: query.sql,
            spellCheck: false,
            placeholder: t('sqlPlaceholder'),
            onChange: event => onSql(event.target.value),
            onKeyDown: (event) => {
              if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
                event.preventDefault()
                onRun()
              }
            },
          }),
          h('div', { className: 'dc-toolbar' },
            h('button', { type: 'button', className: 'dc-btn primary', disabled: query.running, onClick: onRun },
              query.running ? t('running') : t('run')),
            h('span', { className: 'dc-status' }, t('tableHint')))),
        tables.length > 1
          ? h('div', { className: 'dc-sqlhint' },
            h('span', null, `${t('tables')}: `),
            tables.map(table => h('button', {
              key: table.id,
              type: 'button',
              className: 'dc-pill dc-pillbtn',
              title: table.name,
              onClick: () => onSql(`${query.sql.trim()} ${table.primary ? 'data' : table.id} `.trimStart()),
            }, table.primary ? `${t('primary')} data` : table.id)))
          : null,
        query.error !== null ? h('div', { className: 'dc-banner' }, query.error) : null,
        query.result !== null
          ? h('div', null,
            h('div', { className: 'dc-toolbar' },
              h('span', { className: 'dc-pill' }, t('queryOk', { n: query.result.returned ?? allRows.length, ms: query.result.ms ?? 0 })),
              query.result.truncated ? h('span', { className: 'dc-pill' }, t('truncated')) : null,
              h('button', { type: 'button', className: 'dc-btn', onClick: onFigure }, t('sendToFigure')),
              totalPages > 1
                ? h(React.Fragment, null,
                  h('button', { type: 'button', className: 'dc-btn', disabled: current <= 0, onClick: onPrev }, t('prev')),
                  h('button', { type: 'button', className: 'dc-btn', disabled: current + 1 >= totalPages, onClick: onNext }, t('next')),
                  h('span', { className: 'dc-status' }, t('pageInfo', { page: current + 1, total: totalPages })))
                : null),
            h(Grid, { columns: query.result.columns ?? [], rows: visibleRows }))
          : null)
    }

    /**
     * Load the Host settings into the settings view.
     * @returns {Promise<void>}
     */
    async function openSettings() {
      store.set(state => ({
        ...state,
        settingsView: { ...state.settingsView, open: true, loading: true, error: null, saved: false },
      }))
      try {
        const body = await api('/api/data-console/settings')
        store.set(state => ({
          ...state,
          settingsView: {
            open: true,
            loading: false,
            saving: false,
            error: null,
            saved: false,
            data: body.settings,
            defaults: body.defaults,
            draft: {
              ...body.settings,
              maxFileMB: String(body.settings.maxFileMB),
              maxRows: String(body.settings.maxRows),
            },
          },
        }))
      } catch (error) {
        store.set(state => ({ ...state, settingsView: { ...state.settingsView, loading: false, error: error.message } }))
      }
    }

    /**
     * Update one settings field in the draft.
     * @param {object} patch - fields to merge.
     * @returns {void}
     */
    function setSettingsDraft(patch) {
      store.set(state => ({
        ...state,
        settingsView: { ...state.settingsView, draft: { ...state.settingsView.draft, ...patch }, saved: false },
      }))
    }

    /**
     * Persist the settings draft.
     * @returns {Promise<void>}
     */
    async function saveSettings() {
      const view = store.get().settingsView
      if (view.draft === null) return
      const payload = {
        ...view.draft,
        maxFileMB: Number(view.draft.maxFileMB) || 0,
        maxRows: Number(view.draft.maxRows) || 0,
      }
      store.set(state => ({ ...state, settingsView: { ...state.settingsView, saving: true, error: null } }))
      try {
        const body = await api('/api/data-console/settings', { method: 'POST', body: JSON.stringify({ settings: payload }) })
        store.set(state => ({
          ...state,
          settingsView: {
            ...state.settingsView,
            saving: false,
            saved: true,
            error: null,
            data: body.settings,
            draft: {
              ...body.settings,
              maxFileMB: String(body.settings.maxFileMB),
              maxRows: String(body.settings.maxRows),
            },
          },
        }))
        await refreshMeta()
      } catch (error) {
        store.set(state => ({ ...state, settingsView: { ...state.settingsView, saving: false, error: error.message } }))
      }
    }

    /** Close the settings view. */
    function closeSettings() {
      store.set(state => ({ ...state, settingsView: { ...state.settingsView, open: false, saved: false, error: null } }))
    }

    /**
     * Update one field of the workspace manager.
     * @param {object} patch - workspace fields.
     * @returns {void}
     */
    function setWorkspace(patch) {
      store.set(state => ({ ...state, workspace: { ...state.workspace, ...patch } }))
    }

    /**
     * Load the columns of one dataset for a mapping/join selector.
     * @param {string} id - dataset id.
     * @returns {Promise<string[]>} column names.
     */
    async function profileColumns(id) {
      const body = await api(`/api/data-console/profile?id=${encodeURIComponent(id)}`)
      return (body.profile?.columns ?? []).map(column => column.name)
    }

    /**
     * Load one worktable into the manager.
     * @param {string} id - worktable dataset id.
     * @returns {Promise<void>}
     */
    async function loadWorktable(id) {
      setWorkspace({ loading: true, error: null, worktableId: id })
      try {
        const body = await api(`/api/data-console/worktable?dataset=${encodeURIComponent(id)}`)
        const source = store.get().datasets.find(entry => entry.id !== id)
        let sourceColumns = []
        if (source !== undefined) {
          try { sourceColumns = await profileColumns(source.id) } catch { sourceColumns = [] }
        }
        const mapping = {}
        for (const column of body.columns ?? []) {
          mapping[column] = sourceColumns.includes(column) ? column : (sourceColumns[Object.keys(mapping).length] ?? '')
        }
        setWorkspace({
          loading: false,
          columns: body.columns ?? [],
          sources: body.sources ?? [],
          name: body.dataset?.name ?? '',
          sourceId: source?.id ?? '',
          sourceColumns,
          mapping,
        })
      } catch (error) {
        setWorkspace({ loading: false, error: error.message })
      }
    }

    /**
     * Open the worktable manager for the selected (or first) worktable.
     * @returns {Promise<void>}
     */
    async function openWorktableManager() {
      const state = store.get()
      const selected = state.datasets.find(entry => entry.id === state.selectedId)
      const target = selected?.origin?.worktable === true
        ? selected
        : state.datasets.find(entry => entry.origin?.worktable === true)
      setWorkspace({ open: true, tab: 'worktable', error: null })
      if (target === undefined) {
        setWorkspace({ error: '还没有工作集；先从一个 Excel 选区追加一次。', worktableId: null })
        return
      }
      await loadWorktable(target.id)
    }

    /**
     * Save a worktable name.
     * @returns {Promise<void>}
     */
    async function renameWorktable() {
      const workspace = store.get().workspace
      if (workspace.worktableId === null || workspace.name.trim() === '') return
      try {
        await api('/api/data-console/worktable', {
          method: 'POST',
          body: JSON.stringify({ dataset: workspace.worktableId, action: 'rename', name: workspace.name.trim(), sessionId: store.get().sessionId }),
        })
        await refreshMeta()
        await loadWorktable(workspace.worktableId)
      } catch (error) {
        setWorkspace({ error: error.message })
      }
    }

    /**
     * Remove or reorder one worktable source.
     * @param {string} action - remove-source or move-source.
     * @param {object} extra - index/from/to fields.
     * @returns {Promise<void>}
     */
    async function mutateWorktableSource(action, extra) {
      const workspace = store.get().workspace
      if (workspace.worktableId === null) return
      try {
        const body = await api('/api/data-console/worktable', {
          method: 'POST',
          body: JSON.stringify({
            dataset: workspace.worktableId,
            action,
            ...extra,
            sessionId: store.get().sessionId,
          }),
        })
        await refreshMeta()
        selectDataset(body.dataset.id)
        await loadWorktable(body.dataset.id)
      } catch (error) {
        setWorkspace({ error: error.message })
      }
    }

    /**
     * Select the dataset that will be mapped into the worktable.
     * @param {string} id - source dataset id.
     * @returns {Promise<void>}
     */
    async function selectWorktableSource(id) {
      const workspace = store.get().workspace
      let columns = []
      try { columns = await profileColumns(id) } catch { columns = [] }
      const mapping = {}
      for (const column of workspace.columns) {
        mapping[column] = columns.includes(column) ? column : (columns[Object.keys(mapping).length] ?? '')
      }
      setWorkspace({ sourceId: id, sourceColumns: columns, mapping })
    }

    /**
     * Append the selected source dataset to the worktable using the mapping.
     * @returns {Promise<void>}
     */
    async function appendMappedSource() {
      const workspace = store.get().workspace
      if (workspace.worktableId === null || workspace.sourceId === '') return
      setWorkspace({ loading: true, error: null })
      try {
        const body = await api('/api/data-console/worktable', {
          method: 'POST',
          body: JSON.stringify({
            dataset: workspace.worktableId,
            action: 'append-mapped',
            sourceId: workspace.sourceId,
            mapping: workspace.mapping,
            sessionId: store.get().sessionId,
          }),
        })
        await refreshMeta()
        selectDataset(body.dataset.id)
        await loadWorktable(body.dataset.id)
      } catch (error) {
        setWorkspace({ loading: false, error: error.message })
      }
    }

    /**
     * Refresh the selected dataset from its source file/ranges.
     * @returns {Promise<void>}
     */
    async function refreshSelected() {
      const state = store.get()
      if (state.selectedId === null) return
      try {
        const body = await api('/api/data-console/refresh', {
          method: 'POST',
          body: JSON.stringify({ dataset: state.selectedId, sessionId: state.sessionId }),
        })
        await refreshMeta()
        selectDataset(body.dataset.id)
        setWorkspace({ open: false, worktableId: null, error: null })
        store.set(current => ({ ...current, status: { key: 'refreshed' } }))
      } catch (error) {
        store.set(current => ({ ...current, status: error.message }))
      }
    }

    /**
     * Open the join manager.
     * @returns {Promise<void>}
     */
    async function openJoinManager() {
      const state = store.get()
      const candidates = state.datasets
      const left = candidates[0]?.id ?? ''
      const right = candidates[1]?.id ?? ''
      setWorkspace({ open: true, tab: 'join', error: null, left, right, joinName: '', joinColumns: '' })
      const [leftColumns, rightColumns] = await Promise.all([
        left === '' ? [] : profileColumns(left).catch(() => []),
        right === '' ? [] : profileColumns(right).catch(() => []),
      ])
      setWorkspace({
        leftColumns,
        rightColumns,
        leftKey: leftColumns[0] ?? '',
        rightKey: rightColumns[0] ?? '',
        joinName: leftColumns[0] ? `${candidates[0]?.name ?? 'left'} ⋈ ${candidates[1]?.name ?? 'right'}` : '',
      })
    }

    /**
     * Change one side of the join and refresh its columns.
     * @param {string} side - left or right.
     * @param {string} id - dataset id.
     * @returns {Promise<void>}
     */
    async function selectJoinSide(side, id) {
      let columns = []
      try { columns = await profileColumns(id) } catch { columns = [] }
      if (side === 'left') setWorkspace({ left: id, leftColumns: columns, leftKey: columns[0] ?? '' })
      else setWorkspace({ right: id, rightColumns: columns, rightKey: columns[0] ?? '' })
    }

    /**
     * Create a joined dataset.
     * @returns {Promise<void>}
     */
    async function createJoin() {
      const workspace = store.get().workspace
      if (workspace.left === '' || workspace.right === '' || workspace.leftKey === '' || workspace.rightKey === '') {
        setWorkspace({ error: '请选择两个数据集和连接键。' })
        return
      }
      setWorkspace({ loading: true, error: null })
      try {
        const body = await api('/api/data-console/join', {
          method: 'POST',
          body: JSON.stringify({
            left: workspace.left,
            right: workspace.right,
            leftKey: workspace.leftKey,
            rightKey: workspace.rightKey,
            how: workspace.how,
            name: workspace.joinName,
            columns: workspace.joinColumns.split(',').map(column => column.trim()).filter(Boolean),
            sessionId: store.get().sessionId,
          }),
        })
        await refreshMeta()
        selectDataset(body.dataset.id)
        setWorkspace({ open: false, loading: false })
      } catch (error) {
        setWorkspace({ loading: false, error: error.message })
      }
    }

    const PALETTE = ['#4d6bfe', '#e8618c', '#f2a03d', '#2bb3a3', '#8b5cf6', '#ef4444', '#0ea5e9', '#84cc16', '#f97316', '#14b8a6', '#a855f7', '#64748b']

    /**
     * @param {unknown} value - numeric value.
     * @returns {string} a compact axis label.
     */
    function formatNumber(value) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return ''
      const abs = Math.abs(value)
      if (abs >= 1e9) return `${(value / 1e9).toFixed(1)}B`
      if (abs >= 1e6) return `${(value / 1e6).toFixed(1)}M`
      if (abs >= 1e4) return `${(value / 1e3).toFixed(0)}k`
      if (abs >= 100) return String(Math.round(value))
      if (abs >= 1) return String(Math.round(value * 10) / 10)
      return String(Math.round(value * 1000) / 1000)
    }

    /**
     * Pick a readable text color for a saturated fill.
     * @param {string} color - #rrggbb fill.
     * @returns {string} dark or white text color.
     */
    function textOnColor(color) {
      const hex = String(color).replace('#', '')
      if (hex.length !== 6) return '#1f2937'
      const r = parseInt(hex.slice(0, 2), 16)
      const g = parseInt(hex.slice(2, 4), 16)
      const b = parseInt(hex.slice(4, 6), 16)
      return 0.299 * r + 0.587 * g + 0.114 * b > 160 ? '#1f2937' : '#ffffff'
    }

    /**
     * @param {string} iso - ISO timestamp.
     * @returns {string} a short date/time label.
     */
    function formatTimeLabel(iso) {
      const date = new Date(iso)
      if (Number.isNaN(date.getTime())) return String(iso)
      const pad = (value) => String(value).padStart(2, '0')
      return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
    }

    /**
     * @param {unknown} value - axis value.
     * @returns {string} a readable axis label.
     */
    function axisLabel(value) {
      if (value === null || value === undefined) return '—'
      if (typeof value === 'number') return formatNumber(value)
      return String(value)
    }

    /**
     * @param {number} min - domain start.
     * @param {number} max - domain end.
     * @param {number} count - approximate tick count.
     * @returns {number[]} nice ticks.
     */
    function niceTicks(min, max, count) {
      if (!Number.isFinite(min) || !Number.isFinite(max) || min === max) return [min, max]
      const span = max - min
      const rough = span / Math.max(2, count)
      const power = Math.pow(10, Math.floor(Math.log10(rough)))
      const error = rough / power
      const mult = error >= 7.5 ? 10 : error >= 3.5 ? 5 : error >= 1.5 ? 2 : 1
      const step = power * mult
      const start = Math.floor(min / step) * step
      const ticks = []
      for (let value = start; value <= max + step * 0.5; value += step) {
        ticks.push(Math.round(value * 1e9) / 1e9)
      }
      return ticks
    }

    /**
     * Cartesian chart for line, bar, scatter and histogram payloads.
     * @param {object} props - chart payload, hidden series names and a toggle callback.
     * @returns {object} the svg element.
     */
    function CartesianChart({ data, hidden, onToggle }) {
      const W = 760
      const H = 380
      const L = 58
      const R = 18
      const T = 50
      const B = 44
      const plotW = W - L - R
      const plotH = H - T - B
      const kind = data.kind
      const hiddenSet = new Set(Array.isArray(hidden) ? hidden : [])
      const visible = data.series.filter(series => !hiddenSet.has(series.name))
      const seriesColor = (series) => PALETTE[data.series.indexOf(series) % PALETTE.length]
      if (visible.length === 0) {
        return h('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img', 'aria-label': `${kind} chart` },
          h('text', { x: W / 2, y: H / 2, textAnchor: 'middle', fontSize: 12, fill: '#6b7280' }, '—'))
      }
      const categoryMode = data.xType === 'category' || kind === 'stackedBar'
      let categories = []
      if (categoryMode) {
        const seen = new Set()
        for (const series of visible) {
          for (const point of series.points) {
            const key = String(point.x)
            if (!seen.has(key)) {
              seen.add(key)
              categories.push(key)
            }
          }
        }
      }
      const xValue = (point) => {
        if (categoryMode) return categories.indexOf(String(point.x))
        if (data.xType === 'time') return Date.parse(String(point.x))
        return Number(point.x)
      }
      const allX = []
      const allY = []
      for (const series of visible) {
        for (const point of series.points) {
          const x = xValue(point)
          if (Number.isFinite(x)) allX.push(x)
          if (typeof point.y === 'number' && Number.isFinite(point.y)) allY.push(point.y)
        }
      }
      if (allX.length === 0 || allY.length === 0) return h('div', { className: 'dc-empty' }, '—')
      if (kind === 'stackedBar') {
        const stacks = new Map()
        for (const series of visible) {
          for (const point of series.points) {
            const key = String(point.x)
            const value = Number(point.y)
            if (!Number.isFinite(value)) continue
            const entry = stacks.get(key) ?? { positive: 0, negative: 0 }
            if (value >= 0) entry.positive += value
            else entry.negative += value
            stacks.set(key, entry)
          }
        }
        for (const entry of stacks.values()) allY.push(entry.positive, entry.negative)
      }
      let xMin = Math.min(...allX)
      let xMax = Math.max(...allX)
      if (categoryMode) {
        xMin = -0.5
        xMax = Math.max(0.5, categories.length - 0.5)
      } else if (xMin === xMax) {
        xMin -= 1
        xMax += 1
      }
      let yMin = Math.min(...allY)
      let yMax = Math.max(...allY)
      if (kind === 'bar' || kind === 'histogram' || kind === 'stackedBar' || kind === 'area') yMin = Math.min(0, yMin)
      const pad = (yMax - yMin) * 0.06 || 1
      yMin = kind === 'bar' || kind === 'histogram' || kind === 'stackedBar' || kind === 'area' ? yMin : yMin - pad
      yMax += pad
      const xScale = (value) => L + ((value - xMin) / (xMax - xMin)) * plotW
      const yScale = (value) => T + plotH - ((value - yMin) / (yMax - yMin)) * plotH
      const yTicks = niceTicks(yMin, yMax, 5).filter(value => value >= yMin && value <= yMax)
      const xTicks = categoryMode
        ? categories.map((label, index) => ({ value: index, label }))
        : niceTicks(xMin, xMax, 6).filter(value => value >= xMin && value <= xMax).map(value => ({
          value,
          label: data.xType === 'time' ? formatTimeLabel(new Date(value).toISOString()) : formatNumber(value),
        }))
      const elements = []
      for (const tick of yTicks) {
        const y = yScale(tick)
        elements.push(h('line', { key: `gy-${tick}`, x1: L, y1: y, x2: W - R, y2: y, stroke: '#e5e7eb', strokeDasharray: '3 3' }))
        elements.push(h('text', { key: `ly-${tick}`, x: L - 8, y: y + 3, textAnchor: 'end', fontSize: 10, fill: '#6b7280' }, formatNumber(tick)))
      }
      for (const tick of xTicks) {
        const x = xScale(tick.value)
        elements.push(h('text', { key: `lx-${tick.value}`, x, y: T + plotH + 16, textAnchor: 'middle', fontSize: 10, fill: '#6b7280' },
          String(tick.label).length > 12 ? `${String(tick.label).slice(0, 11)}…` : String(tick.label)))
      }
      elements.push(h('line', { key: 'axis', x1: L, y1: T + plotH, x2: W - R, y2: T + plotH, stroke: '#9ca3af' }))
      const groups = visible.length
      if (kind === 'line' || kind === 'area' || kind === 'scatter') {
        visible.forEach((series) => {
          const color = seriesColor(series)
          const points = series.points
            .map(point => ({ x: xScale(xValue(point)), y: yScale(point.y), raw: point }))
            .filter(point => Number.isFinite(point.x) && Number.isFinite(point.y))
          if (kind === 'line' || kind === 'area') {
            if (kind === 'area' && points.length > 1) {
              const baseline = yScale(0)
              const path = `M ${points[0].x} ${baseline} L ${points.map(point => `${point.x} ${point.y}`).join(' L ')} L ${points[points.length - 1].x} ${baseline} Z`
              elements.push(h('path', { key: `area-${series.name}`, d: path, fill: color, opacity: 0.16 }))
            }
            elements.push(h('polyline', {
              key: `line-${series.name}`,
              fill: 'none',
              stroke: color,
              strokeWidth: 1.8,
              points: points.map(point => `${point.x},${point.y}`).join(' '),
            }))
            if (points.length <= 60) {
              points.forEach((point, pointIndex) => elements.push(h('circle', {
                key: `p-${series.name}-${pointIndex}`, cx: point.x, cy: point.y, r: 2.4, fill: color,
              }, h('title', null, `${series.name} · ${axisLabel(point.raw.x)} → ${formatNumber(point.raw.y)}`))))
            }
          } else {
            points.forEach((point, pointIndex) => elements.push(h('circle', {
              key: `s-${series.name}-${pointIndex}`, cx: point.x, cy: point.y, r: 2.2, fill: color, opacity: 0.7,
            }, h('title', null, `${series.name} · ${axisLabel(point.raw.x)} → ${formatNumber(point.raw.y)}`))))
          }
        })
      } else if (kind === 'stackedBar') {
        const categoryCount = Math.max(1, categories.length)
        const slot = plotW / categoryCount
        const width = Math.max(1, slot * 0.72)
        const positive = new Map()
        const negative = new Map()
        visible.forEach((series) => {
          const color = seriesColor(series)
          series.points.forEach((point) => {
            const key = String(point.x)
            const index = categories.indexOf(key)
            const value = Number(point.y)
            if (index < 0 || !Number.isFinite(value)) return
            const base = value >= 0 ? (positive.get(key) ?? 0) : (negative.get(key) ?? 0)
            const end = base + value
            const y = yScale(Math.max(base, end))
            const height = Math.max(1, Math.abs(yScale(end) - yScale(base)))
            elements.push(h('rect', {
              key: `sb-${series.name}-${index}`,
              x: L + index * slot + (slot - width) / 2,
              y,
              width,
              height,
              fill: color,
              rx: 1,
            }, h('title', null, `${series.name} · ${axisLabel(point.x)} → ${formatNumber(point.y)}`)))
            if (value >= 0) positive.set(key, end)
            else negative.set(key, end)
          })
        })
      } else {
        const isHistogram = kind === 'histogram'
        const categoryCount = categoryMode ? categories.length : Math.max(1, visible[0].points.length)
        const slot = plotW / categoryCount
        const barWidth = isHistogram
          ? Math.max(1, slot * 0.9)
          : Math.max(1, (slot * 0.8) / Math.max(1, groups))
        visible.forEach((series) => {
          const seriesIndex = visible.indexOf(series)
          const color = seriesColor(series)
          series.points.forEach((point, pointIndex) => {
            const rawX = categoryMode ? pointIndex + 0.5 : xValue(point)
            const center = categoryMode ? L + rawX * slot : xScale(rawX)
            const offset = isHistogram || groups === 1
              ? 0
              : (seriesIndex - (groups - 1) / 2) * barWidth
            const y = yScale(Math.max(0, point.y))
            const height = Math.abs(yScale(0) - yScale(Math.max(0, point.y)))
            if (!Number.isFinite(center) || height <= 0) return
            elements.push(h('rect', {
              key: `b-${series.name}-${pointIndex}`,
              x: center - barWidth / 2 + offset,
              y,
              width: barWidth,
              height,
              fill: color,
              rx: 1,
            }, h('title', null, `${series.name} · ${axisLabel(point.x)} → ${formatNumber(point.y)}`)))
          })
        })
      }
      const shownSeries = data.series.slice(0, 8)
      const spacing = Math.min(96, (W - L - R) / Math.max(1, shownSeries.length))
      const legend = shownSeries.map((series, index) => h('g', {
        key: `legend-${series.name}`,
        style: { cursor: typeof onToggle === 'function' ? 'pointer' : 'default', opacity: hiddenSet.has(series.name) ? 0.35 : 1 },
        onClick: typeof onToggle === 'function' ? () => onToggle(series.name) : undefined,
      },
      h('circle', { cx: L + index * spacing, cy: 31, r: 4, fill: seriesColor(series) }),
      h('text', { x: L + index * spacing + 8, y: 35, fontSize: 10, fill: '#4b5563' },
        String(series.name).length > 12 ? `${String(series.name).slice(0, 11)}…` : String(series.name))))
      return h('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img', 'aria-label': `${kind} chart` },
        h('text', { x: L, y: 16, fontSize: 11, fill: '#374151', fontWeight: 600 },
          `${data.yLabel} · ${data.xLabel}`),
        legend,
        ...elements)
    }

    /**
     * Box-plot chart.
     * @param {object} props - chart payload with `boxes`.
     * @returns {object} the svg element.
     */
    function BoxChart({ data }) {
      const W = 760
      const H = 380
      const L = 58
      const R = 18
      const T = 24
      const B = 48
      const plotW = W - L - R
      const plotH = H - T - B
      const boxes = data.boxes ?? []
      if (boxes.length === 0) return h('div', { className: 'dc-empty' }, '—')
      const mins = boxes.map(box => Number(box.min)).filter(Number.isFinite)
      const maxs = boxes.map(box => Number(box.max)).filter(Number.isFinite)
      let yMin = Math.min(...mins)
      let yMax = Math.max(...maxs)
      const pad = (yMax - yMin) * 0.08 || 1
      yMin -= pad
      yMax += pad
      const yScale = (value) => T + plotH - ((value - yMin) / (yMax - yMin)) * plotH
      const slot = plotW / Math.max(1, boxes.length)
      const half = Math.min(28, slot * 0.28)
      const elements = []
      for (const tick of niceTicks(yMin, yMax, 5).filter(value => value >= yMin && value <= yMax)) {
        const y = yScale(tick)
        elements.push(h('line', { key: `g-${tick}`, x1: L, y1: y, x2: W - R, y2: y, stroke: '#e5e7eb', strokeDasharray: '3 3' }))
        elements.push(h('text', { key: `t-${tick}`, x: L - 8, y: y + 3, textAnchor: 'end', fontSize: 10, fill: '#6b7280' }, formatNumber(tick)))
      }
      boxes.forEach((box, index) => {
        const center = L + slot * (index + 0.5)
        const top = yScale(Number(box.q3))
        const bottom = yScale(Number(box.q1))
        elements.push(h('line', { key: `w-${index}`, x1: center, y1: yScale(Number(box.min)), x2: center, y2: yScale(Number(box.max)), stroke: '#6b7280' }))
        elements.push(h('line', { key: `wc1-${index}`, x1: center - half / 2, y1: yScale(Number(box.min)), x2: center + half / 2, y2: yScale(Number(box.min)), stroke: '#6b7280' }))
        elements.push(h('line', { key: `wc2-${index}`, x1: center - half / 2, y1: yScale(Number(box.max)), x2: center + half / 2, y2: yScale(Number(box.max)), stroke: '#6b7280' }))
        elements.push(h('rect', {
          key: `box-${index}`,
          x: center - half,
          y: Math.min(top, bottom),
          width: half * 2,
          height: Math.max(1, Math.abs(bottom - top)),
          fill: 'rgba(77,107,254,0.14)',
          stroke: PALETTE[0],
        }))
        elements.push(h('line', { key: `med-${index}`, x1: center - half, y1: yScale(Number(box.median)), x2: center + half, y2: yScale(Number(box.median)), stroke: PALETTE[0], strokeWidth: 2 }))
        elements.push(h('text', { key: `lab-${index}`, x: center, y: T + plotH + 18, textAnchor: 'middle', fontSize: 10, fill: '#6b7280' },
          String(box.name).length > 10 ? `${String(box.name).slice(0, 9)}…` : String(box.name)))
      })
      elements.push(h('line', { key: 'axis', x1: L, y1: T + plotH, x2: W - R, y2: T + plotH, stroke: '#9ca3af' }))
      return h('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img', 'aria-label': 'box chart' },
        h('text', { x: L, y: 16, fontSize: 11, fill: '#374151', fontWeight: 600 }, data.yLabel),
        ...elements)
    }

    /**
     * Heatmap chart.
     * @param {object} props - chart payload with rows/cols/values.
     * @returns {object} the svg element.
     */
    function HeatmapChart({ data }) {
      const W = 760
      const H = 380
      const L = 110
      const R = 18
      const T = 36
      const B = 24
      const rows = data.rows ?? []
      const cols = data.cols ?? []
      if (rows.length === 0 || cols.length === 0) return h('div', { className: 'dc-empty' }, '—')
      const values = data.values.flat().filter(value => typeof value === 'number' && Number.isFinite(value))
      const min = values.length > 0 ? Math.min(...values) : 0
      const max = values.length > 0 ? Math.max(...values) : 1
      const span = max - min || 1
      const cellW = (W - L - R) / cols.length
      const cellH = (H - T - B) / rows.length
      const colorOf = (value) => {
        if (typeof value !== 'number' || !Number.isFinite(value)) return '#f3f4f6'
        const t = Math.max(0, Math.min(1, (value - min) / span))
        const from = [232, 240, 255]
        const to = [30, 64, 175]
        const rgb = from.map((start, index) => Math.round(start + (to[index] - start) * t))
        return `rgb(${rgb.join(',')})`
      }
      const elements = []
      rows.forEach((row, rowIndex) => {
        elements.push(h('text', {
          key: `r-${rowIndex}`, x: L - 8, y: T + cellH * (rowIndex + 0.5) + 4, textAnchor: 'end', fontSize: 10, fill: '#4b5563',
        }, String(row).length > 12 ? `${String(row).slice(0, 11)}…` : String(row)))
        cols.forEach((col, colIndex) => {
          const value = data.values[rowIndex]?.[colIndex]
          elements.push(h('rect', {
            key: `c-${rowIndex}-${colIndex}`,
            x: L + colIndex * cellW,
            y: T + rowIndex * cellH,
            width: Math.max(1, cellW - 2),
            height: Math.max(1, cellH - 2),
            fill: colorOf(value),
            rx: 2,
          }))
          if (cellW > 44 && cellH > 18 && typeof value === 'number') {
            elements.push(h('text', {
              key: `v-${rowIndex}-${colIndex}`,
              x: L + colIndex * cellW + cellW / 2,
              y: T + rowIndex * cellH + cellH / 2 + 3,
              textAnchor: 'middle',
              fontSize: 9,
              fill: (value - min) / span > 0.55 ? '#ffffff' : '#1f2937',
            }, formatNumber(value)))
          }
        })
      })
      cols.forEach((col, index) => {
        elements.push(h('text', {
          key: `col-${index}`, x: L + cellW * (index + 0.5), y: T - 8, textAnchor: 'middle', fontSize: 10, fill: '#4b5563',
        }, String(col).length > 10 ? `${String(col).slice(0, 9)}…` : String(col)))
      })
      elements.push(h('text', { key: 'metric', x: L, y: 16, fontSize: 11, fill: '#374151', fontWeight: 600 }, data.metric ?? ''))
      elements.push(h('text', { key: 'min', x: W - R, y: H - 6, textAnchor: 'end', fontSize: 9, fill: '#6b7280' }, `${formatNumber(min)} – ${formatNumber(max)}`))
      return h('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img', 'aria-label': 'heatmap' }, ...elements)
    }

    /**
     * Pie and doughnut charts.
     * @param {object} props - chart payload plus hidden slice names and a toggle callback.
     * @returns {object} the svg element.
     */
    function PartToWholeChart({ data, hidden, onToggle }) {
      const W = 760
      const H = 380
      const cx = 250
      const cy = 200
      const radius = 128
      const inner = data.kind === 'doughnut' ? 72 : 0
      const hiddenSet = new Set(Array.isArray(hidden) ? hidden : [])
      const slices = (data.slices ?? []).filter(slice => !hiddenSet.has(slice.name))
      if (slices.length === 0) return h('div', { className: 'dc-empty' }, '—')
      const total = slices.reduce((sum, slice) => sum + Number(slice.value || 0), 0)
      if (!(total > 0)) return h('div', { className: 'dc-empty' }, '—')
      const point = (angle, r) => [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r]
      const sector = (start, end, color, name, value) => {
        const fraction = (end - start) / (Math.PI * 2)
        const title = `${name} · ${formatNumber(value)} (${(fraction * 100).toFixed(1)}%)`
        if (fraction >= 0.999) {
          if (inner > 0) {
            return h('circle', {
              key: `slice-${name}`, cx, cy, r: (radius + inner) / 2, fill: 'none', stroke: color,
              strokeWidth: radius - inner, transform: `rotate(-90 ${cx} ${cy})`,
            }, h('title', null, title))
          }
          return h('circle', { key: `slice-${name}`, cx, cy, r: radius, fill: color }, h('title', null, title))
        }
        const [x1, y1] = point(start, radius)
        const [x2, y2] = point(end, radius)
        const large = end - start > Math.PI ? 1 : 0
        let d = `M ${cx} ${cy} L ${x1} ${y1} A ${radius} ${radius} 0 ${large} 1 ${x2} ${y2} Z`
        if (inner > 0) {
          const [ix2, iy2] = point(end, inner)
          const [ix1, iy1] = point(start, inner)
          d = `M ${x1} ${y1} A ${radius} ${radius} 0 ${large} 1 ${x2} ${y2} L ${ix2} ${iy2} A ${inner} ${inner} 0 ${large} 0 ${ix1} ${iy1} Z`
        }
        return h('path', { key: `slice-${name}`, d, fill: color, stroke: 'rgba(128,128,128,.28)', strokeWidth: 1 }, h('title', null, title))
      }
      const elements = []
      let angle = -Math.PI / 2
      slices.forEach((slice, index) => {
        const end = angle + (Number(slice.value) / total) * Math.PI * 2
        elements.push(sector(angle, end, PALETTE[index % PALETTE.length], slice.name, slice.value))
        angle = end
      })
      if (inner > 0) {
        elements.push(h('text', { key: 'total-label', x: cx, y: cy - 6, textAnchor: 'middle', fontSize: 11, fill: '#6b7280' }, data.yLabel))
        elements.push(h('text', { key: 'total-value', x: cx, y: cy + 16, textAnchor: 'middle', fontSize: 16, fontWeight: 600, fill: '#374151' }, formatNumber(total)))
      }
      const shown = slices.slice(0, 10)
      shown.forEach((slice, index) => {
        const y = 54 + index * 25
        const value = Number(slice.value)
        elements.push(h('g', {
          key: `legend-${slice.name}`,
          style: { cursor: typeof onToggle === 'function' ? 'pointer' : 'default' },
          onClick: typeof onToggle === 'function' ? () => onToggle(slice.name) : undefined,
        },
        h('circle', { cx: 500, cy: y - 3, r: 5, fill: PALETTE[index % PALETTE.length] }),
        h('text', { x: 512, y, fontSize: 11, fill: '#374151' },
          `${String(slice.name).length > 16 ? `${String(slice.name).slice(0, 15)}…` : String(slice.name)}`),
        h('text', { x: 748, y, textAnchor: 'end', fontSize: 10, fill: '#6b7280' },
          `${formatNumber(value)} · ${((value / total) * 100).toFixed(1)}%`)))
      })
      if (slices.length > shown.length) {
        elements.push(h('text', { key: 'more', x: 500, y: 54 + shown.length * 25, fontSize: 10, fill: '#6b7280' }, `+${slices.length - shown.length}`))
      }
      elements.push(h('text', { key: 'title', x: 20, y: 16, fontSize: 11, fontWeight: 600, fill: '#374151' },
        `${data.yLabel} · ${data.xLabel}`))
      return h('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img', 'aria-label': `${data.kind} chart` }, ...elements)
    }

    /**
     * Radar chart for one or more grouped series over shared categories.
     * @param {object} props - chart payload plus hidden series names and a toggle callback.
     * @returns {object} the svg element.
     */
    function RadarChart({ data, hidden, onToggle }) {
      const W = 760
      const H = 400
      const cx = 380
      const cy = 214
      const radius = 126
      const hiddenSet = new Set(Array.isArray(hidden) ? hidden : [])
      const visible = (data.series ?? []).filter(series => !hiddenSet.has(series.name))
      const categories = []
      const seen = new Set()
      for (const series of visible) {
        for (const point of series.points) {
          const key = String(point.x)
          if (!seen.has(key)) { seen.add(key); categories.push(key) }
        }
      }
      if (visible.length === 0 || categories.length < 2) return h('div', { className: 'dc-empty' }, '—')
      const maxValue = Math.max(0, ...visible.flatMap(series => series.points.map(point => Number(point.y)).filter(Number.isFinite)))
      if (!(maxValue > 0)) return h('div', { className: 'dc-empty' }, '—')
      const angleOf = (index) => -Math.PI / 2 + (index / categories.length) * Math.PI * 2
      const pointAt = (index, value) => {
        const angle = angleOf(index)
        const r = (Math.max(0, Number(value) || 0) / maxValue) * radius
        return [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r]
      }
      const polygon = (values) => values.map((value, index) => pointAt(index, value)).map(pair => pair.join(',')).join(' ')
      const elements = []
      for (let ring = 1; ring <= 4; ring += 1) {
        const r = (radius * ring) / 4
        elements.push(h('polygon', {
          key: `ring-${ring}`,
          points: categories.map((_, index) => {
            const angle = angleOf(index)
            return `${cx + Math.cos(angle) * r},${cy + Math.sin(angle) * r}`
          }).join(' '),
          fill: 'none',
          stroke: '#e5e7eb',
          strokeDasharray: ring < 4 ? '3 3' : undefined,
        }))
      }
      categories.forEach((category, index) => {
        const angle = angleOf(index)
        const [x, y] = [cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius]
        elements.push(h('line', { key: `axis-${index}`, x1: cx, y1: cy, x2: x, y2: y, stroke: '#9ca3af' }))
        const lx = cx + Math.cos(angle) * (radius + 18)
        const ly = cy + Math.sin(angle) * (radius + 18)
        elements.push(h('text', {
          key: `label-${index}`, x: lx, y: ly + 3,
          textAnchor: Math.abs(lx - cx) < 8 ? 'middle' : lx > cx ? 'start' : 'end',
          fontSize: 10, fill: '#6b7280',
        }, String(category).length > 12 ? `${String(category).slice(0, 11)}…` : String(category)))
      })
      visible.forEach((series, seriesIndex) => {
        const values = categories.map(category => {
          const match = series.points.find(point => String(point.x) === category)
          return match ? Number(match.y) : 0
        })
        const color = PALETTE[seriesIndex % PALETTE.length]
        elements.push(h('polygon', { key: `area-${series.name}`, points: polygon(values), fill: color, opacity: 0.14 }))
        elements.push(h('polygon', { key: `line-${series.name}`, points: polygon(values), fill: 'none', stroke: color, strokeWidth: 1.8 }))
        values.forEach((value, index) => {
          const [x, y] = pointAt(index, value)
          elements.push(h('circle', { key: `p-${series.name}-${index}`, cx: x, cy: y, r: 2.4, fill: color },
            h('title', null, `${series.name} · ${categories[index]} → ${formatNumber(value)}`)))
        })
      })
      const shown = visible.slice(0, 8)
      shown.forEach((series, index) => {
        elements.push(h('g', {
          key: `legend-${series.name}`,
          style: { cursor: typeof onToggle === 'function' ? 'pointer' : 'default' },
          onClick: typeof onToggle === 'function' ? () => onToggle(series.name) : undefined,
        },
        h('circle', { cx: 20 + index * 108, cy: 36, r: 4, fill: PALETTE[index % PALETTE.length] }),
        h('text', { x: 30 + index * 108, y: 40, fontSize: 10, fill: '#6b7280' },
          String(series.name).length > 12 ? `${String(series.name).slice(0, 11)}…` : String(series.name))))
      })
      elements.push(h('text', { key: 'title', x: 20, y: 16, fontSize: 11, fontWeight: 600, fill: '#374151' },
        `${data.yLabel} · ${data.xLabel}`))
      return h('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img', 'aria-label': 'radar chart' }, ...elements)
    }

    /**
     * Waterfall chart with running totals and a final Total bar.
     * @param {object} props - chart payload with points and total.
     * @returns {object} the svg element.
     */
    function WaterfallChart({ data }) {
      const W = 760
      const H = 380
      const L = 58
      const R = 18
      const T = 50
      const B = 48
      const plotW = W - L - R
      const plotH = H - T - B
      const points = data.points ?? []
      if (points.length === 0) return h('div', { className: 'dc-empty' }, '—')
      const bars = points.concat([{ name: 'Total', value: data.total, start: 0, end: data.total, total: true }])
      const values = bars.flatMap(bar => [Number(bar.start), Number(bar.end), bar.total ? 0 : 0]).filter(Number.isFinite)
      let yMin = Math.min(0, ...values)
      let yMax = Math.max(0, ...values)
      const pad = (yMax - yMin) * 0.08 || 1
      yMin -= pad
      yMax += pad
      const yScale = (value) => T + plotH - ((value - yMin) / (yMax - yMin)) * plotH
      const slot = plotW / bars.length
      const width = Math.max(2, slot * 0.62)
      const elements = []
      for (const tick of niceTicks(yMin, yMax, 5).filter(value => value >= yMin && value <= yMax)) {
        const y = yScale(tick)
        elements.push(h('line', { key: `g-${tick}`, x1: L, y1: y, x2: W - R, y2: y, stroke: '#e5e7eb', strokeDasharray: '3 3' }))
        elements.push(h('text', { key: `t-${tick}`, x: L - 8, y: y + 3, textAnchor: 'end', fontSize: 10, fill: '#6b7280' }, formatNumber(tick)))
      }
      bars.forEach((bar, index) => {
        const center = L + slot * (index + 0.5)
        if (index > 0) {
          const previous = bars[index - 1]
          elements.push(h('line', {
            key: `connect-${index}`,
            x1: L + slot * (index - 0.5) + width / 2,
            y1: yScale(previous.end),
            x2: center - width / 2,
            y2: yScale(previous.end),
            stroke: '#9ca3af',
            strokeDasharray: '2 2',
          }))
        }
        const y = yScale(Math.max(bar.start, bar.end))
        const height = Math.max(1, Math.abs(yScale(bar.end) - yScale(bar.start)))
        const positive = Number(bar.value) >= 0
        const color = bar.total ? '#6b7280' : positive ? PALETTE[0] : PALETTE[6]
        elements.push(h('rect', {
          key: `bar-${index}`, x: center - width / 2, y, width, height, rx: 1, fill: color,
        }, h('title', null, `${bar.name} · ${formatNumber(bar.value)}`)))
        elements.push(h('text', {
          key: `label-${index}`, x: center, y: T + plotH + 18, textAnchor: 'middle', fontSize: 9,
          fill: '#6b7280',
        }, String(bar.name).length > 9 ? `${String(bar.name).slice(0, 8)}…` : String(bar.name)))
      })
      elements.push(h('line', { key: 'axis', x1: L, y1: T + plotH, x2: W - R, y2: T + plotH, stroke: '#9ca3af' }))
      elements.push(h('text', { key: 'title', x: L, y: 16, fontSize: 11, fontWeight: 600, fill: '#374151' },
        `${data.yLabel} · ${data.xLabel}`))
      return h('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img', 'aria-label': 'waterfall chart' }, ...elements)
    }

    /**
     * Pareto chart: descending bars and a cumulative percentage line.
     * @param {object} props - chart payload with points.
     * @returns {object} the svg element.
     */
    function ParetoChart({ data }) {
      const W = 760
      const H = 380
      const L = 58
      const R = 58
      const T = 50
      const B = 48
      const plotW = W - L - R
      const plotH = H - T - B
      const points = data.points ?? []
      if (points.length === 0) return h('div', { className: 'dc-empty' }, '—')
      const maxValue = Math.max(...points.map(point => Number(point.value) || 0), 1)
      const slot = plotW / points.length
      const width = Math.max(2, slot * 0.66)
      const yScale = (value) => T + plotH - (Math.max(0, value) / maxValue) * plotH
      const yPercent = (value) => T + plotH - (Math.max(0, Math.min(100, value)) / 100) * plotH
      const elements = []
      for (const tick of niceTicks(0, maxValue, 5).filter(value => value >= 0 && value <= maxValue)) {
        const y = yScale(tick)
        elements.push(h('line', { key: `g-${tick}`, x1: L, y1: y, x2: W - R, y2: y, stroke: '#e5e7eb', strokeDasharray: '3 3' }))
        elements.push(h('text', { key: `l-${tick}`, x: L - 8, y: y + 3, textAnchor: 'end', fontSize: 10, fill: '#6b7280' }, formatNumber(tick)))
      }
      for (let percent = 0; percent <= 100; percent += 25) {
        const y = yPercent(percent)
        elements.push(h('text', { key: `r-${percent}`, x: W - R + 8, y: y + 3, fontSize: 10, fill: '#6b7280' }, `${percent}%`))
      }
      points.forEach((point, index) => {
        const center = L + slot * (index + 0.5)
        const y = yScale(point.value)
        elements.push(h('rect', {
          key: `bar-${index}`, x: center - width / 2, y, width, height: Math.max(1, T + plotH - y), rx: 1, fill: PALETTE[0],
        }, h('title', null, `${point.name} · ${formatNumber(point.value)}`)))
        elements.push(h('text', {
          key: `label-${index}`, x: center, y: T + plotH + 18, textAnchor: 'middle', fontSize: 9,
          fill: '#6b7280',
        }, String(point.name).length > 9 ? `${String(point.name).slice(0, 8)}…` : String(point.name)))
      })
      const linePoints = points.map((point, index) => `${L + slot * (index + 0.5)},${yPercent(point.cumulative)}`).join(' ')
      elements.push(h('polyline', { key: 'cumulative', points: linePoints, fill: 'none', stroke: PALETTE[3], strokeWidth: 1.8 }))
      points.forEach((point, index) => {
        elements.push(h('circle', {
          key: `dot-${index}`, cx: L + slot * (index + 0.5), cy: yPercent(point.cumulative), r: 2.5, fill: PALETTE[3],
        }, h('title', null, `${point.name} · cumulative ${point.cumulative.toFixed(1)}%`)))
      })
      elements.push(h('line', { key: 'axis', x1: L, y1: T + plotH, x2: W - R, y2: T + plotH, stroke: '#9ca3af' }))
      elements.push(h('text', { key: 'title', x: L, y: 16, fontSize: 11, fontWeight: 600, fill: '#374151' },
        `${data.yLabel} · ${data.xLabel}`))
      return h('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img', 'aria-label': 'pareto chart' }, ...elements)
    }

    /**
     * Bubble chart: x/y plus a third numeric value for the radius.
     * @param {object} props - chart payload plus hidden series names and a toggle callback.
     * @returns {object} the svg element.
     */
    function BubbleChart({ data, hidden, onToggle }) {
      const W = 760
      const H = 380
      const L = 58
      const R = 18
      const T = 50
      const B = 44
      const plotW = W - L - R
      const plotH = H - T - B
      const hiddenSet = new Set(Array.isArray(hidden) ? hidden : [])
      const visible = (data.series ?? []).filter(series => !hiddenSet.has(series.name))
      const allX = []
      const allY = []
      for (const series of visible) {
        for (const point of series.points) {
          const x = data.xType === 'time' ? Date.parse(String(point.x)) : Number(point.x)
          if (Number.isFinite(x)) allX.push(x)
          if (Number.isFinite(point.y)) allY.push(point.y)
        }
      }
      if (allX.length === 0 || allY.length === 0) return h('div', { className: 'dc-empty' }, '—')
      let xMin = Math.min(...allX)
      let xMax = Math.max(...allX)
      if (xMin === xMax) { xMin -= 1; xMax += 1 }
      let yMin = Math.min(...allY)
      let yMax = Math.max(...allY)
      const pad = (yMax - yMin) * 0.08 || 1
      yMin -= pad
      yMax += pad
      const xScale = (value) => L + ((value - xMin) / (xMax - xMin)) * plotW
      const yScale = (value) => T + plotH - ((value - yMin) / (yMax - yMin)) * plotH
      const elements = []
      for (const tick of niceTicks(yMin, yMax, 5).filter(value => value >= yMin && value <= yMax)) {
        const y = yScale(tick)
        elements.push(h('line', { key: `g-${tick}`, x1: L, y1: y, x2: W - R, y2: y, stroke: '#e5e7eb', strokeDasharray: '3 3' }))
        elements.push(h('text', { key: `l-${tick}`, x: L - 8, y: y + 3, textAnchor: 'end', fontSize: 10, fill: '#6b7280' }, formatNumber(tick)))
      }
      for (const tick of niceTicks(xMin, xMax, 6).filter(value => value >= xMin && value <= xMax)) {
        elements.push(h('text', {
          key: `x-${tick}`, x: xScale(tick), y: T + plotH + 16, textAnchor: 'middle', fontSize: 10,
          fill: '#6b7280',
        }, data.xType === 'time' ? formatTimeLabel(new Date(tick).toISOString()) : formatNumber(tick)))
      }
      visible.forEach((series, seriesIndex) => {
        const color = PALETTE[seriesIndex % PALETTE.length]
        series.points.forEach((point, pointIndex) => {
          const x = data.xType === 'time' ? Date.parse(String(point.x)) : Number(point.x)
          if (!Number.isFinite(x) || !Number.isFinite(point.y)) return
          elements.push(h('circle', {
            key: `b-${series.name}-${pointIndex}`,
            cx: xScale(x), cy: yScale(point.y), r: Math.max(3, Math.min(14, Number(point.r) || 5)),
            fill: color, opacity: 0.42, stroke: color, strokeWidth: 1.2,
          }, h('title', null, `${series.name} · ${axisLabel(point.x)} → ${formatNumber(point.y)} · ${formatNumber(point.size)}`)))
        })
      })
      const shown = visible.slice(0, 8)
      shown.forEach((series, index) => {
        elements.push(h('g', {
          key: `legend-${series.name}`,
          style: { cursor: typeof onToggle === 'function' ? 'pointer' : 'default' },
          onClick: typeof onToggle === 'function' ? () => onToggle(series.name) : undefined,
        },
        h('circle', { cx: L + index * 108, cy: 36, r: 5, fill: PALETTE[index % PALETTE.length] }),
        h('text', { x: L + 10 + index * 108, y: 40, fontSize: 10, fill: '#6b7280' },
          String(series.name).length > 12 ? `${String(series.name).slice(0, 11)}…` : String(series.name))))
      })
      elements.push(h('line', { key: 'axis', x1: L, y1: T + plotH, x2: W - R, y2: T + plotH, stroke: '#9ca3af' }))
      elements.push(h('text', { key: 'title', x: L, y: 16, fontSize: 11, fontWeight: 600, fill: '#374151' },
        `${data.yLabel} · ${data.xLabel} · size ${data.sizeLabel ?? ''}`))
      return h('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img', 'aria-label': 'bubble chart' }, ...elements)
    }

    /**
     * Combo chart: a column series on the left axis and a line series on the right.
     * @param {object} props - chart payload with bar/line series.
     * @returns {object} the svg element.
     */
    function ComboChart({ data }) {
      const W = 760
      const H = 380
      const L = 58
      const R = 58
      const T = 50
      const B = 44
      const plotW = W - L - R
      const plotH = H - T - B
      const series = data.series ?? []
      const bars = series.find(item => item.type === 'bar') ?? series[0]
      const line = series.find(item => item.type === 'line') ?? series[1]
      if (!bars || !line) return h('div', { className: 'dc-empty' }, '—')
      const categoryMode = data.xType === 'category'
      const categories = []
      const seen = new Set()
      for (const item of [bars, line]) {
        for (const point of item.points) {
          const key = String(point.x)
          if (!seen.has(key)) { seen.add(key); categories.push(key) }
        }
      }
      const xValue = (point) => {
        if (categoryMode) return categories.indexOf(String(point.x))
        return data.xType === 'time' ? Date.parse(String(point.x)) : Number(point.x)
      }
      const barValues = bars.points.map(point => Number(point.y)).filter(Number.isFinite)
      const lineValues = line.points.map(point => Number(point.y)).filter(Number.isFinite)
      if (barValues.length === 0 || lineValues.length === 0) return h('div', { className: 'dc-empty' }, '—')
      const allX = [...bars.points, ...line.points].map(point => xValue(point)).filter(Number.isFinite)
      let xMin = Math.min(...allX)
      let xMax = Math.max(...allX)
      if (categoryMode) { xMin = -0.5; xMax = Math.max(0.5, categories.length - 0.5) }
      else if (xMin === xMax) { xMin -= 1; xMax += 1 }
      const barMin = Math.min(0, ...barValues)
      const barMax = Math.max(0, ...barValues)
      const lineMin = Math.min(0, ...lineValues)
      const lineMax = Math.max(0, ...lineValues)
      const barPad = (barMax - barMin) * 0.06 || 1
      const linePad = (lineMax - lineMin) * 0.08 || 1
      const barLo = barMin - (barMin < 0 ? barPad : 0)
      const barHi = barMax + barPad
      const lineLo = lineMin - (lineMin < 0 ? linePad : 0)
      const lineHi = lineMax + linePad
      const xScale = (value) => L + ((value - xMin) / (xMax - xMin)) * plotW
      const barScale = (value) => T + plotH - ((value - barLo) / (barHi - barLo)) * plotH
      const lineScale = (value) => T + plotH - ((value - lineLo) / (lineHi - lineLo)) * plotH
      const elements = []
      for (const tick of niceTicks(barLo, barHi, 5).filter(value => value >= barLo && value <= barHi)) {
        const y = barScale(tick)
        elements.push(h('line', { key: `g-${tick}`, x1: L, y1: y, x2: W - R, y2: y, stroke: '#e5e7eb', strokeDasharray: '3 3' }))
        elements.push(h('text', { key: `l-${tick}`, x: L - 8, y: y + 3, textAnchor: 'end', fontSize: 10, fill: '#6b7280' }, formatNumber(tick)))
      }
      for (const tick of niceTicks(lineLo, lineHi, 5).filter(value => value >= lineLo && value <= lineHi)) {
        elements.push(h('text', { key: `r-${tick}`, x: W - R + 8, y: lineScale(tick) + 3, fontSize: 10, fill: '#6b7280' }, formatNumber(tick)))
      }
      const xTicks = categoryMode
        ? categories.map((label, index) => ({ value: index, label }))
        : niceTicks(xMin, xMax, 6).filter(value => value >= xMin && value <= xMax).map(value => ({
          value, label: data.xType === 'time' ? formatTimeLabel(new Date(value).toISOString()) : formatNumber(value),
        }))
      xTicks.forEach(tick => {
        elements.push(h('text', {
          key: `x-${tick.value}`, x: xScale(tick.value), y: T + plotH + 16, textAnchor: 'middle', fontSize: 10,
          fill: '#6b7280',
        }, String(tick.label).length > 12 ? `${String(tick.label).slice(0, 11)}…` : String(tick.label)))
      })
      const slot = categoryMode ? plotW / Math.max(1, categories.length) : 0
      bars.points.forEach((point, index) => {
        const x = categoryMode ? L + slot * (xValue(point) + 0.5) : xScale(xValue(point))
        const width = categoryMode ? Math.max(2, slot * 0.55) : Math.max(4, plotW / Math.max(1, bars.points.length) * 0.55)
        const y = barScale(Math.max(0, point.y))
        const height = Math.abs(barScale(0) - barScale(Math.max(0, point.y)))
        if (!Number.isFinite(x) || height <= 0) return
        elements.push(h('rect', {
          key: `bar-${index}`, x: x - width / 2, y, width, height, rx: 1, fill: PALETTE[0],
        }, h('title', null, `${bars.name} · ${axisLabel(point.x)} → ${formatNumber(point.y)}`)))
      })
      const linePoints = line.points
        .map(point => ({ x: categoryMode ? L + slot * (xValue(point) + 0.5) : xScale(xValue(point)), y: lineScale(point.y), raw: point }))
        .filter(point => Number.isFinite(point.x) && Number.isFinite(point.y))
      elements.push(h('polyline', {
        key: 'line', fill: 'none', stroke: PALETTE[3], strokeWidth: 1.8,
        points: linePoints.map(point => `${point.x},${point.y}`).join(' '),
      }))
      linePoints.forEach((point, index) => elements.push(h('circle', {
        key: `dot-${index}`, cx: point.x, cy: point.y, r: 2.6, fill: PALETTE[3],
      }, h('title', null, `${line.name} · ${axisLabel(point.raw.x)} → ${formatNumber(point.raw.y)}`))))
      elements.push(h('line', { key: 'axis', x1: L, y1: T + plotH, x2: W - R, y2: T + plotH, stroke: '#9ca3af' }))
      elements.push(h('text', { key: 'legend-bar', x: L, y: 34, fontSize: 10, fill: '#4b5563' }, `■ ${bars.name}`))
      elements.push(h('text', { key: 'legend-line', x: L + 130, y: 34, fontSize: 10, fill: '#4b5563' }, `— ${line.name}`))
      elements.push(h('text', { key: 'title', x: L, y: 16, fontSize: 11, fontWeight: 600, fill: '#374151' },
        `${bars.name} / ${line.name} · ${data.xLabel}`))
      return h('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img', 'aria-label': 'combo chart' }, ...elements)
    }

    /**
     * Lay out weighted rectangles with a binary slice-and-dice partition.
     * @param {Array<{value: number}>} items - already sorted, positive weights.
     * @param {number} x - left.
     * @param {number} y - top.
     * @param {number} w - width.
     * @param {number} h - height.
     * @param {boolean} horizontal - split width first.
     * @returns {Array<object>} items with x/y/w/h.
     */
    function layoutTreemap(items, x, y, w, h, horizontal = true) {
      if (items.length === 0) return []
      if (items.length === 1) return [{ ...items[0], x, y, w, h }]
      const total = items.reduce((sum, item) => sum + Math.max(0, Number(item.value) || 0), 0) || 1
      let split = 1
      let acc = 0
      for (let index = 0; index < items.length; index += 1) {
        acc += Math.max(0, Number(items[index].value) || 0)
        if (acc >= total / 2) { split = Math.max(1, Math.min(items.length - 1, index + 1)); break }
      }
      const first = items.slice(0, split)
      const second = items.slice(split)
      const firstWeight = first.reduce((sum, item) => sum + Math.max(0, Number(item.value) || 0), 0)
      const ratio = Math.max(0.05, Math.min(0.95, firstWeight / total))
      if (horizontal) {
        return [
          ...layoutTreemap(first, x, y, w * ratio, h, false),
          ...layoutTreemap(second, x + w * ratio, y, w * (1 - ratio), h, false),
        ]
      }
      return [
        ...layoutTreemap(first, x, y, w, h * ratio, true),
        ...layoutTreemap(second, x, y + h * ratio, w, h * (1 - ratio), true),
      ]
    }

    /**
     * Two-level treemap.
     * @param {object} props - chart payload with groups and leaves.
     * @returns {object} the svg element.
     */
    function TreemapChart({ data }) {
      const W = 760
      const H = 400
      const L = 20
      const R = 20
      const T = 48
      const B = 16
      const groups = (data.groups ?? []).filter(group => group.value > 0)
      if (groups.length === 0) return h('div', { className: 'dc-empty' }, '—')
      const total = groups.reduce((sum, group) => sum + group.value, 0)
      const tiles = layoutTreemap(groups, L, T, W - L - R, H - T - B, true)
      const elements = []
      tiles.forEach((tile, groupIndex) => {
        const color = PALETTE[groupIndex % PALETTE.length]
        elements.push(h('rect', {
          key: `group-${groupIndex}`, x: tile.x + 1, y: tile.y + 1, width: Math.max(1, tile.w - 2), height: Math.max(1, tile.h - 2),
          fill: color, opacity: 0.14, stroke: color, strokeWidth: 1.2, rx: 2,
        }))
        if (tile.h > 20 && tile.w > 50) {
          elements.push(h('text', {
            key: `glabel-${groupIndex}`, x: tile.x + 5, y: tile.y + 14, fontSize: 9, fill: '#374151', fontWeight: 600,
          }, String(tile.name).length > Math.floor(tile.w / 6) ? `${String(tile.name).slice(0, Math.max(3, Math.floor(tile.w / 6) - 1))}…` : String(tile.name)))
        }
        const innerY = tile.y + (tile.h > 20 ? 18 : 3)
        const innerH = Math.max(1, tile.h - (innerY - tile.y) - 3)
        const leaves = layoutTreemap(tile.leaves ?? [], tile.x + 3, innerY, Math.max(1, tile.w - 6), innerH, true)
        const labelColor = textOnColor(color)
        leaves.forEach((leaf, leafIndex) => {
          const percent = total > 0 ? (leaf.value / total) * 100 : 0
          elements.push(h('rect', {
            key: `leaf-${groupIndex}-${leafIndex}`, x: leaf.x + 1, y: leaf.y + 1,
            width: Math.max(1, leaf.w - 2), height: Math.max(1, leaf.h - 2),
            fill: color, opacity: 0.55 + (leafIndex % 3) * 0.12, rx: 1,
          }, h('title', null, `${leaf.name} · ${formatNumber(leaf.value)} (${percent.toFixed(1)}%)`)))
          if (leaf.w > 66 && leaf.h > 22) {
            elements.push(h('text', {
              key: `llabel-${groupIndex}-${leafIndex}`, x: leaf.x + 5, y: leaf.y + 14, fontSize: 9, fill: labelColor, fontWeight: 600,
            }, String(leaf.name).length > Math.floor(leaf.w / 7) ? `${String(leaf.name).slice(0, Math.max(3, Math.floor(leaf.w / 7) - 1))}…` : String(leaf.name)))
            elements.push(h('text', {
              key: `lvalue-${groupIndex}-${leafIndex}`, x: leaf.x + 5, y: leaf.y + 26, fontSize: 8, fill: labelColor,
            }, formatNumber(leaf.value)))
          }
        })
      })
      elements.push(h('text', { key: 'title', x: L, y: 16, fontSize: 11, fontWeight: 600, fill: '#374151' }, `${data.yLabel} · ${data.xLabel}`))
      return h('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img', 'aria-label': 'treemap chart' }, ...elements)
    }

    /**
     * Ordered funnel chart.
     * @param {object} props - chart payload with points and total.
     * @returns {object} the svg element.
     */
    function FunnelChart({ data }) {
      const W = 760
      const H = 400
      const top = 52
      const cx = 380
      const maxWidth = 540
      const points = data.points ?? []
      if (points.length === 0) return h('div', { className: 'dc-empty' }, '—')
      const maxValue = Math.max(...points.map(point => Number(point.value) || 0), 1)
      const stageH = (H - top - 24) / points.length
      const elements = []
      points.forEach((point, index) => {
        const value = Number(point.value) || 0
        const nextValue = index + 1 < points.length ? Number(points[index + 1].value) || 0 : value * 0.88
        const w1 = Math.max(24, (value / maxValue) * maxWidth)
        const w2 = Math.max(12, (nextValue / maxValue) * maxWidth)
        const y1 = top + stageH * index
        const y2 = y1 + stageH - 3
        elements.push(h('path', {
          key: `funnel-${index}`,
          d: `M ${cx - w1 / 2} ${y1} L ${cx + w1 / 2} ${y1} L ${cx + w2 / 2} ${y2} L ${cx - w2 / 2} ${y2} Z`,
          fill: PALETTE[index % PALETTE.length], opacity: 0.86,
        }, h('title', null, `${point.name} · ${formatNumber(value)} (${(value / (data.total || maxValue) * 100).toFixed(1)}%)`)))
        elements.push(h('text', {
          key: `fname-${index}`, x: 20, y: y1 + stageH / 2 + 3, fontSize: 10, fill: '#374151',
        }, String(point.name).length > 18 ? `${String(point.name).slice(0, 17)}…` : String(point.name)))
        elements.push(h('text', {
          key: `fvalue-${index}`, x: W - 20, y: y1 + stageH / 2 + 3, textAnchor: 'end', fontSize: 10, fill: '#6b7280',
        }, `${formatNumber(value)} · ${(value / (data.total || maxValue) * 100).toFixed(1)}%`))
      })
      elements.push(h('text', { key: 'title', x: 20, y: 16, fontSize: 11, fontWeight: 600, fill: '#374151' }, `${data.yLabel} · ${data.xLabel}`))
      return h('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img', 'aria-label': 'funnel chart' }, ...elements)
    }

    /**
     * Two-ring sunburst of optional groups and their categories.
     * @param {object} props - chart payload with groups and leaves.
     * @returns {object} the svg element.
     */
    function SunburstChart({ data }) {
      const W = 760
      const H = 430
      const cx = 380
      const cy = 225
      const inner = 52
      const groupOuter = 118
      const leafOuter = 176
      const groups = (data.groups ?? []).filter(group => group.value > 0)
      if (groups.length === 0) return h('div', { className: 'dc-empty' }, '—')
      const total = groups.reduce((sum, group) => sum + group.value, 0)
      if (!(total > 0)) return h('div', { className: 'dc-empty' }, '—')
      const point = (r, angle) => [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r]
      const arcPath = (r0, r1, start, end, color, name, value, outline = null) => {
        const title = `${name} · ${formatNumber(value)} (${(value / total * 100).toFixed(1)}%)`
        if (end - start >= Math.PI * 2 - 0.001) {
          return h('circle', {
            key: `full-${name}`, cx, cy, r: (r0 + r1) / 2, fill: 'none', stroke: color,
            strokeWidth: r1 - r0,
          }, h('title', null, title))
        }
        const [x1, y1] = point(r1, start)
        const [x2, y2] = point(r1, end)
        const [x3, y3] = point(r0, end)
        const [x4, y4] = point(r0, start)
        const large = end - start > Math.PI ? 1 : 0
        const d = `M ${x1} ${y1} A ${r1} ${r1} 0 ${large} 1 ${x2} ${y2} L ${x3} ${y3} A ${r0} ${r0} 0 ${large} 0 ${x4} ${y4} Z`
        return h('path', { key: `arc-${name}`, d, fill: color, stroke: outline ?? 'none', strokeWidth: outline ? 0.7 : 0 }, h('title', null, title))
      }
      const elements = []
      let groupAngle = -Math.PI / 2
      groups.forEach((group, groupIndex) => {
        const groupSpan = (group.value / total) * Math.PI * 2
        const groupEnd = groupAngle + groupSpan
        const color = PALETTE[groupIndex % PALETTE.length]
        elements.push(arcPath(inner, groupOuter, groupAngle, groupEnd, color, group.name, group.value))
        if (groupSpan > 0.18 && group.name !== 'All') {
          const [x, y] = point((inner + groupOuter) / 2, groupAngle + groupSpan / 2)
          elements.push(h('text', {
            key: `gl-${groupIndex}`, x, y: y + 3, textAnchor: 'middle', fontSize: 9,
            fill: textOnColor(color), fontWeight: 600,
          }, String(group.name).slice(0, 14)))
        }
        let leafAngle = groupAngle
        const leaves = (group.leaves ?? []).filter(leaf => leaf.value > 0)
        leaves.forEach((leaf, leafIndex) => {
          const span = (leaf.value / group.value) * groupSpan
          const end = leafAngle + span
          elements.push(arcPath(groupOuter + 2, leafOuter, leafAngle, end, color, `${group.name} / ${leaf.name}`, leaf.value, '#ffffff'))
          if (span > 0.16) {
            const [x, y] = point((groupOuter + leafOuter) / 2, leafAngle + span / 2)
            const text = String(leaf.name)
            const label = text.length > 10 ? `${text.slice(0, 9)}…` : text
            elements.push(h('text', { key: `ll-${groupIndex}-${leafIndex}`, x, y: y + 3, textAnchor: 'middle', fontSize: 8, fill: textOnColor(color) }, label))
          }
          leafAngle = end
        })
        groupAngle = groupEnd
      })
      elements.push(h('circle', { key: 'hub', cx, cy, r: inner - 2, fill: '#f3f4f6' }))
      elements.push(h('text', { key: 'hub-value', x: cx, y: cy + 2, textAnchor: 'middle', fontSize: 14, fontWeight: 600, fill: '#374151' }, formatNumber(total)))
      elements.push(h('text', { key: 'hub-label', x: cx, y: cy + 18, textAnchor: 'middle', fontSize: 9, fill: '#6b7280' }, data.yLabel))
      elements.push(h('text', { key: 'title', x: 20, y: 16, fontSize: 11, fontWeight: 600, fill: '#374151' }, `${data.yLabel} · ${data.xLabel}`))
      return h('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img', 'aria-label': 'sunburst chart' }, ...elements)
    }

    /**
     * Candlestick (OHLC) chart.
     * @param {object} props - chart payload with open/high/low/close points.
     * @returns {object} the svg element.
     */
    function StockChart({ data }) {
      const W = 760
      const H = 400
      const L = 58
      const R = 18
      const T = 50
      const B = 46
      const plotW = W - L - R
      const plotH = H - T - B
      const points = data.points ?? []
      if (points.length === 0) return h('div', { className: 'dc-empty' }, '—')
      const lows = points.map(point => Number(point.low)).filter(Number.isFinite)
      const highs = points.map(point => Number(point.high)).filter(Number.isFinite)
      let yMin = Math.min(...lows)
      let yMax = Math.max(...highs)
      const pad = (yMax - yMin) * 0.08 || 1
      yMin -= pad
      yMax += pad
      const yScale = (value) => T + plotH - ((value - yMin) / (yMax - yMin)) * plotH
      const slot = plotW / points.length
      const width = Math.max(2, Math.min(18, slot * 0.55))
      const elements = []
      for (const tick of niceTicks(yMin, yMax, 5).filter(value => value >= yMin && value <= yMax)) {
        const y = yScale(tick)
        elements.push(h('line', { key: `g-${tick}`, x1: L, y1: y, x2: W - R, y2: y, stroke: '#e5e7eb', strokeDasharray: '3 3' }))
        elements.push(h('text', { key: `l-${tick}`, x: L - 8, y: y + 3, textAnchor: 'end', fontSize: 10, fill: '#6b7280' }, formatNumber(tick)))
      }
      const labelEvery = Math.max(1, Math.ceil(points.length / 10))
      points.forEach((point, index) => {
        const center = L + slot * (index + 0.5)
        const open = Number(point.open)
        const close = Number(point.close)
        const high = Number(point.high)
        const low = Number(point.low)
        if (![open, close, high, low].every(Number.isFinite)) return
        const up = close >= open
        const color = up ? '#16a34a' : '#dc2626'
        elements.push(h('line', {
          key: `wick-${index}`, x1: center, y1: yScale(high), x2: center, y2: yScale(low), stroke: color, strokeWidth: 1,
        }))
        const bodyY = yScale(Math.max(open, close))
        const bodyH = Math.max(1, Math.abs(yScale(open) - yScale(close)))
        elements.push(h('rect', {
          key: `body-${index}`, x: center - width / 2, y: bodyY, width, height: bodyH, fill: color, rx: 0.5,
        }, h('title', null, `${axisLabel(point.x)} · O ${formatNumber(open)} H ${formatNumber(high)} L ${formatNumber(low)} C ${formatNumber(close)}`)))
        if (index % labelEvery === 0) {
          elements.push(h('text', {
            key: `x-${index}`, x: center, y: T + plotH + 17, textAnchor: 'middle', fontSize: 9, fill: '#6b7280',
          }, data.xType === 'time' ? formatTimeLabel(new Date(point.x).toISOString()) : String(point.x).slice(0, 10)))
        }
      })
      elements.push(h('line', { key: 'axis', x1: L, y1: T + plotH, x2: W - R, y2: T + plotH, stroke: '#9ca3af' }))
      elements.push(h('text', { key: 'legend-up', x: L, y: 34, fontSize: 10, fill: '#16a34a' }, '■ close ≥ open'))
      elements.push(h('text', { key: 'legend-down', x: L + 130, y: 34, fontSize: 10, fill: '#dc2626' }, '■ close < open'))
      elements.push(h('text', { key: 'title', x: L, y: 16, fontSize: 11, fontWeight: 600, fill: '#374151' }, `${data.xLabel} · OHLC`))
      return h('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img', 'aria-label': 'stock chart' }, ...elements)
    }

    /**
     * Chart dispatcher.
     * @param {object} props - chart payload plus hidden series state.
     * @returns {object} the chart element.
     */
    function Chart({ data, hidden, onToggle }) {
      if (data === null) return h('div', { className: 'dc-empty' }, '—')
      if (data.kind === 'box') return h(BoxChart, { data })
      if (data.kind === 'heatmap') return h(HeatmapChart, { data })
      if (data.kind === 'pie' || data.kind === 'doughnut') return h(PartToWholeChart, { data, hidden, onToggle })
      if (data.kind === 'radar') return h(RadarChart, { data, hidden, onToggle })
      if (data.kind === 'waterfall') return h(WaterfallChart, { data })
      if (data.kind === 'pareto') return h(ParetoChart, { data })
      if (data.kind === 'bubble') return h(BubbleChart, { data, hidden, onToggle })
      if (data.kind === 'combo') return h(ComboChart, { data })
      if (data.kind === 'treemap') return h(TreemapChart, { data })
      if (data.kind === 'sunburst') return h(SunburstChart, { data })
      if (data.kind === 'funnel') return h(FunnelChart, { data })
      if (data.kind === 'stock') return h(StockChart, { data })
      return h(CartesianChart, { data, hidden, onToggle })
    }

    /**
     * Scientific figure workspace: one panel with journal presets, statistics,
     * a physical-size preview and SVG/PDF/PNG/TIFF export.
     * @param {object} props - figure state, profile, actions and translator.
     * @returns {object} the section.
     */
    function FigureView({ profile, figure, t, onSpec, onPreset, onLayout, onPanel, onAddPanel, onRemovePanel, onSourceDataset, onSourceTable, onSourceSql, onGenerate, onExport, onScript, onQa, onSave, onLoad, onLibrary }) {
      const spec = figure.spec
      const panels = figure.panels.length > 0 ? figure.panels : [spec]
      const columns = profile?.columns ?? []
      const numeric = columns.filter(column => /int|float|decimal|number/i.test(String(column.dtype))).map(column => column.name)
      const field = (label, control) => h('label', { className: 'dc-field' }, h('span', { className: 'dc-fieldlabel' }, label), control)
      const kinds = [
        ['bar', t('figureBar')], ['line', t('figureLine')], ['scatter', t('figureScatter')],
        ['box', t('figureBox')], ['heatmap', t('figureHeatmap')], ['volcano', t('figureVolcano')],
        ['roc', t('figureRoc')], ['forest', t('figureForest')], ['survival', t('figureSurvival')],
      ]
      const presets = [
        ['nature-single', t('figureNatureSingle')], ['nature-double', t('figureNatureDouble')],
        ['nature-120', t('figureNature120')], ['science-single', t('figureScienceSingle')],
        ['cell-single', t('figureCellSingle')], ['cell-double', t('figureCellDouble')],
        ['ieee-single', t('figureIeeeSingle')], ['ieee-double', t('figureIeeeDouble')],
        ['custom', t('figureCustom')],
      ]
      const layouts = [['1x1', '1 × 1'], ['1x2', '1 × 2'], ['2x1', '2 × 1'], ['2x2', '2 × 2'], ['1x3', '1 × 3'], ['2x3', '2 × 3'], ['hero', 'Hero + 2']]
      const slotCounts = { '1x1': 1, '1x2': 2, '2x1': 2, '2x2': 4, '1x3': 3, '2x3': 6, hero: 3 }
      const showSpread = spec.kind === 'bar' || spec.kind === 'line'
      const showPoints = spec.kind === 'bar' || spec.kind === 'line' || spec.kind === 'box'
      const showZscore = spec.kind === 'heatmap'
      const showVolcano = spec.kind === 'volcano'
      const showRoc = spec.kind === 'roc'
      const showForest = spec.kind === 'forest'
      const showSurvival = spec.kind === 'survival'
      const showSignificance = spec.kind === 'bar' || spec.kind === 'line' || spec.kind === 'box'
      const numericKinds = ['scatter', 'volcano', 'roc', 'forest', 'survival']
      const xChoices = numericKinds.includes(spec.kind) ? numeric : columns.map(column => column.name)
      const yChoices = spec.kind === 'forest' ? columns.map(column => column.name) : numeric
      const panelReady = (panel) => Boolean(panel.x) && (panel.kind === 'forest' ? Boolean(panel.low && panel.high) : Boolean(panel.y))
      const matplotlibMissing = figure.capabilities?.matplotlib?.available === false
      const pgfSupported = panels.length === 1 && ['bar', 'line', 'scatter'].includes(spec.kind)
      const disabled = figure.loading || matplotlibMissing || panels.some(panel => !panelReady(panel))
      const hiddenPanels = Math.max(0, panels.length - (slotCounts[figure.layout] ?? 1))
      const data = figure.data
      const qaManual = spec.qaManual ?? {}
      const qaItems = [
        ['claim', t('figureQaItemClaim')], ['roles', t('figureQaItemRoles')], ['stats', t('figureQaItemStats')],
        ['exclusions', t('figureQaItemExclusions')], ['colorblind', t('figureQaItemColorblind')],
        ['integrity', t('figureQaItemIntegrity')], ['journal', t('figureQaItemJournal')], ['source', t('figureQaItemSource')],
      ]
      const manualChecked = qaItems.filter(([key]) => qaManual[key] === true).length
      const manualReady = manualChecked === qaItems.length
      const autoReady = data !== null && data.stats?.qa
        && data.stats.qa.aligned === true
        && (data.stats.qa.clippedText ?? 0) === 0
        && (data.stats.qa.textCollisions ?? 0) === 0
        && (data.stats.qa.tickCollisions ?? 0) === 0
        && (data.stats.qa.axisConflicts ?? []).every(item => item.severity !== 'error')
        && data.stats.qa.printedSeverity !== 'error'
        && (data.stats.panels ?? []).every(panel => (panel.n ?? 0) > 0)
        && (figure.script === null || figure.scriptValidation?.ok === true)
      const qaReady = autoReady && manualReady
      const updateQa = (key, checked) => onSpec({ qaManual: { ...qaManual, [key]: checked } })
      useEffect(() => { onLibrary() }, [])
      return h('div', { className: 'dc-figure' },
        h('div', { className: 'dc-figurepanels' },
          h('span', { className: 'dc-fieldlabel' }, t('figureLayout')),
          h('select', {
            className: 'dc-select', value: figure.layout,
            onChange: event => onLayout(event.target.value),
          }, layouts.map(([value, label]) => h('option', { key: value, value }, label))),
          h('span', { className: 'dc-fieldlabel', style: { marginLeft: '10px' } }, t('figurePanel')),
          panels.map((panel, index) => h('button', {
            key: `${panel.label ?? 'panel'}-${index}`,
            type: 'button',
            className: 'dc-panelchip',
            'data-active': figure.activePanel === index ? 'true' : 'false',
            onClick: () => onPanel(index),
          }, panel.label ?? String.fromCharCode(97 + index))),
          h('button', { type: 'button', className: 'dc-btn', title: t('figureAddPanel'), onClick: onAddPanel }, '＋'),
          panels.length > 1 ? h('button', { type: 'button', className: 'dc-btn', title: t('figureRemovePanel'), onClick: onRemovePanel }, '−') : null,
          hiddenPanels > 0 ? h('span', { className: 'dc-hint' }, t('figureHiddenPanels', { n: hiddenPanels })) : null),
        h('div', { className: 'dc-figuresource' },
          h('span', { className: 'dc-fieldlabel' }, t('figureSourceLabel')),
          h('strong', null, figure.source?.label || ''),
          h('button', { type: 'button', className: 'dc-btn', onClick: onSourceDataset }, t('figureSourceDataset')),
          h('button', { type: 'button', className: 'dc-btn', onClick: onSourceTable }, t('figureSourceTable')),
          h('button', { type: 'button', className: 'dc-btn', onClick: onSourceSql }, t('figureSourceSql'))),
        figure.capabilities !== null
          ? h('div', { className: 'dc-figureenv' },
            `${t('figureEnv')}: ${figure.capabilities.matplotlib?.available ? `matplotlib ${figure.capabilities.matplotlib.version ?? ''}` : t('figureEnvMissing')}`,
            matplotlibMissing ? h('span', { className: 'dc-hint' }, ` · ${t('figureEnvInstall')}`) : null)
          : null,
        h('details', { className: 'dc-qa' },
          h('summary', null,
            `${t('figureQaChecklist')} · ${manualChecked}/${qaItems.length}`,
            h('span', { className: 'dc-pill', style: { marginLeft: '8px' } }, qaReady ? t('figureQaReady') : t('figureQaDraft'))),
          h('div', { className: 'dc-qachecks' },
            qaItems.map(([key, label]) => h('label', { key, className: 'dc-check' },
              h('input', { type: 'checkbox', checked: qaManual[key] === true, onChange: event => updateQa(key, event.target.checked) }),
              h('span', null, label)))),
          h('div', { className: 'dc-hint' },
            `${t('figureQaManual')} · ${manualChecked}/${qaItems.length}`)),
        h('div', { className: 'dc-figurecontrols' },
          field(t('figureName'), h('input', {
            className: 'dc-input', style: { width: '150px' }, value: spec.name,
            onChange: event => onSpec({ name: event.target.value }),
          })),
          field(t('figureKind'), h('select', {
            className: 'dc-select', value: spec.kind,
            onChange: event => onSpec({ kind: event.target.value }),
          }, kinds.map(([value, label]) => h('option', { key: value, value }, label)))),
          field(showForest ? t('figureEffect') : showVolcano ? t('figureLog2Fc') : showRoc ? t('figureScore') : showSurvival ? t('figureTime') : t('chartX'), h('select', {
            className: 'dc-select', value: spec.x,
            onChange: event => onSpec({ x: event.target.value }),
          }, xChoices.map(name => h('option', { key: name, value: name }, name)))),
          field(showForest ? t('figureLabelColumn') : showVolcano ? t('figurePValue') : showRoc ? t('figureOutcome') : showSurvival ? t('figureEvent') : t('chartY'), h('select', {
            className: 'dc-select', value: spec.y,
            onChange: event => onSpec({ y: event.target.value }),
          }, showForest ? h('option', { value: '' }, t('chartNone')) : null, yChoices.map(name => h('option', { key: name, value: name }, name)))),
          !showForest && !showVolcano ? field(t('chartGroup'), h('select', {
            className: 'dc-select', value: spec.group,
            onChange: event => onSpec({ group: event.target.value }),
          }, h('option', { value: '' }, t('chartNone')), columns.map(column => h('option', { key: column.name, value: column.name }, column.name)))) : null,
          showVolcano ? h(React.Fragment, null,
            field(t('figureLabelColumn'), h('select', {
              className: 'dc-select', value: spec.labelCol ?? '',
              onChange: event => onSpec({ labelCol: event.target.value }),
            }, h('option', { value: '' }, t('chartNone')), columns.map(column => h('option', { key: column.name, value: column.name }, column.name)))),
            field(t('figureThresholdP'), h('input', {
              className: 'dc-input', type: 'number', min: 0.0001, max: 1, step: 0.001, value: spec.thresholdP,
              onChange: event => onSpec({ thresholdP: Number(event.target.value) || 0.05 }),
            })),
            field(t('figureThresholdFc'), h('input', {
              className: 'dc-input', type: 'number', min: 0, step: 0.1, value: spec.thresholdFc,
              onChange: event => onSpec({ thresholdFc: Number(event.target.value) || 1 }),
            }))) : null,
          showForest ? h(React.Fragment, null,
            field(t('figureLow'), h('select', {
              className: 'dc-select', value: spec.low,
              onChange: event => onSpec({ low: event.target.value }),
            }, numeric.map(name => h('option', { key: name, value: name }, name)))),
            field(t('figureHigh'), h('select', {
              className: 'dc-select', value: spec.high,
              onChange: event => onSpec({ high: event.target.value }),
            }, numeric.map(name => h('option', { key: name, value: name }, name)))),
            field(t('figureNullValue'), h('input', {
              className: 'dc-input', type: 'number', step: 0.1, value: spec.nullValue,
              onChange: event => onSpec({ nullValue: Number(event.target.value) || 0 }),
            }))) : null,
          !['scatter', 'volcano', 'roc', 'forest', 'survival'].includes(spec.kind) ? field(t('figureAgg'), h('select', {
            className: 'dc-select', value: spec.agg,
            onChange: event => onSpec({ agg: event.target.value }),
          }, ['mean', 'median'].map(value => h('option', { key: value, value }, value)))) : null,
          showSpread ? field(t('figureSpread'), h('select', {
            className: 'dc-select', value: spec.spread,
            onChange: event => onSpec({ spread: event.target.value }),
          }, [
            ['none', t('figureSpreadNone')], ['sd', t('figureSd')], ['sem', t('figureSem')], ['ci95', t('figureCi')],
          ].map(([value, label]) => h('option', { key: value, value }, label)))) : null,
          field(t('figurePreset'), h('select', {
            className: 'dc-select', value: spec.preset,
            onChange: event => onPreset(event.target.value),
          }, presets.map(([value, label]) => h('option', { key: value, value }, label)))),
          field(t('figureWidth'), h('input', {
            className: 'dc-input', type: 'number', min: 40, max: 220, value: spec.widthMm,
            onChange: event => onSpec({ widthMm: Number(event.target.value) || 89, preset: 'custom' }),
          })),
          field(t('figureHeight'), h('input', {
            className: 'dc-input', type: 'number', min: 35, max: 180, value: spec.heightMm,
            onChange: event => onSpec({ heightMm: Number(event.target.value) || 65, preset: 'custom' }),
          })),
          field(t('figureFontSize'), h('input', {
            className: 'dc-input', type: 'number', min: 5, max: 12, step: 0.5, value: spec.fontSize,
            onChange: event => onSpec({ fontSize: Number(event.target.value) || 7 }),
          })),
          field(t('figureDpi'), h('select', {
            className: 'dc-select', value: spec.dpi ?? 600,
            onChange: event => onSpec({ dpi: Number(event.target.value) }),
          }, h('option', { value: 300 }, '300 dpi'), h('option', { value: 600 }, '600 dpi'))),
          showPoints ? h('label', { className: 'dc-check' },
            h('input', { type: 'checkbox', checked: spec.showPoints, onChange: event => onSpec({ showPoints: event.target.checked }) }),
            h('span', null, t('figurePoints'))) : null,
          h('label', { className: 'dc-check' },
            h('input', { type: 'checkbox', checked: spec.sharedLegend, onChange: event => onSpec({ sharedLegend: event.target.checked }) }),
            h('span', null, t('figureSharedLegend'))),
          h('label', { className: 'dc-check' },
            h('input', { type: 'checkbox', checked: spec.sharedX, onChange: event => onSpec({ sharedX: event.target.checked }) }),
            h('span', null, t('figureSharedX'))),
          h('label', { className: 'dc-check' },
            h('input', { type: 'checkbox', checked: spec.sharedY, onChange: event => onSpec({ sharedY: event.target.checked }) }),
            h('span', null, t('figureSharedY'))),
          showZscore ? h('label', { className: 'dc-check' },
            h('input', { type: 'checkbox', checked: spec.zscore, onChange: event => onSpec({ zscore: event.target.checked }) }),
            h('span', null, t('figureZscore'))) : null,
          field(t('figureAnnotation'), h('input', {
            className: 'dc-input', style: { width: '150px' }, value: spec.annotation ?? '', placeholder: 'p < 0.001',
            onChange: event => onSpec({ annotation: event.target.value }),
          })),
          showSignificance ? h(React.Fragment, null,
            h('label', { className: 'dc-check' },
              h('input', {
                type: 'checkbox', checked: spec.sigMode === 'auto',
                onChange: event => onSpec({ sigMode: event.target.checked ? 'auto' : 'manual' }),
              }),
              h('span', null, t('figureSigAuto'))),
            spec.sigMode === 'auto'
              ? h(React.Fragment, null,
                field(t('figureSigStrategy'), h('select', {
                  className: 'dc-select', value: spec.sigStrategy ?? 'control',
                  onChange: event => onSpec({ sigStrategy: event.target.value }),
                }, h('option', { value: 'control' }, t('figureSigControl')), h('option', { value: 'all' }, t('figureSigAll')))),
                (spec.sigStrategy ?? 'control') === 'control' ? field(t('figureSigControl'), h('input', {
                  className: 'dc-input', style: { width: '90px' }, value: spec.sigControl ?? '',
                  placeholder: 'first',
                  onChange: event => onSpec({ sigControl: event.target.value }),
                })) : null,
                field(t('figureSigAdjust'), h('select', {
                  className: 'dc-select', value: spec.sigAdjust ?? 'none',
                  onChange: event => onSpec({ sigAdjust: event.target.value }),
                },
                h('option', { value: 'none' }, 'none'),
                h('option', { value: 'bonferroni' }, 'Bonferroni'),
                h('option', { value: 'holm' }, 'Holm'),
                h('option', { value: 'bh' }, 'BH/FDR'))))
              : h(React.Fragment, null,
                field(t('figureSigFrom'), h('input', {
                  className: 'dc-input', style: { width: '90px' }, value: spec.sigFrom ?? '',
                  onChange: event => onSpec({ sigFrom: event.target.value }),
                })),
                field(t('figureSigTo'), h('input', {
                  className: 'dc-input', style: { width: '90px' }, value: spec.sigTo ?? '',
                  onChange: event => onSpec({ sigTo: event.target.value }),
                })),
                field(t('figureSigText'), h('input', {
                  className: 'dc-input', style: { width: '110px' }, value: spec.sigText ?? '', placeholder: '*',
                  onChange: event => onSpec({ sigText: event.target.value }),
                })))) : null,
          field(t('figureTitle'), h('input', {
            className: 'dc-input', style: { width: '180px' }, value: spec.title,
            onChange: event => onSpec({ title: event.target.value }),
          })),
          field(t('figureClaim'), h('input', {
            className: 'dc-input', style: { width: '220px' }, value: spec.claim,
            onChange: event => onSpec({ claim: event.target.value }),
          }))),
        h('div', { className: 'dc-figureactions' },
          h('button', { type: 'button', className: 'dc-btn primary', disabled, onClick: onGenerate },
            figure.loading ? t('figureLoading') : t('figureGenerate')),
          h('button', { type: 'button', className: 'dc-btn', disabled, onClick: () => onExport('svg') }, t('figureExportSvg')),
          h('button', { type: 'button', className: 'dc-btn', disabled, onClick: () => onExport('pdf') }, t('figureExportPdf')),
          h('button', { type: 'button', className: 'dc-btn', disabled, onClick: () => onExport('png') }, t('figureExportPng')),
          h('button', { type: 'button', className: 'dc-btn', disabled, onClick: () => onExport('tiff') }, t('figureExportTiff')),
          h('button', { type: 'button', className: 'dc-btn', disabled: disabled || !pgfSupported, onClick: () => onExport('pgf') }, t('figureExportPgf')),
          h('button', { type: 'button', className: 'dc-btn', disabled, onClick: onScript }, t('figureExportScript')),
          h('button', { type: 'button', className: 'dc-btn', disabled: data === null, onClick: onQa }, t('figureExportQa')),
          h('button', { type: 'button', className: 'dc-btn', disabled, onClick: onSave }, t('figureSave'))),
        figure.error !== null ? h('div', { className: 'dc-banner' }, figure.error) : null,
        h('div', { className: 'dc-figurebody' },
          h('div', { className: 'dc-figurepreview' },
            figure.loading ? h('div', { className: 'dc-empty' }, t('figureLoading'))
              : data === null ? h('div', { className: 'dc-empty' }, t('figureEmpty'))
                : h('img', {
                  src: `data:image/svg+xml;base64,${data.data}`,
                  alt: t('figurePreview'),
                  'aria-label': t('figurePreview'),
                })),
          h('div', { className: 'dc-figuremeta' },
            h('div', { className: 'dc-figurelib' },
              h('select', {
                className: 'dc-select', value: '',
                onChange: event => { if (event.target.value) onLoad(event.target.value) },
              },
              h('option', { value: '' }, figure.library.length === 0 ? t('figureNoSaved') : t('figureLoad')),
              figure.library.map(entry => h('option', { key: entry.id, value: entry.id }, entry.name)))),
            data !== null ? h('div', null, t('figureSize', {
              w: data.widthMm, h: data.heightMm, pt: spec.fontSize,
            })) : null,
            data !== null ? h('div', null, `${spec.dpi ?? 600} dpi`) : null,
            data !== null && data.stats?.qa ? h('div', null, t('figureQA', {
              n: data.stats.qa.panelCount, labels: (data.stats.qa.labels ?? []).join('/'),
            })) : null,
            data !== null && data.stats?.qa ? h('div', null, t('figureQAStatus', {
              aligned: data.stats.qa.aligned ? '✓' : '—',
              legend: data.stats.qa.sharedLegend ? '✓' : '—',
              clipped: data.stats.qa.clippedText ?? 0,
              collisions: data.stats.qa.textCollisions ?? 0,
              ticks: data.stats.qa.tickCollisions ?? 0,
            })) : null,
            data !== null && data.stats?.qa && data.stats.qa.printedPt !== undefined
              ? h('div', null, t('figureQaPrinted', { pt: data.stats.qa.printedPt }))
              : null,
            data !== null && data.stats?.qa?.heightLimitMm !== null && data.stats?.qa?.heightLimitMm !== undefined
              ? h('div', null, t('figureQaHeight', { height: data.stats.qa.heightMm, limit: data.stats.qa.heightLimitMm }))
              : null,
            data !== null && data.stats?.qa?.colorblind?.checked
              ? h('div', null, t('figureQaColorblind', { status: data.stats.qa.colorblind.status ?? '—' }))
              : null,
            data !== null && data.stats?.qa?.pdfImages !== undefined
              ? h('div', null, t('figureQaPdf', { images: data.stats.qa.pdfImages, fonts: data.stats.qa.pdfEmbeddedFonts ?? 0 }))
              : null,
            data !== null && data.stats?.qa?.warnings?.length ? h('div', { className: 'dc-hint' }, data.stats.qa.warnings.join('; ')) : null,
            data !== null && data.stats?.panels?.[figure.activePanel]?.autoSignificance
              ? h('div', null,
                t('figureAutoSig', {
                  significant: data.stats.panels[figure.activePanel].autoSignificance.significant,
                  tests: data.stats.panels[figure.activePanel].autoSignificance.tests,
                }),
                ` · ${t('figureAutoSigMeta', {
                  strategy: data.stats.panels[figure.activePanel].autoSignificance.strategy ?? 'control',
                  adjust: data.stats.panels[figure.activePanel].autoSignificance.adjust ?? 'none',
                })}`) : null,
            data !== null && data.stats?.panels?.[figure.activePanel]?.autoSignificance?.limited
              ? h('div', { className: 'dc-hint' }, t('figureAutoSigLimited')) : null,
            data !== null ? h('div', null, t('figureStats', {
              n: data.stats?.n ?? 0, kind: spec.kind, spread: spec.spread,
            })) : null,
            figure.saved !== null ? h('div', null, `${t('savedAt')}: ${figure.saved}`) : null,
            figure.dataPath !== null ? h('div', null, `${t('figureSource')}: ${figure.dataPath}`) : null,
            figure.specPath !== null ? h('div', null, `${t('figureSpecPath')}: ${figure.specPath}`) : null,
            figure.script !== null ? h('div', null, `${t('figureScript')}: ${figure.script}`) : null,
            figure.scriptValidation !== null
              ? h('div', null, `${t('figureBundleValidation')}: ${figure.scriptValidation.ok ? t('figureBundleOk') : t('figureBundleFailed')}`)
              : null,
            figure.qaReport !== null ? h('div', null, `${t('figureQa')}: ${figure.qaReport}`) : null,
            h('div', { className: 'dc-hint' }, t('figureHint')))))
    }

    /**
     * Chart tab: controls plus the rendered chart and export buttons.
     * @param {object} props - profile, chart state, actions and translator.
     * @returns {object} the section.
     */
    function ChartView({ profile, chart, t, onSpec, onGenerate, onCsv, onPng, onToggleSeries, onFigure }) {
      const columns = profile?.columns ?? []
      const numeric = columns.filter(column => /int|float|decimal|number/i.test(String(column.dtype)))
      const boxRef = useRef(null)
      const spec = chart.spec
      const field = (label, control) => h('label', { className: 'dc-field' }, h('span', { className: 'dc-fieldlabel' }, label), control)
      const kindOptions = [
        ['line', t('chartLine')], ['area', t('chartArea')], ['bar', t('chartBar')],
        ['stackedBar', t('chartStackedBar')], ['combo', t('chartCombo')], ['pie', t('chartPie')],
        ['doughnut', t('chartDoughnut')], ['scatter', t('chartScatter')], ['bubble', t('chartBubble')],
        ['radar', t('chartRadar')], ['histogram', t('chartHistogram')], ['box', t('chartBox')],
        ['heatmap', t('chartHeatmap')], ['waterfall', t('chartWaterfall')], ['pareto', t('chartPareto')],
        ['treemap', t('chartTreemap')], ['sunburst', t('chartSunburst')], ['funnel', t('chartFunnel')],
        ['stock', t('chartStock')],
      ]
      const showAgg = ['line', 'area', 'bar', 'stackedBar', 'combo', 'heatmap', 'pie', 'doughnut', 'radar', 'waterfall', 'pareto', 'treemap', 'sunburst', 'funnel'].includes(spec.type)
      const showGroup = !['histogram', 'pie', 'doughnut', 'waterfall', 'pareto', 'combo', 'funnel', 'stock'].includes(spec.type)
      const showSize = spec.type === 'bubble'
      const showLine = spec.type === 'combo'
      const showStock = spec.type === 'stock'
      const yRequired = spec.type !== 'heatmap'
      const numericLike = /int|float|decimal|number|datetime/i
      const choicesFor = (type) => type === 'bubble'
        ? columns.filter(column => numericLike.test(String(column.dtype)))
        : type === 'radar'
          ? columns.filter(column => !numericLike.test(String(column.dtype)))
          : columns
      const xChoices = choicesFor(spec.type)
      const stockField = (key, label) => h('label', { key, className: 'dc-field' },
        h('span', { className: 'dc-fieldlabel' }, label),
        h('select', {
          className: 'dc-select', value: spec[key],
          onChange: event => onSpec({ [key]: event.target.value }),
        },
        h('option', { value: '' }, t('chartNone')),
        numeric.map(column => h('option', { key: column.name, value: column.name }, column.name))))
      return h('div', null,
        h('div', { className: 'dc-chartform' },
          field(t('chartType'), h('select', { className: 'dc-select', value: spec.type, onChange: event => {
            const type = event.target.value
            const nextChoices = choicesFor(type)
            const nextX = nextChoices.some(column => column.name === spec.x) ? spec.x : (nextChoices[0]?.name ?? '')
            onSpec({ type, x: nextX })
          } },
            kindOptions.map(([value, label]) => h('option', { key: value, value }, label)))),
          field(t('chartX'), h('select', { className: 'dc-select', value: spec.x, onChange: event => onSpec({ x: event.target.value }) },
            xChoices.map(column => h('option', { key: column.name, value: column.name }, column.name)))),
          showStock ? [
            stockField('open', t('chartOpen')),
            stockField('high', t('chartHigh')),
            stockField('low', t('chartLow')),
            stockField('close', t('chartClose')),
          ] : null,
          !showStock ? field(showLine ? t('chartBarValue') : spec.type === 'heatmap' ? t('chartValue') : t('chartY'), h('select', {
            className: 'dc-select',
            value: spec.y,
            onChange: event => onSpec({ y: event.target.value }),
          },
          h('option', { value: '' }, t('chartNone')),
          (spec.type === 'heatmap' ? columns : numeric).map(column => h('option', { key: column.name, value: column.name }, column.name)))) : null,
          showLine ? field(t('chartLineValue'), h('select', {
            className: 'dc-select',
            value: spec.y2,
            onChange: event => onSpec({ y2: event.target.value }),
          },
          h('option', { value: '' }, t('chartNone')),
          numeric.map(column => h('option', { key: column.name, value: column.name }, column.name)))) : null,
          showGroup ? field(spec.type === 'heatmap' ? t('chartCols') : t('chartGroup'), h('select', {
            className: 'dc-select',
            value: spec.group,
            onChange: event => onSpec({ group: event.target.value }),
          },
          h('option', { value: '' }, t('chartNone')),
          columns.map(column => h('option', { key: column.name, value: column.name }, column.name)))) : null,
          showSize ? field(t('chartSize'), h('select', {
            className: 'dc-select',
            value: spec.size,
            onChange: event => onSpec({ size: event.target.value }),
          },
          h('option', { value: '' }, t('chartNone')),
          numeric.map(column => h('option', { key: column.name, value: column.name }, column.name)))) : null,
          showAgg ? field(t('chartAgg'), h('select', {
            className: 'dc-select',
            value: spec.agg,
            onChange: event => onSpec({ agg: event.target.value }),
          },
          ['sum', 'mean', 'count', 'min', 'max'].map(value => h('option', { key: value, value }, value)))) : null,
          spec.type === 'histogram' ? field(t('chartBins'), h('input', {
            className: 'dc-select',
            type: 'number',
            min: 3,
            max: 100,
            value: spec.bins,
            onChange: event => onSpec({ bins: Number(event.target.value) || 20 }),
          })) : null,
          h('div', { className: 'dc-chartactions' },
            h('button', { type: 'button', className: 'dc-btn primary', disabled: chart.loading || !spec.x
              || (spec.type === 'bubble' && !spec.size) || (showLine && !spec.y2)
              || (showStock && ['open', 'high', 'low', 'close'].some(key => !spec[key])), onClick: onGenerate },
              chart.loading ? t('busy') : t('generate')),
            h('button', { type: 'button', className: 'dc-btn', disabled: chart.data === null, onClick: onCsv }, t('exportCsv')),
            h('button', { type: 'button', className: 'dc-btn', disabled: chart.data === null, onClick: () => onPng(boxRef.current?.querySelector('svg') ?? null) }, t('exportPng')),
            typeof onFigure === 'function' ? h('button', { type: 'button', className: 'dc-btn', onClick: onFigure }, t('figureFromChart')) : null,
            (chart.hidden ?? []).length > 0 ? h('button', { type: 'button', className: 'dc-btn', onClick: () => onToggleSeries(null) }, t('showAll')) : null)),
        chart.error !== null ? h('div', { className: 'dc-banner' }, chart.error) : null,
        h('div', { className: 'dc-chartbox', ref: boxRef },
          chart.data !== null
            ? h(Chart, { data: chart.data, hidden: chart.hidden, onToggle: onToggleSeries })
            : h('div', { className: 'dc-empty' }, t('chartEmpty'))),
        chart.saved !== null ? h('div', { className: 'dc-note', style: { marginTop: '8px', wordBreak: 'break-all' } }, `${t('savedAt')}: ${chart.saved}`) : null)
    }

    /**
     * Settings view: file limits, chart defaults and the Python interpreter.
     * @param {object} props - settings state, change/save/close callbacks and translator.
     * @returns {object} the settings section.
     */
    function SettingsView({ view, t, onChange, onSave, onClose }) {
      if (view.loading) return h('div', { className: 'dc-empty' }, t('loading'))
      const draft = view.draft
      if (draft === null) return h('div', { className: 'dc-empty' }, view.error ?? t('loading'))
      const row = (label, control, hint) => h('label', { className: 'dc-settingsrow' },
        h('span', { className: 'dc-settingslabel' }, label),
        h('span', { className: 'dc-settingscontrol' }, control, hint ? h('span', { className: 'dc-hint' }, hint) : null))
      const typeOptions = [
        ['line', t('chartLine')], ['area', t('chartArea')], ['bar', t('chartBar')],
        ['stackedBar', t('chartStackedBar')], ['combo', t('chartCombo')], ['pie', t('chartPie')],
        ['doughnut', t('chartDoughnut')], ['scatter', t('chartScatter')], ['bubble', t('chartBubble')],
        ['radar', t('chartRadar')], ['histogram', t('chartHistogram')], ['box', t('chartBox')],
        ['heatmap', t('chartHeatmap')], ['waterfall', t('chartWaterfall')], ['pareto', t('chartPareto')],
        ['treemap', t('chartTreemap')], ['sunburst', t('chartSunburst')], ['funnel', t('chartFunnel')],
        ['stock', t('chartStock')],
      ]
      return h('div', { className: 'dc-settings' },
        h('h3', { className: 'dc-settingstitle' }, t('settings')),
        row(t('maxFileMB'), h('input', {
          className: 'dc-input',
          type: 'number',
          min: 1,
          max: 4096,
          value: draft.maxFileMB,
          placeholder: String(view.defaults?.maxFileMB || ''),
          onChange: event => onChange({ maxFileMB: event.target.value }),
        }), t('maxFileMBHint')),
        row(t('maxRows'), h('input', {
          className: 'dc-input',
          type: 'number',
          min: 1,
          max: 50000000,
          value: draft.maxRows,
          placeholder: '5000000',
          onChange: event => onChange({ maxRows: event.target.value }),
        }), t('maxRowsHint')),
        row(t('multiSelectionMode'), h('select', {
          className: 'dc-select',
          value: draft.multiSelectionMode ?? 'separate',
          onChange: event => onChange({ multiSelectionMode: event.target.value }),
        },
        h('option', { value: 'separate' }, t('multiSelectionSeparate')),
        h('option', { value: 'append' }, t('multiSelectionAppend'))), t('multiSelectionHint')),
        row(t('defaultChartType'), h('select', {
          className: 'dc-select',
          value: draft.defaultChartType,
          onChange: event => onChange({ defaultChartType: event.target.value }),
        }, typeOptions.map(([value, label]) => h('option', { key: value, value }, label)))),
        row(t('defaultAgg'), h('select', {
          className: 'dc-select',
          value: draft.defaultAgg,
          onChange: event => onChange({ defaultAgg: event.target.value }),
        }, ['sum', 'mean', 'count', 'min', 'max'].map(value => h('option', { key: value, value }, value)))),
        row(t('pythonPath'), h('input', {
          className: 'dc-input',
          type: 'text',
          value: draft.pythonPath,
          placeholder: t('auto'),
          onChange: event => onChange({ pythonPath: event.target.value }),
        }), t('pythonPathHint')),
        view.error !== null ? h('div', { className: 'dc-banner' }, view.error) : null,
        view.saved ? h('div', { className: 'dc-note' }, t('settingsSaved')) : null,
        h('div', { className: 'dc-toolbar' },
          h('button', { type: 'button', className: 'dc-btn primary', disabled: view.saving, onClick: onSave },
            view.saving ? t('busy') : t('save')),
          h('button', { type: 'button', className: 'dc-btn', onClick: onClose }, t('cancel'))))
    }

    /**
     * Directory picker for data files.
     * @param {object} props - browser state, navigation callbacks and translator.
     * @returns {object} the picker block.
     */
    function Browser({ browser, t, onUp, onClose, onEnter, onPick }) {
      return h('div', { className: 'dc-browser' },
        h('div', { className: 'dc-browserhead' },
          h('button', { type: 'button', className: 'dc-btn', disabled: browser.parent === null, title: t('up'), onClick: onUp }, '↑'),
          h('span', { className: 'dc-browserdir', title: browser.dir ?? '' }, browser.dir ?? ''),
          h('button', { type: 'button', className: 'dc-btn', onClick: onClose, 'aria-label': t('close') }, '✕')),
        browser.error !== null ? h('div', { className: 'dc-err', style: { padding: '6px 8px' } }, browser.error) : null,
        h('div', { className: 'dc-browserlist' },
          browser.loading
            ? h('div', { className: 'dc-hint', style: { padding: '6px' } }, t('loading'))
            : browser.entries.length === 0
              ? h('div', { className: 'dc-hint', style: { padding: '6px' } }, t('emptyDir'))
              : browser.entries.map(entry => h('button', {
                key: entry.path,
                type: 'button',
                className: 'dc-browserrow',
                title: entry.path,
                onClick: () => (entry.type === 'dir' ? onEnter(entry.path) : onPick(entry.path)),
              },
              h('span', { className: 'dc-browsericon' }, entry.type === 'dir' ? '📁' : '📄'),
              h('span', { className: 'dc-browsername' }, entry.name),
              entry.type === 'file' ? h('span', { className: 'dc-browsersize' }, formatSize(entry.size)) : null))))
    }

    /**
     * The frame overlay: nothing while closed, otherwise the console.
     * @param {object} props - injected store hook, actions and translator.
     * @returns {object|null} the dialog.
     */
    /**
     * Worktable manager and dataset join dialog.
     * @param {object} props - workspace state, datasets and callbacks.
     * @returns {object} the modal.
     */
    function WorkspaceView(props) {
      const { workspace, datasets, t } = props
      const worktable = datasets.find(entry => entry.id === workspace.worktableId) ?? null
      const option = (value, label) => h('option', { key: value, value }, label)
      const head = h('div', { className: 'dc-workspacehead' },
        h('div', null,
          h('h3', { className: 'dc-settingstitle' }, t('workspace')),
          h('div', { className: 'dc-hint' }, worktable?.name ?? '')),
        h('div', { className: 'dc-toolbar' },
          h('button', {
            type: 'button',
            className: 'dc-btn',
            'data-active': workspace.tab === 'worktable' ? 'true' : 'false',
            onClick: () => props.onTab('worktable'),
          }, t('worktableManager')),
          h('button', {
            type: 'button',
            className: 'dc-btn',
            'data-active': workspace.tab === 'join' ? 'true' : 'false',
            onClick: () => props.onTab('join'),
          }, t('joinManager')),
          h('button', { type: 'button', className: 'dc-btn', onClick: props.onClose }, t('close'))))
      const sourceRows = workspace.sources.map((source, index) => h('div', { className: 'dc-workspacesource', key: index },
        h('span', { className: 'dc-workspacesourcetext' },
          `${index + 1}. ${source.range || source.path || 'source'} · ${source.rowCount ?? '?'} ${t('rows')}`),
        h('button', { type: 'button', className: 'dc-btn', disabled: index === 0, onClick: () => props.onMove(index, index - 1) }, '↑'),
        h('button', { type: 'button', className: 'dc-btn', disabled: index === workspace.sources.length - 1, onClick: () => props.onMove(index, index + 1) }, '↓'),
        h('button', { type: 'button', className: 'dc-btn', disabled: workspace.sources.length <= 1, onClick: () => props.onRemove(index) }, t('workspaceRemove'))))
      const mappingRows = workspace.sourceColumns.length > 0
        ? h('div', { className: 'dc-workspacemapping' },
          h('div', { className: 'dc-hint' }, t('workspaceMapping')),
          workspace.columns.map(column => h('label', { className: 'dc-workspacemaprow', key: column },
            h('span', null, column),
            h('select', {
              className: 'dc-select',
              value: workspace.mapping[column] ?? '',
              onChange: event => props.onMapping(column, event.target.value),
            },
            option('', '—'),
            workspace.sourceColumns.map(sourceColumn => option(sourceColumn, sourceColumn))))))
        : null
      const appendBlock = h('div', { className: 'dc-workspaceappend' },
        h('div', { className: 'dc-sidelabel' }, t('workspaceAddSource')),
        h('select', {
          className: 'dc-select',
          value: workspace.sourceId,
          onChange: event => props.onSource(event.target.value),
        },
        option('', t('selectDataset')),
        datasets.filter(entry => entry.id !== workspace.worktableId).map(entry => option(entry.id, entry.name))),
        mappingRows,
        (() => {
          const source = datasets.find(entry => entry.id === workspace.sourceId)
          return source ? h('div', { className: 'dc-hint' }, t('workspacePreview', { rows: (worktable?.rows ?? 0) + source.rows })) : null
        })(),
        h('button', {
          type: 'button',
          className: 'dc-btn primary',
          disabled: workspace.sourceId === '' || workspace.loading,
          onClick: props.onAppend,
        }, t('workspaceAppend')))
      const worktablePanel = worktable === null
        ? h('div', { className: 'dc-empty' }, t('workspaceNoWorktable'))
        : h('div', { className: 'dc-workspacebody' },
          h('div', { className: 'dc-toolbar' },
            h('label', { className: 'dc-hint' }, t('workspaceName')),
            h('input', {
              className: 'dc-input',
              value: workspace.name,
              onChange: event => props.onName(event.target.value),
            }),
            h('button', { type: 'button', className: 'dc-btn', onClick: props.onRename }, t('save'))),
          h('div', { className: 'dc-sidelabel' }, t('workspaceSources')),
          h('div', { className: 'dc-workspacesources' }, sourceRows),
          appendBlock)
      const joinPanel = h('div', { className: 'dc-workspacebody' },
        h('div', { className: 'dc-workspacejoin' },
          h('label', null, t('joinLeft'),
            h('select', { className: 'dc-select', value: workspace.left, onChange: event => props.onSide('left', event.target.value) },
            option('', t('selectDataset')), datasets.map(entry => option(entry.id, entry.name)))),
          h('label', null, t('joinLeftKey'),
            h('select', { className: 'dc-select', value: workspace.leftKey, onChange: event => props.onLeftKey(event.target.value) },
            option('', '—'), workspace.leftColumns.map(column => option(column, column)))),
          h('label', null, t('joinRight'),
            h('select', { className: 'dc-select', value: workspace.right, onChange: event => props.onSide('right', event.target.value) },
            option('', t('selectDataset')), datasets.map(entry => option(entry.id, entry.name)))),
          h('label', null, t('joinRightKey'),
            h('select', { className: 'dc-select', value: workspace.rightKey, onChange: event => props.onRightKey(event.target.value) },
            option('', '—'), workspace.rightColumns.map(column => option(column, column)))),
          h('label', null, t('joinHow'),
            h('select', { className: 'dc-select', value: workspace.how, onChange: event => props.onHow(event.target.value) },
            option('inner', t('joinInner')), option('left', t('joinLeftJoin')), option('outer', t('joinOuter')))),
          h('label', null, t('workspaceName'),
            h('input', { className: 'dc-input', value: workspace.joinName, onChange: event => props.onJoinName(event.target.value) })),
          h('label', null, t('joinColumns'),
            h('input', { className: 'dc-input', value: workspace.joinColumns, placeholder: 'a,b_left', onChange: event => props.onJoinColumns(event.target.value) }))),
        h('button', { type: 'button', className: 'dc-btn primary', disabled: workspace.loading, onClick: props.onCreateJoin }, t('joinCreate')))
      return h('div', { className: 'dc-workspace' },
        head,
        workspace.error !== null ? h('div', { className: 'dc-err' }, workspace.error) : null,
        workspace.loading ? h('div', { className: 'dc-note' }, t('busy')) : null,
        workspace.tab === 'worktable' ? worktablePanel : joinPanel)
    }

    function Panel(props) {
      const state = props.useStore()
      const { t } = props
      const panelRef = useRef(null)
      const dragRef = useRef(null)
      const resizeRef = useRef(null)
      const inset = titlebarInset()

      useEffect(() => {
        if (!state.open) return undefined
        const panel = panelRef.current
        if (panel !== null) panel.focus()
        const onKeyDown = (event) => {
          if (event.key === 'Escape') {
            event.stopPropagation()
            props.close()
          }
        }
        document.addEventListener('keydown', onKeyDown, true)
        return () => document.removeEventListener('keydown', onKeyDown, true)
      }, [state.open])

      useEffect(() => {
        if (!state.open) return
        void refreshMeta().then(() => {
          const id = store.get().selectedId
          if (id !== null) void loadProfile(id)
        })
      }, [state.open])

      useEffect(() => {
        if (!state.open) return undefined
        let resetSent = false
        const inside = target => panelRef.current !== null && target instanceof Node && panelRef.current.contains(target)        // DSH's document drop handler resets its attachment overlay on drop.
        // Send it an empty drop so the overlay disappears without attaching.
        const settleOverlay = () => {
          try {
            const event = new Event('drop', { bubbles: true, cancelable: true })
            Object.defineProperty(event, 'dataTransfer', { value: { types: ['Files'], files: [] } })
            document.body.dispatchEvent(event)
          } catch {
            try {
              window.dispatchEvent(new DragEvent('dragend', { bubbles: true }))
            } catch {
              // Older engines without DragEvent: the overlay is cosmetic.
            }
          }
        }
        const onDrag = (event) => {
          if (!inside(event.target)) return
          event.preventDefault()
          event.stopImmediatePropagation()
          if (event.type === 'dragenter' || event.type === 'dragover') {
            if (event.dataTransfer !== null) event.dataTransfer.dropEffect = 'copy'
            if (!resetSent) {
              resetSent = true
              settleOverlay()
            }
          }
          if (event.type === 'drop') {
            settleOverlay()
            void importFiles(event.dataTransfer?.files ?? null)
          }
        }
        const onDragEnd = (event) => {
          if (event.isTrusted) resetSent = false
        }
        const types = ['dragenter', 'dragover', 'dragleave', 'drop']
        for (const type of types) window.addEventListener(type, onDrag, true)
        window.addEventListener('dragend', onDragEnd, true)
        return () => {
          for (const type of types) window.removeEventListener(type, onDrag, true)
          window.removeEventListener('dragend', onDragEnd, true)
        }
      }, [state.open])

      useEffect(() => {
        if (!state.open || state.layout.mode !== 'sidebar') return undefined
        if (window.innerWidth < 760) return undefined
        const column = document.querySelector('[class*="_centerCol"]')
        if (column === null) return undefined
        const previous = column.style.marginRight
        column.style.marginRight = `${state.layout.width}px`
        return () => {
          column.style.marginRight = previous
        }
      }, [state.open, state.layout.mode, state.layout.width])

      useEffect(() => {
        if (!state.open) return undefined
        const onResize = () => {
          const layout = store.get().layout
          const width = clampSidebarWidth(layout.width)
          if (width !== layout.width) setLayout({ width })
          if (layout.mode !== 'dialog' || layout.x === null || panelRef.current === null) return
          const rect = panelRef.current.getBoundingClientRect()
          const topInset = titlebarInset()
          const x = Math.min(Math.max(8, layout.x), Math.max(8, window.innerWidth - rect.width - 8))
          const y = Math.min(Math.max(topInset + 8, layout.y ?? topInset + 8), Math.max(topInset + 8, window.innerHeight - rect.height - 8))
          if (x !== layout.x || y !== layout.y) setLayout({ x, y })
        }
        window.addEventListener('resize', onResize)
        return () => window.removeEventListener('resize', onResize)
      }, [state.open])

      useEffect(() => {
        if (!state.open || state.layout.mode !== 'dialog' || state.layout.x === null) return
        const panel = panelRef.current
        if (panel === null) return
        const rect = panel.getBoundingClientRect()
        const topInset = titlebarInset()
        const x = Math.min(Math.max(8, state.layout.x), Math.max(8, window.innerWidth - rect.width - 8))
        const y = Math.min(Math.max(topInset + 8, state.layout.y ?? topInset + 8), Math.max(topInset + 8, window.innerHeight - rect.height - 8))
        if (x !== state.layout.x || y !== state.layout.y) setLayout({ x, y })
      }, [state.open, state.layout.mode, state.layout.x, state.layout.y])

      if (!state.open) return null

      const selected = state.datasets.find(entry => entry.id === state.selectedId) ?? null
      const baseDir = state.meta?.baseDir ?? ''
      const noPython = state.meta !== null && state.meta.python === null
      const sidebar = state.layout.mode === 'sidebar'

      /**
       * Start dragging the panel by its header.
       * @param {object} event - React pointer event.
       * @returns {void}
       */
      const startDrag = (event) => {
        if (event.button !== 0) return
        if (event.target instanceof Element && event.target.closest('button,input,select,textarea,a') !== null) return
        const panel = panelRef.current
        if (panel === null) return
        event.preventDefault()
        const rect = panel.getBoundingClientRect()
        dragRef.current = {
          startX: event.clientX,
          startY: event.clientY,
          left: rect.left,
          top: rect.top,
          width: rect.width,
          height: rect.height,
          mode: store.get().layout.mode,
          moved: false,
          nextLeft: rect.left,
          nextTop: rect.top,
        }
        panel.classList.add('dc-dragging')
        try {
          event.currentTarget.setPointerCapture(event.pointerId)
        } catch {
          // Pointer capture is an optimisation; window-free dragging still works.
        }
      }

      /**
       * Move the panel, or undock it once dragged left out of the sidebar.
       * @param {object} event - React pointer event.
       * @returns {void}
       */
      const moveDrag = (event) => {
        const drag = dragRef.current
        if (drag === null) return
        const dx = event.clientX - drag.startX
        const dy = event.clientY - drag.startY
        if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 4) return
        drag.moved = true
        const panel = panelRef.current
        if (drag.mode === 'sidebar') {
          if (dx > -90) return
          const width = panel !== null ? panel.getBoundingClientRect().width : store.get().layout.width
          const left = Math.min(Math.max(8, event.clientX - width / 2), Math.max(8, window.innerWidth - width - 8))
          const minTop = inset + 8
          const top = Math.min(Math.max(minTop, event.clientY - 24), Math.max(minTop, window.innerHeight - drag.height - 8))
          setLayout({ mode: 'dialog', x: left, y: top })
          drag.mode = 'dialog'
          drag.startX = event.clientX
          drag.startY = event.clientY
          drag.left = left
          drag.top = top
          drag.nextLeft = left
          drag.nextTop = top
          return
        }
        const left = Math.min(Math.max(8, drag.left + dx), Math.max(8, window.innerWidth - drag.width - 8))
        const top = Math.min(Math.max(inset + 8, drag.top + dy), Math.max(inset + 8, window.innerHeight - drag.height - 8))
        drag.nextLeft = left
        drag.nextTop = top
        if (panel !== null) {
          panel.style.left = `${left}px`
          panel.style.top = `${top}px`
          panel.classList.add('dc-floating')
          panel.classList.toggle('dc-near-right', event.clientX > window.innerWidth - 120)
        }
      }

      /**
       * Finish a drag: dock when released near the right edge.
       * @param {object} event - React pointer event.
       * @returns {void}
       */
      const endDrag = (event) => {
        const drag = dragRef.current
        dragRef.current = null
        panelRef.current?.classList.remove('dc-dragging', 'dc-near-right')
        if (drag === null || !drag.moved || drag.mode === 'sidebar') return
        if (event.clientX > window.innerWidth - 120) {
          setLayout({ mode: 'sidebar', x: drag.nextLeft, y: drag.nextTop })
        } else {
          setLayout({ mode: 'dialog', x: drag.nextLeft, y: drag.nextTop })
        }
      }

      /** Toggle between the floating dialog and the docked sidebar. */
      const toggleMode = () => {
        const layout = store.get().layout
        if (layout.mode === 'sidebar') setLayout({ mode: 'dialog' })
        else setLayout({ mode: 'sidebar', width: clampSidebarWidth(layout.width) })
      }

      /**
       * Resize the docked sidebar from its left edge.
       * @param {object} event - React pointer event.
       * @returns {void}
       */
      const startResize = (event) => {
        event.preventDefault()
        event.stopPropagation()
        const startX = event.clientX
        const startWidth = store.get().layout.width
        const panel = panelRef.current
        const column = document.querySelector('[class*="_centerCol"]')
        const move = (moveEvent) => {
          const width = clampSidebarWidth(startWidth + (startX - moveEvent.clientX))
          resizeRef.current = width
          if (panel !== null) panel.style.width = `${width}px`
          if (column !== null && window.innerWidth >= 760) column.style.marginRight = `${width}px`
        }
        const up = () => {
          window.removeEventListener('pointermove', move, true)
          window.removeEventListener('pointerup', up, true)
          if (resizeRef.current !== null) {
            setLayout({ width: resizeRef.current })
            resizeRef.current = null
          }
        }
        window.addEventListener('pointermove', move, true)
        window.addEventListener('pointerup', up, true)
      }

      const panelClass = `dc-panel${sidebar ? ' dc-sidebar' : ''}${!sidebar && state.layout.x !== null ? ' dc-floating' : ''}`
      const panelStyle = sidebar
        ? { width: `${clampSidebarWidth(state.layout.width)}px`, top: inset > 0 ? `${inset}px` : undefined }
        : (state.layout.x !== null ? { left: `${state.layout.x}px`, top: `${state.layout.y}px` } : undefined)

      return h(React.Fragment, null,
        h(Styles),
        h('div', {
          className: `dc-backdrop${sidebar ? ' dc-backdrop-sidebar' : ''}`,
          style: !sidebar && inset > 0 ? { paddingTop: `${24 + inset}px` } : undefined,
          onMouseDown: (event) => {
            if (!sidebar && event.target === event.currentTarget) props.close()
          },
        },
        h('div', {
          className: panelClass,
          role: 'dialog',
          'aria-modal': sidebar ? 'false' : 'true',
          'aria-label': t('title'),
          tabIndex: -1,
          ref: panelRef,
          style: panelStyle,
        },
        sidebar
          ? h('div', {
            className: 'dc-sidebar-resizer',
            onPointerDown: startResize,
            title: t('resizeSidebar'),
          })
          : null,
        h('div', {
          className: 'dc-head',
          onPointerDown: startDrag,
          onPointerMove: moveDrag,
          onPointerUp: endDrag,
          onPointerCancel: endDrag,
          onDoubleClick: (event) => {
            if (event.target instanceof Element && event.target.closest('button') !== null) return
            toggleMode()
          },
        },
          h(GridIcon, { size: 18 }),
          h('h2', { className: 'dc-title' }, t('title')),
          selected !== null ? h('span', { className: 'dc-headmeta' }, `${selected.name} · ${t('meta', { rows: selected.rows.toLocaleString(), cols: selected.cols })}`) : null,
          h('span', { className: 'dc-spacer' }),
          h('button', {
            type: 'button',
            className: 'dc-btn',
            title: sidebar ? t('float') : t('sidebar'),
            'aria-label': sidebar ? t('float') : t('sidebar'),
            onClick: toggleMode,
          }, sidebar ? t('floatShort') : t('sidebarShort')),
          h('button', { type: 'button', className: 'dc-btn', title: t('worktableManager'), onClick: () => { void openWorktableManager() } }, t('worktable')),
          h('button', { type: 'button', className: 'dc-btn', title: t('joinManager'), onClick: () => { void openJoinManager() } }, t('joinManager')),
          h('button', { type: 'button', className: 'dc-btn', title: t('refreshSource'), onClick: () => { void refreshSelected() } }, t('refreshSource')),
          h('button', { type: 'button', className: 'dc-btn', title: t('settings'), 'aria-label': t('settings'), onClick: () => { void openSettings() } }, '⚙'),
          h('button', { type: 'button', className: 'dc-btn', onClick: () => { void refreshMeta() } }, t('refresh')),
          h('button', { type: 'button', className: 'dc-btn', onClick: props.close, 'aria-label': t('close') }, '✕')),
        noPython ? h('div', { className: 'dc-banner', style: { margin: '10px 16px 0' } }, `${t('noPython')} — ${t('error')}`) : null,
        h('div', { className: 'dc-body' },
          sidebar ? null : h('aside', { className: 'dc-side' },
            h('div', { className: 'dc-sidelabel' }, t('dataset')),
            h('div', { className: 'dc-datasets' },
              state.datasets.length === 0
                ? h('div', { className: 'dc-empty' }, t('noDatasets'))
                : state.datasets.map((entry) => {
                  const mine = state.sessionId === null || state.sessionId === ''
                    || (entry.ownerSessionId ?? null) === state.sessionId
                  return h('div', { key: entry.id, style: { display: 'flex', gap: '4px', alignItems: 'center' } },
                    h('button', {
                      type: 'button',
                      className: 'dc-dataset',
                      'data-active': entry.id === state.selectedId ? 'true' : 'false',
                      onClick: () => selectDataset(entry.id),
                      title: entry.path,
                    },
                    h('span', { style: { flex: 1, minWidth: 0 } },
                      h('div', { className: 'dc-dsname' }, entry.name,
                        mine ? null : h('span', { className: 'dc-tag' }, t('otherSession'))),
                      h('div', { className: 'dc-dsmeta' },
                        t('meta', { rows: entry.rows.toLocaleString(), cols: entry.cols }),
                        entry.origin?.kind === 'selection'
                          ? ` · ${entry.origin.worktable ? t('worktable') : t('selection')}`
                            + (entry.origin.sources?.length > 1 ? ` · ${t('selectionSources', { count: entry.origin.sources.length })}` : '')
                            + (entry.origin.stale ? ` · ${t('sourceStale')}` : '')
                          : entry.origin?.kind === 'join' ? ` · ${t('joinManager')}` : '')),
                    ),
                    h('button', {
                      type: 'button',
                      className: 'dc-btn',
                      style: { height: '24px', padding: '0 6px' },
                      title: t('delete'),
                      onClick: () => { void closeDataset(entry.id) },
                    }, '×'))
                })),
            state.meta !== null && Array.isArray(state.meta.recent) && state.meta.recent.length > 0
              ? h('div', { className: 'dc-recent' },
                h('div', { className: 'dc-recenthead' },
                  h('span', null, t('recent')),
                  h('button', { type: 'button', className: 'dc-linkbtn', onClick: () => { void clearRecent() } }, t('clearRecent'))),
                state.meta.recent.slice(0, 6).map(entry => h('button', {
                  key: `${entry.path}|${entry.requestedSheet ?? ''}`,
                  type: 'button',
                  className: 'dc-recentrow',
                  disabled: entry.exists !== true,
                  title: entry.path,
                  onClick: () => {
                    if (entry.exists === true) void openDataset(entry.path)
                  },
                },
                h('span', { className: 'dc-recentname' }, entry.name ?? entry.path.split(/[\\/]/).pop()),
                h('span', { className: 'dc-recenttime' },
                  entry.exists === true ? formatRecentTime(entry.openedAt) : t('fileMissing')))))
              : null,
            state.folder.entries.length > 0
              ? h('div', { className: 'dc-folder' },
                h('div', { className: 'dc-folderhead' }, `${t('folder')}: ${state.folder.name}`),
                h('div', { className: 'dc-folderlist' },
                  state.folder.entries.map(entry => h('button', {
                    key: `${entry.path}|${entry.name}`,
                    type: 'button',
                    className: 'dc-folderrow',
                    disabled: state.dropBusy,
                    title: `${entry.path} · ${formatSize(entry.size)}`,
                    onClick: () => { void uploadFile(entry.file) },
                  },
                  h('span', { className: 'dc-folderpath' }, entry.path),
                  h('span', { className: 'dc-foldersize' }, formatSize(entry.size))))))
              : null,
            h('div', { className: 'dc-open' },
              h('input', {
                className: 'dc-input',
                value: state.form.path,
                placeholder: t('pathPlaceholder'),
                spellCheck: false,
                onChange: event => store.set(current => ({ ...current, form: { ...current.form, path: event.target.value } })),
                onKeyDown: (event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    void openDataset(store.get().form.path)
                  }
                },
              }),
              h('div', { className: 'dc-openrow' },
                h('button', {
                  type: 'button',
                  className: 'dc-btn primary',
                  disabled: state.form.busy || state.form.path.trim() === '',
                  onClick: () => { void openDataset(store.get().form.path) },
                }, state.form.busy ? t('busy') : t('openFile'))),
              h('div', { className: 'dc-openrow', style: { marginTop: '6px' } },
                h('button', { type: 'button', className: 'dc-btn', onClick: pickFolder }, t('pickFolder')),
                h('button', { type: 'button', className: 'dc-btn', onClick: pickFile }, t('pickFile'))),
              state.dropBusy ? h('div', { className: 'dc-note' }, t('importing')) : null,
              state.form.error !== null ? h('div', { className: 'dc-err' }, state.form.error) : null,
              h('div', { className: 'dc-hint' }, t('dropHint')),
              h('div', { className: 'dc-hint', title: baseDir }, t('openHint', { base: baseDir || 'cwd' })),
              h('div', { className: 'dc-hint' }, t('unsupported')),
              state.folder.error === 'noSupported' ? h('div', { className: 'dc-err' }, t('noSupportedFiles')) : null)),
          h('section', { className: 'dc-main' },
            sidebar
              ? h('div', { className: 'dc-sidebar-tools' },
                h('select', {
                  className: 'dc-select dc-sidebar-select',
                  value: state.selectedId ?? '',
                  'aria-label': t('dataset'),
                  onChange: (event) => {
                    if (event.target.value !== '') selectDataset(event.target.value)
                  },
                },
                h('option', { value: '' }, state.datasets.length === 0 ? t('noDatasets') : t('dataset')),
                state.datasets.map(entry => h('option', { key: entry.id, value: entry.id }, entry.name))),
                h('button', { type: 'button', className: 'dc-btn', title: t('pickFile'), onClick: pickFile }, '＋'),
                h('button', { type: 'button', className: 'dc-btn', title: t('pickFolder'), onClick: pickFolder }, '📁'),
                state.dropBusy ? h('span', { className: 'dc-hint' }, t('importing')) : null)
              : null,
            state.workspace.open
              ? h(WorkspaceView, {
                workspace: state.workspace,
                datasets: state.datasets,
                t,
                onTab: tab => {
                  setWorkspace({ tab, error: null })
                  if (tab === 'join') void openJoinManager()
                  else void openWorktableManager()
                },
                onClose: () => setWorkspace({ open: false, error: null }),
                onName: name => setWorkspace({ name }),
                onRename: () => { void renameWorktable() },
                onRemove: index => { void mutateWorktableSource('remove-source', { index }) },
                onMove: (from, to) => { void mutateWorktableSource('move-source', { from, to }) },
                onSource: id => { void selectWorktableSource(id) },
                onMapping: (column, source) => {
                  const mapping = { ...store.get().workspace.mapping, [column]: source }
                  setWorkspace({ mapping })
                },
                onAppend: () => { void appendMappedSource() },
                onSide: (side, id) => { void selectJoinSide(side, id) },
                onLeftKey: leftKey => setWorkspace({ leftKey }),
                onRightKey: rightKey => setWorkspace({ rightKey }),
                onHow: how => setWorkspace({ how }),
                onJoinName: joinName => setWorkspace({ joinName }),
                onJoinColumns: joinColumns => setWorkspace({ joinColumns }),
                onCreateJoin: () => { void createJoin() },
              })
              : state.settingsView.open
                ? h(SettingsView, {
                view: state.settingsView,
                t,
                onChange: setSettingsDraft,
                onSave: () => { void saveSettings() },
                onClose: closeSettings,
              })
              : selected === null
                ? h('div', { className: 'dc-empty' }, t('openFirst'))
                : h(React.Fragment, null,
                h('div', { className: 'dc-tabs', role: 'tablist' },
                  ['profile', 'table', 'sql', 'chart', 'figure'].map(view => h('button', {
                    key: view,
                    type: 'button',
                    role: 'tab',
                    className: 'dc-tab',
                    'data-active': state.view === view ? 'true' : 'false',
                    onClick: () => {
                      store.set(current => ({ ...current, view, status: null }))
                      if (view === 'profile' && state.profile === null) void loadProfile(selected.id)
                      if (view === 'table' && state.table === null) void loadTable(selected.id, 0, null, false)
                      if (view === 'chart' && state.chart.data === null && !state.chart.loading && state.chart.spec.x) void generateChart()
                      if (view === 'figure') { ensureFigureSpec(state.profile); void loadFigureLibrary(); void loadFigureCapabilities() }
                    },
                  }, t(view)))),
                h('div', { className: 'dc-content' },
                  state.status !== null ? h('div', { className: 'dc-note' },
                    typeof state.status === 'string' ? state.status : t(state.status.key, state.status.params)) : null,
                  state.view === 'profile' ? h(ProfileView, { profile: state.profile, dataset: selected, t }) : null,
                  state.view === 'table'
                    ? h(TableView, {
                      table: state.table,
                      loading: state.tableLoading,
                      page: state.page,
                      sort: state.sort,
                      desc: state.desc,
                      onPrev: () => { void loadTable(selected.id, Math.max(0, state.page - 1), state.sort, state.desc) },
                      onNext: () => { void loadTable(selected.id, state.page + 1, state.sort, state.desc) },
                      onSort: (column) => {
                        const next = state.sort !== column
                          ? { sort: column, desc: false }
                          : state.desc
                            ? { sort: null, desc: false }
                            : { sort: column, desc: true }
                        void loadTable(selected.id, 0, next.sort, next.desc)
                      },
                      onFigure: useTableFigureSource,
                      filterDraft: state.filterDraft,
                      appliedFilter: state.tableWhere,
                      filtered: state.filtered,
                      onFilter: value => store.set(current => ({ ...current, filterDraft: value })),
                      onApplyFilter: () => { void loadTable(selected.id, 0, state.sort, state.desc, state.filterDraft.trim()) },
                      onClearFilter: () => {
                        store.set(current => ({ ...current, filterDraft: '' }))
                        void loadTable(selected.id, 0, state.sort, state.desc, '')
                      },
                      t,
                    })
                    : null,
                  state.view === 'sql'
                    ? h(QueryView, {
                      query: state.query,
                      tables: [
                        { id: selected.id, name: selected.name, primary: true },
                        ...state.datasets
                          .filter(entry => entry.id !== selected.id)
                          .map(entry => ({ id: entry.id, name: entry.name, primary: false })),
                      ],
                      page: state.queryPage,
                      onPrev: () => store.set(current => ({ ...current, queryPage: Math.max(0, current.queryPage - 1) })),
                      onNext: () => store.set(current => ({ ...current, queryPage: current.queryPage + 1 })),
                      onSql: sql => store.set(current => ({ ...current, query: { ...current.query, sql } })),
                      onRun: () => { void runQuery() },
                      onFigure: useSqlFigureSource,
                      t,
                    })
                    : null,
                  state.view === 'chart'
                    ? h(ChartView, {
                      profile: state.profile,
                      chart: state.chart,
                      t,
                      onSpec: setChartSpec,
                      onGenerate: () => { void generateChart() },
                      onCsv: () => { void saveChartCsv() },
                      onPng: (svg) => { void saveChartPng(svg) },
                      onToggleSeries: toggleSeries,
                      onFigure: sendChartToFigure,
                    })
                    : null,
                  state.view === 'figure'
                    ? h(FigureView, {
                      profile: state.figure.sourceProfile ?? state.profile,
                      figure: state.figure,
                      t,
                      onSpec: setFigureSpec,
                      onPreset: setFigurePreset,
                      onLayout: setFigureLayout,
                      onPanel: setActiveFigurePanel,
                      onAddPanel: addFigurePanel,
                      onRemovePanel: removeFigurePanel,
                      onSourceDataset: useDatasetFigureSource,
                      onSourceTable: useTableFigureSource,
                      onSourceSql: useSqlFigureSource,
                      onGenerate: () => { void generateFigure() },
                      onExport: (format) => { void exportFigure(format) },
                      onScript: () => { void exportFigureScript() },
                      onQa: () => { void exportFigureQa() },
                      onSave: () => { void saveFigureSpec() },
                      onLoad: (id) => { void loadSavedFigure(id) },
                      onLibrary: () => { void loadFigureLibrary() },
                    })
                    : null)))))))
    }

    /**
     * Browser plugin body.
     * @param {object} ctx - client context with slots and locale.
     */
    function apply(ctx) {
      const t = ctx.locale.bind(NS)
      ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'data-console: dictionaries')
      ctx.effect(() => {
        const listener = (event) => { void openFromEditor(event.detail) }
        window.addEventListener('dsh-data-console:open', listener)
        return () => window.removeEventListener('dsh-data-console:open', listener)
      }, 'data-console: open from other plugins')
      ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
        name: 'conversation.input.left',
        id: 'data-console.trigger',
        order: 42,
        inject: () => ({
          t,
          open: (sessionId) => store.set(state => ({
            ...state,
            open: true,
            status: null,
            sessionId: sessionId ?? null,
            selectedId: null,
            table: null,
            profile: null,
            page: 0,
            sort: null,
            desc: false,
          })),
        }),
      }, Trigger))
      ctx.slots.inject('shell.overlay', () => ctx.slots.register({
        name: 'shell.overlay',
        id: 'data-console.panel',
        order: 35,
        inject: () => ({
          t,
          useStore: store.use,
          close: () => store.set(state => ({ ...state, open: false })),
        }),
      }, Panel))
    }

    return {
      inject: ['slots', 'locale'],
      apply,
    }
  },
})
