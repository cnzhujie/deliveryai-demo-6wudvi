import { test, expect, type Page } from '@playwright/test'

/** 从首页绑定 A08 桌台并进入点餐视图（menu）。 */
async function enterMenu(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: /A08/ }).first().click() // home → welcome
  await page.getByRole('button', { name: /进入点餐|Enter/ }).click() // welcome → menu
}

const onlyInStockSwitch = (page: Page) => page.getByRole('switch', { name: '仅看有货' })
const dishCard = (page: Page, name: string) => page.locator('article').filter({ hasText: name })

test.describe('菜单页仅看有货筛选 - E2E 验收测试', () => {
  test('REQ-001: 默认进入菜单页时开关关闭且售罄菜品可见', async ({ page }) => {
    await enterMenu(page)
    const toggle = onlyInStockSwitch(page)
    await expect(toggle).toBeVisible()
    await expect(toggle).toHaveAttribute('aria-checked', 'false')
    // 初始内存态下 p8「山野菌菇拼盘」为售罄菜品，默认应照常展示
    await expect(dishCard(page, '山野菌菇拼盘')).toBeVisible()
  })

  test('REQ-002: 开启开关后售罄菜品从列表消失', async ({ page }) => {
    await enterMenu(page)
    await onlyInStockSwitch(page).click()
    await expect(onlyInStockSwitch(page)).toHaveAttribute('aria-checked', 'true')
    await expect(dishCard(page, '山野菌菇拼盘')).toHaveCount(0)
    // 有货菜品保留
    await expect(dishCard(page, '田园蔬菜拼盘')).toBeVisible()
    await expect(dishCard(page, '鎏金番茄鸳鸯锅')).toBeVisible()
  })

  test('REQ-003: 开启后切换分类，分类与有货条件叠加且开关保持开启', async ({ page }) => {
    await enterMenu(page)
    await onlyInStockSwitch(page).click()
    await page.getByRole('button', { name: '蔬菜豆品' }).click()
    await expect(onlyInStockSwitch(page)).toHaveAttribute('aria-checked', 'true')
    await expect(dishCard(page, '山野菌菇拼盘')).toHaveCount(0)
    await expect(dishCard(page, '田园蔬菜拼盘')).toBeVisible()
  })

  test('REQ-004: 开启后搜索仅命中售罄菜品时展示筛选空态', async ({ page }) => {
    await enterMenu(page)
    await onlyInStockSwitch(page).click()
    await page.getByPlaceholder('搜索锅底、菜品或饮品').fill('菌菇')
    const empty = page.getByRole('status')
    await expect(empty.getByText('当前筛选下暂无可点菜品')).toBeVisible()
    await expect(empty.getByText('试试关闭「仅看有货」，或更换分类、调整搜索关键词。')).toBeVisible()
    await expect(empty.getByRole('button', { name: '查看全部菜品' })).toBeVisible()
    await expect(page.locator('article')).toHaveCount(0)
  })

  test('REQ-005: 空态点击「查看全部菜品」后关闭筛选并恢复售罄菜品', async ({ page }) => {
    await enterMenu(page)
    await onlyInStockSwitch(page).click()
    await page.getByPlaceholder('搜索锅底、菜品或饮品').fill('菌菇')
    await page.getByRole('status').getByRole('button', { name: '查看全部菜品' }).click()
    await expect(onlyInStockSwitch(page)).toHaveAttribute('aria-checked', 'false')
    await expect(page.getByRole('status')).toHaveCount(0)
    await expect(dishCard(page, '山野菌菇拼盘')).toBeVisible()
  })

  test('REQ-006: 关闭筛选后售罄菜品仍展示「今日售罄」且加号禁用', async ({ page }) => {
    await enterMenu(page)
    await expect(onlyInStockSwitch(page)).toHaveAttribute('aria-checked', 'false')
    const soldOutCard = dishCard(page, '山野菌菇拼盘')
    await expect(soldOutCard.getByText('今日售罄')).toBeVisible()
    // 售罄卡片的加号为图标按钮、无独立可访问名，按卡片内最后一个 button 定位
    await expect(soldOutCard.getByRole('button').last()).toBeDisabled()
  })

  test('REQ-007: 开启后控制台把菜品标记售罄，该菜品立即从列表消失', async ({ page }) => {
    await enterMenu(page)
    await onlyInStockSwitch(page).click()
    await expect(dishCard(page, '田园蔬菜拼盘')).toBeVisible()
    await page.getByRole('button', { name: '演示控制台' }).click()
    await page.getByRole('button', { name: '田园蔬菜拼盘' }).click()
    await page.getByRole('button', { name: '完成设置' }).click()
    await expect(dishCard(page, '田园蔬菜拼盘')).toHaveCount(0)
    await expect(dishCard(page, '山野菌菇拼盘')).toHaveCount(0)
  })

  test('REQ-008: 离开点餐页再进入，开关恢复默认关闭', async ({ page }) => {
    await enterMenu(page)
    await onlyInStockSwitch(page).click()
    await expect(onlyInStockSwitch(page)).toHaveAttribute('aria-checked', 'true')
    await page.getByRole('button', { name: /订单|Orders/ }).first().click()
    await page.getByRole('button', { name: /点餐|Menu/ }).first().click()
    await expect(onlyInStockSwitch(page)).toHaveAttribute('aria-checked', 'false')
    await expect(dishCard(page, '山野菌菇拼盘')).toBeVisible()
  })

  test('REQ-009: 开启筛选只影响菜单列表，不影响已加入购物车的菜品', async ({ page }) => {
    await enterMenu(page)
    // 先加入一道有货菜品，再通过演示控制台把它标记售罄，验证筛选与售罄都不改动购物车
    await dishCard(page, '田园蔬菜拼盘').getByRole('button').last().click()
    await page.getByRole('button', { name: '加入本桌购物车' }).click()
    await page.getByRole('button', { name: '演示控制台' }).click()
    await page.getByRole('button', { name: '田园蔬菜拼盘' }).click()
    await page.getByRole('button', { name: '完成设置' }).click()
    await onlyInStockSwitch(page).click()
    await expect(dishCard(page, '田园蔬菜拼盘')).toHaveCount(0)
    // 桌面视口下右侧购物车面板（aside）仍保留该菜品：筛选只收窄列表展示
    const cartSidebar = page.locator('aside')
    await expect(cartSidebar.getByRole('heading', { name: '本桌购物车' })).toBeVisible()
    await expect(cartSidebar.getByText('田园蔬菜拼盘')).toBeVisible()
  })

  test('NFR-001: 英文界面下开关与空态文案为英文', async ({ page }) => {
    await enterMenu(page)
    await page.getByRole('button', { name: '切换语言' }).click()
    const toggle = page.getByRole('switch', { name: 'In stock only' })
    await expect(toggle).toBeVisible()
    await toggle.click()
    await page.getByPlaceholder('Search broth, dishes or drinks').fill('Mushroom')
    const empty = page.getByRole('status')
    await expect(empty.getByText('No available dishes match these filters')).toBeVisible()
    await expect(empty.getByText('Turn off "In stock only", or change the category or search terms.')).toBeVisible()
    await expect(empty.getByRole('button', { name: 'Show all dishes' })).toBeVisible()
  })

  test('NFR-002: 390x844 老人模式下开关可见、可点击且触控高度不小于 44px', async ({ page }) => {
    const viewport = { width: 390, height: 844 }
    await page.setViewportSize(viewport)
    await enterMenu(page)
    const toggle = onlyInStockSwitch(page)
    // 分类行自身可横向滚动，但开关必须完整落在视口内，页面不应被撑出横向滚动
    const normalBox = await toggle.boundingBox()
    expect(normalBox).not.toBeNull()
    expect(normalBox!.x).toBeGreaterThanOrEqual(0)
    expect(normalBox!.x + normalBox!.width).toBeLessThanOrEqual(viewport.width)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width)
    await page.getByRole('button', { name: '切换至老人模式' }).click()
    await expect(toggle).toBeVisible()
    // 老人模式字体放大与 250ms 过渡存在，轮询等待高度稳定
    await expect.poll(async () => (await toggle.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44)
    const elderlyBox = await toggle.boundingBox()
    expect(elderlyBox!.x + elderlyBox!.width).toBeLessThanOrEqual(viewport.width)
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-checked', 'true')
    await expect(dishCard(page, '山野菌菇拼盘')).toHaveCount(0)
  })
})
