---
spec_id: menu-in-stock-filter
title: 菜单页「仅看有货」筛选技术设计
status: ready
template_id: tech-design
schema_version: 1
linked_spec: docs/requirements/menu-in-stock-filter.md
baseline_design: none
depends_on_designs: []
supersedes_designs: []
created_at: 2026-12-22
updated_at: 2026-12-22
---

# Design: 菜单页「仅看有货」筛选

> 上游产物：`artifacts/需求澄清/需求澄清/需求澄清`（manifest 入口，节点「需求澄清」）、`artifacts/需求澄清/需求澄清报告/需求澄清报告`；仓库内同步副本为 `docs/requirements/menu-in-stock-filter.md`（commit `d7c0c52`）。
> 当前 Repo 职责边界：`cnzhujie/deliveryai-demo-6wudvi` 的前端菜单展示层、i18n 文案与 Playwright E2E；不涉及后端、数据库、部署配置或跨仓库契约。本设计逐条对齐 R1-R8，未扩大需求范围。

---

# 1. 方案概述

在 `MenuView` 内新增组件级布尔状态 `onlyInStock`（默认 `false`），把「有货」条件并入现有 `visible` 的 `useMemo` 过滤链：分类 ∧ 搜索关键词 ∧（未开启筛选 ∨ 菜品不在 `soldOut` 中）。开关放在现有 sticky 区「分类横向滚动行」的末位，避免改动搜索框布局与 sticky 高度；开启后若当前列表为空，渲染带「查看全部菜品」入口的空态；关闭后完全回到现状。文案在 `src/i18n.ts` 的 zh/en 同步新增，E2E 新增独立 spec 覆盖默认、过滤、分类/搜索叠加、空态、售罄恢复、动态售罄、视图切换重置、老人模式与英文文案。

## 1.1 影响范围

| 模块 / 层 | 文件或目录 | 改动说明 | 关联需求 |
|-----------|------------|----------|----------|
| 接口 | 无 | 无接口变更，应用保持纯前端内存态 | R5 |
| 服务逻辑 | `src/components/MenuView.tsx` | 新增 `onlyInStock` 状态、过滤条件、分类行末位开关、筛选空态 | R1-R8 |
| 数据模型 | `src/components/MenuView.tsx` | 仅新增组件内 `useState<boolean>`，不扩展 `AppState` / `AppAction` | R1、R7 |
| 存储 / 数据库 | 无 | 不新增 localStorage、URL 参数、数据库或迁移 | R7、非目标 |
| 外部依赖 | 无 | 不新增依赖；复用 `lucide-react`、`Button`、Tailwind | 非目标 |
| 配置 | 无 | 无构建、环境变量、灰度开关变更 | 非目标 |
| i18n | `src/i18n.ts` | zh/en 同步新增 4 个 `menu.*` 文案键 | R4、R6 |
| E2E | `e2e/menu-in-stock-filter.spec.ts`（新增） | 覆盖 REQ-001~REQ-008 与 NFR-001/NFR-002 | 成功标准、R1-R8 |
| 设计文档 | `docs/design/spec.md`、`docs/design/task.md` | 本技术设计与任务拆分 | 全部 |

## 1.2 关键决策

- 筛选状态归属：选择 **`MenuView` 组件内 `useState`**，原因是 R7 明确要求离开点餐页再进入恢复默认关闭，且现有 `category`、`search` 等交互状态均为组件内状态；提升到 `AppState` 会额外修改 `types.ts` / `orderReducer.ts`，超出最小改动。
- 开关位置：选择 **分类横向滚动行末位 pill 式开关**，原因是该行已承载筛选语义、可横向滚动，不改变搜索框宽度和 sticky 区高度；对比「搜索框右侧内联」在 320px 与老人模式下会明显压缩搜索输入。
- 开关实现：选择 **原生 `<button role="switch" aria-checked>` 复用 `Button` 组件**，原因是保留键盘 Enter/Space、焦点环、禁用态与 `.elderly button { min-height: 2.2rem }` 约定，避免自造 div 开关。
- 过滤实现：选择 **直接在现有 `visible` 的 `useMemo` 中追加 `matchStock`**，不缓存筛选结果；依赖项加入 `onlyInStock`、`soldOut`，确保演示控制台切换售罄后即时重算。
- 空态触发：选择 **仅 `onlyInStock && visible.length === 0` 时渲染空态**，原因是 R1 要求关闭开关时行为与现状完全一致（现状搜索无结果时为空白网格），不顺手改造既有空态语义。
- E2E 定位策略：选择 **`getByRole` 优先 + `article` 语义兜底**，遵循 `docs/agent-testing.md` 第 5 节；售罄加号无独立可访问名，使用 `article` 内最后一个 `button` 断言 `toBeDisabled` 并注释原因。

---

# 2. 实现设计

## 2.1 文件清单

| 文件路径 | 新增/修改 | 职责 |
|----------|-----------|------|
| `src/components/MenuView.tsx` | 修改 | 新增 `onlyInStock` 状态、过滤条件、开关控件、筛选空态与关闭入口 |
| `src/i18n.ts` | 修改 | zh/en 同步新增 `menu.only_in_stock`、`menu.empty_filtered_title`、`menu.empty_filtered_desc`、`menu.show_all_dishes` |
| `e2e/menu-in-stock-filter.spec.ts` | 新增 | 「仅看有货」筛选 E2E 验收用例 |
| `docs/design/spec.md` | 新增 | 本技术设计规格书 |
| `docs/design/task.md` | 新增 | 下游开发任务拆分 |

不改动：`server/`、`src/App.tsx`（除现有传参不变）、`src/types.ts`、`src/state/orderReducer.ts`、`src/hooks/useViewRoute.ts`、`src/data/menu.ts`、`package.json`、lockfile、`playwright.config.ts`、`tailwind.config.js`、`src/index.css`。

## 2.2 数据模型

| 对象 / 表 | 字段 | 类型 | 说明 | 关联 FIELD |
|-----------|------|------|------|------------|
| `MenuView` 组件状态 | `onlyInStock` | `boolean` | 默认 `false`；仅菜单页会话内有效，组件卸载即重置 | R1、R7 |
| `MenuView` 派生值 | `visible` | `Product[]` | 现有 `useMemo` 结果，追加有货条件；不写入任何持久化 | R2、R3 |

不修改 `Product`、`CartItem`、`AppState`、`AppAction`。`soldOut: string[]` 继续作为售罄唯一口径。

## 2.3 数据库变更

无。

## 2.4 接口变更

无。

## 2.5 核心流程

1. `MenuView` 挂载时 `onlyInStock = false`，`visible` 仍按「分类 ∧ 搜索」计算，列表与现状一致（R1）。
2. 用户点击分类行末位「仅看有货」开关：`setOnlyInStock((value) => !value)`，`aria-checked` 随状态更新。
3. `visible` 的 `useMemo` 追加 `const matchStock = !onlyInStock || !soldOut.includes(product.id)`，返回 `matchCategory && matchSearch && matchStock`；依赖为 `[category, search, onlyInStock, soldOut, t]`（R2、R3）。
4. 演示控制台通过 `TOGGLE_SOLD_OUT` 更新 `state.soldOut` 并作为 prop 传入，`soldOut` 变化触发 `useMemo` 重算；开启筛选时该菜品立即从列表消失（边界：动态售罄）。
5. 渲染分支：`visible.length > 0` 或 `!onlyInStock` 时保持现有商品网格；`onlyInStock && visible.length === 0` 时渲染空态（`role="status"`），提供「查看全部菜品」按钮，点击仅将 `onlyInStock` 置为 `false`（R4）。
6. 关闭筛选后售罄菜品重新出现在网格中，仍带灰度图、「今日售罄」覆盖与禁用加号；购物车/订单/结账/控制台售罄状态不受影响（R5、R8）。
7. 切换到 `order` 等视图再返回 `menu` 时 `MenuView` 重新挂载，`onlyInStock` 恢复 `false`（R7）。

## 2.6 状态变化

| 操作 | 前置状态 | 目标状态 | 说明 |
|------|----------|----------|------|
| 首次进入菜单页 | — | `onlyInStock=false` | 默认关闭 |
| 点击开关 | `false` | `true` | 过滤 `soldOut`，立即重算 |
| 开启后切分类 | `true` | `true` | 开关状态保留，分类与有货叠加 |
| 开启后输入搜索 | `true` | `true` | 开关状态保留，搜索与有货叠加 |
| 控制台切换售罄 | `true` | `true` | `soldOut` 变化触发重算，不缓存 |
| 点击空态「查看全部菜品」 | `true` | `false` | 仅关闭筛选，不清空分类/搜索 |
| 离开点餐页再进入 | `true` | `false` | 组件卸载，会话状态重置 |

## 2.7 异步处理

无。全部为同步内存态派生，不引入请求、定时器或缓存。

## 2.8 外部依赖

无新增或变更外部依赖。

## 2.9 配置

无配置变更。不新增环境变量、feature flag、构建参数或持久化 key。

## 2.10 前端专项（i18n / 埋点 / 可访问性）

**i18n（必填）**

新增键均位于 `src/i18n.ts` 的 `menu` 分组，zh/en 同步；组件中不硬编码文案。

| key | zh | en |
|-----|----|----|
| `menu.only_in_stock` | 仅看有货 | In stock only |
| `menu.empty_filtered_title` | 当前筛选下暂无可点菜品 | No available dishes match these filters |
| `menu.empty_filtered_desc` | 试试关闭「仅看有货」，或更换分类、调整搜索关键词。 | Turn off "In stock only", or change the category or search terms. |
| `menu.show_all_dishes` | 查看全部菜品 | Show all dishes |

**埋点（必填结论）**

仓库内未发现埋点 SDK、事件注册入口或事件命名规范（`src/`、`docs/`、`package.json` 均无相关依赖/约定）。本轮**不新增埋点**，避免引入依赖或虚构事件；「开关开启率」「空态曝光」等指标登记为后续建议，不纳入本次范围。

**可访问性与样式**

- 开关使用原生 `button` 的 `role="switch"` 与 `aria-checked={onlyInStock}`，可访问名来自可见文案；键盘 Enter/Space 原生可用，焦点环沿用 `focus-visible:ring-chili-500`。
- 开关轨道与滑块为 `aria-hidden` 装饰；激活态使用 `bg-chili-500 text-white`，未激活态使用 `variant="outline"`，延续现有色板。
- 尺寸复用 `Button` 的 `size="sm"`（`h-9`，与分类 pill 的 `py-2 text-sm` 视觉高度一致）并加 `rounded-full px-4`；容器加 `shrink-0 whitespace-nowrap`。`.elderly button` 已有 `min-height: 2.2rem`（44px），老人模式下自动满足触控高度。
- 空态容器 `role="status"`（隐式 `aria-live="polite"`），标题/说明/按钮层级清晰；容器不使用 `<article>`，避免影响既有 `page.locator('article')` 用例。
- 布局上分类滚动区使用 `min-w-0 flex-1 overflow-x-auto`，开关 `shrink-0`，320px 与 125% 字阶下不换行、不溢出。

---

# 3. 兼容性与迁移

| 影响对象 | 兼容策略 | 迁移步骤 |
|----------|----------|----------|
| 现有用户 / 默认行为 | 开关默认关闭，`visible` 结果与现状一致 | 无需迁移 |
| 既有 E2E (`super-spicy` / `view-routing`) | 不改动商品 `<article>` 结构、标题文案、路由与主流程；新增开关不产生额外 `article` | 无需迁移 |
| URL / localStorage | 不新增参数与 key，不持久化筛选条件 | 无需迁移 |
| `AppState` / reducer 调用方 | 不新增字段与 action，props 签名不变 | 无需迁移 |
| sticky 区布局 | 开关嵌入既有分类行，分类区 `min-w-0`，整体高度不变 | 无需迁移 |
| 中英文用户 | 新增键在 zh/en 同时存在，缺失时仍由 i18next fallback 兜底 | 无需迁移 |

---

# 4. 上线与回滚

| 步骤 | 动作 | 备注 |
|------|------|------|
| 1 | 合并 `docs/design/spec.md`、`docs/design/task.md` 所在分支并发布前端静态资源 | 无后端发布 |
| 2 | 执行必要的数据或配置变更 | 无 |
| 3 | 观察菜单页可访问性、控制台联动与 E2E 结果 | 关注 `npm run lint`、`npm run build`、`npx playwright test` |

**回滚预案**：回滚本次前端提交即可恢复旧行为；无数据、配置、缓存或 URL 迁移需要回滚。

---

# 5. 风险

| 风险 | 影响 | 缓解 |
|------|------|------|
| 分类行在 320px 或老人模式下空间紧张 | 开关或分类 pill 换行/溢出，sticky 区变高 | 分类滚动区 `min-w-0 flex-1 overflow-x-auto`，开关 `shrink-0 whitespace-nowrap`；E2E 增加 390x844 + 老人模式检查 |
| 忘记把 `soldOut` 加入 `useMemo` 依赖 | 控制台切换售罄后列表不更新 | 设计明确依赖数组；ESLint `react-hooks/exhaustive-deps` 校验；E2E 覆盖动态售罄 |
| 空态条件写成 `visible.length === 0` | 关闭筛选时也会出现空态，违反 R1 | 条件必须为 `onlyInStock && visible.length === 0` |
| 空态使用 `<article>` | 既有 `page.locator('article')` 用例计数漂移 | 空态使用 `<section role="status">`，E2E 自审确认 |
| 开关无可访问名或仅图标 | `getByRole('switch')` 不可用，老人模式难操作 | 使用可见文案作为名称，`aria-checked` 同步，补充 E2E 角色定位 |
| 中英文案只加一侧 | 英文界面显示 key 或中文 | `src/i18n.ts` zh/en 同 commit 同步，E2E 覆盖英文开关与空态 |

---

# 6. 测试要点

| 场景 | 方法 | 关联 REQ |
|------|------|----------|
| 默认进入菜单页 | E2E：开关可见、`aria-checked=false`、售罄 `p8` 卡片可见 | REQ-001 / R1 |
| 开启筛选 | E2E：点击开关后 `p8` 标题消失，其他有货菜品保留 | REQ-002 / R2 |
| 分类叠加 | E2E：开启后切「蔬菜豆品」，`p8` 消失、`p7` 可见，开关仍为选中 | REQ-003 / R3 |
| 搜索叠加与空态 | E2E：开启后搜索「菌菇」（仅命中售罄 `p8`），空态标题/说明/按钮可见，无商品卡片 | REQ-004 / R3、R4 |
| 空态关闭入口 | E2E：点击「查看全部菜品」，开关回到 `aria-checked=false`，`p8` 卡片恢复 | REQ-005 / R4 |
| 售罄拦截不削弱 | E2E：关闭筛选后 `p8` 卡片内「今日售罄」可见，加号 `toBeDisabled` | REQ-006 / R8 |
| 动态售罄 | E2E：开启筛选 → 打开演示控制台把 `p7` 标记售罄 → 关闭控制台后 `p7` 标题消失 | REQ-007 / R2、边界 |
| 会话状态重置 | E2E：开启筛选 → 切到订单 → 返回点餐，开关为 `false` | REQ-008 / R7 |
| 英文文案 | E2E：切换英文后开关名为 `In stock only`，开启并搜索后空态显示英文标题/说明 | NFR-001 / R6 |
| 老人模式触控 | E2E：390x844 + 老人模式下开关可见、可点击，`expect.poll` 断言高度 ≥ 44px | NFR-002 / R6 |
| 静态与构建 | `npm run lint`、`npm run build`、`npx tsc -b --noEmit` | 全部 |
| 回归 | `npx playwright test` 全量（禁止 `playwright install`） | 成功标准 |

**E2E 文件与命名**：新增 `e2e/menu-in-stock-filter.spec.ts`，`test.describe('菜单页仅看有货筛选 - E2E 验收测试')`；用例名以 `REQ-00x` / `NFR-00x` 前缀，单用例只验证一个验收点。导航步骤收敛为 `enterMenu(page)` 辅助函数，优先 `getByRole`，售罄加号使用 `article` 语义兜底并注释原因。数据准备仅依赖初始内存态（`soldOut=['p8']`），每个用例独立、可乱序执行。NFR-002 的高度断言受全局 250ms 过渡影响，使用 `expect.poll` 等待稳定值，不用固定 `waitForTimeout`。

**验证通过标准**：`npm run lint` 零警告；`npm run build` 成功；`npx playwright test` 全量通过（含既有 `super-spicy.spec.ts`、`view-routing.spec.ts` 与新增 spec）。报告输出到默认 `playwright-report/`，PASS/FAIL 以 `list` 终端输出为准。
