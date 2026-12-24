# 产品技术上下文 · 沸点火锅点单演示（hdl-order-demo）

> 一份面向人与 AI 的产品技术全貌索引，帮助在不读全部源码的前提下快速建立正确心智模型。
> 仓库事实与协作约定以根目录 [`AGENTS.md`](../AGENTS.md) 为准；测试执行规范见 [`docs/agent-testing.md`](agent-testing.md)，发布核验见 [`docs/agent-release.md`](agent-release.md)。
>
> - 仓库：`cnzhujie/deliveryai-demo-6wudvi`（GitHub）
> - 扫描基线：`main` @ `d6503c3`（扫描时工作分支 `feat/repo-context-scan-6pep`）
> - 产品性质：**概念演示，非官方产品，无真实后端业务**

---

## 1. 一句话定位

海底捞式餐饮门店「扫码点单 + 多人协同点餐 + 后厨履约 + 结账支付」的**移动端概念演示**。
技术形态是一个**纯前端 React 单页应用（SPA）**：全部业务逻辑运行在浏览器内存（`useReducer`），**不依赖任何后端业务 API、数据库或第三方服务**；`server/` 只是一个独立、可选、不被前端调用的 Express 健康检查服务。

典型主流程（线性视图状态机）：

```
home（绑桌） → welcome（确认桌台） → menu（浏览/搜索/筛选/加购） → order（履约进度/撤单/加菜） → checkout（优惠/支付）
```

---

## 2. 技术栈速览

| 维度 | 选型 |
| --- | --- |
| 语言 / 模块 | TypeScript ~5.6、TSX、ESM（`"type":"module"`） |
| 视图框架 | React 18.3（`createRoot`，无 React Router，路由自实现 hash 同步） |
| 状态管理 | 内置 `useReducer` + 顶层 props 透传；无 Redux / 服务端状态库 |
| 构建 | Vite 6 + `@vitejs/plugin-react`；`base: './'`；别名 `@` → `src/` |
| 样式 | Tailwind CSS 3.4（PostCSS/autoprefixer），自定义色板，无 `darkMode`、无 CSS Modules/styled-components |
| UI 基础 | Radix UI（Dialog / Tabs）、`lucide-react` 图标、`class-variance-authority` + `clsx` + `tailwind-merge` |
| 国际化 | `i18next` 26 + `react-i18next` 17，内置 zh / en 资源（`src/i18n.ts`） |
| 测试 | Playwright 1.62（E2E，Chromium）、Node 内置 `node:test`（i18n 单测，零额外依赖） |
| 可选服务 | Express 4.21，仅 `GET /ping`，端口 3001（独立 npm 包，不在前端构建内） |
| 部署 | 推 `main` 触发 GitHub Actions → 构建 `dist/` → 发布 GitHub Pages |
| 运行时 | Node 18+ / npm 9+（CI 用 Node 20）；npm 源默认 npmmirror 镜像 |

> 仓库同时提交了 `package-lock.json` 与 `pnpm-lock.yaml`，但 CI 与文档命令统一走 **npm**（`npm ci` / `npm run …`）；`pnpm-workspace.yaml` 仅用于放行 esbuild 构建脚本，并非 monorepo workspace。

---

## 3. 目录结构与职责

```
.
├── index.html                # 入口 HTML；含挂载前读取 localStorage 设定 <html lang> 的内联脚本
├── src/
│   ├── main.tsx              # React 挂载、i18n 初始化、全局样式引入
│   ├── App.tsx               # 根组件：useReducer 装配、视图分发、全局布局、移动底部导航与各弹层
│   ├── types.ts              # 领域模型与动作：AppState/AppAction/ViewName/OrderStage/Product/CartItem/OrderItem/ServiceRequest
│   ├── i18n.ts               # i18next 初始化 + zh/en 全量文案（约 512 行）
│   ├── index.css             # Tailwind 基础、纸纹/老人模式(.elderly)/250ms 过渡/自定义 utilities
│   ├── state/orderReducer.ts # 唯一业务状态机：全部 AppAction 迁移逻辑 + initialState
│   ├── data/menu.ts          # 静态数据：10 道菜品(p1–p10)、6 个分类、4 个桌台区域；getProduct
│   ├── hooks/
│   │   ├── useViewRoute.ts   # 视图 ↔ URL hash 双向同步、深链接、非法/不可达地址纠正
│   │   └── useElderlyMode.ts # 老人模式：localStorage('elderly-mode') + html.elderly，失败降级内存态
│   ├── lib/utils.ts          # cn() 类名合并、money() ¥ 格式化、uid()（randomUUID 降级）
│   ├── components/
│   │   ├── HomeView.tsx        # view=home：落地页 + 选择桌台（A08/B12/C06/D03）
│   │   ├── WelcomeView.tsx     # view=welcome：确认桌台/区域
│   │   ├── MenuView.tsx        # view=menu：分类/搜索/「仅看有货」筛选、规格弹窗、超级辣风险提示
│   │   ├── OrderView.tsx       # view=order：履约阶段时间线、订单明细、撤单申请、加菜、去结账
│   │   ├── CheckoutView.tsx    # view=checkout：账单、满减优惠、支付方式、支付成功态
│   │   ├── CartPanel.tsx       # 购物车（桌面侧栏 / 移动弹窗复用）：数量增减、小计、提交
│   │   ├── ServiceSheet.tsx    # 呼叫服务（加汤/饮料/餐具/买单）+ 服务记录与状态
│   │   ├── DemoConsole.tsx     # 演示控制台：推进履约阶段、切换售罄、一键响应服务、重置
│   │   ├── TopBar.tsx          # 顶栏：品牌、桌台、导航、服务/会员/控制台/老人模式/语言
│   │   └── ui/{button,dialog}.tsx  # 通用件：CVA Button、Radix Dialog 封装
│   └── assets/*.jpg          # hotpot/broth/beef/vegetables 占位图
├── e2e/                      # Playwright：view-routing / super-spicy / menu-in-stock-filter
├── tests/unit/               # node:test 单测：menu-i18n-keys.test.ts
├── server/                   # 独立 Express 包，仅 GET /ping（不被前端引用，勿加业务）
├── docs/                     # 需求澄清、技术设计、任务清单、测试/发布规范、本文件
├── public/.nojekyll          # 关闭 GitHub Pages 的 Jekyll 处理
└── .github/workflows/deploy-pages.yml
```

命名约定：页面级视图统一 `*View.tsx`，与 `ViewName` 一一对应。新增视图需同步三处：`types.ts` 的 `ViewName`、`useViewRoute.ts` 的 `VIEWS`、对应 `*View.tsx` 组件。

---

## 4. 系统架构与运行模型

### 4.1 拓扑

- **客户端**：Vite 构建的静态 SPA。运行态全部在浏览器内存，刷新即重置。
- **数据面**：无数据库/缓存/MQ。静态数据在 `src/data/menu.ts`；运行态在 `AppState`；仅两个 `localStorage` 偏好键（`i18nextLng`、`elderly-mode`），均 `try/catch` 降级。
- **可选健康检查**：`server/`（Express，3001，`GET /ping`）与前端**零代码、零网络耦合**。
- **部署**：GitHub Pages 静态托管。因资源用相对路径（`base:'./'`）且采用 **hash 路由**，可兼容 Pages 子路径与 `file://` 直接打开，静态服务器只需返回 `index.html`。

### 4.2 视图路由（hash 模式）

视图与地址一一映射（`src/hooks/useViewRoute.ts`）：

| 视图 | hash | 是否需要已绑桌 |
| --- | --- | --- |
| home | `#/home` | 否 |
| welcome | `#/welcome` | 是 |
| menu | `#/menu` | 是 |
| order | `#/order` | 是 |
| checkout | `#/checkout` | 是 |

- 视图变化写入 `#/<view>` 并产生历史记录，支持浏览器前进/后退。
- 监听 `hashchange`：非法地址或在未绑桌时访问流程视图，统一 `replaceState` 纠正回 `#/home`。
- 深链接直达流程视图时，`App.createInitialState` 会先绑定示例桌台 `A08` 再进入目标视图。
- 特殊预览：`?preview=menu` 直接进入「已绑 A08 + 预置 1 个购物车项」的点餐态，供设计/截图。

### 4.3 状态机（唯一事实源 orderReducer）

`AppState`（`src/types.ts`）：

```ts
AppState {
  view: ViewName            // 当前视图
  table: string | null      // 已绑桌台码
  diners: string[]          // 同桌点餐人（初始 3 人：姚乾/林溪/陈默）
  cart: CartItem[]          // 待提交购物车
  orderItems: OrderItem[]   // 已下单明细（含 stage、cancelState）
  orderStage: OrderStage    // 当前整单履约阶段
  soldOut: string[]         // 售罄菜品 id（初始 ['p8']）
  services: ServiceRequest[]// 服务呼叫记录（waiting/responded）
  paid: boolean             # 是否已支付
  lastMessage: string       // 顶部 toast 文案
}
```

动作 → 行为（`src/state/orderReducer.ts`）：

| AppAction | 行为要点 |
| --- | --- |
| `BIND_TABLE` | 写入桌台，跳 `welcome`，提示绑桌消息 |
| `SET_VIEW` | 切换视图（可达性由 `useViewRoute` 兜底纠正） |
| `ADD_CART` | 同 `productId+spec+orderedBy` 合并数量 +1，否则新增；toast |
| `CHANGE_QTY` | 数量增减；减到 0 自动移除 |
| `SUBMIT_ORDER` | 空车忽略；购物车转 `orderItems`（stage=submitted），清空购物车，跳 `order`；区分首单/加菜提示 |
| `SET_STAGE` | 整单阶段推进，并把所有明细 stage 同步到该阶段 |
| `TOGGLE_SOLD_OUT` | 售罄集合增删某菜品（演示控制台驱动，菜单实时重算） |
| `CALL_SERVICE` | 追加一条 waiting 服务记录（名称在调用时按当前语言翻译后入库） |
| `RESPOND_SERVICES` | 全部服务批量置为 responded |
| `REQUEST_CANCEL` | 单条明细置 `cancelState='requested'`（仅申请态，无审批流） |
| `PAY` | `paid=true`，展示支付成功 |
| `RESET` | 回到 `initialState`（toast 提示已重置） |
| `SET_MESSAGE` | 仅更新 toast（如老人模式切换提示） |

履约阶段 `OrderStage = submitted → accepted → cooking → served`，由 `DemoConsole` 手动推进（演示用，无真实计时/推送）。

> 注意：撤单只有 `requested` 申请态；`OrderView` 计总价时会排除 `cancelState==='approved'`，但当前 reducer 没有把撤单审批为 approved 的动作（演示未实现审批闭环）。

### 4.4 关键业务规则

- **购物车合并键**：`productId + spec + orderedBy` 三者相同才合并数量。
- **规格定价**：规格弹窗中选「半份」按 0.58 倍价格并四舍五入（`Math.round(price*0.58)`），全份原价。
- **超级辣拦截**：锅底选 `super_spicy` 不直接选中，先弹风险提示；确认后才选中并在规格文案追加「已确认风险」标记，取消则维持原辣度。
- **售罄**：售罄菜品图片灰度 + 「今日售罄」遮罩 + 加号禁用；「仅看有货」开启时直接从列表过滤。
- **菜单筛选叠加**：分类（聚合「推荐」=全部）∧ 搜索（命中名称或描述）∧ 有货，三者「与」关系，`useMemo` 实时重算，无缓存。
- **结账优惠（纯前端计算）**：小计满 100 减 30；支付方式移动支付/POS 仅 UI 选择，不产生真实交易。
- **多语言**：文案在 `src/i18n.ts` 的 zh/en 两处按分组（`common.`/`menu.`/`cart.`/`order.`/`checkout.`/`service.`/`console.`/`message.` 等）同步维护；菜品/分类名在 `data/menu.ts` 中以 i18n 键存储。

---

## 5. 数据模型

无持久化数据库。核心实体（`src/types.ts`）：

| 实体 | 关键字段 | 说明 |
| --- | --- | --- |
| `Product` | id, name(i18n key), category, price, image, badge?, orderedCount?, options{portion?,flavor?,spicy?} | 静态菜品，共 p1–p10 |
| `CartItem` | uid, productId, name, price, quantity, image, spec, orderedBy | 购物车行；`spec` 是翻译后的拼串 |
| `OrderItem` | 继承 CartItem + `stage: OrderStage` + `cancelState?` | 下单后明细 |
| `ServiceRequest` | id, type(已翻译名), createdAt(HH:MM), status: waiting/responded | 服务呼叫记录 |
| `AppState` | 见 §4.3 | 全局内存态 |

静态枚举：

- 分类 `categories`：推荐 / 锅底 / 肉类 / 海鲜 / 蔬菜 / 主食（i18n 键）。
- 桌台 `tableAreas`：`A08` 大厅、`B12` 卡座、`C06` 包间、`D03` 靠窗（`HomeView` 另含座位数）。
- `localStorage` 键：`i18nextLng`（`zh`/`en`）、`elderly-mode`（`true`/`false`）。新增持久化必须 `try/catch` 降级。

---

## 6. 接口与外部依赖

- **核心链路无任何对外 HTTP/RPC 接口**，无鉴权、无登录、无角色权限。
- 唯一真实 HTTP 端点来自可选服务 `server/`：

| 接口 | 语义 | 响应 |
| --- | --- | --- |
| `GET http://localhost:3001/ping` | 健康检查 | `200 {"message":"pong","timestamp":"<ISO8601>"}` |

- 前端「接口」实际是内部 `AppAction`（见 §4.3）与 URL hash 路由。
- 运行时不调用外部业务服务；唯一网络依赖是安装期从 npm（npmmirror）拉公开包。

---

## 7. 样式与设计约定

- 颜色**直接硬编码 Tailwind 类名**（如 `bg-rice-100`、`text-charcoal-900`、`border-chili-500`），不使用 CSS 变量/语义 token 层。
- 自定义色板（`tailwind.config.js`）：
  - `rice` 50/100/200：背景、卡片、次级面板
  - `charcoal` 500/700/900：正文、深色背景
  - `chili` 50/100/500/600/700：主按钮、强调、品牌红
  - `amber` 100/400/500：徽章、进度、警示
- 阴影 `card`/`float`；入场动画 `animate-rise`；全局 250ms 过渡；单一浅色主题（无 `dark:`）。
- 老人模式：`<html class="elderly">`，`src/index.css` 内放大字号/触控（`.elderly button { min-height: 2.2rem }`）。
- 响应式：移动优先，桌面 `lg` 断点展示双栏与侧栏购物车；移动端用底部四宫格导航 + 悬浮购物车胶囊。
- 弹窗统一用封装 `Dialog`，按钮统一用 CVA `Button`（default/secondary/outline/ghost/icon），图标统一 lucide 并靠 `currentColor` 继承。

---

## 8. 构建、测试与发布

### 8.1 常用命令（根包）

| 命令 | 作用 |
| --- | --- |
| `npm ci` / `npm install` | 安装依赖 |
| `npm run dev` | 起开发服务（`--host 0.0.0.0`，默认 5173，占用自动换端口） |
| `npm run build` | `tsc -b && vite build` → `dist/` |
| `npm run lint` | ESLint，`--max-warnings 0`，必须零警告 |
| `npx tsc -b --noEmit` | 仅类型检查 |
| `npx playwright test` | E2E；`webServer` 自动拉起 dev |
| `node --experimental-strip-types --test tests/unit/menu-i18n-keys.test.ts` | i18n 单测（Node 内置 runner） |

E2E 关键配置（`playwright.config.ts`）：`testDir=./e2e`、单 worker、`retries:0`、视口 Desktop Chrome 1280x720、timeout 30s/expect 10s；Chromium 路径取 `PLAYWRIGHT_CHROMIUM_PATH`（默认 `/opt/chromium.org/chromium/chrome`），端口可用 `PLAYWRIGHT_PORT` 覆盖；失败保留 trace/截图，报告输出 `playwright-report/`（已 gitignore）。

> 环境约束：**禁止** `npx playwright install`（浏览器由环境预装）；浏览器缺失时应定位系统 Chrome 并用 `PLAYWRIGHT_CHROMIUM_PATH` 指定。详见 `docs/agent-testing.md`。

### 8.2 测试矩阵

E2E（`e2e/`，按需求编号组织，正反路径均覆盖）：

- `view-routing.spec.ts`：ROUTE-001~006 — hash 地址、独立地址、顶栏导航、浏览器后退、深链接自动绑桌、非法地址回落。
- `super-spicy.spec.ts`：超级辣锅底风险弹窗的可见/必弹/其它辣度不弹/重复弹/确认可下单/各类取消路径回归 + p2 同款 + NFR。
- `menu-in-stock-filter.spec.ts`：REQ-001~009 + NFR-001/002 — 开关默认态、过滤、分类叠加、搜索空态、空态恢复、售罄拦截保留、动态售罄即时消失、视图切换重置、不影响购物车、英文文案、390x844 老人模式触控 ≥44px。

单测（`tests/unit/menu-i18n-keys.test.ts`）：用 `node:test` 断言 4 个新增菜单筛选文案在 zh/en 同步且与设计一致、中英不同（防漏译）。

### 8.3 CI/CD 与发布

- `.github/workflows/deploy-pages.yml`：推 `main`（或手动）触发 → `npm ci` → `npm run build` → 上传 `dist/` → `deploy-pages`。**CI 不跑 E2E**。
- 产物地址：项目级 Pages `https://<owner>.github.io/<repo>/`；`public/.nojekyll` 关闭 Jekyll。
- 发布核验 runbook（查 workflow run + 站点 200）见 `docs/agent-release.md`。
- 无可观测性设施：无 APM/指标/日志聚合；前端仅有用户可见 toast，server 仅 `console.log`。

---

## 9. 需求与设计产物索引

最近一次完整交付的需求是「菜单页『仅看有货』筛选」，仓库内保留了全链路文档：

- 需求澄清：[`docs/requirements/menu-in-stock-filter.md`](requirements/menu-in-stock-filter.md)（R1–R8 业务规则、范围/非目标、边界）
- 技术设计：[`docs/design/spec.md`](design/spec.md)（影响范围、关键决策、实现设计）
- 任务清单：[`docs/design/task.md`](design/task.md)（已全部完成）
- 对应实现：`MenuView.tsx`（`onlyInStock` 状态 + `matchStock` + 开关 + 空态）、`i18n.ts`（4 个新键）、`e2e/menu-in-stock-filter.spec.ts`、`tests/unit/menu-i18n-keys.test.ts`。

---

## 10. 给 AI / 新人的协作红线

来自根 `AGENTS.md` 的强约束（改动前必读）：

- **不引入额外 UI 库 / 设计系统框架**；不使用 CSS Modules / styled-components，样式只用 Tailwind。
- **不改 `server/`**（仅健康检查，无业务逻辑）；**不引入任何后端 API 调用**，数据一律前端内存态。
- 不改主流程视图状态机与 hash 路由约定，除非需求明确要求并同步更新文档。
- 新增 i18n 文案必须 zh/en 两处同步、按功能分组。
- 新增 `localStorage` 一律 `try/catch` 并能降级内存态。
- 色板/目录/约定发生变化时，同步更新 `AGENTS.md` 与相关文档。
- E2E 遵循 `docs/agent-testing.md`：按 `REQ-*`/`NFR-*` 命名、`getByRole` 优先、用例独立可乱序、不依赖固定 sleep、断言业务结果而非内部状态。

---

## 11. 本次扫描的验证证据

在扫描分支对基线提交执行只读质量门禁（Node v22.21.0 / npm 10.9.4，`npm ci` 后）：

| 检查 | 命令 | 结果 |
| --- | --- | --- |
| 依赖安装 | `npm ci` | ✅ 成功 |
| Lint | `npm run lint` | ✅ 零告警通过（`--max-warnings 0`） |
| 类型检查 | `npx tsc -b --noEmit` | ✅ 通过（exit 0） |
| 单元测试 | `node --experimental-strip-types --test tests/unit/menu-i18n-keys.test.ts` | ✅ 3/3 通过 |

> E2E 需环境预装 Chromium；本次扫描为上下文建档，未改动业务代码，故未强制运行全量 Playwright（用例清单见 §8.2）。需要时按 `docs/agent-testing.md` 执行 `npx playwright test`。
