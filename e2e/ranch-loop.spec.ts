/** E2E-002 牧场闭环：3 级存档 → 喂食 → 快速模式成长 → 收蛋 → 出售。 */

import { expect, test } from '@playwright/test'
import { makePens } from '../src/game/initialState'
import { makeSave, SAVE_KEY } from './helpers'

test('喂食成长 → 收蛋 → 出售', async ({ page }) => {
  const now = Date.now()
  const chicken = {
    instanceId: 'animal-0',
    animalId: 'chicken',
    bornAt: now,
    adultAt: now + 20_000, // 快速模式 20 分钟 → 20 秒
    lastFedAt: now,
    hungryAt: now, // 饥饿 → 可直接喂食
    escapeRiskAt: now + 60_000,
    lastCollectedAt: now,
    dirtyAt: null,
    cleanedAt: null,
    manureProgress: 0,
    rngSeed: 1,
    breedCooldownAt: 0,
  }
  const save = makeSave({
    player: { name: '我', level: 3, exp: 0, gold: 500 },
    ranch: {
      unlocked: true,
      pens: [{ id: 'pen-0', index: 0, unlocked: true, animal: chicken }, ...makePens(6, 2).slice(1)],
    },
    inventory: { items: { radish: 6, feed: 5, fertilizer: 1, pesticide: 2 } },
  })
  await page.addInitScript(([key, value]) => localStorage.setItem(key, value), [SAVE_KEY, JSON.stringify(save)])

  await page.goto('/')
  // 牧场已解锁（3 级）
  await page.getByRole('button', { name: /牧场/ }).click()
  await expect(page.getByText('我的牧场')).toBeVisible()
  await expect(page.getByRole('button', { name: '鸡栏位' })).toBeVisible()

  // 喂食
  await page.getByRole('button', { name: '鸡栏位' }).click()
  const sheet = page.getByRole('dialog', { name: '鸡' })
  await sheet.getByRole('button', { name: '🌾 喂食' }).click()
  await sheet.getByRole('button', { name: /通用饲料/ }).click()
  await page.keyboard.press('Escape') // 关闭栏位抽屉

  // 快速模式成长：喂食后剩余 ~18 秒
  await page.getByRole('button', { name: '鸡栏位' }).click()
  await expect(page.getByRole('button', { name: '🧺 收取产物' })).toBeVisible({ timeout: 40_000 })
  await page.getByRole('button', { name: '🧺 收取产物' }).click()

  // 鸡蛋入库（周期数由收取时机决定，至少 1 批）+ 肥料
  await page.keyboard.press('Escape')
  await page.getByLabel('仓库').click()
  const inv = page.getByRole('dialog', { name: '仓库' })
  await expect(inv.getByText('鸡蛋')).toBeVisible()

  // 出售 1 个鸡蛋：500 + 150(成就:牧场主) + 6 = 656
  await inv.getByRole('button', { name: '出售1个鸡蛋' }).click()
  await expect(page.getByText('🪙656')).toBeVisible()
})
