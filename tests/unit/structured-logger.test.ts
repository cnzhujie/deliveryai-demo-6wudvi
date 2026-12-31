import assert from 'node:assert/strict'
import test from 'node:test'
import { createLogger, redact, setDefaultSink, setLogLevel, type LogRecord } from '../../src/lib/logger.ts'

// 结构化运行日志契约：时间 / 模块 / 级别 / 事件 / 追踪标识 / 上下文，且敏感信息不落日志。
// 使用 Node 内置 test runner，与 tests/unit/menu-i18n-keys.test.ts 保持一致，不引入第三方依赖。

interface Captured { record: LogRecord; line: string }

function capture(): { lines: Captured[]; restore: () => void } {
  const lines: Captured[] = []
  const restore = setDefaultSink({ write: (record, line) => lines.push({ record, line }) })
  return { lines, restore }
}

test('每条日志为单行 JSON，含 time/level/module/event/traceId 与上下文', () => {
  const { lines, restore } = capture()
  setLogLevel('debug')
  try {
    const logger = createLogger('order', () => 'trace-abc')
    logger.info('order_submitted', { table: 'A08', itemCount: 3 })
    assert.equal(lines.length, 1)
    const parsed = JSON.parse(lines[0].line)
    assert.equal(parsed.module, 'order')
    assert.equal(parsed.level, 'info')
    assert.equal(parsed.event, 'order_submitted')
    assert.equal(parsed.traceId, 'trace-abc')
    assert.equal(parsed.context.table, 'A08')
    assert.equal(parsed.context.itemCount, 3)
    // time 必须是合法 ISO8601
    assert.ok(!Number.isNaN(Date.parse(parsed.time)))
    // 单行（无换行），便于日志采集按行切分
    assert.ok(!lines[0].line.includes('\n'))
  } finally {
    restore()
    setLogLevel('info')
  }
})

test('低于阈值级别的日志不输出', () => {
  const { lines, restore } = capture()
  setLogLevel('warn')
  try {
    const logger = createLogger('system')
    logger.debug('d', {})
    logger.info('i', {})
    logger.warn('w', {})
    logger.error('e', {})
    assert.deepEqual(lines.map((l) => l.record.level), ['warn', 'error'])
  } finally {
    restore()
    setLogLevel('info')
  }
})

test('敏感字段与字符串中的手机号/凭证被脱敏', () => {
  const out = redact({
    password: 'p@ssw0rd',
    token: 'abc.def.ghi',
    contact: 'reach me at 13812345678 please',
    nested: { authorization: 'Bearer xyz', note: 'call 13987654321 now' },
    name: '姚乾',
  }) as Record<string, unknown>
  assert.equal(out.password, '[REDACTED]')
  assert.equal(out.token, '[REDACTED]')
  // 字段名不含敏感词，但字符串值里的手机号仍需打码
  assert.match(String(out.contact), /138\*{6}78/)
  const nested = out.nested as Record<string, unknown>
  assert.equal(nested.authorization, '[REDACTED]')
  assert.match(String(nested.note), /139\*{6}21/)
  // 非敏感字段原样保留
  assert.equal(out.name, '姚乾')
})

test('Error 对象提取 name/message 且不泄露栈，循环引用上下文不抛错', () => {
  const { lines, restore } = capture()
  setLogLevel('info')
  try {
    const logger = createLogger('order')
    logger.error('boom', { error: new Error('disk full') })
    const cyclic: Record<string, unknown> = { a: 1 }
    cyclic.self = cyclic
    logger.error('cyclic_context', cyclic)
    const errCtx = JSON.parse(lines[0].line).context.error
    assert.equal(errCtx.name, 'Error')
    assert.equal(errCtx.message, 'disk full')
    assert.ok(!('stack' in errCtx))
    // 第二条为无法序列化时的降级日志，不能抛出影响业务
    assert.equal(JSON.parse(lines[1].line).event, 'cyclic_context')
  } finally {
    restore()
  }
})

test('同一 traceId 可串联同一会话的多条日志', () => {
  const { lines, restore } = capture()
  setLogLevel('info')
  try {
    let trace = 'trace-1'
    const logger = createLogger('order', () => trace)
    logger.info('table_bound', { table: 'A01' })
    logger.info('order_submitted', { itemCount: 2 })
    trace = 'trace-2'
    logger.info('payment_succeeded', {})
    logger.info('session_reset', {}, 'trace-2')
    const tids = lines.map((l) => l.record.traceId)
    assert.deepEqual(tids, ['trace-1', 'trace-1', 'trace-2', 'trace-2'])
  } finally {
    restore()
  }
})
