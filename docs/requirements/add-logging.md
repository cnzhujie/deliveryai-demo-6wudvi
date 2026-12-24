# Review Summary

- 本次需求: 在沸点火锅点单演示应用中增加运行日志，把点单关键操作、呼叫与服务处理、程序错误输出到浏览器开发者工具，便于排查问题；页面外观与操作方式保持不变。
- 需求类型: metrics（诊断日志 / 可观测性）
- 变更面: Functional Requirements、Metrics、NFR / DFX、Traceability; 不涉及: UX Design、API Design、Backend/Data; 待确认: 无
- 变更面判断依据: 需求（原始诉求「增加日志」+ 2026-12-24 交互卡片 4 项确认）；仓库 `cnzhujie/deliveryai-demo-6wudvi`（`src/state/orderReducer.ts` 的 13 个 action、`src/App.tsx` 的单一 dispatch 入口、`src/main.tsx` 无错误边界、`package.json` 无日志依赖、`server/` 仅健康检查）。
- 差异判断: 产品形态 / 站点 / 环境 / 版本差异: 不涉及；依据: 单一 SPA 站点、单一浅色主题、无灰度与环境配置，`AGENTS.md` 明确「不引入后端 API 调用，所有数据为前端内存态」。
- 本次变更关键信息:
  - 新增三类日志记录：点单关键操作、呼叫与服务处理、程序错误。
  - 重要范围决策: 仅输出到浏览器开发者工具；刷新后不保留；不新增页面可见内容与中英文文案；不改动 `server/`。
  - 重要风险或待确认点: 程序错误的捕获范围、日志内容的固定语言与级别划分为 Spec 阶段决策，需评审确认（见 Review 重点）。
- Review 重点:
  - scope: 确认「演示控制台操作、桌台绑定、页面切换」不记录符合预期。
  - REQs: REQ-003 程序错误的覆盖范围；REQ-004 日志内容固定为中文、不随界面语言切换。
  - metrics: 日志字段是否足以定位「用户做了什么、系统当时是什么状态」。

## Scope Note

- Implemented sections: Review Summary、Scope Note、Context、Goals and Non-Goals、Functional Requirements、Metrics、NFR / DFX、Open Questions、Traceability
- Not involved: UX Design（无页面、文案、交互、视觉变化）、API Design（无对外契约）、Backend/Data（无后端行为、存储、状态流转变更）
- Needs confirmation: 无
- Reason: 需求是纯前端内存态演示应用的诊断日志，已确认仅输出到浏览器开发者工具且不持久化，不触及界面、接口与后端。

# Spec: 点单演示应用运行日志

## 1. Context

- 需求来源: 原始诉求「增加日志」。2026-12-24 经交互卡片确认：用途以排查问题为主；记录点单关键操作、呼叫与服务处理、程序错误；仅在浏览器开发者工具查看；刷新页面后不保留。
- 业务背景: 应用是沸点火锅点单与门店履约的概念演示（`hdl-order-demo`），同时用于体验从需求澄清到发布的完整研发协作流程。全部业务逻辑在浏览器内存中运行，目前没有任何日志，仅在 `server/src/index.ts` 有一行健康检查服务启动输出。
- 用户角色与核心痛点: 开发与测试人员在演示或验收中发现「操作了但结果不对」时，无法回看用户当时做了什么操作、系统处于什么状态，只能重新复现。
- 关联重点特性: 订单状态管理位于 `src/state/orderReducer.ts`，所有操作经 `src/App.tsx` 的单一 dispatch 入口触发；业务 action 共 13 个：`BIND_TABLE`、`SET_VIEW`、`ADD_CART`、`CHANGE_QTY`、`SUBMIT_ORDER`、`SET_STAGE`、`TOGGLE_SOLD_OUT`、`CALL_SERVICE`、`RESPOND_SERVICES`、`REQUEST_CANCEL`、`PAY`、`RESET`、`SET_MESSAGE`。

## 2. Goals and Non-Goals

Goals:

- 发生问题后，可在浏览器开发者工具中按时间顺序回看本次页面打开期间的点单与服务操作记录。
- 页面运行中出现的程序错误有对应的错误记录，便于定位出错环节。
- 增加日志后，页面外观、交互、文案与主流程 `home → welcome → menu → order → checkout` 保持不变，既有 E2E 用例全部通过。

Non-Goals:

- 不在页面内提供日志面板、日志导出或日志查看入口。
- 不把日志保存到浏览器本地或上传到任何服务端；刷新或重新打开页面后日志清空。
- 不记录演示控制台操作（切换售罄、切换履约阶段、重置演示）、桌台绑定、页面切换、语言与老人模式切换。
- 不记录高频输入事件（搜索关键词输入、分类切换、「仅看有货」开关）。
- 不改变程序出错时的页面表现（例如新增友好的错误提示页）。
- 不改动 `server/`。
- 不新增第三方依赖（Spec 阶段决策，沿用本仓库上一个需求「仅看有货」的既有约束）。

## 3. Glossary

| 术语 | 说明 |
|------|------|
| 开发者工具 | 浏览器自带的开发者工具中的 Console 面板，非本应用内的功能 |
| 事件标识 | 每条日志记录中固定不变的英文标识符，用于筛选和检索同类记录 |
| 日志级别 | info（正常业务操作）、warn（操作未生效）、error（程序错误） |

## 4. Functional Requirements

### REQ-001: 点单关键操作日志

- User Story: As a 开发或测试人员, I want 每次点单关键操作都留下记录, so that 出现购物车或订单结果不符合预期时能回看操作过程。
- Priority: P0
- Description: 加入购物车、修改购物车数量（含数量减到 0 被移除）、提交订单、申请取消菜品、支付这五类操作发生时，各输出一条 info 级别记录。记录须包含操作对象与结果，例如菜品名称、规格、点单人、数量变化、桌台号、本次提交的订单条目数、服务类型等与该操作相关的信息。

Acceptance Requirements (EARS):

- REQ-001.1: When 顾客把菜品加入购物车, the system shall 输出一条记录，包含桌台号、菜品名称、规格、点单人，以及操作后的购物车条目总数。
- REQ-001.2: When 顾客修改购物车中某条目的数量, the system shall 输出一条记录，包含菜品名称、数量变化方向，以及该条目是否因此被移除。
- REQ-001.3: When 顾客提交订单, the system shall 输出一条记录，包含桌台号、本次提交的条目数、是否为加单，以及提交后的订单条目总数。
- REQ-001.4: When 顾客对已下单的菜品申请取消, the system shall 输出一条记录，包含桌台号与菜品名称。
- REQ-001.5: When 顾客完成支付, the system shall 输出一条记录，包含桌台号与订单条目总数。
- REQ-001.6: If 顾客执行了点单关键操作但操作未生效（例如购物车为空时提交订单）, then the system shall 输出一条 warn 级别记录并说明未生效原因。

Gherkin:

```gherkin
Scenario: 加入购物车后可回看操作记录
  Given 顾客已绑定桌台并进入点餐页
  When 顾客把一份「肥牛」加入购物车
  Then 开发者工具中新增一条点单关键操作记录，包含桌台号、「肥牛」和操作后的购物车条目总数
  And 页面表现与增加日志前一致
```

### REQ-002: 呼叫与服务处理日志

- User Story: As a 门店或测试人员, I want 呼叫与服务处理操作留下记录, so that 服务请求状态不符合预期时能定位是哪一步出了问题。
- Priority: P0
- Description: 顾客发起服务呼叫（如呼叫服务员、催菜、加水）时输出一条 info 级别记录；门店在演示控制台执行「处理完成」时输出一条 info 级别记录。记录「处理完成」操作本身，不记录控制台的其他操作。

Acceptance Requirements (EARS):

- REQ-002.1: When 顾客发起一次服务呼叫, the system shall 输出一条记录，包含桌台号与服务类型。
- REQ-002.2: When 门店执行服务处理完成, the system shall 输出一条记录，包含桌台号与本次被处理的等待中服务数量。
- REQ-002.3: If 执行服务处理完成时没有等待中的服务, then the system shall 输出一条 warn 级别记录并说明未生效原因。

### REQ-003: 程序错误日志

- User Story: As a 开发人员, I want 页面运行中出现的程序错误有错误记录, so that 能定位到出错的环节和原因。
- Priority: P0
- Description: 页面运行期间未被业务代码处理的错误，均输出一条 error 级别记录，包含错误信息与出错位置。记录错误不改变出错时原有的页面表现。

Acceptance Requirements (EARS):

- REQ-003.1: When 页面渲染过程中发生未处理异常, the system shall 输出一条 error 级别记录，包含错误信息与出错位置。
- REQ-003.2: When 页面发生未处理的异步错误, the system shall 输出一条 error 级别记录，包含错误信息与出错位置。
- REQ-003.3: If 记录程序错误的过程本身发生异常, then the system shall 不影响原有错误的抛出与页面原有表现。

### REQ-004: 统一日志记录格式

- User Story: As a 开发或测试人员, I want 所有日志记录格式一致, so that 能按时间顺序阅读并快速找到同类记录。
- Priority: P1
- Description: 每条记录包含时间、日志级别、事件标识、说明文字和与操作相关的上下文信息。事件标识在同类记录间保持不变，便于筛选。

Acceptance Requirements (EARS):

- REQ-004.1: The system shall 为每条日志记录提供时间、日志级别、事件标识、说明文字和上下文信息。
- REQ-004.2: The system shall 为同一类操作使用相同的事件标识，不同操作使用不同的事件标识。
- REQ-004.3: The system shall 按操作发生的先后顺序输出记录。

### REQ-005: 仅在开发者工具输出，页面无可见变化

- User Story: As a 顾客, I want 增加日志后页面与之前完全一样, so that 点单过程不受打扰。
- Priority: P0
- Description: 日志只出现在浏览器开发者工具中，页面上不新增任何可见内容、入口或文案。

Acceptance Requirements (EARS):

- REQ-005.1: The system shall 不在页面上新增或改变任何可见内容、交互、文案与布局。
- REQ-005.2: The system shall 不新增需要中英文同步维护的界面文案。

### REQ-006: 日志不持久化

- User Story: As a 需求负责人, I want 日志只在当前页面打开期间有效, so that 不在顾客浏览器中留下额外数据。
- Priority: P1
- Description: 日志仅存在于当前页面打开期间的内存中，刷新或重新打开页面后清空。

Acceptance Requirements (EARS):

- REQ-006.1: The system shall 不把日志写入浏览器本地存储或地址参数。
- REQ-006.2: The system shall 不把日志发送到任何服务端。
- REQ-006.3: When 页面刷新或重新打开, then the system shall 不保留之前的日志记录。

### REQ-007: 范围外操作不记录

- User Story: As a 开发或测试人员, I want 日志只包含约定的三类内容, so that 不被无关记录干扰。
- Priority: P1
- Description: 演示控制台操作、桌台绑定、页面切换、语言与老人模式切换、搜索与筛选、订单履约阶段提示消息均不产生日志记录。

Acceptance Requirements (EARS):

- REQ-007.1: When 顾客或门店执行演示控制台操作、桌台绑定、页面切换、语言切换、老人模式切换、搜索或筛选, the system shall 不输出日志记录。
- REQ-007.2: The system shall 不因界面刷新、重渲染或提示消息变化而重复输出同一条操作记录。

### REQ-008: 日志不影响业务操作

- User Story: As a 顾客, I want 记录日志的过程不干扰点单, so that 我的操作结果与增加日志前一致。
- Priority: P0
- Description: 日志是旁路能力，记录失败不得改变业务操作的结果。

Acceptance Requirements (EARS):

- REQ-008.1: If 记录日志时发生异常, then the system shall 保证对应业务操作仍按原有逻辑执行。
- REQ-008.2: The system shall 保证增加日志后，购物车、订单、结账、服务呼叫的结果与增加日志前一致。

```gherkin
Scenario Outline: 日志不改变业务结果
  When 顾客执行 <操作>
  Then 开发者工具中新增一条对应的日志记录
  And 页面上的业务结果与增加日志前一致

  Examples:
    | 操作           |
    | 加入购物车      |
    | 修改购物车数量  |
    | 提交订单        |
    | 申请取消菜品    |
    | 支付            |
    | 发起服务呼叫    |
    | 服务处理完成    |
```

## UX Design

本需求不涉及前端 UX 变更。

## API Design

本需求不涉及对外 API、SDK、Webhook、CLI 或客户集成契约变更。

## Backend/Data

本需求不涉及后端行为、数据结构、存储、权限、状态流转或迁移变更。

## Metrics

本需求不涉及埋点、Dashboard 或指标口径。诊断日志的记录约定如下：

| 事件标识 | 级别 | 触发点 | 关键上下文 | 关联 REQ |
|----------|------|--------|------------|----------|
| 购物车新增 | info | 菜品加入购物车 | 桌台号、菜品名称、规格、点单人、操作后购物车条目总数 | REQ-001 |
| 购物车数量变更 | info / warn | 修改数量 | 菜品名称、数量变化方向、条目是否被移除 | REQ-001 |
| 订单提交 | info / warn | 提交订单 | 桌台号、本次提交条目数、是否加单、操作后订单条目总数、未生效原因 | REQ-001 |
| 取消申请 | info | 申请取消菜品 | 桌台号、菜品名称 | REQ-001 |
| 支付完成 | info | 支付 | 桌台号、订单条目总数 | REQ-001 |
| 服务呼叫 | info | 顾客发起服务呼叫 | 桌台号、服务类型 | REQ-002 |
| 服务处理完成 | info / warn | 门店执行处理完成 | 桌台号、本次处理数量、未生效原因 | REQ-002 |
| 程序错误 | error | 未处理的同步或异步异常 | 错误信息、出错位置 | REQ-003 |

计数规则: 一次操作对应一条记录；操作未生效时同样记录一条，级别为 warn。

## NFR / DFX

| 类别 | 要求 | 验收方法 |
|------|------|----------|
| 性能 | 记录日志不得让点单操作出现可感知的卡顿；不因界面刷新或重渲染产生记录 | E2E：执行点单主流程并断言控制台无重复记录 |
| 安全性与合规 | 日志只包含演示应用的内存态数据（桌台号、示例点餐人、菜品、数量），不包含支付凭据；不写入本地存储、不上传 | 代码评审 + E2E：操作后本地存储与网络请求无新增 |
| 发布与回滚 | 纯前端变更，无数据、配置或缓存迁移；回滚本次提交即可恢复 | 发布后执行 `npm run lint`、`npm run build`、`npx playwright test` |

## Open Questions

| ID | 问题 | 影响 | 建议负责人 |
|---|---|---|---|
| OQ-001 | 日志的说明文字固定为中文、不随界面语言切换（Spec 阶段决策），是否符合预期 | 英文界面下排查时的阅读体验 | PM / RD |
| OQ-002 | 「程序错误」是否需要覆盖资源加载失败（图片加载失败），当前仅覆盖未处理的同步与异步异常 | REQ-003 的覆盖范围 | PM / RD |

## Traceability

| REQ ID | Metrics | NFR | QA focus |
|---|---|---|---|
| REQ-001 | 购物车新增 / 数量变更 / 订单提交 / 取消申请 / 支付完成 | 性能 | 五类操作各输出一条且上下文字段完整；空购物车提交输出 warn |
| REQ-002 | 服务呼叫 / 服务处理完成 | 性能 | 两类操作各输出一条；无等待服务时输出 warn |
| REQ-003 | 程序错误 | 发布与回滚 | 渲染异常与异步异常均输出 error，页面表现不变 |
| REQ-004 | 全部 | — | 记录字段齐全，同类操作事件标识一致 |
| REQ-005 | — | 安全性与合规 | 页面无新增可见元素与界面文案 |
| REQ-006 | — | 安全性与合规 | 本地存储、地址参数、网络请求无日志痕迹；刷新后记录清空 |
| REQ-007 | — | 性能 | 范围外操作与重渲染不产生记录 |
| REQ-008 | — | 性能 | 日志异常时业务结果不变；既有 E2E 全部通过 |
