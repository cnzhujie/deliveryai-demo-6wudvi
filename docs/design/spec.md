---
spec_id: add-logging
title: 点单演示应用运行日志技术设计
status: ready
template_id: tech-design
schema_version: 1
linked_spec: docs/requirements/add-logging.md
baseline_design: none
depends_on_designs: []
supersedes_designs: []
created_at: 2026-12-24
updated_at: 2026-12-24
---

# Design: 点单演示应用运行日志

> 上游产物：`artifacts/需求澄清/PRD 文档/PRD文档.md`（manifest v3，节点「需求澄清」）；仓库内同步副本为 `docs/requirements/add-logging.md`（commit `5cdb994`）。
> 当前 Repo 职责边界：`cnzhujie/deliveryai-demo-6wudvi` 的纯前端诊断日志（浏览器 Console）与 Playwright E2E；不涉及后端、数据库、埋点上报、部署配置或跨仓库契约。本设计逐条对齐 PRD REQ-001~REQ-008，未扩大需求范围。
> 上一需求「仅看有货」的技术设计已归档至 `docs/design/add-logging-archive/spec.menu-in-stock-filter.md`，本文件为当前需求的技术设计。

---

# 1. 方案概述

新增三个零依赖的前端模块：

1. `src/lib/logger.ts`：诊断日志门面，统一记录格式（时间、级别、事件标识、说明、上下文），底层按级别映射到 `console.info/warn/error`，所有调用 `try/catch` 包裹保证日志旁路化（REQ-008）。
2. `src/lib/actionLog.ts`：纯函数 `emitActionLog(action, prev, next)`，按 action 类型与前后状态派生事件级别、标识与上下文字段，App 与单元测试共用。
3. `src/lib/errorLog.ts`：在应用入口注册 `window error`（渲染期同步异常，含位置信息）与 `unhandledrejection`（未处理的异步错误）监听，转成 `logger.error('app_error', …)`，只记录、不阻止默认行为（REQ-003）。

业务操作日志在 `src/App.tsx` 已有的单一 `dispatch` 入口之上包一层 `loggedDispatch`，采用「前置快照 + 同步 dispatch + 后置比对」派生日志：dispatch 前保存 `stateRef` 快照，dispatch 后在 `useEffect` 中拿到 next state，针对 7 个在范围内的 action 比较前后状态决定 info/warn 及上下文字段。这样每个 action 只产生一条记录、与渲染次数无关（REQ-007.2），且不改动纯函数 `orderReducer` 的任何现有行为（REQ-008.2）。`BIND_TABLE/SET_VIEW/SET_STAGE/TOGGLE_SOLD_OUT/RESET/SET_MESSAGE` 6 个 action 不记录。

日志说明文字固定中文、硬编码在 logger 调用点（不进 i18n 资源、不随界面语言切换，REQ-005.2，回应 PRD OQ-001）；事件标识使用固定英文 snake_case 便于 Console 过滤。错误捕获范围为未处理的同步异常与 Promise rejection，不覆盖图片等资源加载失败（回应 PRD OQ-002，本期不做）。

## 1.1 影响范围

| 模块 / 层 | 文件或目录 | 改动说明 | 关联需求 |
|-----------|------------|----------|----------|
| 接口 | 无 | 无接口变更，应用保持纯前端内存态 | REQ-006 |
| 服务逻辑 | `src/App.tsx` | 新增 `stateRef`、`pendingLogRef`、`loggedDispatch` 与日志 effect；全部交互回调改走 `loggedDispatch` | REQ-001、REQ-002、REQ-007 |
| 新增模块 | `src/lib/logger.ts`（新增） | 日志门面：级别、格式、错误吞没 | REQ-004、REQ-008 |
| 新增模块 | `src/lib/actionLog.ts`（新增） | 7 类 action 的日志派生纯函数 | REQ-001、REQ-002 |
| 新增模块 | `src/lib/errorLog.ts`（新增） | 全局错误监听注册/注销 | REQ-003 |
| 入口 | `src/main.tsx` | 渲染前调用 `installGlobalErrorLogger()` | REQ-003 |
| 数据模型 | 无 | 不扩展 `AppState` / `AppAction`，不改 `orderReducer` | REQ-008 |
| 存储 / 数据库 | 无 | 不写 localStorage/sessionStorage、不加 URL 参数、不发网络请求 | REQ-006 |
| 外部依赖 | 无 | 不新增 npm 依赖 | Non-Goal |
| i18n | 无 | 日志固定中文硬编码，不新增 i18n 键，无需 zh/en 同步 | REQ-004、REQ-005 |
| 测试 | `e2e/run-logging.spec.ts`（新增）、`tests/unit/action-log.test.ts`（新增） | Console 输出契约与错误监听契约 | REQ-001~REQ-008 |
| 设计文档 | `docs/design/spec.md`、`docs/design/task.md` | 本技术设计与任务拆分 | 全部 |

## 1.2 关键决策

- **日志落点选在 App 单一 dispatch 入口，而非 reducer 内部**：reducer 是纯函数，在其中调用 console 会引入副作用并污染潜在的单测；且 reducer 拿不到「操作是否为用户本次触发」之外的上下文。`App.tsx` 已是全部交互的唯一 dispatch 出口（含 `useViewRoute` 的导航 dispatch），包一层即可完整覆盖，改动集中。
- **info/warn 由前置业务计数判定，而非调用点预判**：如空购物车提交、无等待服务时点「处理完成」，均以 prev 侧业务计数（`prev.cart.length === 0`、prev 等待中服务数为 0）作为 warn 唯一口径，避免日志与业务结果不一致，且不依赖 reducer 是否返回同一引用（当前 `RESPOND_SERVICES` 即便无等待也返回新数组，引用比对会误判，详见 §2.3 注记）。
- **用 `useEffect` 后置记录，而非在包装函数里记录**：React 18 `useReducer` 的 dispatch 不返回 next state；在事件处理函数中读 `state` 会拿到闭包旧值且 StrictMode 下双调用风险高。改为 `pendingLogRef` 暂存 `{ action, prev }`，在每次渲染后的 effect 中读取最新 state 并记录、清空；React 18 批处理保证同一次点击的单次 dispatch 对应一次 effect 处理，一次操作一条记录。
- **全局错误用 `window.addEventListener('error'/'unhandledrejection')`，不引入 ErrorBoundary**：REQ-003.1 要求渲染异常也要输出 error 且「不改变出错时页面表现」。ErrorBoundary 会改变渲染结果（必须提供 fallback UI，否则重新抛出仍是白屏但需额外组件）；`window error` 事件对渲染期抛出的同步异常同样会触发（React 18 生产环境向 window 重新抛出，开发环境也会上报 error 事件），且天然不改页面表现。不新增 React 组件，符合最小改动。
- **错误监听在 `main.tsx` 渲染前安装**：覆盖挂载期与初次渲染异常；`installGlobalErrorLogger()` 返回 `uninstall()` 便于单测清理，生产路径不卸载。
- **底层用原生 `console.*`，不引第三方库**：PRD Non-Goal 明确不新增依赖；浏览器 Console 天然满足「开发者工具查看、刷新即失、不外发、不持久化」。
- **日志不进 i18n、固定中文**：PRD OQ-001 的 Spec 决策。实现上不调用 `t()`，避免英文界面下日志随语言切换，也不产生需要 zh/en 同步维护的界面文案。
- **`CALL_SERVICE` 上下文中的服务类型用 action 入参翻译值**：reducer 存储的 `services[].type` 已是 `i18next.t` 后的当前语言名称（既有行为）。日志固定中文的诉求是说明文字与事件标识；服务类型取 reducer 产出的 next state 值（与页面「呼叫记录」展示一致），不额外维护映射。为降低英文界面噪音，事件标识（英文）+ 结构化字段足以排查；该取舍在 §7 风险中登记。
- **事件标识英文 snake_case 常量集中定义**：`logger.ts` 导出 `LogEvent` 联合类型与事件常量，E2E 与单测按标识断言，避免中文字符串散落。

---

# 2. 实现设计

## 2.1 文件清单

| 文件路径 | 新增/修改 | 职责 |
|----------|-----------|------|
| `src/lib/logger.ts` | 新增 | `LogLevel`、`LogEvent`、`logInfo/logWarn/logError` 与内部 `writeLog`；统一格式与异常吞没 |
| `src/lib/actionLog.ts` | 新增 | 纯函数 `emitActionLog(action, prev, next)`：7 类 action 的级别/事件/上下文派生，无 React/DOM 依赖，App 与单测共用 |
| `src/lib/errorLog.ts` | 新增 | `installGlobalErrorLogger()`：注册/注销 `error`、`unhandledrejection` |
| `src/main.tsx` | 修改 | `createRoot(...).render` 之前调用 `installGlobalErrorLogger()` |
| `src/App.tsx` | 修改 | `loggedDispatch` 包装、状态快照与日志 effect；调用 `actionLog.ts` 的 `emitActionLog` |
| `e2e/run-logging.spec.ts` | 新增 | REQ-001~REQ-008 的 Console 契约验收 |
| `tests/unit/action-log.test.ts` | 新增 | 表驱动覆盖 `emitActionLog` 全部事件与 warn 分支；logger 格式/级别映射/自身异常吞没 |
| `docs/design/spec.md` | 修改 | 本技术设计 |
| `docs/design/task.md` | 修改 | 下游开发任务拆分 |

不改动：`server/`、`src/state/orderReducer.ts`、`src/types.ts`、`src/i18n.ts`、各 `*View`/面板组件的 JSX 与 props、`package.json`、lockfile、构建配置。

> 错误监听唯一安装点：只在 `src/main.tsx` 渲染前安装一次，`App.tsx` 不重复注册（§1.2 最后一条与 2.5 以此为准）。

## 2.2 数据模型（日志记录结构）

不新增任何业务数据结构；日志记录是传给 console 的瞬时参数，不入库不入状态。

每条日志以两个参数输出到 Console：

1. 第一个参数为固定前缀字符串：`` `[${time}] [${level.toUpperCase()}] [${event}] ${message}` ``
   - `time`：`new Date().toLocaleTimeString('zh-CN', { hour12: false })`，例 `14:03:22`。
   - `level`：`info | warn | error`。
   - `event`：英文 snake_case 事件标识（见 §2.3 与 §2.3.1）。
   - `message`：固定中文说明文字。
2. 第二个参数为上下文对象（普通 object，可被 Console 展开）；无上下文时省略第二参数。

上下文对象只含 PRD 列出的字段，字段名使用中文 key（演示仓库内全部为内存假数据，排查者为中文使用者），值全部为既有 state 中的字符串/数字/布尔：

| 事件 | 上下文字段 |
|------|------------|
| `cart_item_added` | `桌台号`、`菜品名称`、`规格`、`点单人`、`购物车条目总数` |
| `cart_quantity_changed` | `菜品名称`、`数量变化`（`+1`/`-1`）、`是否移除条目`、`购物车条目总数` |
| `order_submitted` | `桌台号`、`本次提交条目数`、`是否加单`、`订单条目总数` |
| `order_submit_ignored`（warn） | `桌台号`、`原因`（`购物车为空，提交未生效`） |
| `cancel_requested` | `桌台号`、`菜品名称` |
| `payment_completed` | `桌台号`、`订单条目总数` |
| `service_called` | `桌台号`、`服务类型` |
| `services_responded` | `桌台号`、`本次处理数量` |
| `services_respond_ignored`（warn） | `桌台号`、`原因`（`没有等待中的服务，处理未生效`） |
| `app_error`（error） | `错误信息`、`出错位置`（见 2.5） |

计数口径（与 PRD Metrics 表一致）：

- 「购物车条目总数」= `state.cart.length`（条目数，非菜品份数）。
- 「本次提交条目数」= 提交前 `prev.cart.length`。
- 「订单条目总数」= 提交后 `next.orderItems.length`。
- 「本次处理数量」= 提交前等待中数量 `prev.services.filter(s => s.status === 'waiting').length`。

## 2.3 核心流程：loggedDispatch 与比对规则

`App.tsx` 内新增（示意，非最终代码）：

```ts
const stateRef = useRef(state)
useEffect(() => { stateRef.current = state }, [state])
const pendingLogRef = useRef<{ action: AppAction; prev: AppState } | null>(null)

const loggedDispatch = useCallback((action: AppAction) => {
  if (!LOGGED_ACTIONS.has(action.type)) { dispatch(action); return }
  pendingLogRef.current = { action, prev: stateRef.current }
  dispatch(action)
}, [])

useEffect(() => {
  const pending = pendingLogRef.current
  if (!pending) return
  pendingLogRef.current = null
  emitActionLog(pending.action, pending.prev, state) // src/lib/actionLog.ts 纯函数；异常由 logger 门面吞掉
}, [state])
```

- `LOGGED_ACTIONS = new Set(['ADD_CART','CHANGE_QTY','SUBMIT_ORDER','REQUEST_CANCEL','PAY','CALL_SERVICE','RESPOND_SERVICES'])`。
- `App.tsx` 中现有 13 处 `dispatch(...)` 调用点全部替换为 `loggedDispatch(...)`（含 `submitOrder`、`useViewRoute` 的 `navigate` 回调、`onReset` 等）；范围外 action 在包装函数内直接透传，不产生记录。
- `emitActionLog` 位于独立纯模块 `src/lib/actionLog.ts`（App 与单测共用，不依赖 React/DOM/i18n 运行时），签名 `(action: AppAction, prev: AppState, next: AppState) => void`，按下表派生：

| action | 生效判定 | level/event | 上下文来源 |
|--------|----------|-------------|------------|
| `ADD_CART` | 始终生效 | info / `cart_item_added` | action.item + `next.cart.length` + `next.table` |
| `CHANGE_QTY` | 始终生效（减到 0 为生效的移除） | info / `cart_quantity_changed` | prev 中按 uid 找条目得名称与 delta 符号；`removed = !next.cart.some(i => i.uid === action.uid)` |
| `SUBMIT_ORDER` | `prev.cart.length > 0` | 生效：info / `order_submitted`；未生效：warn / `order_submit_ignored` | prev.cart.length、`prev.orderItems.length > 0`、next.orderItems.length |
| `REQUEST_CANCEL` | 始终记录 | info / `cancel_requested` | prev 中按 uid 找条目名称（条目在取消后仍存在，仅置 `cancelState`）；`next.table` |
| `PAY` | 始终记录 | info / `payment_completed` | `next.table`、`next.orderItems.length` |
| `CALL_SERVICE` | 始终记录 | info / `service_called` | `next.table`、`next.services[next.services.length - 1].type` |
| `RESPOND_SERVICES` | prev 等待中数量 > 0 | 生效：info / `services_responded`；未生效：warn / `services_respond_ignored` | prev 等待中数量 |

**注记（重要实现约束）**：warn 判定一律使用 **prev 侧业务计数**，不做 state/切片引用比对。原因：当前 `RESPOND_SERVICES` reducer 无条件 `map` 返回新数组，即使没有等待服务引用也变化，引用比对会把 warn 误判为 info；而 `SUBMIT_ORDER` 空车时虽原样返回同一 state（引用不变），但统一用 `prev.cart.length === 0` 判定可同时覆盖两种 reducer 形态，不依赖其返回引用的实现细节。warn 在正常 UI 路径下不可达（提交按钮仅购物车非空时渲染、处理按钮 `disabled={!waiting}`），属于防御性记录；其验证由 `tests/unit/action-log.test.ts` 表驱动单测承担，E2E 不造 hack 触发（见 §6）。

- StrictMode 双渲染：effect 在挂载阶段可能执行两次，但 `pendingLogRef` 在首次 effect 执行后即清空，第二次 effect 为空直接返回；双挂载不会重放（ref 在同一组件实例内；StrictMode remount 会重建 reducer 初始态但不会重放用户 action）。
- `emitActionLog` 本身不包 try/catch（保持纯函数可测）；其调用的 logger 门面统一吞掉记录过程中的异常，满足 REQ-008.1，App effect 内无需再包一层。

## 2.3.1 `emitActionLog` 事件、中文说明与级别映射

| event | level | 固定中文说明 |
|-------|-------|--------------|
| `cart_item_added` | info | `菜品已加入购物车` |
| `cart_quantity_changed` | info | `购物车菜品数量已变更` |
| `order_submitted` | info | `订单已提交` |
| `order_submit_ignored` | warn | `订单提交未生效`（上下文 `原因=购物车为空，提交未生效`） |
| `cancel_requested` | info | `已提交退菜申请` |
| `payment_completed` | info | `支付已完成` |
| `service_called` | info | `已发起服务呼叫` |
| `services_responded` | info | `等待中的服务已处理完成` |
| `services_respond_ignored` | warn | `服务处理未生效`（上下文 `原因=没有等待中的服务，处理未生效`） |
| `app_error` | error | `页面发生未处理的程序错误` / `页面发生未处理的异步错误` |

## 2.4 状态变化

业务状态机零变化（`orderReducer.ts` 不改一行）。新增的仅是 App 组件内两个 ref：

| 对象 | 字段 | 类型 | 生命周期 |
|------|------|------|----------|
| `stateRef` | `current` | `AppState` | 每次渲染后 effect 同步为最新 state |
| `pendingLogRef` | `current` | `{ action, prev } \| null` | loggedDispatch 写入、日志 effect 读取后清空 |

## 2.5 全局错误监听（errorLog.ts）

```ts
import { logError } from './logger'

export function installGlobalErrorLogger(): () => void {
  const onError = (event: ErrorEvent) => {
    logError('app_error', '页面发生未处理的程序错误', {
      错误信息: event.error instanceof Error ? event.error.message : String(event.message),
      出错位置: `${event.filename || 'unknown'}:${event.lineno ?? 0}:${event.colno ?? 0}`,
    })
  }
  const onRejection = (event: PromiseRejectionEvent) => {
    const reason = event.reason
    logError('app_error', '页面发生未处理的异步错误', {
      错误信息: reason instanceof Error ? reason.message : String(reason),
      出错位置: reason instanceof Error && reason.stack ? String(reason.stack.split('\n')[1] ?? 'unknown') : 'unknown',
    })
  }
  window.addEventListener('error', onError)
  window.addEventListener('unhandledrejection', onRejection)
  return () => {
    window.removeEventListener('error', onError)
    window.removeEventListener('unhandledrejection', onRejection)
  }
}
```

- `main.tsx`：`import { installGlobalErrorLogger } from './lib/errorLog'`，在 `createRoot(...)` 之前调用一次；不保存 uninstall（应用生命周期内常驻）。
- 不调用 `event.preventDefault()`：保持浏览器默认行为（控制台原生红色报错、React 开发覆盖层等）不变，满足 REQ-003.3「不影响原有错误抛出与页面表现」。
- 日志门面自身抛错时被 logger 内部 try/catch 吞掉（如 console 被测试环境替换为抛错 stub），绝不回抛到事件监听。
- 资源加载失败（`<img>`/script load error）本期不处理：资源 error 事件不冒泡 window（需捕获阶段 + target 判定），PRD OQ-002 已列为范围外；`event.error` 为 null 的脚本级 error 仍会走到兜底 `String(event.message)`。

## 2.6 logger.ts 接口契约

```ts
export type LogLevel = 'info' | 'warn' | 'error'
export type LogEvent =
  | 'cart_item_added' | 'cart_quantity_changed'
  | 'order_submitted' | 'order_submit_ignored'
  | 'cancel_requested' | 'payment_completed'
  | 'service_called' | 'services_responded' | 'services_respond_ignored'
  | 'app_error'

export function logInfo(event: LogEvent, message: string, context?: Record<string, string | number | boolean>): void
export function logWarn(event: LogEvent, message: string, context?: Record<string, string | number | boolean>): void
export function logError(event: LogEvent, message: string, context?: Record<string, string | number | boolean>): void
```

实现要点：

- 内部 `writeLog(level, event, message, context)`：`try { console[level](prefix, ...(context === undefined ? [] : [context])) } catch { /* REQ-008.1：日志失败不影响业务 */ }`。
- 时间通过模块内可注入的 `now()` 获取（默认 `() => new Date()`），单测可用稳定时间；不为此引入参数化复杂度，仅导出 `__setClockForTest`（命名显式标注测试用）或直接在单测里 stub `Date`——开发节点二选一，优先不暴露测试 API（单测 stub `console` + 正则断言时间格式即可）。
- 无任何模块级状态数组（不缓存历史 → 刷新即失、无内存增长，REQ-006）。

## 2.7 异步处理

- 业务日志全部跟随 React 渲染后 effect 同步执行，无 Promise、定时器、网络。
- 异步错误仅依赖浏览器原生 `unhandledrejection`，不 polyfill、不劫持 `fetch`/XHR（应用本身无网络请求）。

## 2.8 外部依赖

无新增。仅使用 `console`、`window.addEventListener`、`Date`、`Array` 等浏览器内置能力。

## 2.9 配置

无配置变更：无环境变量、feature flag、localStorage key、URL 参数。

## 2.10 前端专项（i18n / 埋点 / 可访问性）

**i18n**：无新增键。日志说明为固定中文硬编码常量，集中在 `src/lib/actionLog.ts`（事件说明）与 `src/lib/errorLog.ts`（错误说明）；不使用 `useTranslation`/`i18next.t`，英文界面下日志说明仍为中文（PRD OQ-001 决策），事件标识始终英文。

**埋点**：本需求是「诊断日志」而非产品埋点：不上报、不聚合、无 Dashboard。不接入任何埋点 SDK。

**可访问性 / DOM**：零 DOM 变更、零样式变更、零文案变更；不新增任何可见元素、aria 属性或焦点行为（REQ-005.1）。

---

# 3. 兼容性与迁移

| 影响对象 | 兼容策略 | 迁移步骤 |
|----------|----------|----------|
| 现有用户 / 业务行为 | reducer、组件 JSX、样式、路由、localStorage 全部不变；日志纯旁路 | 无需迁移 |
| 既有 E2E（super-spicy / view-routing / menu-in-stock-filter） | 不断言 console（Playwright 默认忽略 console）；默认不监听 `pageerror`，既有用例不受影响 | 无需迁移；全量回归确认 |
| 浏览器兼容 | 仅用 `window.addEventListener('error'/'unhandledrejection')`、ES2020 内建能力；服务类型取 `services[services.length - 1]`，不使用 `Array.prototype.at` | 无需迁移 |
| URL / 存储 / 网络 | 不新增参数、key、请求 | 无需迁移 |
| 英文界面 | 日志说明固定中文，事件标识英文；不改 i18n 资源 | 无需迁移（OQ-001 已决策） |
| `server/` | 不改动 | 无需迁移 |

---

# 4. 上线与回滚

| 步骤 | 动作 | 备注 |
|------|------|------|
| 1 | 合并前端分支，发布静态资源（GitHub Pages 路径沿用 `base './'`） | 无后端发布 |
| 2 | 数据/配置变更 | 无 |
| 3 | 发布后核验：主流程操作后 Console 出现结构化记录；Network/LocalStorage 无新增流量与键 | `npm run lint`、`npm run build`、`npx playwright test` |

**回滚预案**：revert 本次提交即可；无数据、配置、缓存、URL 迁移，无残留存储。

---

# 5. 风险

| 风险 | 影响 | 缓解 |
|------|------|------|
| StrictMode 下 effect 双执行导致重复日志 | 违反 REQ-007.2「一次操作一条」 | ref 首次消费即清空；E2E 断言每条事件标识在一次操作后恰好新增 1 条（用计数数组，不靠 DOM） |
| React 18 开发环境渲染错误的 window error 行为差异 | REQ-003.1 在 dev 下可能重复或信息差异（dev overlay） | 生产构建 React 18 会向 window 重新抛出渲染异常；E2E 在 dev server 下实测 `throw` 类用例（evaluate 抛错与渲染期抛错路径不同：REQ-003.1 渲染异常用例通过临时挂载会抛错的组件不现实，故 E2E 以 `page.evaluate` 同步抛错验证 error 监听契约，渲染期路径在开发节点用一次性手工/脚本验证并记录结论；不新增 ErrorBoundary（那会改变页面表现，违反 REQ-005） |
| `CALL_SERVICE` 服务类型在英文界面为英文 | 与「日志固定中文」表面不一致 | 服务类型值取自 state（与页面展示同源）；说明文字与标识固定；在 E2E 中以中文界面为主路径断言，英文界面不断言该字段值，仅断言事件与桌台号 |
| console 被重写/不可用 | 日志调用抛错波及业务 | logger 内全量 try/catch；单测用抛错 stub 验证业务路径不受影响 |
| 漏替换某处 dispatch | 部分操作无日志 | App.tsx 中 `dispatch(` 标识符在改造后应只出现在 `useReducer` 解构与 loggedDispatch 内部；lint + 代码评审 + E2E 7 类事件全覆盖 |
| 全局 error 监听重复注册（HMR/多入口） | 错误记录重复 | 仅 `main.tsx` 安装一次；install 函数幂等性不额外保证（演示应用单入口）；E2E 刷新页面后重新计数 |
| 日志含用户输入数据 | 合规风险 | 仅记录演示内存数据（示例姓名、菜品名、桌台号、数量），无支付凭据、无自由文本（搜索词明确不记录，REQ-007） |

---

# 6. 测试要点

| 场景 | 方法 | 关联 REQ |
|------|------|----------|
| 加入购物车 | E2E：订阅 console，加一份菜品后断言出现 1 条 `[INFO] [cart_item_added]`，上下文含桌台号 A08、菜品名、规格、点单人、`购物车条目总数=1` | REQ-001.1 |
| 修改数量（加/减/移除） | E2E：+1 后 `-1` 到 0，断言两条 `cart_quantity_changed`，第二条 `是否移除条目=true` | REQ-001.2 |
| 提交订单（首单/加单） | E2E：购物车有货提交，断言 `本次提交条目数`、`是否加单=false`、`订单条目总数`；再加菜提交断言 `是否加单=true` | REQ-001.3 |
| 空购物车提交 | E2E：见下方「warn 触发方式」，断言 `[WARN] [order_submit_ignored]` 与原因文案 | REQ-001.6 |
| 申请取消 | E2E：订单内点「申请取消/退菜」，断言 `cancel_requested` 含桌台号与菜品名 | REQ-001.4 |
| 支付 | E2E：结账页支付，断言 `payment_completed` 含桌台号与订单条目总数 | REQ-001.5 |
| 服务呼叫 | E2E：服务面板点「加汤」，断言 `service_called` 含 A08 与服务类型 | REQ-002.1 |
| 处理完成（生效/无等待） | E2E：有等待时点控制台「处理完成」断言 `services_responded` 与数量；零等待时断言 warn（见下注） | REQ-002.2/2.3 |
| 同步异常 / 异步异常 | E2E：`page.evaluate(() => { throw new Error('boom') })` 与 `page.evaluate(() => Promise.reject(new Error('async-boom')))`，各断言 1 条 `[ERROR] [app_error]`，字段含错误信息与位置，且不调用 `preventDefault`（`pageerror` 事件仍被触发）；页面不因此出现新增可见元素。渲染期异常（REQ-003.1 的 React render throw）与 evaluate 抛错同走 window error 通道，开发节点用脚本注入一次性抛错组件验证并记录，E2E 不持久化测试后门 | REQ-003.1/3.2/3.3 |
| 格式与顺序 | E2E/单测：每条首参匹配 `/^\[\d{2}:\d{2}:\d{2}\] \[(INFO|WARN|ERROR)\] \[[a-z_]+\] /`；按操作顺序排列 | REQ-004 |
| 页面无变化 | E2E：操作前后 `document.body` 可访问性快照/可见文本集合一致（日志前后同页截图或文本断言）；既有 3 个 spec 全量通过 | REQ-005 |
| 不持久化不外发 | E2E：操作后断言 `localStorage` 只有既有两个 key（`i18nextLng`、`elderly-mode`）、无新增 URL 参数、无网络请求（监听 `page.on('request')` 收集，除 dev server/HMR 外无业务请求——dev 下 HMR ws 需过滤，断言无 http 请求到非 dev origin；或 build+preview 下断言零请求） | REQ-006 |
| 范围外不记录 | E2E：绑定桌台、切换视图、切语言、切老人模式、搜索、切分类、仅看有货、控制台阶段/售罄/重置各操作后断言日志数组长度不变（重置后日志「将来不再新增」可通过重置后做一次范围外操作再计数验证；重置本身不记录） | REQ-007.1/7.2 |
| 日志异常不影响业务 | 单测：stub `console.info` 抛错，调用 `logInfo` 不抛；E2E 主流程结果断言（购物车角标、订单条目）与改动前一致 | REQ-008 |
| 静态检查 | `npm run lint`、`npx tsc -b --noEmit`、`npm run build` | 全部 |

**warn 触发方式说明**：正常 UI 中空购物车时购物车弹窗仍可打开、提交按钮未禁用（`CartPanel` 非空态才渲染按钮，弹窗内空态时按钮不存在）。测试通过 `page.evaluate` 直接触达 React dispatch 不可行（无全局暴露）。采用两种可达路径：① `order_submit_ignored`：加菜→提交（购物车清空但停留在 order 视图）→ 切回 menu→ 打开购物车弹窗（空态无按钮）——UI 不可达。因此 E2E 中通过**在 page 内复用 UI 真实操作链无法触发**，改为在单测层直接用纯函数 `emitActionLog` + 构造 prev/next state 验证 warn 分支；`services_respond_ignored` 同理（按钮 `disabled`）。E2E 只覆盖 UI 可达的 info/error 路径与「无日志」断言，warn 文案与级别由 `tests/unit/action-log.test.ts`（对 `emitActionLog` 的表驱动用例）保证。

**E2E 收集方式**：`page.on('console', msg => logs.push({type: msg.type(), text: msg.text()}))`；上下文对象作为第二参数无法经 `msg.text()` 取得——Playwright 的 console 事件只暴露文本与 `args()`（JSHandle）。断言上下文用 `const arg = msg.args()[1]; await arg.evaluate(o => o)` 取出对象字段。错误用例配合 `page.on('pageerror')` 只做「原生错误仍抛出」的旁证，不依赖它判定日志。

**单测运行方式**：沿用 `tests/unit/menu-i18n-keys.test.ts` 已建立的 Node 内置 test runner 模式（无第三方依赖），命令为 `node --experimental-strip-types --test tests/unit/action-log.test.ts tests/unit/menu-i18n-keys.test.ts`（Node ≥22.6，环境为 v22.21；不支持目录参数，需显式列文件）。该命令不解析 `@` 路径别名，因此 `actionLog.ts` 与单测内一律使用相对路径 import；`emitActionLog` 独立成模块（`src/lib/actionLog.ts`）保证可脱离 React/DOM 运行，仅依赖 `logger.ts` 与类型（类型导入编译期擦除）。单测运行前需先 `npm ci`/`npm install`（依赖 i18next 的既有用例同样需要 node_modules）。

**验证通过标准**：`npm run lint` 零警告；`npm run build` 成功；`npx playwright test` 全量 4 个 spec 通过；单测全部通过。PASS/FAIL 以终端 list 输出为准，报告走默认 `playwright-report/`，遵循 `docs/agent-testing.md`（禁止 `playwright install`）。
