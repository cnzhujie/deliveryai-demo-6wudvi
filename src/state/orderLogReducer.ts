import type { Reducer } from 'react'
import { orderLogger, paymentLogger, routingLogger, systemLogger } from '@/lib/businessLog'
import { beginTrace, getTraceId } from '@/lib/trace'
import { orderReducer, initialState } from '@/state/orderReducer'
import type { AppAction, AppState, CartItem } from '@/types'

/** 计算购物车/订单金额，仅记录数值用于排查，不记录个人敏感信息。 */
function totalOf(items: Pick<CartItem, 'price' | 'quantity'>[]): number {
  return Number(items.reduce((sum, item) => sum + item.price * item.quantity, 0).toFixed(2))
}

/**
 * 带结构化日志的 reducer 包装：orderReducer 仍为纯函数、唯一状态真源；
 * 这里在状态变更前后对比，记录关键业务操作（info）与异常/被拒路径（warn）。
 *
 * React 18 StrictMode（开发态）会对同一 action 双调用 reducer 以检验纯度，
 * 用 WeakSet 对同一 action 对象去重，确保每条操作只记录一次（生产态只调用一次）。
 */
const seen = new WeakSet<AppAction>()

export const loggingOrderReducer: Reducer<AppState, AppAction> = (state, action) => {
  const next = orderReducer(state, action)
  if (seen.has(action)) return next
  seen.add(action)

  const traceId = getTraceId()
  const ctx = { table: next.table }

  switch (action.type) {
    case 'BIND_TABLE':
      // 绑桌开启一段新的履约会话，后续日志都挂在新 traceId 下
      orderLogger.info('table_bound', { ...ctx, table: action.table, source: 'home' }, beginTrace())
      break

    case 'SET_VIEW':
      if (state.view !== action.view) {
        routingLogger.info('view_changed', { from: state.view, to: action.view, table: next.table })
      }
      break

    case 'ADD_CART':
      orderLogger.info('cart_item_added', {
        ...ctx,
        productId: action.item.productId,
        quantity: action.item.quantity,
        cartItemCount: next.cart.length,
        cartTotal: totalOf(next.cart),
      })
      break

    case 'CHANGE_QTY': {
      const item = state.cart.find((entry) => entry.uid === action.uid)
      if (!item) {
        orderLogger.warn('cart_qty_change_ignored_missing_item', { ...ctx, uid: action.uid, delta: action.delta }, traceId)
      } else {
        const after = next.cart.find((entry) => entry.uid === action.uid)
        if (!after) {
          orderLogger.info('cart_item_removed', { ...ctx, productId: item.productId, cartItemCount: next.cart.length, cartTotal: totalOf(next.cart) }, traceId)
        } else {
          orderLogger.info('cart_item_qty_changed', { ...ctx, productId: item.productId, quantity: after.quantity, cartTotal: totalOf(next.cart) }, traceId)
        }
      }
      break
    }

    case 'SUBMIT_ORDER':
      if (state.cart.length === 0) {
        // 异常路径：购物车为空时下单被业务规则忽略
        orderLogger.warn('order_submit_rejected_empty_cart', { ...ctx, existingOrderCount: state.orderItems.length }, traceId)
      } else {
        orderLogger.info('order_submitted', {
          ...ctx,
          submittedItemCount: state.cart.length,
          submittedQuantity: state.cart.reduce((sum, item) => sum + item.quantity, 0),
          amount: totalOf(state.cart),
          isAdditional: state.orderItems.length > 0,
          orderItemCount: next.orderItems.length,
        }, traceId)
      }
      break

    case 'SET_STAGE':
      orderLogger.info('order_stage_changed', { ...ctx, from: state.orderStage, to: action.stage, itemCount: next.orderItems.length }, traceId)
      break

    case 'TOGGLE_SOLD_OUT':
      orderLogger.info('sold_out_toggled', {
        ...ctx,
        productId: action.productId,
        isSoldOut: next.soldOut.includes(action.productId),
        soldOutCount: next.soldOut.length,
      }, traceId)
      break

    case 'CALL_SERVICE':
      orderLogger.info('service_called', { ...ctx, serviceType: action.service, waitingCount: next.services.filter((s) => s.status === 'waiting').length }, traceId)
      break

    case 'RESPOND_SERVICES': {
      const wasWaiting = state.services.filter((s) => s.status === 'waiting').length
      if (wasWaiting === 0) {
        orderLogger.warn('service_respond_without_waiting', ctx, traceId)
      } else {
        orderLogger.info('services_responded', { ...ctx, respondedCount: wasWaiting }, traceId)
      }
      break
    }

    case 'REQUEST_CANCEL': {
      const item = state.orderItems.find((entry) => entry.uid === action.uid)
      if (!item) {
        orderLogger.warn('order_cancel_request_ignored_missing_item', { ...ctx, uid: action.uid }, traceId)
      } else if (item.cancelState === 'requested') {
        orderLogger.warn('order_cancel_request_duplicated', { ...ctx, productId: item.productId }, traceId)
      } else {
        orderLogger.info('order_cancel_requested', { ...ctx, productId: item.productId, stage: item.stage }, traceId)
      }
      break
    }

    case 'PAY':
      if (state.paid) {
        paymentLogger.warn('payment_duplicated', { ...ctx, orderItemCount: state.orderItems.length, amount: totalOf(state.orderItems) }, traceId)
      } else if (state.orderItems.length === 0) {
        paymentLogger.warn('payment_without_order', ctx, traceId)
      } else {
        paymentLogger.info('payment_succeeded', { ...ctx, orderItemCount: state.orderItems.length, amount: totalOf(state.orderItems) }, traceId)
      }
      break

    case 'RESET':
      systemLogger.info('session_reset', { hadTable: !!state.table, orderItemCount: state.orderItems.length }, traceId)
      beginTrace()
      break

    case 'SET_MESSAGE':
      // 纯提示文案，不属于关键业务操作，不打日志
      break

    default:
      break
  }

  return next
}

export { initialState }
