# Excel 选区导入与工作集接口（1.2.0）

本文档记录 `dsh-data-console` 与 `dsh-excel-limited-editor` 之间的选区协议，以及 1.2.0 新增的工作集管理、列映射、连接和刷新接口。

## 1. 设置

设置页保留 `multiSelectionMode`：

- `separate`（默认）：每个连续选区块成为独立数据集。
- `append`：按选区顺序追加到一个工作集。

Excel 发送面板读取该值作为默认值，并允许单次覆盖。持久化位置：`~/.dsh/data-console/settings.json`。

## 2. 导入接口

`POST /api/data-console/selection`

### 2.1 多块请求（0.5.0 编辑器使用）

```json
{
  "sessionId": "session-1",
  "name": "销售.xlsx · 销售数据 · 2 个区域",
  "mode": "separate",
  "blocks": [
    {
      "columns": ["产品", "数量", "单价"],
      "rows": [["A 型", 12, 39.9], ["B 型", 8, 59.5]],
      "source": {
        "path": "<data>/销售.xlsx",
        "sheet": "销售数据",
        "range": "B3:D4 · 2 行 × 3 列",
        "a1": "B3:D4",
        "header": true,
        "modified": true
      }
    },
    {
      "columns": ["产品", "数量", "单价"],
      "rows": [["C 型", 21, 12]],
      "source": {
        "path": "<data>/销售.xlsx",
        "sheet": "销售数据",
        "range": "B8:D8 · 1 行 × 3 列",
        "a1": "B8:D8",
        "header": false,
        "modified": true
      }
    }
  ]
}
```

- `source.range` 是显示用标签；`source.a1` 是纯 A1 范围，供刷新使用。
- `source.header` 记录该块是否跳过了首行；每个块独立。
- `mode: "separate"`：每块创建一个数据集，响应包含 `datasets` 数组；`dataset` 仍指向第一个，兼容旧调用方。
- `mode: "append"`：所有块的 `columns` 必须完全一致，否则返回 `409 SCHEMA_MISMATCH`；通过后按块顺序拼接，再追加到当前会话最近的工作集。

### 2.2 单块兼容请求

旧的 `source` + `columns` + `rows` 请求仍可用，等价于只有一个块的请求：

```json
{
  "sessionId": "session-1",
  "mode": "separate",
  "source": { "path": "<data>/销售.xlsx", "sheet": "销售数据", "range": "B2:D101", "modified": true },
  "columns": ["产品", "数量", "单价"],
  "rows": [["A 型", 12, 39.9]]
}
```

### 2.3 限制

- 单块最多 50,000 行、200 列、200,000 单元格；
- 工作集最多 200,000 行（追加/映射追加时检查）；
- 列名会去首尾空格、空名替换为 `column_N`，重名加 `_2` 等后缀；
- 每行长度必须与列数一致；
- 只接受 `null`、字符串、布尔值和有限数字；
- 发送只复制，不修改原工作簿。

## 3. 来源元数据

数据集带有 `origin`：

```json
{
  "kind": "selection",
  "worktable": true,
  "columns": ["产品", "数量", "单价"],
  "sources": [
    {
      "path": "<data>/销售.xlsx",
      "sheet": "销售数据",
      "range": "B3:D4 · 2 行 × 3 列",
      "a1": "B3:D4",
      "header": true,
      "modified": true,
      "rowCount": 2
    }
  ],
  "createdAt": 1796990000000
}
```

- 独立数据集：`worktable: false`，通常一个来源。
- 工作集：`worktable: true`，`sources` 保留每个来源及其 `rowCount`。
- `origin.stale` 由 Host 在源文件 mtime 晚于快照时动态添加；数据集列表显示“来源已更新”。
- 关闭数据集会删除对应 `selection-*.json` / `join-*.json` 快照。

## 4. 工作集管理

`GET /api/data-console/worktable?dataset=<id>`

返回 `dataset`、`columns` 和 `sources`。工作集必须由 1.2.0 创建或重新追加，来源才带 `rowCount`；旧工作集没有行数，不能安全移除/重排。

`POST /api/data-console/worktable`

### 4.1 重命名

```json
{ "dataset": "ds12", "action": "rename", "name": "销售工作集", "sessionId": "session-1" }
```

### 4.2 移除来源

```json
{ "dataset": "ds12", "action": "remove-source", "index": 0, "sessionId": "session-1" }
```

### 4.3 调整来源顺序

```json
{ "dataset": "ds12", "action": "move-source", "from": 0, "to": 1, "sessionId": "session-1" }
```

移除/移动后写入新快照并替换数据集；旧快照删除。

### 4.4 按列映射追加

```json
{
  "dataset": "ds12",
  "action": "append-mapped",
  "sourceId": "ds20",
  "mapping": { "产品": "品名", "数量": "数量", "单价": "单价" },
  "sessionId": "session-1"
}
```

- `mapping` 的键是目标工作集列，值是来源列；
- 未映射或来源不存在的列填 `null`；
- 来源可以是选区、工作集、连接结果或普通文件数据集；
- 来源行数写入新 `source.rowCount`。

## 5. 数据集连接

`POST /api/data-console/join`

```json
{
  "left": "ds12",
  "right": "ds20",
  "leftKey": "产品",
  "rightKey": "品名",
  "how": "left",
  "name": "销售 ⋈ 产品",
  "columns": ["产品", "数量", "单价"],
  "sessionId": "session-1"
}
```

- `how`: `inner` / `left` / `outer`；
- `columns` 可选；省略则保留合并后的全部列；
- 结果写入 `join-*.json`，`origin.kind = "join"`，保留左右数据集名称/键/方式；
- 结果最多 200,000 行；连接数据集不能从单一来源刷新。

## 6. 刷新来源

`POST /api/data-console/refresh`

```json
{ "dataset": "ds12", "sessionId": "session-1" }
```

- 选区/工作集：按每个 `source.a1` + `header` 从工作簿重新读取（`openpyxl`，缓存公式值），重建快照并替换数据集；
- 普通文件数据集：从磁盘重新打开；
- 旧选区没有 `a1/header`、连接结果、映射追加来源会返回 `REFRESH_UNAVAILABLE`；
- 公式单元格读取缓存值；修改输入后仍需先在 Excel 重算并保存。

## 7. 涉及文件

- `index.js`
  - `openSelection()` / `openSelectionBlocks()` / `openJoin()`
  - `worktableInfo()` / `mutateWorktable()` / `refreshDataset()`
  - `POST /api/data-console/selection`
  - `GET/POST /api/data-console/worktable`
  - `POST /api/data-console/join`
  - `POST /api/data-console/refresh`
  - `publicDataset()` 的 `origin.stale`
- `py/sidecar.py`
  - `table`、`range`、`join` 操作
- `client.js`
  - 工作集/连接对话框、来源管理、列映射、刷新按钮、来源过期标记
- `py/test_sidecar.py`
  - `range` / `table` / `join`（含保留列）
- `test/routes-smoke.mjs`
  - 多块导入、工作集管理、映射追加、连接、清理
