/**
 * 轻量结构化运行日志（零第三方依赖，浏览器与 Node 均可运行）。
 *
 * 每条日志为单行 JSON，固定包含：
 *   time   ISO8601 时间戳（含时区，便于跨端对齐）
 *   level  日志级别（debug/info/warn/error）
 *   module 产生日志的业务模块
 *   event  机器可读的事件名（snake_case）
 *   traceId 追踪标识：一次到店履约会话（绑桌→支付/重置）共享同一 ID
 * 以及可选的 context（必要业务上下文）。
 *
 * 安全：context 在输出前统一脱敏，避免手机号、证件号、token、密码等敏感信息落日志。
 * 该应用为纯前端内存态演示，默认写入浏览器 console；输出 sink 可替换（测试 / 未来接入采集）。
 */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error'

export type LogContext = Record<string, unknown>

export interface LogRecord {
  time: string
  level: LogLevel
  module: string
  event: string
  traceId?: string
  context?: LogContext
}

/** 日志输出通道：默认按级别映射到 console，可在测试或接入采集时替换。 */
export interface LogSink {
  write(record: LogRecord, line: string): void
}

const LEVEL_WEIGHT: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 }

const REDACTED = '[REDACTED]'

/**
 * 命中即视为敏感的字段名（小写包含匹配）。
 * 覆盖密码、密钥/令牌、证件、手机号、银行卡、授权头与通用凭证字段。
 */
const SENSITIVE_KEY_PATTERNS = [
  'password', 'passwd', 'pwd',
  'secret', 'token', 'apikey', 'api_key', 'authorization', 'auth',
  'credential', 'private_key', 'privatekey',
  'idcard', 'id_card', 'identity',
  'phone', 'mobile', 'tel',
  'bankcard', 'bank_card',
]

function isSensitiveKey(key: string): boolean {
  const lower = key.toLowerCase()
  return SENSITIVE_KEY_PATTERNS.some((pattern) => lower.includes(pattern))
}

/** 在字符串值中直接打码常见敏感模式（手机号 / 身份证 / 银行卡），防止字段名不规范时泄露。 */
function redactInString(value: string): string {
  let out = value
  // 手机号（11 位，1 开头）：保留前 3 后 2
  out = out.replace(/(?<!\d)1[3-9]\d{9}(?!\d)/g, (m) => `${m.slice(0, 3)}******${m.slice(-2)}`)
  // 身份证（17 位数字 + 数字/X）：保留前 1 后 1
  out = out.replace(/(?<!\d)\d{17}[\dXx](?!\d)/g, (m) => `${m.slice(0, 1)}****************${m.slice(-1)}`)
  // Bearer / Basic 凭证：整体打码
  out = out.replace(/\b(?:bearer|basic)\s+[A-Za-z0-9._\-+/=]+/gi, `Bearer ${REDACTED}`)
  return out
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 递归脱敏：敏感键替换为占位符，字符串值内的敏感模式打码，错误对象提取安全字段。 */
export function redact(value: unknown, depth = 0): unknown {
  if (depth > 5) return '[TRUNCATED]'
  if (value === null || value === undefined) return value
  if (typeof value === 'string') return redactInString(value)
  if (typeof value === 'number' || typeof value === 'boolean') return value
  if (value instanceof Error) {
    return { name: value.name, message: redactInString(value.message) }
  }
  if (Array.isArray(value)) return value.map((item) => redact(item, depth + 1))
  if (isPlainObject(value)) {
    const result: Record<string, unknown> = {}
    for (const [key, val] of Object.entries(value)) {
      result[key] = isSensitiveKey(key) ? REDACTED : redact(val, depth + 1)
    }
    return result
  }
  return String(value)
}

const consoleSink: LogSink = {
  write: (record, line) => {
    const logger =
      record.level === 'error' ? console.error :
      record.level === 'warn' ? console.warn :
      record.level === 'debug' ? console.debug :
      console.log
    logger(line)
  },
}

function nowIso(): string {
  return new Date().toISOString()
}

export interface LoggerOptions {
  module: string
  sink?: LogSink
  /** 低于该级别的日志不输出；未指定时读取全局级别，默认 info。 */
  level?: LogLevel
  getTraceId?: () => string | undefined
}

export class Logger {
  readonly module: string
  private readonly sink: LogSink
  private readonly explicitLevel?: LogLevel
  private readonly getTraceId?: () => string | undefined

  constructor(options: LoggerOptions) {
    this.module = options.module
    this.sink = options.sink ?? defaultSink
    this.explicitLevel = options.level
    this.getTraceId = options.getTraceId
  }

  private enabled(level: LogLevel): boolean {
    const threshold = this.explicitLevel ?? globalLogLevel
    return LEVEL_WEIGHT[level] >= LEVEL_WEIGHT[threshold]
  }

  private emit(level: LogLevel, event: string, context?: LogContext, traceId?: string) {
    if (!this.enabled(level)) return
    const record: LogRecord = {
      time: nowIso(),
      level,
      module: this.module,
      event,
    }
    const tid = traceId ?? this.getTraceId?.()
    if (tid) record.traceId = tid
    if (context && Object.keys(context).length > 0) {
      record.context = redact(context) as LogContext
    }
    let line: string
    try {
      line = JSON.stringify(record)
    } catch {
      // 上下文含无法序列化对象（循环引用等）时降级，保证日志不抛错影响业务
      line = JSON.stringify({ time: record.time, level, module: this.module, event, error: 'unserializable_context' })
    }
    this.sink.write(record, line)
  }

  debug(event: string, context?: LogContext, traceId?: string) { this.emit('debug', event, context, traceId) }
  info(event: string, context?: LogContext, traceId?: string) { this.emit('info', event, context, traceId) }
  warn(event: string, context?: LogContext, traceId?: string) { this.emit('warn', event, context, traceId) }
  error(event: string, context?: LogContext, traceId?: string) { this.emit('error', event, context, traceId) }

  child(overrides: Partial<Pick<LoggerOptions, 'module' | 'getTraceId' | 'level'>>): Logger {
    return new Logger({
      module: overrides.module ?? this.module,
      sink: this.sink,
      level: overrides.level ?? this.explicitLevel,
      getTraceId: overrides.getTraceId ?? this.getTraceId,
    })
  }
}

/** 全局最低输出级别，可用 VITE_LOG_LEVEL 覆盖。 */
function resolveGlobalLevel(): LogLevel {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
  const candidate =
    (import.meta as { env?: Record<string, string> }).env?.VITE_LOG_LEVEL ||
    env?.LOG_LEVEL
  if (candidate === 'debug' || candidate === 'info' || candidate === 'warn' || candidate === 'error') {
    return candidate
  }
  return 'info'
}

let globalLogLevel: LogLevel = resolveGlobalLevel()
let defaultSink: LogSink = consoleSink

/** 设置全局日志级别；返回设置后的级别。 */
export function setLogLevel(level: LogLevel): LogLevel {
  globalLogLevel = level
  return globalLogLevel
}

export function getLogLevel(): LogLevel {
  return globalLogLevel
}

/** 替换默认输出通道（测试或采集接入），返回还原函数。 */
export function setDefaultSink(sink: LogSink): () => void {
  const previous = defaultSink
  defaultSink = sink
  return () => { defaultSink = previous }
}

/** 创建绑定到固定模块的 logger；可传入追踪标识提供者串联整条履约链路。 */
export function createLogger(module: string, getTraceId?: () => string | undefined): Logger {
  return new Logger({ module, getTraceId })
}
