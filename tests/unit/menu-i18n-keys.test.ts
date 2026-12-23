import assert from 'node:assert/strict'
import test from 'node:test'
import i18n from '../../src/i18n.ts'

// 「仅看有货」筛选新增文案的契约：zh/en 必须同步存在且与 docs/design/spec.md §2.10 一致。
// 使用 Node 内置 test runner，避免为单测引入第三方依赖（需求明确不新增依赖）。
const expected = {
  zh: {
    'menu.only_in_stock': '仅看有货',
    'menu.empty_filtered_title': '当前筛选下暂无可点菜品',
    'menu.empty_filtered_desc': '试试关闭「仅看有货」，或更换分类、调整搜索关键词。',
    'menu.show_all_dishes': '查看全部菜品',
  },
  en: {
    'menu.only_in_stock': 'In stock only',
    'menu.empty_filtered_title': 'No available dishes match these filters',
    'menu.empty_filtered_desc': 'Turn off "In stock only", or change the category or search terms.',
    'menu.show_all_dishes': 'Show all dishes',
  },
} as const

for (const lang of ['zh', 'en'] as const) {
  test(`菜单「仅看有货」文案在 ${lang} 下完整且与设计一致`, async () => {
    await i18n.changeLanguage(lang)
    for (const [key, value] of Object.entries(expected[lang])) {
      assert.equal(i18n.t(key), value, `${lang} 缺少或错配文案: ${key}`)
    }
  })
}

test('中文与英文筛选文案不相同，避免漏译', async () => {
  await i18n.changeLanguage('zh')
  const zhOnlyInStock = i18n.t('menu.only_in_stock')
  await i18n.changeLanguage('en')
  const enOnlyInStock = i18n.t('menu.only_in_stock')
  assert.notEqual(zhOnlyInStock, enOnlyInStock)
})
