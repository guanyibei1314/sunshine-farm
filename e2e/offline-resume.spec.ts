/** E2E-003 离线恢复：离线期间成熟 → 离线报告一次性展示 → 作物可收获。 */

import { expect, test } from '@playwright/test'
import { makePlots } from '../src/game/initialState'
import { makeSave, SAVE_KEY } from './helpers'

test('离线报告只展示一次，刷新不重复发奖', async ({ page }) => {
  const now = Date.now()
  const save = makeSave({
    lastSeenAt: now - 30 * 60_000, // 30 分钟前最后在线
    farm: {
      plots: [
        {
          id: 'plot-0',
          index: 0,
          unlocked: true,
          crop: {
            instanceId: 'crop-0',
            cropId: 'radish',
            plantedAt: now - 10 * 60_000,
            readyAt: now - 5 * 60_000, // 离线期间成熟
            witherAt: now + 50 * 60_000,
            wateredAt: null,
            fertilizedAt: null,
            weedScheduledAt: null,
            weedClearedAt: null,
            pestScheduledAt: null,
            pestClearedAt: null,
            stolenAmount: 0,
            rngSeed: 1,
          },
        },
        ...makePlots(12, 12).slice(1),
      ],
    },
  })
  // 只注入一次：刷新时保留游戏自己保存的进度（含已消费的报告）
  await page.addInitScript(
    ([key, value]) => {
      if (!localStorage.getItem('__e2e_seeded')) {
        localStorage.setItem(key, value)
        localStorage.setItem('__e2e_seeded', '1')
      }
    },
    [SAVE_KEY, JSON.stringify(save)],
  )

  await page.goto('/')
  // 离线报告出现（成熟 1 块地）
  const report = page.getByRole('dialog', { name: '离线报告' })
  await expect(report).toBeVisible()
  await expect(report.getByText(/1 块地的作物已成熟/)).toBeVisible()
  await report.getByRole('button', { name: '知道了' }).click()
  await expect(report).not.toBeVisible()

  // 成熟作物可收获，金币不变（无重复发奖）
  const goldBefore = await page.getByLabel(/金币/).textContent()
  await page.getByRole('button', { name: '白萝卜地块' }).click()
  await page.getByRole('button', { name: /收获 ×/ }).click()
  const goldAfter = await page.getByLabel(/金币/).textContent()
  expect(goldAfter).toBe(goldBefore) // 收获加的是作物不是金币

  // 刷新后：不再弹离线报告
  await page.reload()
  await expect(page.getByRole('dialog', { name: '离线报告' })).not.toBeVisible()
  await expect(page.getByRole('button', { name: /白萝卜地块|空地/ }).first()).toBeVisible()
})
