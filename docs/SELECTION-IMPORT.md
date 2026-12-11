# Excel 选区导入（2026-12-11）

本文档记录 `dsh-data-console` 为 Excel 受限编辑器新增的选区导入能力，方便后续对话继续修改。

## 1. 新增设置

设置页新增：

- `multiSelectionMode`: `separate` | `append`
  - `separate`（默认）：每个选区成为独立数据集。
  - `append`：选区纵向追加到一个“工作集”数据集。

Excel 编辑器的发送面板会读取该设置作为默认值，并允许本次发送临时覆盖。

持久化位置不变：`~/.dsh/data-console/settings.json`。

## 2. 新接口

`POST /api/data-console/selection`

请求示例：

```json
{
  "sessionId": "session-1",
  "name": "销售.xlsx · 销售数据 · B2:D101",
  "mode": "separate",
  "source": {
    "path": "<data>/销售.xlsx",
    "sheet": "销售数据",
    "range": "B2:D101",
    "modified": true
  },
  "columns": ["产品", "数量", "单价"],
  "rows": [["A 型", 12, 39.9], ["B 型", 8, 59.5]]
}
```

响应：

```json
{
  "ok": true,
  "mode": "separate",
  "worktable": false,
  "dataset": { "id": "ds12", "name": "...", "rows": 2, "cols": 3, "origin": { "...": "..." } },
  "profile": { "...": "..." }
}
```

## 3. 数据集来源元数据

导入的数据集带有 `origin`：

```json
{
  "kind": "selection",
  "worktable": false,
  "columns": ["产品", "数量", "单价"],
  "sources": [
    {
      "path": "<data>/销售.xlsx",
      "sheet": "销售数据",
      "range": "B2:D101",
      "modified": true
    }
  ],
  "createdAt": 1796990000000
}
```

- 独立数据集：`worktable: false`，一个来源。
- 工作集：`worktable: true`，`sources` 保留所有追加来源。
- 侧栏数据集卡片会显示“Excel 选区”或“工作集”及来源数量。

## 4. 追加规则

`mode: "append"` 时：

- 选中该会话最近的工作集数据集；
- 列名和顺序必须完全一致才追加；
- 不一致返回 `409 SCHEMA_MISMATCH`，不会静默错位；
- 追加后替换原工作集数据集，`sources` 累加；
- 工作集默认名称为“工作集”。

当前不支持按列映射、按键 join、去重；这些留给后续版本。

## 5. 存储与生命周期

- 选区快照写入 `~/.dsh/data-console/selections/selection-*.json`；
- 使用 JSON records，数据台侧按 `.json` 读取，因此重启后可恢复；
- 选区快照是内部缓存，不进入侧栏「最近打开」列表；
- 关闭选区数据集时删除对应快照；
- 追加替换旧工作集时删除旧快照；
- 单个选区限制：50,000 行、200 列、200,000 单元格。

## 6. 涉及文件

- `index.js`
  - `DEFAULT_SETTINGS.multiSelectionMode`
  - `POST /api/data-console/selection`
  - `openSelection()`
  - `publicDataset()` 增加 `origin`
  - 数据集状态保存/恢复保留 `name` 和 `origin`
  - 关闭选区数据集时清理快照
- `client.js`
  - 设置页“Excel 多选区处理方式”
  - 数据集卡片显示选区/工作集来源
- `test/routes-smoke.mjs`
  - 选区导入、追加、列不一致 409、关闭清理冒烟

## 7. 后续可扩展点

- Ctrl 多段选区：请求体改为 `ranges: [...]`，每段独立来源/表头；
- 列映射后再追加；
- 按键连接（join）；
- 把工作集保存为命名视图或导出模板；
- 按来源更新时间自动刷新选区数据集。
