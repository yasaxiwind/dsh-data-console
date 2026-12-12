/**
 * Data console — Host half.
 *
 * Runs a small Python sidecar (pandas) and exposes:
 *  - model-facing tools: data_open, data_list, data_profile, data_query;
 *  - authenticated `/api/data-console/*` routes for the Client panel.
 *
 * The sidecar speaks one JSON request per line over stdin/stdout. Requests are
 * serialized here because the sidecar executes them one at a time.
 */

import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute, join, resolve, basename, dirname, extname } from 'node:path'
import { fileURLToPath } from 'node:url'

export const name = 'data-console'
export const inject = ['tools', 'connection']

/**
 * Local tool-definition helper. The shipped `defineTool` cannot be imported by
 * a linked plugin here (bare `@deepseek-ai/*` specifiers do not resolve from a
 * workspace directory), so the registry-ready shape is produced directly:
 * a JSON Schema for the parameters and `{ schema, render }` for the output.
 * @param {object} options - tool definition fields.
 * @returns {object} the registry-ready definition.
 */
function defineTool(options) {
  return {
    name: options.name,
    description: options.description,
    parameters: options.parameters,
    output: options.output,
    ...(options.timeoutMs === undefined ? {} : { timeoutMs: options.timeoutMs }),
    async execute(args, exec) {
      return await options.execute(args, exec)
    },
  }
}

const DEFAULTS = {
  pythonPath: '',
  maxFileMB: 256,
  idleTimeoutMs: 600_000,
}

const SCRIPT_PATH = fileURLToPath(new URL('./py/sidecar.py', import.meta.url))
const SUPPORTED = new Set(['.csv', '.tsv', '.txt', '.xlsx', '.xlsm', '.xls', '.json'])
const MAX_TOOL_ROWS = 20
const MAX_TOOL_CELL = 80
const MAX_WRITE_BYTES = 20 * 1024 * 1024

/**
 * Locate DSH_HOME without relying on shell-only environment variables.
 * @returns {string} the harness home directory.
 */
function dshHome() {
  if (process.env.DSH_HOME) return process.env.DSH_HOME
  if (process.env.DSH_PROFILE_DIR) return dirname(dirname(process.env.DSH_PROFILE_DIR))
  return join(homedir(), '.dsh')
}

/** Settings stored outside the bundle so a plugin upgrade never loses them. */
const SETTINGS_PATH = join(dshHome(), 'data-console', 'settings.json')

/** Open/recent dataset bookkeeping so a restart can offer them again. */
const DATASETS_PATH = join(dshHome(), 'data-console', 'datasets.json')
/** Dropped/selected files are copied here so the sidecar gets a real path. */
const UPLOAD_DIR = join(dshHome(), 'data-console', 'cache')
const SELECTION_DIR = join(dshHome(), 'data-console', 'selections')
const FIGURES_DIR = join(dshHome(), 'data-console', 'figures')
const MAX_UPLOAD_BYTES = 100 * 1024 * 1024
const MAX_SELECTION_ROWS = 50_000
const MAX_SELECTION_COLS = 200
const MAX_SELECTION_CELLS = 200_000
const UPLOAD_TTL_MS = 7 * 24 * 60 * 60 * 1000
const MAX_RESTORE = 8
const MAX_RECENT = 20

/**
 * Read persisted dataset lists; a missing or broken file yields empty lists.
 * @returns {{ open: object[], recent: object[] }} stored entries.
 */
function loadDatasetState() {
  try {
    const parsed = JSON.parse(readFileSync(DATASETS_PATH, 'utf8'))
    const clean = (list) => (Array.isArray(list) ? list : [])
      .filter(entry => entry !== null && typeof entry === 'object' && typeof entry.path === 'string')
      .slice(0, MAX_RECENT)
    return { open: clean(parsed.open).slice(0, MAX_RESTORE), recent: clean(parsed.recent) }
  } catch {
    return { open: [], recent: [] }
  }
}

/**
 * Remove uploaded copies that nobody reopened for a week.
 * Runs once per plugin start; failures are ignored.
 * @returns {void}
 */
function pruneUploads() {
  try {
    if (!existsSync(UPLOAD_DIR)) return
    const now = Date.now()
    for (const entry of readdirSync(UPLOAD_DIR, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      const directory = join(UPLOAD_DIR, entry.name)
      let newest = 0
      try {
        for (const file of readdirSync(directory)) {
          newest = Math.max(newest, statSync(join(directory, file)).mtimeMs)
        }
      } catch {
        newest = 0
      }
      if (now - newest > UPLOAD_TTL_MS) rmSync(directory, { recursive: true, force: true })
    }
  } catch {
    // Cache hygiene must never break startup.
  }
}

const DEFAULT_SETTINGS = {
  maxFileMB: 0,
  maxRows: 0,
  defaultChartType: 'line',
  defaultAgg: 'mean',
  pythonPath: '',
  multiSelectionMode: 'separate',
}

const CHART_TYPES = ['line', 'area', 'bar', 'stackedBar', 'combo', 'scatter', 'bubble', 'histogram', 'box', 'heatmap', 'pie', 'doughnut', 'radar', 'waterfall', 'pareto', 'treemap', 'funnel', 'sunburst', 'stock']
const AGGREGATIONS = ['sum', 'mean', 'count', 'min', 'max']
const MULTI_SELECTION_MODES = ['separate', 'append']

/**
 * Validate persisted settings, dropping unknown or out-of-range values.
 * @param {unknown} input - parsed settings JSON.
 * @returns {typeof DEFAULT_SETTINGS} normalized settings.
 */
function normalizeSettings(input) {
  const source = input !== null && typeof input === 'object' ? input : {}
  const settings = { ...DEFAULT_SETTINGS }
  const fileMB = Number(source.maxFileMB)
  if (Number.isFinite(fileMB) && fileMB >= 1 && fileMB <= 4096) settings.maxFileMB = Math.round(fileMB)
  const rows = Number(source.maxRows)
  if (Number.isFinite(rows) && rows >= 1 && rows <= 50_000_000) settings.maxRows = Math.round(rows)
  if (CHART_TYPES.includes(source.defaultChartType)) settings.defaultChartType = source.defaultChartType
  if (AGGREGATIONS.includes(source.defaultAgg)) settings.defaultAgg = source.defaultAgg
  if (MULTI_SELECTION_MODES.includes(source.multiSelectionMode)) settings.multiSelectionMode = source.multiSelectionMode
  if (typeof source.pythonPath === 'string') settings.pythonPath = source.pythonPath.trim().slice(0, 500)
  return settings
}

/**
 * Read persisted settings; a missing or broken file falls back to defaults.
 * @returns {typeof DEFAULT_SETTINGS} the stored settings.
 */
function loadSettings() {
  try {
    return normalizeSettings(JSON.parse(readFileSync(SETTINGS_PATH, 'utf8')))
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

/**
 * A monotonic-looking filename stamp: 20261123-205512.
 * @returns {string} the stamp.
 */
function stamp() {
  const now = new Date()
  const pad = (value) => String(value).padStart(2, '0')
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
}

/**
 * Keep a user-provided name safe for one filesystem segment.
 * @param {unknown} value - proposed name.
 * @returns {string} a safe segment without an extension.
 */
function safeName(value) {
  const cleaned = String(value ?? '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-')
    .replace(/^\.+/, '')
    .trim()
    .slice(0, 80)
  return cleaned === '' ? 'export' : cleaned
}

/**
 * Candidate Python interpreters, most specific first.
 * @param {object} config - plugin configuration.
 * @returns {string[]} paths and PATH commands to probe.
 */
function pythonCandidates(config) {
  const list = []
  if (config.pythonPath) list.push(config.pythonPath)
  if (process.env.DSH_PYTHON) list.push(process.env.DSH_PYTHON)
  const home = process.env.DSH_HOME
  if (home) {
    const runtimes = join(home, 'dsh-runtimes')
    try {
      for (const entry of readdirSync(runtimes)) {
        for (const relative of [
          ['dependencies', 'python', 'python.exe'],
          ['dependencies', 'python', 'bin', 'python3'],
          ['dependencies', 'python', 'bin', 'python'],
        ]) {
          const candidate = join(runtimes, entry, ...relative)
          if (existsSync(candidate)) list.push(candidate)
        }
      }
    } catch {
      // No managed runtimes on this installation.
    }
  }
  list.push('python', 'python3', 'py')
  return list
}

/**
 * Pick the first interpreter that imports pandas.
 * @param {object} config - plugin configuration.
 * @returns {string | null} the interpreter command, or null when none works.
 */
function resolvePython(config) {
  for (const candidate of pythonCandidates(config)) {
    if (isAbsolute(candidate)) {
      if (!existsSync(candidate)) continue
      return candidate
    }
    const probe = spawnSync(candidate, ['-c', 'import pandas; print("ok")'], {
      encoding: 'utf8', timeout: 20_000, windowsHide: true,
    })
    if (probe.status === 0) return candidate
  }
  return null
}

/** One sidecar process with serialized requests. */
class Sidecar {
  /**
   * @param {() => string | null} pythonOf - lazy interpreter lookup.
   * @param {number} idleTimeoutMs - kill an idle sidecar after this long.
   * @param {(line: string) => void} log - stderr sink.
   */
  constructor(pythonOf, idleTimeoutMs, log) {
    this.pythonOf = pythonOf
    this.idleTimeoutMs = idleTimeoutMs
    this.log = log
    this.child = undefined
    this.pending = new Map()
    this.seq = 0
    this.buffer = ''
    this.queue = Promise.resolve()
    this.idleTimer = undefined
    /** Increments for every spawned process; datasets belong to one generation. */
    this.generation = 0
  }

  /** @returns {Promise<void>} resolves when the process is up. */
  async ensure() {
    if (this.child !== undefined && this.child.exitCode === null) return
    const python = this.pythonOf()
    if (python === null) {
      const error = new Error('No Python interpreter with pandas was found. Set `pythonPath` in the data-console config row or install Python with pandas.')
      error.code = 'NO_PYTHON'
      throw error
    }
    const child = spawn(python, [SCRIPT_PATH], {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
      env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUNBUFFERED: '1' },
    })
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', chunk => this.#onData(chunk))
    child.stderr.on('data', chunk => this.log(`[data-console sidecar] ${String(chunk).trimEnd()}`))
    child.on('error', (error) => this.#failAll(error))
    child.on('exit', (code) => {
      this.child = undefined
      this.generation += 1
      this.#failAll(new Error(`data-console sidecar exited with code ${code}`))
    })
    this.child = child
    this.generation += 1
    try {
      await this.#callOnce('ping', {}, 20_000)
    } catch (error) {
      this.dispose()
      throw error
    }
  }

  /**
   * Queue one request behind the previous one.
   * @param {string} op - sidecar operation.
   * @param {object} payload - operation arguments.
   * @param {number} [timeoutMs] - per-request deadline.
   * @returns {Promise<any>} the operation result.
   */
  async call(op, payload, timeoutMs = 60_000) {
    const run = this.queue.then(() => this.#callOnce(op, payload, timeoutMs))
    this.queue = run.catch(() => {})
    return run
  }

  async #callOnce(op, payload, timeoutMs) {
    await this.ensure()
    this.#touchIdle()
    const child = this.child
    if (child === undefined || child.exitCode !== null) throw new Error('data-console sidecar is not running')
    const id = ++this.seq
    const request = JSON.stringify({ id, op, ...payload })
    return await new Promise((resolvePromise, rejectPromise) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        rejectPromise(new Error(`data-console ${op} timed out after ${timeoutMs} ms`))
      }, timeoutMs)
      this.pending.set(id, { resolve: resolvePromise, reject: rejectPromise, timer })
      child.stdin.write(request + '\n', (error) => {
        if (error) {
          clearTimeout(timer)
          this.pending.delete(id)
          rejectPromise(error)
        }
      })
    })
  }

  #onData(chunk) {
    this.buffer += chunk
    while (true) {
      const index = this.buffer.indexOf('\n')
      if (index < 0) break
      const line = this.buffer.slice(0, index).trim()
      this.buffer = this.buffer.slice(index + 1)
      if (line === '') continue
      let message
      try {
        message = JSON.parse(line)
      } catch {
        this.log(`[data-console sidecar] unparseable line: ${line.slice(0, 200)}`)
        continue
      }
      const entry = this.pending.get(message.id)
      if (entry === undefined) continue
      this.pending.delete(message.id)
      clearTimeout(entry.timer)
      if (message.ok === true) entry.resolve(message.data)
      else {
        const error = new Error(message.error?.message ?? 'sidecar error')
        error.code = message.error?.code ?? 'SIDECAR_ERROR'
        error.trace = message.error?.trace
        entry.reject(error)
      }
    }
  }

  #failAll(error) {
    for (const [id, entry] of this.pending) {
      clearTimeout(entry.timer)
      entry.reject(error)
      this.pending.delete(id)
    }
  }

  #touchIdle() {
    if (this.idleTimer !== undefined) clearTimeout(this.idleTimer)
    this.idleTimer = setTimeout(() => this.dispose(), this.idleTimeoutMs)
    if (typeof this.idleTimer.unref === 'function') this.idleTimer.unref()
  }

  /** Stop the sidecar and reject anything still waiting. */
  dispose() {
    if (this.idleTimer !== undefined) clearTimeout(this.idleTimer)
    this.idleTimer = undefined
    this.#failAll(new Error('data-console sidecar stopped'))
    const child = this.child
    this.child = undefined
    this.buffer = ''
    if (child !== undefined) this.generation += 1
    if (child === undefined) return
    try {
      child.stdin.end()
    } catch {
      // Already closed.
    }
    try {
      child.kill()
    } catch {
      // Already gone.
    }
  }
}

/**
 * Convert one cell for terminal-style text output.
 * @param {unknown} value - JSON value.
 * @returns {string} a capped display string.
 */
function cellText(value) {
  if (value === null || value === undefined) return '—'
  const text = typeof value === 'string' ? value : JSON.stringify(value)
  return text.length > MAX_TOOL_CELL ? `${text.slice(0, MAX_TOOL_CELL - 1)}…` : text
}

/**
 * Render a small fixed-width table for model-facing text.
 * @param {string[]} columns - header names.
 * @param {unknown[][]} rows - row values.
 * @param {number} maxRows - row cap.
 * @returns {string} the table.
 */
function gridText(columns, rows, maxRows) {
  const visible = rows.slice(0, maxRows)
  const widths = columns.map((column, index) => {
    let width = String(column).length
    for (const row of visible) width = Math.max(width, cellText(row[index]).length)
    return Math.min(width, 28)
  })
  const line = (cells) => cells.map((cell, index) => {
    const text = cellText(cell)
    const capped = text.length > widths[index] ? `${text.slice(0, Math.max(1, widths[index] - 1))}…` : text
    return capped.padEnd(widths[index])
  }).join('  ').trimEnd()
  const header = line(columns)
  const separator = widths.map(width => '─'.repeat(width)).join('  ')
  const body = visible.map(row => line(row))
  const remaining = rows.length - visible.length
  return [header, separator, ...body, remaining > 0 ? `… ${remaining} more row(s)` : '']
    .filter(entry => entry !== '')
    .join('\n')
}

/**
 * Render a profile as text.
 * @param {object} profile - sidecar profile payload.
 * @returns {string} the summary and column table.
 */
function profileText(profile) {
  const head = `${profile.rows.toLocaleString()} rows × ${profile.cols} columns`
  const rows = profile.columns.map((column) => {
    let extra = ''
    if (column.min !== undefined && column.max !== undefined) extra = `${cellText(column.min)} … ${cellText(column.max)}`
    else if (Array.isArray(column.top) && column.top.length > 0) {
      extra = column.top.slice(0, 3).map(entry => `${cellText(entry.value)}(${entry.count})`).join(' ')
    }
    return [column.name, column.dtype, column.missing, column.unique ?? '—', extra]
  })
  const table = gridText(['column', 'dtype', 'missing', 'unique', 'range / top values'], rows, 60)
  return `${head}\n\n${table}`
}

export function apply(ctx, config) {
  config = { ...DEFAULTS, ...(config ?? {}) }
  config.maxFileMB = Number(config.maxFileMB) || DEFAULTS.maxFileMB
  config.idleTimeoutMs = Number(config.idleTimeoutMs) || DEFAULTS.idleTimeoutMs
  const log = (line) => {
    if (typeof ctx.logger !== 'function') return
    try {
      ctx.logger('data-console').info(line)
    } catch {
      // Logging must never break a request.
    }
  }
  let settings = loadSettings()
  let python
  const pythonOf = () => {
    if (python === undefined) {
      python = resolvePython({ ...config, pythonPath: settings.pythonPath || config.pythonPath })
    }
    return python
  }
  const sidecar = new Sidecar(pythonOf, config.idleTimeoutMs, log)

  /**
   * Settings with the bundle defaults applied for values the user left empty.
   * @returns {object} effective settings.
   */
  function effectiveSettings() {
    return {
      ...settings,
      maxFileMB: settings.maxFileMB > 0 ? settings.maxFileMB : config.maxFileMB,
      maxRows: settings.maxRows > 0 ? settings.maxRows : 5_000_000,
    }
  }

  /**
   * Persist settings and restart the sidecar when the interpreter changes.
   * @param {unknown} input - proposed settings.
   * @returns {object} effective settings after the change.
   */
  function saveSettings(input) {
    const next = normalizeSettings(input)
    mkdirSync(dirname(SETTINGS_PATH), { recursive: true })
    writeFileSync(SETTINGS_PATH, `${JSON.stringify(next, null, 2)}\n`, 'utf8')
    if (next.pythonPath !== settings.pythonPath) {
      python = undefined
      sidecar.dispose()
    }
    settings = next
    return effectiveSettings()
  }
  ctx.effect(() => () => sidecar.dispose(), 'data-console: sidecar lifecycle')

  /** Datasets opened in this Host process, keyed by id. */
  const datasets = new Map()
  /** Base directory for relative paths typed in the panel; follows the last opened file. */
  let lastDir = process.cwd()
  /** Persisted open/recent bookkeeping; refreshed from disk on startup. */
  let datasetState = loadDatasetState()
  let restoreStarted = false

  /** Drop internal selection snapshots left in Recent by older builds. */
  function pruneInternalRecent() {
    const recent = datasetState.recent.filter(entry => !entry.path.startsWith(SELECTION_DIR))
    if (recent.length !== datasetState.recent.length) {
      datasetState.recent = recent
      saveDatasetState()
    }
  }

  pruneInternalRecent()

  /** Persist the open/recent lists. */
  function saveDatasetState() {
    try {
      mkdirSync(dirname(DATASETS_PATH), { recursive: true })
      writeFileSync(DATASETS_PATH, `${JSON.stringify(datasetState, null, 2)}\n`, 'utf8')
    } catch (error) {
      log(`could not save the dataset state: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  /**
   * Remember one dataset as open and most recent.
   * @param {object} record - stored dataset record.
   * @returns {void}
   */
  function rememberDataset(record) {
    const requestedSheet = record.requestedSheet ?? null
    const same = entry => entry.path === record.path && (entry.requestedSheet ?? null) === requestedSheet
    const now = Date.now()
    datasetState.open = [{
      path: record.path,
      requestedSheet,
      ownerSessionId: record.ownerSessionId ?? null,
      openedAt: now,
      name: record.name,
      origin: record.origin ?? null,
    }, ...datasetState.open.filter(entry => !same(entry))].slice(0, MAX_RESTORE)
    datasetState.recent = [{
      path: record.path,
      requestedSheet,
      name: record.name,
      openedAt: now,
    }, ...datasetState.recent.filter(entry => !same(entry))].slice(0, MAX_RECENT)
    saveDatasetState()
  }

  /**
   * Forget one dataset's open entry (its recent entry stays).
   * @param {object} record - stored dataset record.
   * @returns {void}
   */
  function forgetDataset(record) {
    const requestedSheet = record.requestedSheet ?? null
    datasetState.open = datasetState.open.filter(entry => (
      entry.path !== record.path || (entry.requestedSheet ?? null) !== requestedSheet
    ))
    saveDatasetState()
  }

  /**
   * Drop an internal snapshot from Recent (selection snapshots are cache files,
   * not user documents).
   * @param {string} path - snapshot path.
   * @returns {void}
   */
  function forgetRecent(path) {
    const before = datasetState.recent.length
    datasetState.recent = datasetState.recent.filter(entry => entry.path !== path)
    if (datasetState.recent.length !== before) saveDatasetState()
  }

  /**
   * Re-open the datasets that were open before the last restart.
   * Runs in the background; missing files are skipped, failures logged.
   * @returns {Promise<void>}
   */
  async function restoreOpenDatasets() {
    if (restoreStarted) return
    restoreStarted = true
    const entries = [...datasetState.open].slice(0, MAX_RESTORE)
    for (const entry of entries) {
      if (datasets.size >= MAX_RESTORE) break
      if (!existsSync(entry.path)) {
        log(`restore skipped (missing): ${entry.path}`)
        continue
      }
      try {
        const restored = await openDataset(entry.path, undefined, entry.requestedSheet ?? null, entry.ownerSessionId ?? null, true)
        const record = datasets.get(restored.dataset.id)
        if (record !== undefined) {
          if (typeof entry.name === 'string' && entry.name !== '') record.name = entry.name
          if (entry.origin && typeof entry.origin === 'object') {
            record.origin = entry.origin
            if (record.origin.kind === 'selection') forgetRecent(record.path)
          }
        }
      } catch (error) {
        log(`restore skipped: ${entry.path}: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
  }

  /**
   * Resolve a user/model path against an optional base directory.
   * @param {string} input - absolute or relative path.
   * @param {string} [base] - base directory for relative paths.
   * @returns {string} the absolute path.
   */
  function resolvePath(input, base) {
    return resolve(base ?? process.cwd(), input)
  }

  /**
   * Validate a path and its size before handing it to the sidecar.
   * @param {string} input - requested path.
   * @param {string} [base] - base directory.
   * @returns {{ path: string, sizeBytes: number, mtimeMs: number }} the validated file.
   */
  function validateFile(input, base) {
    if (typeof input !== 'string' || input.trim() === '') throw new Error('a file path is required')
    const path = resolvePath(input.trim(), base)
    if (!existsSync(path)) throw new Error(`file not found: ${path}`)
    const stat = statSync(path)
    if (!stat.isFile()) throw new Error(`not a file: ${path}`)
    const extension = extname(path).toLowerCase()
    if (!SUPPORTED.has(extension)) {
      throw new Error(`unsupported file type "${extension || '(none)'}"; supported: CSV, TSV, TXT, XLSX, XLSM, JSON`)
    }
    const limitMB = effectiveSettings().maxFileMB
    const limit = limitMB * 1024 * 1024
    if (stat.size > limit) {
      throw new Error(`file is ${(stat.size / 1048576).toFixed(1)} MB; the limit is ${limitMB} MB (change it in the data console settings)`)
    }
    return { path, sizeBytes: stat.size, mtimeMs: stat.mtimeMs }
  }

  /**
   * Open a dataset through the sidecar and remember it.
   * @param {string} input - requested path.
   * @param {string} [base] - base directory for relative paths.
   * @param {string | number} [sheet] - Excel sheet name or index.
   * @returns {Promise<{ dataset: object, profile: object }>} the opened dataset.
   */
  async function openDataset(input, base, sheet, ownerSessionId, restoring = false) {
    const { path, mtimeMs } = validateFile(input, base)
    const sheetName = sheet ?? null
    for (const record of [...datasets.values()]) {
      if (record.path === path && (record.requestedSheet ?? null) === sheetName) {
        if (typeof record.mtimeMs === 'number' && record.mtimeMs !== mtimeMs) {
          datasets.delete(record.id)
          await sidecar.call('close', { dataset: record.id }).catch(() => {})
          continue
        }
        lastDir = dirname(path)
        if ((record.ownerSessionId ?? null) === null && ownerSessionId) record.ownerSessionId = ownerSessionId
        return { dataset: publicDataset(record), profile: record.profile }
      }
    }
    const result = await sidecar.call('open', { path, sheet, maxRows: effectiveSettings().maxRows }, 180_000)
    const record = {
      id: result.dataset.id,
      path: result.dataset.path,
      name: result.dataset.name,
      rows: result.dataset.rows,
      cols: result.dataset.cols,
      sizeBytes: result.dataset.sizeBytes,
      sheet: result.dataset.sheet,
      requestedSheet: sheetName,
      sheets: result.dataset.sheets,
      truncated: result.dataset.truncated === true,
      memoryBytes: Number(result.dataset.memoryBytes) || 0,
      generation: sidecar.generation,
      mtimeMs,
      openedAt: Date.now(),
      ownerSessionId: ownerSessionId ?? null,
      profile: result.profile,
    }
    datasets.set(record.id, record)
    if (!restoring) rememberDataset(record)
    lastDir = dirname(record.path)
    return { dataset: publicDataset(record), profile: record.profile }
  }

  /**
   * Build and register a dataset from one Excel selection snapshot.
   * The snapshot is stored as JSON records so a later Excel selection can be
   * appended or restored after a restart.
   * @param {object} body - selection payload from the Excel editor.
   * @param {string | null} sessionId - session that owns the dataset.
   * @returns {Promise<object>} dataset, profile and apply mode.
   */
  async function openSelection(body, sessionId) {
    if (body === null || typeof body !== 'object') throw selectionFailure('INVALID_SELECTION', 'a selection payload is required')
    if (Array.isArray(body.blocks)) return await openSelectionBlocks(body, sessionId)
    const rawColumns = Array.isArray(body.columns) ? body.columns : null
    const rawRows = Array.isArray(body.rows) ? body.rows : null
    if (rawColumns === null || rawColumns.length === 0) throw selectionFailure('INVALID_SELECTION', 'columns are required')
    if (rawRows === null || rawRows.length === 0) throw selectionFailure('INVALID_SELECTION', 'no data rows were selected')
    if (rawColumns.length > MAX_SELECTION_COLS) throw selectionFailure('SELECTION_LIMIT', `at most ${MAX_SELECTION_COLS} columns per selection`)
    if (rawRows.length > MAX_SELECTION_ROWS) throw selectionFailure('SELECTION_LIMIT', `at most ${MAX_SELECTION_ROWS} rows per selection`)
    if (rawColumns.length * rawRows.length > MAX_SELECTION_CELLS) {
      throw selectionFailure('SELECTION_LIMIT', `at most ${MAX_SELECTION_CELLS} cells per selection`)
    }
    const used = new Set()
    const columns = rawColumns.map((value, index) => {
      let name = typeof value === 'string' ? value.trim() : ''
      if (name === '') name = `column_${index + 1}`
      name = name.slice(0, 200)
      let unique = name
      let suffix = 2
      while (used.has(unique)) {
        unique = `${name}_${suffix}`
        suffix += 1
      }
      used.add(unique)
      return unique
    })
    const rows = rawRows.map((row, rowIndex) => {
      if (!Array.isArray(row) || row.length !== columns.length) {
        throw selectionFailure('INVALID_SELECTION', `row ${rowIndex + 1} does not match the column count`)
      }
      return row.map(value => {
        if (value === null || typeof value === 'string' || typeof value === 'boolean') return value
        if (typeof value === 'number' && Number.isFinite(value)) return value
        throw selectionFailure('INVALID_SELECTION', `row ${rowIndex + 1} contains an unsupported value`)
      })
    })
    const rawSource = body.source !== null && typeof body.source === 'object' ? body.source : {}
    const source = normalizeSelectionSource(rawSource)
    if (source === null) throw selectionFailure('INVALID_SELECTION', 'selection source path and range are required')
    if (!Number.isInteger(source.rowCount)) source.rowCount = rows.length
    const incomingSources = Array.isArray(body.sources)
      ? body.sources.map(normalizeSelectionSource).filter(Boolean)
      : [source]
    for (const item of incomingSources) {
      if (!Number.isInteger(item.rowCount)) item.rowCount = rows.length
    }
    const mode = body.mode === 'append' || body.mode === 'separate'
      ? body.mode
      : effectiveSettings().multiSelectionMode
    const requestedName = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : ''
    const fallbackName = [basename(source.path), source.sheet, source.range].filter(Boolean).join(' · ')

    let target = null
    let worktable = false
    let allRows = rows
    let sources = incomingSources.length > 0 ? incomingSources : [source]
    let name = requestedName || fallbackName
    if (mode === 'append') {
      worktable = true
      const candidates = [...datasets.values()]
        .filter(record => record.origin?.worktable === true
          && (sessionId === null || record.ownerSessionId === sessionId || record.ownerSessionId === null))
        .sort((left, right) => (right.openedAt ?? 0) - (left.openedAt ?? 0))
      target = candidates[0] ?? null
      if (target !== null) {
        const targetColumns = Array.isArray(target.origin?.columns) ? target.origin.columns : []
        if (targetColumns.length !== columns.length || targetColumns.some((value, index) => value !== columns[index])) {
          throw selectionFailure('SCHEMA_MISMATCH',
            `the selection columns (${columns.join(', ')}) do not match the worktable columns (${targetColumns.join(', ')})`)
        }
        let existing
        try {
          existing = JSON.parse(readFileSync(target.path, 'utf8'))
        } catch (error) {
          throw selectionFailure('SCHEMA_MISMATCH', `the worktable could not be read: ${error instanceof Error ? error.message : String(error)}`)
        }
        if (!Array.isArray(existing)) throw selectionFailure('SCHEMA_MISMATCH', 'the worktable file is not a selection snapshot')
        if (existing.length + rows.length > 200_000) {
          throw selectionFailure('WORKTABLE_LIMIT', 'a worktable is limited to 200,000 rows')
        }
        allRows = existing.concat(rows)
        sources = Array.isArray(target.origin?.sources) ? [...target.origin.sources, ...sources] : sources
        name = target.name || '工作集'
      } else {
        name = '工作集'
      }
    }

    mkdirSync(SELECTION_DIR, { recursive: true })
    const records = allRows.map(row => Object.fromEntries(columns.map((column, index) => [column, row[index]])))
    const stamp = `${Date.now()}-${createHash('sha1').update(JSON.stringify({ columns, records, source: sources })).digest('hex').slice(0, 10)}`
    const path = join(SELECTION_DIR, `selection-${stamp}.json`)
    writeFileSync(path, `${JSON.stringify(records)}\n`, 'utf8')

    let opened
    try {
      opened = await openDataset(path, undefined, null, sessionId)
    } catch (error) {
      rmSync(path, { force: true })
      throw error
    }
    const record = datasets.get(opened.dataset.id)
    if (record === undefined) throw new Error('the selection dataset disappeared while opening')
    record.name = name
    record.origin = {
      kind: 'selection',
      worktable,
      columns,
      sources,
      createdAt: Date.now(),
    }
    rememberDataset(record)
    forgetRecent(record.path)
    if (target !== null) {
      datasets.delete(target.id)
      await sidecar.call('close', { dataset: target.id }).catch(() => {})
      forgetDataset(target)
      forgetRecent(target.path)
      if (target.path.startsWith(SELECTION_DIR)) rmSync(target.path, { force: true })
    }
    return {
      mode,
      worktable,
      dataset: publicDataset(record),
      profile: record.profile,
    }
  }

  /**
   * Normalize one selection source descriptor.
   * @param {unknown} raw - source object.
   * @returns {object | null} normalized source or null.
   */
  function normalizeSelectionSource(raw) {
    if (raw === null || typeof raw !== 'object') return null
    const source = {
      path: typeof raw.path === 'string' ? raw.path.slice(0, 2000) : '',
      sheet: typeof raw.sheet === 'string' ? raw.sheet.slice(0, 200) : '',
      range: typeof raw.range === 'string' ? raw.range.slice(0, 200) : '',
      a1: typeof raw.a1 === 'string' ? raw.a1.slice(0, 50) : '',
      header: raw.header === true,
      modified: raw.modified === true,
      ...(Number.isInteger(raw.rowCount) ? { rowCount: raw.rowCount } : {}),
    }
    if (source.path === '' || source.range === '') return null
    return source
  }

  /**
   * Import several non-contiguous Excel blocks in one request.
   * Separate mode creates one dataset per block; append mode concatenates the
   * blocks after requiring identical columns and then appends to the worktable.
   * @param {object} body - request with a `blocks` array.
   * @param {string | null} sessionId - owner session.
   * @returns {Promise<object>} datasets, first dataset and mode.
   */
  async function openSelectionBlocks(body, sessionId) {
    const blocks = body.blocks.filter(block => block !== null && typeof block === 'object')
    if (blocks.length === 0) throw selectionFailure('INVALID_SELECTION', 'at least one selection block is required')
    const mode = body.mode === 'append' || body.mode === 'separate'
      ? body.mode
      : effectiveSettings().multiSelectionMode
    if (mode === 'separate') {
      const results = []
      for (let index = 0; index < blocks.length; index += 1) {
        const block = blocks[index]
        const suffix = block.source?.range ? ` · ${block.source.range}` : ` · ${index + 1}`
        const name = typeof block.name === 'string' && block.name.trim() !== ''
          ? block.name
          : (typeof body.name === 'string' && body.name.trim() !== '' ? `${body.name.trim()}${suffix}` : '')
        results.push(await openSelection({
          ...block,
          blocks: undefined,
          mode: 'separate',
          name,
        }, sessionId))
      }
      const datasets = results.map(result => result.dataset)
      return {
        mode,
        worktable: false,
        dataset: datasets[0],
        datasets,
        profile: results[0]?.profile ?? null,
      }
    }

    const first = blocks[0]
    const columns = Array.isArray(first.columns) ? first.columns : []
    if (columns.length === 0) throw selectionFailure('INVALID_SELECTION', 'the first selection block has no columns')
    const rows = []
    const sources = []
    for (const block of blocks) {
      if (!Array.isArray(block.columns) || block.columns.length !== columns.length
        || block.columns.some((value, index) => value !== columns[index])) {
        throw selectionFailure('SCHEMA_MISMATCH',
          'all selection blocks must have identical columns before they can be appended')
      }
      if (!Array.isArray(block.rows)) throw selectionFailure('INVALID_SELECTION', 'a selection block has no rows')
      rows.push(...block.rows)
      const source = normalizeSelectionSource(block.source)
      if (source !== null) sources.push({ ...source, rowCount: block.rows.length })
    }
    return await openSelection({
      ...body,
      blocks: undefined,
      mode: 'append',
      columns,
      rows,
      source: sources[0] ?? first.source,
      sources,
      name: typeof body.name === 'string' ? body.name : '工作集',
    }, sessionId)
  }

  /**
   * Join two open datasets and register the result as a new dataset.
   * @param {object} body - left, right, keys, how and name.
   * @param {string | null} sessionId - owner session.
   * @returns {Promise<object>} joined dataset and profile.
   */
  async function openJoin(body, sessionId) {
    const left = datasets.get(body.left)
    const right = datasets.get(body.right)
    if (left === undefined || right === undefined) throw selectionFailure('UNKNOWN_DATASET', 'both datasets must be open')
    if (left.id === right.id) throw selectionFailure('INVALID_JOIN', 'choose two different datasets')
    const leftKey = typeof body.leftKey === 'string' ? body.leftKey.trim() : ''
    const rightKey = typeof body.rightKey === 'string' ? body.rightKey.trim() : ''
    if (leftKey === '' || rightKey === '') throw selectionFailure('INVALID_JOIN', 'both join keys are required')
    const how = body.how === 'left' || body.how === 'outer' ? body.how : 'inner'
    const keepColumns = Array.isArray(body.columns)
      ? body.columns.filter(column => typeof column === 'string' && column.trim() !== '').map(column => column.trim())
      : null
    await ensureDatasetLive(left)
    await ensureDatasetLive(right)
    mkdirSync(SELECTION_DIR, { recursive: true })
    const stamp = `${Date.now()}-${createHash('sha1').update(`${left.id}:${right.id}:${leftKey}:${rightKey}:${how}`).digest('hex').slice(0, 10)}`
    const path = join(SELECTION_DIR, `join-${stamp}.csv`)
    let result
    try {
      result = await sidecar.call('join', {
        left: left.id,
        right: right.id,
        leftKey,
        rightKey,
        how,
        path,
        ...(keepColumns !== null && keepColumns.length > 0 ? { columns: keepColumns } : {}),
      }, 180_000)
    } catch (error) {
      rmSync(path, { force: true })
      throw error
    }
    let opened
    try {
      opened = await openDataset(path, undefined, null, sessionId)
    } catch (error) {
      rmSync(path, { force: true })
      throw error
    }
    const record = datasets.get(opened.dataset.id)
    if (record === undefined) throw new Error('the joined dataset disappeared while opening')
    const name = typeof body.name === 'string' && body.name.trim() !== ''
      ? body.name.trim().slice(0, 120)
      : `${left.name} ⋈ ${right.name}`
    record.name = name
    record.origin = {
      kind: 'join',
      worktable: false,
      columns: Array.isArray(result.columns) ? result.columns : [],
      sources: [left, right].flatMap(item => (Array.isArray(item.origin?.sources) ? item.origin.sources : [])),
      left: { id: left.id, name: left.name },
      right: { id: right.id, name: right.name },
      leftKey,
      rightKey,
      how,
      createdAt: Date.now(),
    }
    rememberDataset(record)
    forgetRecent(record.path)
    return { dataset: publicDataset(record), profile: record.profile }
  }

  /**
   * Write one selection/worktable snapshot and register it as a dataset.
   * @param {object} options - columns, rows, sources, name, worktable and kind.
   * @param {string | null} sessionId - owner session.
   * @returns {Promise<object>} dataset record and profile.
   */
  async function writeSelectionDataset(options, sessionId) {
    const columns = options.columns
    const rows = options.rows
    const records = rows.map(row => Object.fromEntries(columns.map((column, index) => [column, row[index]])))
    mkdirSync(SELECTION_DIR, { recursive: true })
    const stamp = `${Date.now()}-${createHash('sha1').update(JSON.stringify({ columns, records, sources: options.sources })).digest('hex').slice(0, 10)}`
    const path = join(SELECTION_DIR, `${options.kind || 'selection'}-${stamp}.json`)
    writeFileSync(path, `${JSON.stringify(records)}\n`, 'utf8')
    let opened
    try {
      opened = await openDataset(path, undefined, null, sessionId)
    } catch (error) {
      rmSync(path, { force: true })
      throw error
    }
    const record = datasets.get(opened.dataset.id)
    if (record === undefined) throw new Error('the selection dataset disappeared while opening')
    record.name = options.name
    record.origin = {
      kind: options.kind || 'selection',
      worktable: options.worktable === true,
      columns,
      sources: options.sources,
      createdAt: Date.now(),
      ...(options.extra || {}),
    }
    rememberDataset(record)
    forgetRecent(record.path)
    return { record, profile: record.profile }
  }

  /**
   * Remove one selection/join dataset and its snapshot.
   * @param {object} record - dataset record.
   * @returns {Promise<void>}
   */
  async function closeSelectionRecord(record) {
    datasets.delete(record.id)
    await sidecar.call('close', { dataset: record.id }).catch(() => {})
    forgetDataset(record)
    forgetRecent(record.path)
    if (record.path.startsWith(SELECTION_DIR)) rmSync(record.path, { force: true })
  }

  /**
   * Read columns and rows from one open dataset.
   * Selection snapshots are read directly; other files (including the CSV
   * snapshot of a join) go through the sidecar.
   * @param {object} record - dataset record.
   * @returns {Promise<{columns: string[], rows: any[][]}>} table data.
   */
  async function tableOfDataset(record) {
    if (record.origin?.kind === 'selection' && record.path.startsWith(SELECTION_DIR) && Array.isArray(record.origin?.columns)) {
      const records = JSON.parse(readFileSync(record.path, 'utf8'))
      if (!Array.isArray(records)) throw selectionFailure('INVALID_DATASET', 'the snapshot is not an array')
      const columns = record.origin.columns.map(String)
      return {
        columns,
        rows: records.map(item => columns.map(column => (item !== null && typeof item === 'object' ? item[column] ?? null : null))),
      }
    }
    await ensureDatasetLive(record)
    const table = await sidecar.call('table', { dataset: record.id, limit: 200_000 }, 180_000)
    if (table.truncated === true) {
      throw selectionFailure('WORKTABLE_LIMIT', 'the source dataset exceeds the 200,000-row worktable limit')
    }
    return { columns: table.columns.map(String), rows: table.rows }
  }

  /**
   * Read a worktable and split its rows by source row counts.
   * @param {object} record - worktable record.
   * @returns {Promise<{columns: string[], rows: any[][], sources: object[], segments: any[][][]}>} state.
   */
  async function worktableState(record) {
    const table = await tableOfDataset(record)
    const sources = Array.isArray(record.origin?.sources) ? record.origin.sources : []
    const counts = sources.map(source => Number(source.rowCount))
    if (sources.length === 0 || counts.some(count => !Number.isInteger(count) || count < 0)
      || counts.reduce((total, count) => total + count, 0) !== table.rows.length) {
      throw selectionFailure('LEGACY_WORKTABLE', 'this worktable was created before source row counts were recorded; re-send a selection to create a manageable worktable')
    }
    const segments = []
    let offset = 0
    for (const count of counts) {
      segments.push(table.rows.slice(offset, offset + count))
      offset += count
    }
    return { ...table, sources, segments }
  }

  /**
   * Replace a worktable with new columns, rows and source metadata.
   * @param {object} record - old worktable.
   * @param {object} state - columns, rows, sources and optional name.
   * @param {string | null} sessionId - owner session.
   * @returns {Promise<object>} new dataset and profile.
   */
  async function replaceWorktable(record, state, sessionId) {
    const created = await writeSelectionDataset({
      columns: state.columns,
      rows: state.rows,
      sources: state.sources,
      name: state.name || record.name || '工作集',
      worktable: true,
      kind: 'selection',
    }, sessionId)
    await closeSelectionRecord(record)
    return { dataset: publicDataset(created.record), profile: created.profile }
  }

  /**
   * Return the source list and columns of a worktable.
   * @param {string} id - dataset id.
   * @returns {object} worktable info.
   */
  function worktableInfo(id) {
    const record = datasets.get(id)
    if (record === undefined) throw selectionFailure('UNKNOWN_DATASET', 'unknown dataset')
    if (record.origin?.worktable !== true) throw selectionFailure('NOT_WORKTABLE', 'this dataset is not a worktable')
    return {
      dataset: publicDataset(record),
      columns: Array.isArray(record.origin.columns) ? record.origin.columns : [],
      sources: Array.isArray(record.origin.sources) ? record.origin.sources : [],
    }
  }

  /**
   * Rename, reorder, remove or append to a worktable.
   * @param {object} body - action and parameters.
   * @param {string | null} sessionId - owner session.
   * @returns {Promise<object>} updated dataset and profile.
   */
  async function mutateWorktable(body, sessionId) {
    const record = datasets.get(body.dataset)
    if (record === undefined) throw selectionFailure('UNKNOWN_DATASET', 'unknown dataset')
    if (record.origin?.worktable !== true) throw selectionFailure('NOT_WORKTABLE', 'this dataset is not a worktable')
    const action = body.action
    if (action === 'rename') {
      const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : ''
      if (name === '') throw selectionFailure('INVALID_WORKTABLE', 'a name is required')
      record.name = name
      rememberDataset(record)
      return { dataset: publicDataset(record), profile: record.profile }
    }
    const state = await worktableState(record)
    if (action === 'remove-source') {
      const index = Number(body.index)
      if (!Number.isInteger(index) || index < 0 || index >= state.sources.length) {
        throw selectionFailure('INVALID_WORKTABLE', 'source index is out of range')
      }
      if (state.sources.length <= 1) {
        throw selectionFailure('INVALID_WORKTABLE', 'a worktable must keep at least one source')
      }
      state.sources.splice(index, 1)
      state.segments.splice(index, 1)
      return await replaceWorktable(record, {
        columns: state.columns,
        rows: state.segments.flat(),
        sources: state.sources,
        name: record.name,
      }, sessionId)
    }
    if (action === 'move-source') {
      const from = Number(body.from)
      const to = Number(body.to)
      if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0
        || from >= state.sources.length || to >= state.sources.length) {
        throw selectionFailure('INVALID_WORKTABLE', 'source positions are out of range')
      }
      const [source] = state.sources.splice(from, 1)
      state.sources.splice(to, 0, source)
      const [segment] = state.segments.splice(from, 1)
      state.segments.splice(to, 0, segment)
      return await replaceWorktable(record, {
        columns: state.columns,
        rows: state.segments.flat(),
        sources: state.sources,
        name: record.name,
      }, sessionId)
    }
    if (action === 'append-mapped') {
      const sourceRecord = datasets.get(body.sourceId)
      if (sourceRecord === undefined) throw selectionFailure('UNKNOWN_DATASET', 'unknown source dataset')
      if (sourceRecord.id === record.id) throw selectionFailure('INVALID_WORKTABLE', 'choose a different source dataset')
      const sourceTable = await tableOfDataset(sourceRecord)
      const mapping = body.mapping !== null && typeof body.mapping === 'object' ? body.mapping : {}
      const sourceIndex = new Map(sourceTable.columns.map((column, index) => [column, index]))
      const mappedRows = sourceTable.rows.map(row => state.columns.map(column => {
        const sourceColumn = typeof mapping[column] === 'string' ? mapping[column] : column
        const index = sourceIndex.get(sourceColumn)
        return index === undefined ? null : row[index]
      }))
      const source = {
        path: sourceRecord.path,
        sheet: sourceRecord.sheet ?? '',
        range: sourceRecord.name,
        modified: false,
        rowCount: mappedRows.length,
        mappedFrom: sourceRecord.name,
      }
      if (state.segments.flat().length + mappedRows.length > 200_000) {
        throw selectionFailure('WORKTABLE_LIMIT', 'a worktable is limited to 200,000 rows')
      }
      return await replaceWorktable(record, {
        columns: state.columns,
        rows: state.segments.flat().concat(mappedRows),
        sources: [...state.sources, source],
        name: record.name,
      }, sessionId)
    }
    throw selectionFailure('INVALID_WORKTABLE', `unknown worktable action: ${action}`)
  }

  /**
   * Refresh a selection/worktable from its original Excel ranges, or re-read a
   * file-backed dataset.
   * @param {string} id - dataset id.
   * @param {string | null} sessionId - owner session.
   * @returns {Promise<object>} refreshed dataset and profile.
   */
  async function refreshDataset(id, sessionId) {
    const record = datasets.get(id)
    if (record === undefined) throw selectionFailure('UNKNOWN_DATASET', 'unknown dataset')
    if (record.origin?.kind === 'join') {
      throw selectionFailure('REFRESH_UNAVAILABLE', 'joined datasets cannot be refreshed from a single source')
    }
    if (record.origin?.kind !== 'selection') {
      const result = await sidecar.call('reopen', {
        dataset: record.id,
        path: record.path,
        sheet: record.requestedSheet ?? null,
        maxRows: effectiveSettings().maxRows,
      }, 180_000)
      if (result.profile !== undefined) record.profile = result.profile
      if (result.dataset !== undefined) {
        record.rows = result.dataset.rows
        record.cols = result.dataset.cols
        record.memoryBytes = result.dataset.memoryBytes
        record.truncated = result.dataset.truncated === true
      }
      record.generation = sidecar.generation
      record.openedAt = Date.now()
      rememberDataset(record)
      return { dataset: publicDataset(record), profile: record.profile }
    }
    const sources = Array.isArray(record.origin.sources) ? record.origin.sources : []
    if (sources.length === 0 || sources.some(source => typeof source.a1 !== 'string' || source.a1 === '')) {
      throw selectionFailure('REFRESH_UNAVAILABLE',
        'this selection has no recorded A1 range; send the selection again from the Excel editor')
    }
    const columns = Array.isArray(record.origin.columns) ? record.origin.columns : []
    const rows = []
    const nextSources = []
    for (const source of sources) {
      let result
      try {
        result = await sidecar.call('range', {
          path: source.path,
          sheet: source.sheet,
          a1: source.a1,
          header: source.header === true,
        }, 180_000)
      } catch (error) {
        throw selectionFailure('REFRESH_UNAVAILABLE',
          `the source range could not be read: ${error instanceof Error ? error.message : String(error)}`)
      }
      const sourceRows = Array.isArray(result.rows) ? result.rows : []
      for (const row of sourceRows) {
        if (!Array.isArray(row) || row.length !== columns.length) {
          throw selectionFailure('REFRESH_UNAVAILABLE', 'the source range no longer matches the saved columns')
        }
        rows.push(row)
      }
      nextSources.push({ ...source, rowCount: sourceRows.length, modified: false })
    }
    const created = await writeSelectionDataset({
      columns,
      rows,
      sources: nextSources,
      name: record.name,
      worktable: record.origin.worktable === true,
      kind: 'selection',
    }, sessionId)
    await closeSelectionRecord(record)
    return { dataset: publicDataset(created.record), profile: created.profile }
  }

  /**
   * Build one selection validation error.
   * @param {string} code - stable error code.
   * @param {string} message - readable message.
   * @returns {Error} an error carrying the code.
   */
  function selectionFailure(code, message) {
    const error = new Error(message)
    error.code = code
    return error
  }

  /**
   * Re-register one dataset when the sidecar process has been replaced.
   * @param {object} record - stored dataset.
   * @returns {Promise<void>}
   */
  async function ensureDatasetLive(record) {
    if (record.generation === sidecar.generation) return
    try {
      const result = await sidecar.call('reopen', {
        dataset: record.id,
        path: record.path,
        sheet: record.requestedSheet ?? null,
        maxRows: effectiveSettings().maxRows,
      }, 180_000)
      record.generation = sidecar.generation
      if (result.profile !== undefined) record.profile = result.profile
      if (result.dataset !== undefined) {
        record.rows = result.dataset.rows
        record.cols = result.dataset.cols
        record.memoryBytes = result.dataset.memoryBytes
        record.truncated = result.dataset.truncated === true
      }
    } catch (error) {
      throw new Error(`dataset ${record.id} (${record.name}) is no longer loaded and could not be reopened: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  /**
   * Re-register every open dataset when the sidecar process has been replaced.
   * @returns {Promise<void>}
   */
  async function ensureAllDatasetsLive() {
    for (const record of datasets.values()) {
      try {
        await ensureDatasetLive(record)
      } catch (error) {
        // A dataset whose file vanished must not block queries over the others;
        // referencing it still fails with the sidecar's unknown-dataset error.
        log(`could not reopen ${record.id} (${record.name}): ${error instanceof Error ? error.message : String(error)}`)
      }
    }
  }

  /**
   * Strip internal fields before sending a dataset to the browser.
   * @param {object} record - stored dataset record.
   * @returns {object} the public shape.
   */
  function publicDataset(record) {
    let origin = record.origin ?? null
    if (origin !== null && Array.isArray(origin.sources) && origin.sources.length > 0) {
      let stale = false
      for (const source of origin.sources) {
        if (typeof source.path !== 'string' || source.path === '') continue
        try {
          if (statSync(source.path).mtimeMs > (origin.createdAt ?? record.openedAt ?? 0) + 2000) stale = true
        } catch {
          // A missing source is reported by refresh, not by the dataset list.
        }
      }
      if (stale) origin = { ...origin, stale: true }
    }
    return {
      id: record.id,
      path: record.path,
      name: record.name,
      rows: record.rows,
      cols: record.cols,
      sizeBytes: record.sizeBytes,
      sheet: record.sheet,
      sheets: record.sheets,
      truncated: record.truncated === true,
      memoryBytes: record.memoryBytes ?? 0,
      openedAt: record.openedAt,
      ownerSessionId: record.ownerSessionId ?? null,
      origin,
    }
  }

  /**
   * Pick a dataset by id or the only one loaded.
   * @param {string | undefined} id - requested id.
   * @returns {object} the stored dataset record.
   */
  function pickDataset(id, sessionId) {
    if (typeof id === 'string' && id !== '') {
      const record = datasets.get(id)
      if (record === undefined) throw new Error(`unknown dataset: ${id}`)
      return record
    }
    const all = [...datasets.values()]
    if (all.length === 0) throw new Error('no dataset is open; call data_open first')
    if (all.length === 1) return all[0]
    const mine = all.filter(record => (record.ownerSessionId ?? null) === (sessionId ?? null))
    if (mine.length === 1) return mine[0]
    if (mine.length > 1) {
      throw new Error(`this session has ${mine.length} open datasets (${mine.map(record => record.id).join(', ')}); pass the dataset id`)
    }
    throw new Error(`several datasets are open (${all.map(record => record.id).join(', ')}); pass the dataset id`)
  }

  /**
   * Session id of the calling agent, when the tool runs inside a session.
   * @param {object} exec - tool execution context.
   * @returns {string | null} the session id.
   */
  function sessionIdOf(exec) {
    const id = exec?.agent?.session?.header?.id
    return typeof id === 'string' && id !== '' ? id : null
  }

  /**
   * List open datasets for one session: its own first, then the rest.
   * @param {string | null} sessionId - requesting session.
   * @returns {object[]} public dataset rows.
   */
  function listDatasets(sessionId) {
    const rows = [...datasets.values()].map(publicDataset)
    rows.sort((a, b) => {
      const mineA = (a.ownerSessionId ?? null) === (sessionId ?? null) ? 0 : 1
      const mineB = (b.ownerSessionId ?? null) === (sessionId ?? null) ? 0 : 1
      return mineA - mineB || b.openedAt - a.openedAt
    })
    return rows
  }

  /**
   * Table names available to one query: the primary dataset first, then every other open one.
   * @param {object} record - primary dataset.
   * @returns {string[]} dataset ids in registration order.
   */
  function datasetIdsFor(record) {
    return [record.id, ...[...datasets.keys()].filter(id => id !== record.id)]
  }

  /**
   * Export a dataset or one query result to CSV/XLSX.
   * @param {object} record - stored dataset.
   * @param {string} format - `csv` or `xlsx`.
   * @param {string | undefined} sql - optional query to export instead of the frame.
   * @param {string | undefined} path - optional explicit target.
   * @param {string | undefined} base - base directory for a relative target.
   * @returns {Promise<{path: string, rows: number, bytes: number}>} the written file.
   */
  async function exportDataset(record, format, sql, path, base) {
    const fmt = String(format ?? 'csv').toLowerCase()
    if (fmt !== 'csv' && fmt !== 'xlsx') throw new Error('format must be csv or xlsx')
    await (typeof sql === 'string' && sql.trim() !== '' ? ensureAllDatasetsLive() : ensureDatasetLive(record))
    const stem = record.name.replace(/\.[^.]+$/, '')
    const target = path !== undefined && String(path).trim() !== ''
      ? resolvePath(String(path), base)
      : join(lastDir, `${safeName(stem)}-${stamp()}.${fmt}`)
    return await sidecar.call('export', {
      dataset: record.id,
      datasets: sql ? datasetIdsFor(record) : [record.id],
      format: fmt,
      sql: typeof sql === 'string' && sql.trim() !== '' ? sql : null,
      path: target,
    }, 180_000)
  }

  /**
   * Materialize the figure source (current table filter or SQL result).
   * @param {object} record - base dataset record.
   * @param {object | null} source - figure source descriptor.
   * @returns {Promise<{id: string, temporary: boolean, profile?: object, dataset?: object}>} source.
   */
  async function resolveFigureSource(record, source) {
    await ensureDatasetLive(record)
    if (source === null || source === undefined || source.kind === 'dataset') {
      return { id: record.id, temporary: false }
    }
    if (source.kind === 'sql' && typeof source.sql === 'string' && source.sql.trim() !== '') {
      await ensureAllDatasetsLive()
      const result = await sidecar.call('materialize', {
        dataset: record.id,
        datasets: datasetIdsFor(record),
        sql: source.sql,
      }, 180_000)
      return { id: result.dataset.id, temporary: true, profile: result.profile, dataset: result.dataset }
    }
    if (source.kind === 'table' && typeof source.where === 'string' && source.where.trim() !== '') {
      const result = await sidecar.call('materialize', {
        dataset: record.id,
        where: source.where,
      }, 180_000)
      return { id: result.dataset.id, temporary: true, profile: result.profile, dataset: result.dataset }
    }
    return { id: record.id, temporary: false }
  }

  /**
   * Close a temporary figure source.
   * @param {{id: string, temporary: boolean}} source - resolved source.
   * @returns {Promise<void>}
   */
  async function closeFigureSource(source) {
    if (source.temporary) {
      try {
        await sidecar.call('close', { dataset: source.id }, 10_000)
      } catch {
        // A stale temporary dataset is harmless; the sidecar restart clears it.
      }
    }
  }

  /**
   * Render one scientific figure preview or write an export file.
   * @param {object} record - dataset record.
   * @param {object} spec - figure spec.
   * @param {string} format - svg, pdf, png or tiff.
   * @param {string | undefined} path - optional target path.
   * @param {string} base - base directory for a relative target.
   * @param {object | null} source - table filter or SQL source.
   * @returns {Promise<object>} sidecar figure result.
   */
  async function figureOf(record, spec, format, path, base, source) {
    const fmt = String(format ?? 'svg').toLowerCase()
    if (!['svg', 'pdf', 'png', 'tiff', 'pgf'].includes(fmt)) throw new Error('figure format must be svg, pdf, png, tiff or pgf')
    const resolved = await resolveFigureSource(record, source)
    try {
      const stem = safeName(spec?.name || source?.label || record.name.replace(/\.[^.]+$/, '') || 'figure')
      const extension = fmt === 'pgf' ? 'tex' : fmt
      const target = path !== undefined && String(path).trim() !== ''
        ? resolvePath(String(path), base)
        : join(lastDir, `${stem}-figure-${stamp()}.${extension}`)
      const result = await sidecar.call('figure', {
        dataset: resolved.id,
        spec: { ...spec, format: fmt },
        format: fmt,
        path: target,
      }, 180_000)
      lastDir = dirname(result.path)
      return result
    } finally {
      await closeFigureSource(resolved)
    }
  }

  /**
   * Write a standalone Python reproduction script for a figure.
   * @param {object} record - dataset record.
   * @param {object} spec - figure document spec.
   * @param {string} base - base directory for the output.
   * @param {object | null} source - table filter or SQL source.
   * @returns {Promise<object>} sidecar script result.
   */
  async function figureScriptOf(record, spec, base, source) {
    const resolved = await resolveFigureSource(record, source)
    try {
      const stem = safeName(spec?.name || source?.label || record.name.replace(/\.[^.]+$/, '') || 'figure')
      const target = join(lastDir, `${stem}-figure-script-${stamp()}.py`)
      const result = await sidecar.call('figure_script', {
        dataset: resolved.id,
        spec,
        path: target,
      }, 180_000)
      lastDir = dirname(result.path)
      return result
    } finally {
      await closeFigureSource(resolved)
    }
  }

  /**
   * Run an exported reproduction bundle once and verify its outputs.
   * @param {string} path - bundle runner path.
   * @returns {object} validation result.
   */
  function validateFigureBundle(path) {
    const script = resolvePath(String(path ?? ''), lastDir)
    if (extname(script).toLowerCase() !== '.py') throw new Error('expected a bundle runner (.py)')
    const directory = dirname(script)
    if (!existsSync(script)) throw new Error(`bundle runner not found: ${script}`)
    const python = pythonOf()
    if (python === null) throw new Error('no Python with pandas is available')
    const started = Date.now()
    const run = spawnSync(python, [script], {
      cwd: directory,
      timeout: 120_000,
      encoding: 'utf8',
      windowsHide: true,
      env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
    })
    const outputs = ['figure.svg', 'figure.pdf', 'figure.png', 'QA.md'].filter(name => existsSync(join(directory, name)))
    return {
      ok: run.status === 0 && outputs.length === 4,
      exitCode: run.status,
      durationMs: Date.now() - started,
      outputs,
      stderr: String(run.stderr ?? '').slice(-2000),
      stdout: String(run.stdout ?? '').slice(-1000),
    }
  }

  /**
   * Save a figure spec under the data-console state directory.
   * @param {string} name - display name.
   * @param {object} spec - figure spec.
   * @returns {object} saved id, name and path.
   */
  function saveFigure(name, spec) {
    if (spec === null || typeof spec !== 'object') throw new Error('figure spec must be an object')
    const label = safeName(name || spec.name || 'Figure')
    const id = `fig-${stamp()}-${createHash('sha1').update(JSON.stringify(spec)).digest('hex').slice(0, 6)}`
    mkdirSync(FIGURES_DIR, { recursive: true })
    const path = join(FIGURES_DIR, `${id}.json`)
    writeFileSync(path, `${JSON.stringify({ id, name: label, spec, updatedAt: Date.now() }, null, 2)}\n`, 'utf8')
    return { id, name: label, path }
  }

  /**
   * List saved figure specs, newest first.
   * @returns {object[]} figure summaries.
   */
  function listFigures() {
    if (!existsSync(FIGURES_DIR)) return []
    return readdirSync(FIGURES_DIR)
      .filter(entry => entry.endsWith('.json'))
      .map((entry) => {
        const path = join(FIGURES_DIR, entry)
        try {
          const data = JSON.parse(readFileSync(path, 'utf8'))
          return { id: data.id ?? entry.replace(/\.json$/, ''), name: data.name ?? 'Figure', updatedAt: data.updatedAt ?? statSync(path).mtimeMs }
        } catch {
          return null
        }
      })
      .filter(Boolean)
      .sort((left, right) => right.updatedAt - left.updatedAt)
      .slice(0, 40)
  }

  /**
   * Read one saved figure spec.
   * @param {string} id - figure id.
   * @returns {object} saved figure document.
   */
  function loadFigure(id) {
    if (typeof id !== 'string' || !/^[A-Za-z0-9._-]+$/.test(id)) throw new Error('invalid figure id')
    const path = join(FIGURES_DIR, `${id}.json`)
    if (!existsSync(path)) throw new Error(`figure not found: ${id}`)
    return JSON.parse(readFileSync(path, 'utf8'))
  }

  // ---------------------------------------------------------------- tools

  ctx.tools.register(defineTool({
    name: 'data_open',
    description: 'Open a CSV/TSV/TXT/XLSX/XLSM/JSON file in the data console and return its size and column profile. Relative paths resolve against the session working directory. Use this before data_profile or data_query.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'File path (absolute, or relative to the session working directory)' },
        sheet: { type: 'string', description: 'Excel sheet name (defaults to the first sheet)' },
      },
      required: ['path'],
      additionalProperties: false,
    },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: value }],
    },
    async execute(args, exec) {
      const cwd = exec.agent?.session?.header?.cwd
      const { dataset, profile } = await openDataset(args.path, cwd, args.sheet, sessionIdOf(exec))
      const sheets = Array.isArray(dataset.sheets) && dataset.sheets.length > 1
        ? `\nsheets: ${dataset.sheets.join(', ')} (open with sheet="<name>")`
        : ''
      return `Opened dataset ${dataset.id}: ${dataset.name}\n${profile.rows.toLocaleString()} rows × ${profile.cols} columns · ${dataset.path}${sheets}\n\n${profileText(profile)}`
    },
  }))

  ctx.tools.register(defineTool({
    name: 'data_list',
    description: 'List the datasets currently open in the data console.',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: value }],
    },
    async execute(_args, exec) {
      if (datasets.size === 0) return 'No dataset is open yet. Use data_open.'
      const sessionId = sessionIdOf(exec)
      return listDatasets(sessionId).map((record) => {
        const mine = (record.ownerSessionId ?? null) === sessionId
        return `${record.id} · ${record.name} · ${record.rows.toLocaleString()} rows × ${record.cols} cols · ${record.path}${mine ? '' : ' · other session'}`
      }).join('\n')
    },
  }))

  ctx.tools.register(defineTool({
    name: 'data_profile',
    description: 'Show the column profile (type, missing, unique, range or top values) of an open dataset. Answers "what is in this file" without loading rows into context.',
    parameters: {
      type: 'object',
      properties: {
        dataset: { type: 'string', description: 'Dataset id; omit when exactly one dataset is open' },
        columns: { type: 'array', items: { type: 'string' }, description: 'Only these column names' },
      },
      additionalProperties: false,
    },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: value }],
    },
    async execute(args, exec) {
      const record = pickDataset(args.dataset, sessionIdOf(exec))
      let profile = record.profile
      if (Array.isArray(args.columns) && args.columns.length > 0) {
        await ensureDatasetLive(record)
        profile = await sidecar.call('profile', { dataset: record.id, columns: args.columns })
      }
      return `${record.name} (${record.id})\n\n${profileText(profile)}`
    },
  }))

  ctx.tools.register(defineTool({
    name: 'data_query',
    description: 'Run a SQL query over the open datasets. The primary dataset is `data`; every other open dataset is also available by its id (`ds2`, `ds3`, …), so tables can be joined. SQLite dialect: SELECT channel, avg(value) FROM data GROUP BY channel. Returns at most 50 rows; keep the query aggregated.',
    parameters: {
      type: 'object',
      properties: {
        dataset: { type: 'string', description: 'Primary dataset id; omit when exactly one dataset is open' },
        sql: { type: 'string', description: 'SQL query against `data` and/or `ds<id>` tables' },
        limit: { type: 'number', description: 'Maximum rows to print (default 20, cap 50)' },
      },
      required: ['sql'],
      additionalProperties: false,
    },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: value }],
    },
    async execute(args, exec) {
      const record = pickDataset(args.dataset, sessionIdOf(exec))
      const limit = Math.max(1, Math.min(Number(args.limit ?? MAX_TOOL_ROWS), 50))
      await ensureAllDatasetsLive()
      const result = await sidecar.call('query', {
        datasets: datasetIdsFor(record),
        sql: args.sql,
        limit,
      })
      if (result.columns.length === 0) return `${result.message ?? 'statement executed'} (${result.ms} ms)`
      const truncation = result.truncated ? `\n(truncated at ${result.returned} rows; aggregate or add LIMIT for a smaller result)` : ''
      return `${gridText(result.columns, result.rows, limit)}\n\n${result.returned} row(s) in ${result.ms} ms${truncation}`
    },
  }))

  ctx.tools.register(defineTool({
    name: 'data_export',
    description: 'Export an open dataset, or one SQL query result, to a CSV or XLSX file in the workspace. Returns the written path and row count.',
    parameters: {
      type: 'object',
      properties: {
        dataset: { type: 'string', description: 'Dataset id; omit when exactly one dataset is open' },
        format: { type: 'string', enum: ['csv', 'xlsx'], description: 'File format (default csv)' },
        sql: { type: 'string', description: 'Optional SQL query whose result is exported instead of the whole table' },
        path: { type: 'string', description: 'Optional target path; defaults to the last opened folder' },
      },
      additionalProperties: false,
    },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: value }],
    },
    async execute(args, exec) {
      const record = pickDataset(args.dataset, sessionIdOf(exec))
      const cwd = exec.agent?.session?.header?.cwd
      const result = await exportDataset(record, args.format ?? 'csv', args.sql, args.path, cwd)
      const size = result.bytes < 1024 ? `${result.bytes} B` : `${(result.bytes / 1024).toFixed(1)} KB`
      return `Exported ${result.rows.toLocaleString()} row(s) to ${result.path} (${size})`
    },
  }))

  /**
   * Validate and normalize a figure spec supplied by an agent.
   * @param {unknown} raw - candidate spec.
   * @returns {object} normalized figure specification.
   */
  function figureSpecForTool(raw) {
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new Error('spec must be a figure object')
    }
    const spec = { ...raw }
    if (!Array.isArray(spec.panels) || spec.panels.length === 0) {
      spec.panels = [{ ...spec }]
    }
    if (spec.panels.length > 6) throw new Error('a figure supports at most 6 panels')
    for (const [index, panel] of spec.panels.entries()) {
      if (panel === null || typeof panel !== 'object' || Array.isArray(panel)) {
        throw new Error(`panel ${index + 1} must be an object`)
      }
      if (typeof panel.x !== 'string' || panel.x === '') {
        throw new Error(`panel ${index + 1} needs an x column`)
      }
      if (panel.kind === 'forest') {
        if (typeof panel.low !== 'string' || typeof panel.high !== 'string') {
          throw new Error(`panel ${index + 1} needs low and high columns for a forest plot`)
        }
      } else if (typeof panel.y !== 'string' || panel.y === '') {
        throw new Error(`panel ${index + 1} needs a y column`)
      }
    }
    return spec
  }

  /**
   * Normalize an optional agent figure source.
   * @param {unknown} raw - candidate source.
   * @returns {object | null} source descriptor.
   */
  function figureSourceForTool(raw) {
    if (raw === undefined || raw === null) return null
    if (typeof raw !== 'object' || Array.isArray(raw)) throw new Error('source must be an object')
    const kind = raw.kind ?? 'dataset'
    if (!['dataset', 'table', 'sql'].includes(kind)) throw new Error('source.kind must be dataset, table or sql')
    if (kind === 'table' && (typeof raw.where !== 'string' || raw.where.trim() === '')) {
      throw new Error('source.where is required for a table source')
    }
    if (kind === 'sql' && (typeof raw.sql !== 'string' || raw.sql.trim() === '')) {
      throw new Error('source.sql is required for an SQL source')
    }
    return {
      kind,
      where: typeof raw.where === 'string' ? raw.where : '',
      sql: typeof raw.sql === 'string' ? raw.sql : null,
      label: typeof raw.label === 'string' ? raw.label : '',
    }
  }

  /**
   * Format a compact figure result for an agent (never base64 image data).
   * @param {object} result - figure sidecar result.
   * @param {object | null} qa - optional QA payload.
   * @returns {string} bounded text.
   */
  function figureToolSummary(result) {
    const qa = result.stats?.qa
    const lines = [
      `Rendered ${result.format}: ${result.path}`,
      `${result.widthMm} × ${result.heightMm} mm · ${result.dpi} dpi · ${result.bytes} bytes`,
    ]
    if (result.sourcePath) lines.push(`source data: ${result.sourcePath}`)
    if (qa) {
      const parts = []
      if (qa.aligned !== undefined) parts.push(`aligned=${qa.aligned}`)
      if (qa.clippedText !== undefined) parts.push(`clipped=${qa.clippedText}`)
      if (qa.textCollisions !== undefined) parts.push(`text collisions=${qa.textCollisions}`)
      if (qa.tickCollisions !== undefined) parts.push(`tick collisions=${qa.tickCollisions}`)
      if (qa.limited === true) parts.push('limited PGF export')
      if (parts.length > 0) lines.push(`QA: ${parts.join(' · ')}`)
      if (qa.printedPt !== undefined) lines.push(`printed font: ${qa.printedPt} pt`)
      if (Array.isArray(qa.warnings) && qa.warnings.length > 0) lines.push(`warnings: ${qa.warnings.join('; ')}`)
    }
    return lines.join('\n')
  }

  ctx.tools.register(defineTool({
    name: 'data_figure',
    description: 'Render a publication-oriented Figure Studio figure from an open dataset. Use spec.panels for multi-panel figures; supports bar/line/scatter/box/heatmap/volcano/roc/forest/survival. Returns a file path and compact QA metadata, not image bytes. Example spec: {"name":"Figure 1","widthMm":89,"heightMm":65,"panels":[{"kind":"bar","x":"channel","y":"value","sigMode":"auto"}]}.',
    parameters: {
      type: 'object',
      properties: {
        dataset: { type: 'string', description: 'Dataset id; omit when exactly one dataset is open' },
        spec: { type: 'object', additionalProperties: true, description: 'Figure Studio spec; see the tool description for the minimum shape' },
        format: { type: 'string', enum: ['svg', 'pdf', 'png', 'tiff', 'pgf'], description: 'Output format (default svg); pgf is a limited one-panel bar/line/scatter source export' },
        source: {
          type: 'object',
          properties: {
            kind: { type: 'string', enum: ['dataset', 'table', 'sql'] },
            where: { type: 'string' },
            sql: { type: 'string' },
            label: { type: 'string' },
          },
          additionalProperties: false,
        },
        path: { type: 'string', description: 'Optional target path; defaults to the last opened folder' },
      },
      required: ['spec'],
      additionalProperties: false,
    },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: value }],
    },
    async execute(args, exec) {
      const record = pickDataset(args.dataset, sessionIdOf(exec))
      const cwd = exec.agent?.session?.header?.cwd
      const spec = figureSpecForTool(args.spec)
      const source = figureSourceForTool(args.source)
      const result = await figureOf(record, spec, args.format ?? 'svg', args.path, cwd, source)
      return figureToolSummary(result)
    },
  }))

  ctx.tools.register(defineTool({
    name: 'data_figure_script',
    description: 'Export a self-contained Python reproduction bundle for a Figure Studio figure: figure.py, frozen renderer.py, figure-spec.json, source.csv and README.md. Returns paths, not file contents. Set validate=true to run the bundle once and verify its outputs.',
    parameters: {
      type: 'object',
      properties: {
        dataset: { type: 'string', description: 'Dataset id; omit when exactly one dataset is open' },
        spec: { type: 'object', additionalProperties: true, description: 'Figure Studio spec (same shape as data_figure)' },
        source: {
          type: 'object',
          properties: {
            kind: { type: 'string', enum: ['dataset', 'table', 'sql'] },
            where: { type: 'string' },
            sql: { type: 'string' },
            label: { type: 'string' },
          },
          additionalProperties: false,
        },
        validate: { type: 'boolean', description: 'Run the bundle once and verify outputs (default false)' },
      },
      required: ['spec'],
      additionalProperties: false,
    },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: value }],
    },
    async execute(args, exec) {
      const record = pickDataset(args.dataset, sessionIdOf(exec))
      const cwd = exec.agent?.session?.header?.cwd
      const spec = figureSpecForTool(args.spec)
      const source = figureSourceForTool(args.source)
      const result = await figureScriptOf(record, spec, cwd, source)
      const lines = [
        `Reproduction bundle: ${result.bundlePath ?? dirname(result.path)}`,
        `runner: ${result.path}`,
        `source data: ${result.dataPath}`,
        `spec: ${result.specPath}`,
        `QA path after run: ${result.qaPath}`,
        'Run with: python figure.py',
      ]
      if (args.validate === true) {
        const validation = validateFigureBundle(result.path)
        lines.push(`validation: ${validation.ok ? 'PASS' : 'FAIL'} (exit ${validation.exitCode}, ${validation.durationMs} ms)`)
        if (!validation.ok && validation.stderr) lines.push(`stderr: ${validation.stderr}`)
      }
      return lines.join('\n')
    },
  }))

  // --------------------------------------------------------------- routes

  /**
   * Build a JSON Response.
   * @param {number} status - HTTP status.
   * @param {object} body - JSON body.
   * @returns {Response} the response.
   */
  function json(status, body) {
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    })
  }

  /**
   * Wrap a route handler with uniform error mapping.
   * @param {(request: Request) => Promise<object>} handler - body of the route.
   * @returns {(request: Request) => Promise<Response>} the HTTP handler.
   */
  function route(handler) {
    return async (request) => {
      try {
        return json(200, { ok: true, ...(await handler(request)) })
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        const code = error?.code ?? 'ERROR'
        const status = code === 'NO_PYTHON' ? 503
          : code === 'SCHEMA_MISMATCH' ? 409
            : code === 'UNKNOWN_DATASET' ? 404
              : code === 'INVALID_SELECTION' || code === 'SELECTION_LIMIT' || code === 'INVALID_WORKTABLE'
                || code === 'LEGACY_WORKTABLE' || code === 'NOT_WORKTABLE' || code === 'INVALID_JOIN'
                || code === 'REFRESH_UNAVAILABLE' || code === 'WORKTABLE_LIMIT' ? 400
                : /not found|unknown dataset|required|unsupported|limit is/.test(message) ? 400 : 500
        return json(status, { ok: false, error: { code: String(code), message } })
      }
    }
  }

  const routes = [
    {
      path: '/api/data-console/meta',
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: route(async (request) => ({
        baseDir: lastDir,
        python: pythonOf(),
        maxFileMB: effectiveSettings().maxFileMB,
        settings: effectiveSettings(),
        supported: [...SUPPORTED],
        datasets: listDatasets(new URL(request.url).searchParams.get('sessionId')),
        recent: datasetState.recent
          .filter(entry => !entry.path.startsWith(SELECTION_DIR))
          .map(entry => ({
            ...entry,
            exists: existsSync(entry.path),
          })),
      })),
    },
    {
      path: '/api/data-console/recent/clear',
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: route(async () => {
        datasetState.recent = []
        saveDatasetState()
        return { cleared: true }
      }),
    },
    {
      path: '/api/data-console/settings',
      methods: ['GET', 'POST'],
      requestBody: 'buffered',
      fetch: route(async (request) => {
        if (request.method === 'GET') return { settings: effectiveSettings(), defaults: DEFAULT_SETTINGS }
        const body = await request.json()
        return { settings: saveSettings(body.settings ?? body) }
      }),
    },
    {
      path: '/api/data-console/open',
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: route(async (request) => {
        const body = await request.json()
        return await openDataset(body.path, body.baseDir ?? lastDir, body.sheet, body.sessionId ?? null)
      }),
    },
    {
      path: '/api/data-console/selection',
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: route(async (request) => {
        const body = await request.json()
        return await openSelection(body, typeof body.sessionId === 'string' ? body.sessionId : null)
      }),
    },
    {
      path: '/api/data-console/join',
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: route(async (request) => {
        const body = await request.json()
        return await openJoin(body, typeof body.sessionId === 'string' ? body.sessionId : null)
      }),
    },
    {
      path: '/api/data-console/refresh',
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: route(async (request) => {
        const body = await request.json()
        if (typeof body.dataset !== 'string' || body.dataset === '') throw new Error('dataset is required')
        return await refreshDataset(body.dataset, typeof body.sessionId === 'string' ? body.sessionId : null)
      }),
    },
    {
      path: '/api/data-console/worktable',
      methods: ['GET', 'POST'],
      requestBody: 'buffered',
      fetch: route(async (request) => {
        if (request.method === 'GET') {
          const id = new URL(request.url).searchParams.get('dataset')
          return worktableInfo(id)
        }
        const body = await request.json()
        return await mutateWorktable(body, typeof body.sessionId === 'string' ? body.sessionId : null)
      }),
    },
    {
      path: '/api/data-console/upload',
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: route(async (request) => {
        const body = await request.json()
        const name = typeof body.name === 'string' ? body.name.trim() : ''
        const extension = extname(name).toLowerCase()
        if (!SUPPORTED.has(extension)) {
          throw new Error(`unsupported file type "${extension || '(none)'}"; supported: CSV, TSV, TXT, XLSX, XLSM, JSON`)
        }
        if (typeof body.data !== 'string' || body.data === '') throw new Error('file data is required')
        const buffer = Buffer.from(body.data, 'base64')
        if (buffer.length === 0) throw new Error('the file is empty')
        const limitMB = Math.min(effectiveSettings().maxFileMB, Math.round(MAX_UPLOAD_BYTES / 1048576))
        if (buffer.length > limitMB * 1048576) {
          throw new Error(`file is ${(buffer.length / 1048576).toFixed(1)} MB; the upload limit is ${limitMB} MB`)
        }
        const digest = createHash('sha256').update(buffer).digest('hex').slice(0, 16)
        const directory = join(UPLOAD_DIR, digest)
        mkdirSync(directory, { recursive: true })
        const target = join(directory, safeName(name))
        // Identical bytes keep their original copy (and mtime), so reopening dedupes.
        if (!existsSync(target)) writeFileSync(target, buffer)
        return await openDataset(target, undefined, null, body.sessionId ?? null)
      }),
    },
    {
      path: '/api/data-console/profile',
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: route(async (request) => {
        const params = new URL(request.url).searchParams
        const id = params.get('id') ?? undefined
        return { profile: pickDataset(id, params.get('sessionId')).profile }
      }),
    },
    {
      path: '/api/data-console/preview',
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: route(async (request) => {
        const params = new URL(request.url).searchParams
        const record = pickDataset(params.get('id') ?? undefined, params.get('sessionId'))
        await ensureDatasetLive(record)
        const offset = Number(params.get('offset') ?? 0)
        const limit = Math.min(Math.max(Number(params.get('limit') ?? 50), 1), 200)
        const sort = params.get('sort') ?? undefined
        const desc = params.get('dir') === 'desc'
        return await sidecar.call('preview', {
          dataset: record.id,
          offset,
          limit,
          sort,
          desc,
          where: params.get('where') ?? '',
        })
      }),
    },
    {
      path: '/api/data-console/query',
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: route(async (request) => {
        const body = await request.json()
        const record = pickDataset(body.dataset, body.sessionId ?? null)
        await ensureAllDatasetsLive()
        const limit = Math.min(Math.max(Number(body.limit ?? 50), 1), 200)
        return await sidecar.call('query', {
          datasets: datasetIdsFor(record),
          sql: body.sql,
          limit,
        })
      }),
    },
    {
      path: '/api/data-console/close',
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: route(async (request) => {
        const body = await request.json()
        const record = pickDataset(body.dataset, body.sessionId ?? null)
        datasets.delete(record.id)
        forgetDataset(record)
        await sidecar.call('close', { dataset: record.id }).catch(() => {})
        if ((record.origin?.kind === 'selection' || record.origin?.kind === 'join')
          && record.path.startsWith(SELECTION_DIR)) {
          forgetRecent(record.path)
          rmSync(record.path, { force: true })
        }
        return { closed: record.id }
      }),
    },
    {
      path: '/api/data-console/browse',
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: route(async (request) => {
        const requested = new URL(request.url).searchParams.get('dir') ?? lastDir
        const dir = resolvePath(requested, lastDir)
        if (!existsSync(dir)) throw new Error(`directory not found: ${dir}`)
        if (!statSync(dir).isDirectory()) throw new Error(`not a directory: ${dir}`)
        const entries = []
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
          if (entries.length >= 400) break
          if (entry.name === 'node_modules' || entry.name === '.git') continue
          const full = join(dir, entry.name)
          if (entry.isDirectory()) {
            entries.push({ name: entry.name, path: full, type: 'dir' })
          } else if (entry.isFile() && SUPPORTED.has(extname(entry.name).toLowerCase())) {
            let size = 0
            try {
              size = statSync(full).size
            } catch {
              size = 0
            }
            entries.push({ name: entry.name, path: full, type: 'file', size })
          }
        }
        entries.sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'dir' ? -1 : 1))
        const parent = dirname(dir) === dir ? null : dirname(dir)
        return { dir, parent, entries }
      }),
    },
    {
      path: '/api/data-console/chart',
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: route(async (request) => {
        const body = await request.json()
        const record = pickDataset(body.dataset, body.sessionId ?? null)
        await ensureDatasetLive(record)
        return await sidecar.call('chart', { dataset: record.id, spec: body.spec ?? {} }, 180_000)
      }),
    },
    {
      path: '/api/data-console/figure/render',
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: route(async (request) => {
        const body = await request.json()
        const record = pickDataset(body.dataset, body.sessionId ?? null)
        const resolved = await resolveFigureSource(record, body.source ?? null)
        try {
          return await sidecar.call('figure', {
            dataset: resolved.id,
            spec: { ...(body.spec ?? {}), format: 'svg' },
            format: 'svg',
          }, 180_000)
        } finally {
          await closeFigureSource(resolved)
        }
      }),
    },
    {
      path: '/api/data-console/figure/capabilities',
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: route(async () => {
        const reply = await sidecar.call('ping', {}, 30_000)
        return reply
      }),
    },
    {
      path: '/api/data-console/figure/source',
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: route(async (request) => {
        const body = await request.json()
        const record = pickDataset(body.dataset, body.sessionId ?? null)
        const resolved = await resolveFigureSource(record, body.source ?? null)
        try {
          const profile = resolved.profile ?? await sidecar.call('profile', { dataset: resolved.id })
          return { profile, dataset: resolved.dataset ?? { id: resolved.id, name: record.name } }
        } finally {
          await closeFigureSource(resolved)
        }
      }),
    },
    {
      path: '/api/data-console/figure/export',
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: route(async (request) => {
        const body = await request.json()
        const record = pickDataset(body.dataset, body.sessionId ?? null)
        return await figureOf(record, body.spec ?? {}, body.format ?? 'svg', body.path, lastDir, body.source ?? null)
      }),
    },
    {
      path: '/api/data-console/figure/script',
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: route(async (request) => {
        const body = await request.json()
        const record = pickDataset(body.dataset, body.sessionId ?? null)
        return await figureScriptOf(record, body.spec ?? {}, lastDir, body.source ?? null)
      }),
    },
    {
      path: '/api/data-console/figure/validate',
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: route(async (request) => {
        const body = await request.json()
        return validateFigureBundle(body.path)
      }),
    },
    {
      path: '/api/data-console/figure/save',
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: route(async (request) => {
        const body = await request.json()
        return saveFigure(body.name, body.spec)
      }),
    },
    {
      path: '/api/data-console/figure/list',
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: route(async () => ({ figures: listFigures() })),
    },
    {
      path: '/api/data-console/figure/load',
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: route(async (request) => loadFigure(new URL(request.url).searchParams.get('id'))),
    },
    {
      path: '/api/data-console/export',
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: route(async (request) => {
        const body = await request.json()
        const record = pickDataset(body.dataset, body.sessionId ?? null)
        return await exportDataset(record, body.format ?? 'csv', body.sql, body.path, lastDir)
      }),
    },
    {
      path: '/api/data-console/save-image',
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: route(async (request) => {
        const body = await request.json()
        const match = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(String(body.dataUrl ?? ''))
        if (match === null) throw new Error('expected a PNG data URL')
        const buffer = Buffer.from(match[1], 'base64')
        if (buffer.length > MAX_WRITE_BYTES) throw new Error('image is larger than 20 MB')
        const target = join(lastDir, `${safeName(body.name ?? 'chart')}-${stamp()}.png`)
        mkdirSync(lastDir, { recursive: true })
        writeFileSync(target, buffer)
        return { path: target, bytes: buffer.length }
      }),
    },
    {
      path: '/api/data-console/save-text',
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: route(async (request) => {
        const body = await request.json()
        const text = String(body.text ?? '')
        if (Buffer.byteLength(text) > MAX_WRITE_BYTES) throw new Error('text is larger than 20 MB')
        const extension = String(body.extension ?? 'csv').replace(/[^A-Za-z0-9]/g, '').slice(0, 8) || 'txt'
        const target = join(lastDir, `${safeName(body.name ?? 'export')}-${stamp()}.${extension}`)
        mkdirSync(lastDir, { recursive: true })
        writeFileSync(target, text, 'utf8')
        return { path: target, bytes: Buffer.byteLength(text) }
      }),
    },
  ]

  for (const definition of routes) {
    ctx.effect(() => ctx.connection.fetch.register(definition), `data-console: ${definition.path}`)
  }

  // Bring the previous session's datasets back in the background; a slow or
  // missing file must never delay startup or a request.
  pruneUploads()
  void restoreOpenDatasets()
}
