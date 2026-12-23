---
spec_id: menu-in-stock-filter
title: 菜单页「仅看有货」筛选任务清单
status: ready
template_id: task-breakdown
schema_version: 1
created_at: 2026-12-22
updated_at: 2026-12-22
---

# 任务清单: 菜单页「仅看有货」筛选

> 全部任务来源于 `docs/design/spec.md`；只覆盖当前需求直接涉及的文件，不包含重构、抽象公共组件或清理历史债。

## 1. 准备与对齐

- [x] 1.1 阅读 `docs/design/spec.md` 与 `docs/requirements/menu-in-stock-filter.md`，确认 R1-R8、非目标与验证命令。
- [x] 1.2 确认工作分支为 `test/test-target-qy34`、工作区无无关变更；缺 `node_modules` 时先执行 `npm ci` 或 `npm install`。
- [x] 1.3 用只读方式复核 `src/components/MenuView.tsx` 的 `visible`、sticky 分类行与 `src/i18n.ts` 的 `menu` 分组，确认设计落点无漂移。

## 2. 核心实现

- [x] 2.1 在 `src/i18n.ts` 的 zh/en `menu` 分组同步新增 `only_in_stock`、`empty_filtered_title`、`empty_filtered_desc`、`show_all_dishes` 四个键，文案与设计 §2.10 一致。
- [x] 2.2 在 `MenuView` 新增 `const [onlyInStock, setOnlyInStock] = useState(false)`，并把 `matchStock` 并入 `visible` 过滤；依赖数组补齐 `onlyInStock`、`soldOut`、`t`。
- [x] 2.3 在 sticky 区分类横向滚动行末位新增 `role="switch"` + `aria-checked` 的开关按钮，分类滚动区使用 `min-w-0 flex-1 overflow-x-auto`，开关 `shrink-0 whitespace-nowrap`，复用 `Button size="sm"` 并加 `rounded-full px-4`，样式只用 Tailwind 与现有 `Button` 变体。
  - 实现说明：分类行与开关改用 `grid grid-cols-[minmax(0,1fr)_auto]` 承载同一布局（滚动区仍为 `min-w-0 overflow-x-auto`，开关 `shrink-0`），原因是 flex 版本在 390/320px 下会把开关挤出视口（祖先 grid item 的 min-content 被滚动区内容宽度撑开）；grid 方案下开关在 320/390/768/1024/1280/1600 均完整落在视口内，390px 页面无横向溢出（320px 与老人模式的剩余溢出由顶栏语言按钮造成，属既有问题，不在本次范围）。
- [x] 2.4 在商品网格位置新增筛选空态：仅 `onlyInStock && visible.length === 0` 时渲染 `role="status"` 的 `<section>`，包含标题、说明与「查看全部菜品」按钮；按钮只关闭筛选，不使用 `<article>`。
- [x] 2.5 新增 `e2e/menu-in-stock-filter.spec.ts`：实现 `enterMenu(page)` 辅助函数，按设计 §6 落地 REQ-001~REQ-008 与 NFR-001/NFR-002，优先 `getByRole`，售罄加号用 `article` 语义兜底并注释。（测试验证节点补充 REQ-009，覆盖 R5 筛选不影响购物车。）
- [x] 2.5.1 新增 `tests/unit/menu-i18n-keys.test.ts`：使用 Node 内置 `node:test`（零新增依赖）校验 4 个 `menu.*` 文案在 zh/en 同步存在且与设计一致；过滤/空态行为由 Playwright E2E 覆盖。
- [x] 2.6 自审默认关闭路径：未开启时过滤结果、商品 `<article>` 数量顺序、搜索无结果空白行为与改动前一致；关闭筛选后 `p8` 仍显示「今日售罄」且加号禁用。

## 3. 验证与收尾

- [x] 3.1 执行 `npm run lint` 与 `npx tsc -b --noEmit`，处理本次改动引入的告警/类型错误，不改无关文件。
- [x] 3.2 执行 `npm run build`，确认 Vite 构建成功且无新增依赖/lockfile 变更。
- [x] 3.3 执行 `npx playwright test` 全量（禁止 `npx playwright install`），确认新增 spec 与既有 `super-spicy.spec.ts`、`view-routing.spec.ts` 全部通过；失败时一次性收集并批量修复，遵循 `docs/agent-testing.md`。
- [x] 3.4 检查 `git diff` 仅包含 `src/components/MenuView.tsx`、`src/i18n.ts`、`e2e/menu-in-stock-filter.spec.ts`、`tests/unit/menu-i18n-keys.test.ts`、`docs/design/*`，提交并推送工作分支，确认远程可见。
- [x] 3.5 记录验证命令、结果、报告路径、未覆盖项（如未新增埋点）与剩余风险，交给测试验证节点。
