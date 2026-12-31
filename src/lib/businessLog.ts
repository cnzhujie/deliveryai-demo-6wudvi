/**
 * 关键业务流程的结构化日志埋点。
 *
 * 集中定义模块名与事件名，避免散落在组件中的魔法字符串，便于运行监控按事件聚合。
 * 命名：业务操作以 `*.submitted`/`*.succeeded` 区分意图与结果，被业务规则拒绝走 warn。
 */
import { createLogger } from '@/lib/logger'
import { getTraceId } from '@/lib/trace'

/** 一次业务操作的结果级埋点上下文，仅记录排查所需的非敏感字段。 */
export interface OrderLogContext {
  table?: string | null
  itemCount?: number
  quantity?: number
  totalAmount?: number
  productId?: string
  stage?: string
  serviceType?: string
  waitingCount?: number
  view?: string
  reason?: string
}

export const orderLogger = createLogger('order', getTraceId)
export const routingLogger = createLogger('routing', getTraceId)
export const systemLogger = createLogger('system', getTraceId)
export const paymentLogger = createLogger('payment', getTraceId)
