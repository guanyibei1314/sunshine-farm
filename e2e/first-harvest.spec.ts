/** E2E-001 第一次收获 + E2E-004 移动端布局。
 *  快速模式下白萝卜 5 分钟 → 5 秒成熟。 */

import { expect, test } from '@playwright/test'

test('播种 → 成熟 → 收获 → 出售（种子扣减、入库、金币与经验增加）', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('button', { name: '空地' }).first()).toBeVisible()

  // 播种
  await page.getByRole('button', { name: '空地' }).first().click()
  const sheet = page.getByRole('dialog', { name: '空地' })
  await sheet.getByRole('button', { name: '选择白萝卜种子' }).click()
  await sheet.getByRole('button', { name: /播种/ }).click()
  await expect(page.getByRole('button', { name: '白萝卜地块' })).toBeVisible()

  // 种子扣减：仓库 6 → 5
  await page.getByLabel('仓库').click()
  const inv = page.getByRole('dialog', { name: '仓库' })
  await expect(inv.getByText('×5')).toBeVisible()
  await page.keyboard.press('Escape')

  // 等待成熟（快速模式 5 秒）
  await page.getByRole('button', { name: '白萝卜地块' }).click()
  await expect(page.getByRole('button', { name: /收获 ×/ })).toBeVisible({ timeout: 30_000 })

  // 收获 → 地块清空、作物入库
  await page.getByRole('button', { name: /收获 ×/ }).click()
  await expect(page.getByRole('button', { name: '白萝卜地块' })).not.toBeVisible()
  await page.keyboard.press('Escape') // 关闭收获抽屉

  // 出售：300 + 20(成就:第一次播种) + 30(成就:第一次收获) + 4 = 354
  await page.getByLabel('仓库').click()
  await page.getByRole('button', { name: '出售1个白萝卜' }).click()
  await expect(page.getByText('🪙354')).toBeVisible()
  await page.keyboard.press('Escape')

  // 经验增加：收获 +8 → 顶部经验条标签变化
  await expect(page.locator('.exp-bar')).toHaveAttribute('aria-label', /经验 8\//)
})

test('E2E-004 移动端布局：无横向滚动，底部导航可见，抽屉不超出视口', async ({ page }) => {
  await page.goto('/')
  const noHScroll = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
  expect(noHScroll).toBe(true)
  await expect(page.getByRole('navigation', { name: '主导航' })).toBeVisible()

  // 打开抽屉后检查高度
  await page.getByRole('button', { name: '空地' }).first().click()
  const sheet = page.getByRole('dialog', { name: '空地' })
  await expect(sheet).toBeVisible()
  const box = await sheet.boundingBox()
  const vh = await page.evaluate(() => window.innerHeight)
  expect(box!.height).toBeLessThanOrEqual(vh * 0.85 + 2) // 抽屉高度 ≤ 视口 85%（§28）
})
