---
spec_id: add-logging
title: 点单演示应用运行日志任务清单
status: ready
template_id: task-breakdown
schema_version: 1
created_at: 2026-12-24
updated_at: 2026-12-24
---

# 任务清单: 点单演示应用运行日志

> 全部任务来源于 `docs/design/spec.md`（add-logging）与 `docs/requirements/add-logging.md`（PRD REQ-001~REQ-008）；只覆盖本需求直接涉及的文件，不做无关重构。改动过程中不得修改 `server/`、`src/state/orderReducer.ts`、`src/types.ts`、`src/i18n.ts` 与任何组件 JSX/样式。

## 1. 准备与对齐

- [ ] 1.1 阅读 `docs/design/spec.md` 与 `docs/requirements/add-logging.md`，确认 REQ-001~REQ-008、Non-Goals、OQ-001/OQ-002 决策与验证命令。
- [ ] 1.2 确认分支 `feat/add-logging-znez`、工作区无无关变更；缺 `node_modules` 时执行 `npm ci`（或 `npm install`），不新增依赖、不改 lockfile。
- [ ] 1.3 只读复核 `src/App.tsx` 的全部 13 处 dispatch 调用点、`src/state/orderReducer.ts` 各 action 的返回形态（重点：`SUBMIT_ORDER` 空车原样返回、`RESPOND_SERVICES` 无条件返回新数组）、`src/main.tsx` 挂载顺序。

## 2. 核心实现

- [ ] 2.1 新增 `src/lib/logger.ts`：
  - 导出 `LogLevel`、`LogEvent`（10 个事件标识，见设计 §2.2/§2.3.1）与 `logInfo/logWarn/logError`；
  - 输出首参格式 `` `[${time}] [${LEVEL}] [${event}] ${message}` ``，时间 `new Date().toLocaleTimeString('zh-CN', { hour12: false })`；有上下文时追加第二参数普通对象；
  - `writeLog` 整体 try/catch，任何异常静默吞掉（REQ-008.1）；
  - 不缓存历史、不触碰 localStorage/network。
- [ ] 2.2 新增 `src/lib/actionLog.ts`：实现纯函数 `emitActionLog(action, prev, next)`，按设计 §2.3 表格与 §2.3.1 文案派生 level/event/message/context；warn 判定一律用 prev 业务计数（`prev.cart.length === 0`、prev 等待中服务数为 0），不依赖引用比对；`CALL_SERVICE` 服务类型取 `next.services[next.services.length - 1].type`（不用 `.at()`）；函数内不做额外 try/catch（由 logger 门面兜底）。
- [ ] 2.3 新增 `src/lib/errorLog.ts`：`installGlobalErrorLogger()` 注册 `error` 与 `unhandledrejection`，按设计 §2.5 映射为 `app_error` error 日志（含 `错误信息`、`出错位置`）；不 `preventDefault`；返回 uninstall 函数。
- [ ] 2.4 修改 `src/main.tsx`：在 `createRoot(...)` 之前调用一次 `installGlobalErrorLogger()`。
- [ ] 2.5 修改 `src/App.tsx`：
  - 新增 `stateRef`（effect 同步最新 state）与 `pendingLogRef`；
  - 新增 `loggedDispatch`：`LOGGED_ACTIONS`（7 个 action）写入 `{ action, prev: stateRef.current }` 后 `dispatch(action)`，其余 action 直接透传；
  - 新增渲染后 effect：消费并清空 `pendingLogRef`，调用 `emitActionLog(action, prev, state)`；
  - 将文件内全部 `dispatch(...)` 调用点替换为 `loggedDispatch(...)`（含 `submitOrder`、`navigate/changeView`、各 onXxx 回调、`onReset`）；替换后文件中裸 `dispatch(` 只能出现在 useReducer 解构与 loggedDispatch 内部；
  - 不改 JSX、props、样式与 i18n。
- [ ] 2.6 自审 StrictMode：确认 ref 首次消费即清空，dev 下一次点击不产生重复记录；确认 reducer 与业务状态零改动。

## 3. 测试

- [ ] 3.1 新增 `tests/unit/action-log.test.ts`（Node 内置 test runner，`import assert from 'node:assert/strict'` + `import test from 'node:test'`，参照 `tests/unit/menu-i18n-keys.test.ts` 风格）：
  - stub `console.info/warn/error` 收集参数，表驱动覆盖 9 个业务事件（含 `order_submit_ignored`、`services_respond_ignored` 两个 warn 分支）的 level、event、中文说明、上下文字段与计数口径；
  - 校验首参正则 `/^\[\d{2}:\d{2}:\d{2}\] \[(INFO|WARN|ERROR)\] \[[a-z_]+\] /`；
  - 校验 CHANGE_QTY 移除（next.cart 无该 uid）时 `是否移除条目=true`、加单（`prev.orderItems.length > 0`）时 `是否加单=true`；
  - logger 自身异常用例：令 console stub 抛错，`logInfo` 不抛；
  - 用例只 import `src/lib/actionLog.ts` 与 `src/lib/logger.ts`（相对路径），不 import 含 `@` 别名或 i18n/react 的模块。
- [ ] 3.2 新增 `e2e/run-logging.spec.ts`，`test.describe('点单演示运行日志 - E2E 验收测试')`，用例按 REQ 编号命名：
  - 辅助：`enterMenu(page)`（参照既有 spec）、`collectLogs(page)` 封装 `page.on('console')`，通过 `msg.args()[1]?.evaluate(o => o)` 取上下文对象；
  - REQ-001：加入购物车（info、字段完整、条目总数）；数量 +1/-1 到 0（两条、第二条 removed）；提交首单（条目数、是否加单=false、订单总数）；再加菜提交（是否加单=true）；申请取消（桌台+菜品名）；支付（桌台+订单总数）；
  - REQ-002：服务呼叫（桌台+服务类型）；有等待时控制台「处理完成」（info、处理数量）；
  - REQ-003：`page.evaluate(() => { throw new Error('boom') })` 与 `page.evaluate(() => Promise.reject(new Error('async-boom')))` 各断言恰好 1 条 `app_error` error（含 `错误信息`、`出错位置`），并用 `page.on('pageerror')` 旁证原生错误仍照常抛出、未被 `preventDefault`；断言页面无新增可见元素；另按设计 §6 对渲染期异常路径做一次性脚本验证并在交付说明记录结论，不保留测试后门；
  - REQ-004：同一操作事件标识一致、记录顺序与操作顺序一致；
  - REQ-005/006：操作前后页面可见文本集合一致；`localStorage` 仅含 `i18nextLng`、`elderly-mode`；无新增 URL 参数；`page.on('request')` 收集并过滤 dev server/HMR 后断言无业务外发请求；
  - REQ-007：绑定桌台、视图切换、语言切换、老人模式、搜索、分类、仅看有货、控制台阶段/售罄/重置均不新增记录；
  - REQ-008：加菜后购物车角标/订单条目等业务结果断言与既有行为一致；
  - warn 两个分支在 UI 不可达（按钮禁用/空态无按钮），由单测覆盖，E2E 不造 hack；
  - 遵循 `docs/agent-testing.md`：`getByRole` 优先、自动等待、不用 `waitForTimeout`、断言业务结果而非内部实现。
- [ ] 3.3 执行 `npm run lint` 与 `npx tsc -b --noEmit`，零告警零错误。
- [ ] 3.4 执行 `npm run build`，确认无新增依赖与 lockfile 变更。
- [ ] 3.5 执行单测：`node --experimental-strip-types --test tests/unit/action-log.test.ts tests/unit/menu-i18n-keys.test.ts`（须先装好 node_modules）。
- [ ] 3.6 执行 `npx playwright test`（禁止 `npx playwright install`；浏览器缺失时按 `docs/agent-testing.md` 指定 `PLAYWRIGHT_CHROMIUM_PATH`），4 个 spec 全量通过；失败一次性收集批量修复，修复后先 `-g` 验证再全量一次，不重复跑。

## 4. 收尾

- [ ] 4.1 `git diff` 自审：仅含 `src/lib/logger.ts`、`src/lib/actionLog.ts`、`src/lib/errorLog.ts`、`src/main.tsx`、`src/App.tsx`、`e2e/run-logging.spec.ts`、`tests/unit/action-log.test.ts`、`docs/design/*`（含旧设计归档目录）；无 `server/`、reducer、types、i18n、样式、lockfile、package.json 改动。
- [ ] 4.2 提交并推送 `feat/add-logging-znez`，确认远程可见。
- [ ] 4.3 在交付说明中记录验证命令与结果、报告路径、未覆盖项（资源加载失败不记录、英文界面服务类型随当前语言、warn 分支仅单测覆盖）与剩余风险，交测试验证节点。
