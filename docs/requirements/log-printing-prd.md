# Review Summary

- 本次需求: 在点单演示应用的前端流程中，为 6 个关键节点输出「事件名称 + 关键摘要」日志，仅在浏览器开发者工具中查看。
- 需求类型: 前端行为变更（诊断 / 可观测能力），无页面可见变化。
- 变更面: Functional Requirements、NFR / DFX（可观测性、性能、安全、环境差异）、Open Questions; 不涉及: UX Design、API Design、Backend/Data、Metrics、Traceability; 待确认: 无。
- 变更面判断依据: 2026-12-25 交互卡片确认的 4 项澄清结论；需求澄清文档 `docs/requirements/log-printing.md`；仓库代码只读调查（`src/state/orderReducer.ts`、`src/App.tsx`、`src/main.tsx`、`src/types.ts`、`eslint.config.js`、`tests/unit/`、`e2e/`）。
- 差异判断: 产品形态: 不涉及（单一 Web 应用）; 站点差异: 不涉及（本地开发与 GitHub Pages 演示站点行为一致）; 环境差异: 不涉及（所有环境均输出）; 版本差异: 不涉及（无历史日志格式需要兼容）; 依据: 仓库内未发现区分环境的开关或配置，日志为新增能力。
- 本次变更关键信息:
  - 新增绑定餐桌、提交订单、呼叫服务、撤单申请、结账支付、复位 6 个关键节点的日志。
  - 日志只在浏览器开发者工具中输出，页面外观、交互、文案和既有业务行为完全不变。
  - 日志不上报、不保存，不记录点餐人姓名，不输出完整数据快照。
  - 日志输出不得影响主流程；日志自身出错不得中断操作。
- Review 重点:
  - R1 表格中每个节点的摘要字段是否满足排查需要，有无多记或漏记。
  - 未改变状态的操作不输出日志（REQ-005.2）是否符合排查预期。
  - 同一操作只输出一条（REQ-004.3）在开发环境下是否成立。
  - Open Questions 中 OQ-001 需在方案设计节点先确定。

## Scope Note

- Implemented sections: Functional Requirements、NFR / DFX、Open Questions。
- Not involved: UX Design（无页面可见变化）、API Design（无对外接口变更）、Backend/Data（无后端、数据结构或存储变更）、Metrics（诊断日志不是埋点或指标）、Traceability（范围较小，不需要追溯矩阵）。
- Needs confirmation: 无。
- Reason: 需求是在纯前端内存态演示应用中新增仅开发者可见的诊断日志，澄清文档已确认范围与边界，仓库证据显示不涉及页面、接口、后端与数据。

# Spec: 新增日志打印

## 1. Context

- 澄清文档路径: `docs/requirements/log-printing.md`。
- 本次 Spec 相对澄清文档的增量: 将 R1-R9 转写为可测试的需求条目与验收口径；未新增、收窄或修正任何澄清结论。
- 交付上下文: 仓库 `cnzhujie/deliveryai-demo-6wudvi`，远程默认分支 `main`，工作分支 `feat/add-log-printing-tq7e`，起始 commit `d6503c3`。

## 2. Goals and Non-Goals

沿用需求澄清文档的目标与非目标，见 `docs/requirements/log-printing.md` 第 1、2 节。Spec 阶段没有新增或变更。

## 4. Functional Requirements

### REQ-001: 关键节点日志输出

- User Story: As a 研发或测试人员, I want 在点单流程的关键节点看到日志, so that 我能确认关键节点是否发生以及发生时的关键数据。
- Priority: P0
- Description: 绑定餐桌、提交订单、呼叫服务、撤单申请、结账支付、复位 6 个关键节点各输出一条日志，日志输出到浏览器开发者工具的控制台。

Acceptance Requirements (EARS):
- REQ-001.1: When 用户绑定餐桌, the system shall 输出一条绑定餐桌日志。
- REQ-001.2: When 用户提交订单且购物车不为空, the system shall 输出一条提交订单日志。
- REQ-001.3: When 用户呼叫任一服务（加汤 / 加饮料 / 加餐具 / 买单）, the system shall 输出一条呼叫服务日志。
- REQ-001.4: When 用户对某个订单项发起撤单申请, the system shall 输出一条撤单申请日志。
- REQ-001.5: When 用户完成结账支付, the system shall 输出一条结账支付日志。
- REQ-001.6: When 用户执行复位, the system shall 输出一条复位日志。
- REQ-001.7: If 操作不属于上述 6 个关键节点（如加入购物车、修改数量、切换页面、售罄切换、履约阶段推进、服务响应）, then the system shall 不输出日志。

Gherkin:
```gherkin
Scenario: 完整流程按顺序输出 6 条日志
  Given 用户在首页，浏览器开发者工具已打开
  When 用户依次绑定餐桌、提交订单、呼叫加汤、对一项订单申请撤单、结账支付、复位
  Then 开发者工具中按操作顺序出现 6 条日志
  And 日志对应的事件依次为绑定餐桌、提交订单、呼叫服务、撤单申请、结账支付、复位
```

### REQ-002: 日志内容为事件名称加关键摘要

- User Story: As a 研发或测试人员, I want 每条日志带有事件名称和关键摘要, so that 我不展开明细就能判断操作是否正确。
- Priority: P0
- Description: 每条日志由事件名称和关键摘要组成；摘要字段按节点确定，见澄清文档 R1 表格。

Acceptance Requirements (EARS):
- REQ-002.1: The system shall 在绑定餐桌日志中记录桌号。
- REQ-002.2: The system shall 在提交订单日志中记录桌号、菜品种类数、总件数和本次提交金额合计。
- REQ-002.3: The system shall 在呼叫服务日志中记录桌号和服务类型。
- REQ-002.4: The system shall 在撤单申请日志中记录桌号和菜品名称。
- REQ-002.5: The system shall 在结账支付日志中记录桌号和全部订单金额合计。
- REQ-002.6: The system shall 在复位日志中记录复位前的桌号。
- REQ-002.7: The system shall 为每条日志附带时间戳和统一前缀。

Gherkin:
```gherkin
Scenario: 提交订单日志包含关键摘要
  Given 用户已绑定 A08 桌，购物车中有 3 种菜共 5 件，合计 168 元
  When 用户提交订单
  Then 开发者工具中出现一条提交订单日志
  And 日志中包含桌号 A08、菜品种类数 3、总件数 5、金额合计 168
```

### REQ-003: 日志仅在浏览器开发者工具中可见

- User Story: As a 到店顾客, I want 点单页面保持原样, so that 新增日志不影响我使用。
- Priority: P1
- Description: 日志只输出到浏览器开发者工具的控制台，页面不展示日志。

Acceptance Requirements (EARS):
- REQ-003.1: The system shall 不在页面任何位置展示日志，包括「演示控制台」弹窗。
- REQ-003.2: The system shall 保持页面外观、文案、交互和既有业务行为与改动前一致。

Gherkin:
```gherkin
Scenario: 日志不改变页面
  Given 用户已绑定餐桌并进入点餐页
  When 用户执行任意一个关键节点操作
  Then 页面表现与改动前一致
  And 只有在浏览器开发者工具中才能看到新增日志
```

### REQ-004: 日志不影响主流程

- User Story: As a 到店顾客, I want 点单流程不因日志而中断, so that 新增日志不影响我完成点单和结账。
- Priority: P0
- Description: 日志只做记录，不改变业务状态；同一操作只输出一条；日志自身出错不影响操作结果。

Acceptance Requirements (EARS):
- REQ-004.1: The system shall 保证日志输出不改变任何业务状态和操作结果。
- REQ-004.2: If 日志输出过程发生错误, then the system shall 继续完成原操作，不向用户显示错误。
- REQ-004.3: The system shall 保证同一操作只输出一条日志。
- REQ-004.4: When 用户通过深链接或预览模式直接进入流程, the system shall 不输出绑定餐桌日志。

Gherkin:
```gherkin
Scenario: 日志出错不中断操作
  Given 日志输出过程抛出错误
  When 用户提交订单
  Then 订单正常提交，页面进入订单视图
  And 用户看不到任何错误提示
```

### REQ-005: 日志内容边界

- User Story: As a 研发或测试人员, I want 日志只包含排查所需的信息, so that 日志简短且不携带无关数据。
- Priority: P1
- Description: 不记录点餐人姓名，不输出完整数据快照，未改变状态的操作不输出日志，日志文本不随界面语言变化。

Acceptance Requirements (EARS):
- REQ-005.1: The system shall 不在任何日志中记录点餐人姓名。
- REQ-005.2: The system shall 不输出购物车或订单的完整数据快照。
- REQ-005.3: If 操作没有改变任何状态（如购物车为空时提交订单、对不存在的订单项申请撤单）, then the system shall 不输出日志。
- REQ-005.4: The system shall 在中英文界面下输出内容一致的日志。

Gherkin:
```gherkin
Scenario: 空购物车提交不输出日志
  Given 用户已绑定餐桌，购物车为空
  When 用户触发提交订单
  Then 页面不发生变化
  And 开发者工具中不出现提交订单日志
```

## UX Design

本需求不涉及前端 UX 变更。日志只在浏览器开发者工具中可见，页面外观、文案、交互与既有业务行为保持不变。

## Backend/Data

本需求不涉及后端行为、数据结构、存储、权限、状态流转或迁移变更。日志只输出到浏览器开发者工具，不上报、不保存、不写入浏览器本地存储。

## API Design

本需求不涉及对外 API、SDK、Webhook、CLI 或客户集成契约变更。

## Metrics

本需求不涉及新增或变更埋点、Dashboard 或指标口径。新增的是仅供研发与测试在浏览器本地查看的诊断日志。

## NFR / DFX

| 类别 | 要求 | 验收方法 |
|------|------|----------|
| 可观测性 | 6 个关键节点各有一条日志，带时间戳和统一前缀，可按前缀筛选 | 按 REQ-001、REQ-002 的 Gherkin 场景在开发者工具中核对 |
| 性能 | 日志输出不产生可感知卡顿，不阻塞操作 | 手工操作点单流程无卡顿；`npm run build` 成功 |
| 安全性与合规 | 日志不记录点餐人姓名，不含完整数据快照 | 按 REQ-005.1、REQ-005.2 核对日志内容 |
| 环境差异 | 本地开发环境与 GitHub Pages 演示站点均输出日志，行为一致 | 两种环境各执行一次完整流程并核对日志 |
| 兼容性与发布 | 无数据迁移、无配置变更；回滚方式为回滚本次提交 | 既有 `e2e/` 三个用例保持通过 |

日志自身出错时的处理见 REQ-004.2；验证方式为自动化测试或代码评审，见 OQ-003。

## Open Questions

| ID | 问题 | 影响 | 建议负责人 |
|---|---|---|---|
| OQ-001 | 日志输出的代码位置：应用开启了 `React.StrictMode`，在状态计算函数内直接输出会导致开发环境同一操作输出两条，违反 REQ-004.3 | 实现方式、REQ-004.3 能否成立 | RD |
| OQ-002 | 日志前缀、时间戳格式、输出级别，以及日志文本使用中文还是英文 | 日志可读性与 REQ-002.7 的核对方式 | RD |
| OQ-003 | 自动化测试采用单测断言日志输出，还是 E2E 监听浏览器控制台消息；是否需要在 `package.json` 增加单测脚本 | 测试覆盖范围与验收命令 | RD / QA |
| OQ-004 | 摘要字段（金额合计、种类数、总件数）的计算是抽取公共函数还是在输出点现算 | 是否新增工具函数 | RD |

以上问题均不阻塞需求评审。OQ-001 需在方案设计节点先确定。
