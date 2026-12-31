/**
 * 履约会话追踪标识管理。
 *
 * traceId 语义：一次到店点单履约链路（绑定桌台 → 浏览/加购 → 下单 → 出餐 → 支付/重置）
 * 共享同一个 traceId，便于把跨模块、跨视图的日志串联排查。
 *
 * 纯前端内存态演示没有请求上下文，这里用模块级单例持有当前会话 traceId；
 * 绑桌（含深链接预置桌台）时开新会话，重置时也开新会话。
 */
import { uid } from '@/lib/utils'

let currentTraceId: string = newSessionTraceId()

function newSessionTraceId(): string {
  // 前缀便于在日志中区分会话标识与业务实体 id
  return `trace-${uid()}`
}

/** 开始一段新的履约会话（绑桌 / 重置），返回新的 traceId。 */
export function beginTrace(): string {
  currentTraceId = newSessionTraceId()
  return currentTraceId
}

/** 获取当前履约会话的 traceId。 */
export function getTraceId(): string {
  return currentTraceId
}
