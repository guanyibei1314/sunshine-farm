/** 社交规则测试（SPEC §41：偷菜上限、每日计数、抓动物、日期重置）。 */

import { describe, expect, it } from 'vitest'
import {
  catchAnimal,
  generateNeighbors,
  getDateKey,
  resetDailyIfNeeded,
  stealCrop,
} from '../game/socialRules'
import { NORMAL_CONFIG, MAX_STEALS_PER_DAY, MAX_CATCHES_PER_DAY } from '../game/config'
import { makePlots, makePens } from '../game/initialState'
import { ANIMAL_BY_ID } from '../game/catalogs'
import type { NeighborState, SaveGame, SocialState } from '../game/types'
import { createSave } from '../game/initialState'

const NOW = 4_000_000_000_000

function social(dateKey = getDateKey(NOW)): SocialState {
  return {
    neighbors: [],
    daily: { dateKey, steals: 0, catches: 0, caughtFromNeighborIds: [] },
    cooldowns: { stealReadyAt: 0, catchReadyAt: 0 },
  }
}

/** 一块地：成熟白萝卜（基础产量 4） */
function neighborWithMatureRadish(seed = 5): NeighborState {
  const plots = makePlots(12, 12)
  plots[0].crop = {
    instanceId: 'n-crop-0',
    cropId: 'radish',
    plantedAt: NOW - 600_000,
    readyAt: NOW - 10_000,
    witherAt: NOW + 3_600_000,
    wateredAt: null,
    fertilizedAt: null,
    weedScheduledAt: null,
    weedClearedAt: null,
    pestScheduledAt: null,
    pestClearedAt: null,
    stolenAmount: 0,
    rngSeed: 0,
  }
  return {
    id: 'n1',
    name: '阿土伯',
    avatar: '👨‍🌾',
    level: 8,
    farm: { plots, decor: Array(6).fill(null) },
    ranch: { unlocked: true, pens: makePens(6, 6) },
    rngSeed: seed,
  }
}

function neighborWithAdultChicken(seed = 5): NeighborState {
  const n = neighborWithMatureRadish(seed)
  const pens = makePens(6, 6)
  const t = ANIMAL_BY_ID.chicken
  pens[0].animal = {
    instanceId: 'n-animal-0',
    animalId: 'chicken',
    bornAt: NOW - t.growDurationMs * 2,
    adultAt: NOW - t.growDurationMs,
    lastFedAt: NOW - 3_600_000,
    hungryAt: NOW + 3_600_000,
    escapeRiskAt: NOW + 7_200_000,
    lastCollectedAt: NOW - 3_600_000,
    dirtyAt: null,
    cleanedAt: null,
    manureProgress: 0,
    rngSeed: 0,
    breedCooldownAt: 0,
  }
  pens[1].animal = {
    ...pens[0].animal!,
    instanceId: 'n-animal-1',
  }
  return { ...n, ranch: { unlocked: true, pens } }
}

describe('FR-401 偷菜', () => {
  it('单块最多被偷 30%（白萝卜最多 1 个），之后 nothing-left', () => {
    const n = neighborWithMatureRadish(1)
    const r1 = stealCrop(n, 0, NOW, social())
    expect(r1.ok).toBe(true)
    expect(r1.amount).toBe(1) // floor(4×0.3)=1，剩余 0
    // 冷却已过、作物已记录被偷的情况下再偷 → nothing-left
    const r2 = stealCrop(
      { ...n, rngSeed: r1.nextSeed, farm: { plots: n.farm.plots.map((p, i) => (i === 0 ? r1.plot : p)), decor: n.farm.decor } },
      0,
      NOW,
      { ...r1.social, cooldowns: { stealReadyAt: 0, catchReadyAt: 0 } },
    )
    expect(r2.ok).toBe(false)
    expect(r2.reason).toBe('nothing-left')
  })

  it('每日最多 8 次', () => {
    const n = neighborWithMatureRadish(2)
    const s = { ...social(), daily: { ...social().daily, steals: MAX_STEALS_PER_DAY } }
    const r = stealCrop(n, 0, NOW, s)
    expect(r.ok).toBe(false)
    expect(r.reason).toBe('daily-limit')
  })

  it('冷却与未成熟作物拒绝', () => {
    const n = neighborWithMatureRadish(3)
    const cooling = { ...social(), cooldowns: { stealReadyAt: NOW + 60_000, catchReadyAt: 0 } }
    expect(stealCrop(n, 0, NOW, cooling).reason).toBe('cooldown')
    expect(stealCrop(n, 1, NOW, social()).reason).toBe('empty')
    // 未成熟作物（发芽中）
    const growing = makePlots(12, 12)
    growing[2].crop = {
      ...n.farm.plots[0].crop!,
      instanceId: 'grow',
      plantedAt: NOW,
      readyAt: NOW + 300_000,
      witherAt: NOW + 1_200_000,
    }
    const n2 = { ...n, farm: { plots: growing, decor: n.farm.decor } }
    expect(stealCrop(n2, 2, NOW, social()).reason).toBe('not-mature')
  })

  it('成功偷取计入每日计数并刷新冷却', () => {
    const n = neighborWithMatureRadish(4)
    const r = stealCrop(n, 0, NOW, social())
    expect(r.social.daily.steals).toBe(1)
    expect(r.social.cooldowns.stealReadyAt).toBe(NOW + 5 * 60_000)
  })
})

describe('FR-402 抓动物', () => {
  it('每日最多 2 次、每邻居每天 1 次', () => {
    const n = neighborWithAdultChicken()
    const r1 = catchAnimal(n, 0, NOW, social(), NORMAL_CONFIG)
    expect(r1.ok).toBe(true)
    expect(r1.animal?.animalId).toBe('chicken')
    expect(r1.social.daily.catches).toBe(1)
    expect(r1.social.daily.caughtFromNeighborIds).toContain('n1')

    // 同邻居再抓（冷却已过）→ neighbor-limit
    const r2 = catchAnimal(
      { ...n, rngSeed: r1.neighborRngSeed },
      1,
      NOW,
      { ...r1.social, cooldowns: { stealReadyAt: 0, catchReadyAt: 0 } },
      NORMAL_CONFIG,
    )
    expect(r2.reason).toBe('neighbor-limit')

    // 每日上限
    const s3 = { ...social(), daily: { ...social().daily, catches: MAX_CATCHES_PER_DAY } }
    expect(catchAnimal(n, 0, NOW, s3, NORMAL_CONFIG).reason).toBe('daily-limit')
  })

  it('成年且邻居保留最低保护数量才可抓', () => {
    const n = neighborWithAdultChicken()
    const oneOnly = { ...n, ranch: { ...n.ranch, pens: n.ranch.pens.map((p, i) => (i === 1 ? { ...p, animal: null } : p)) } }
    expect(catchAnimal(oneOnly, 0, NOW, social(), NORMAL_CONFIG).reason).toBe('protected')
    expect(catchAnimal(n, 2, NOW, social(), NORMAL_CONFIG).reason).toBe('empty')
    // 幼崽不可抓
    const baby = makePens(6, 6)
    baby[0].animal = {
      instanceId: 'baby',
      animalId: 'chicken',
      bornAt: NOW,
      adultAt: NOW + ANIMAL_BY_ID.chicken.growDurationMs,
      lastFedAt: NOW,
      hungryAt: NOW + 3_600_000,
      escapeRiskAt: NOW + 7_200_000,
      lastCollectedAt: NOW,
      dirtyAt: null,
      cleanedAt: null,
      manureProgress: 0,
      rngSeed: 0,
      breedCooldownAt: 0,
    }
    const n2 = { ...n, ranch: { ...n.ranch, pens: baby } }
    expect(catchAnimal(n2, 0, NOW, social(), NORMAL_CONFIG).reason).toBe('not-adult')
  })

  it('成功抓取：新动物成年半饱食入栏，邻居补位，冷却生效', () => {
    const n = neighborWithAdultChicken()
    const r = catchAnimal(n, 0, NOW, social(), NORMAL_CONFIG)
    const caught = r.animal!
    expect(caught.adultAt).toBe(NOW)
    expect(caught.hungryAt).toBe(NOW + Math.round(ANIMAL_BY_ID.chicken.feedIntervalMs / 2)) // 半饱食
    expect(caught.lastCollectedAt).toBe(NOW) // 无待收产物
    expect(r.pen.animal).not.toBeNull() // 邻居补位
    expect(r.social.cooldowns.catchReadyAt).toBe(NOW + 30 * 60_000)
  })
})

describe('§26 每日重置', () => {
  it('日期变化重置计数；同日重复刷新不重置', () => {
    const s = social('2026-01-01')
    const nextDay = resetDailyIfNeeded({ ...s, daily: { ...s.daily, steals: 5, catches: 2, caughtFromNeighborIds: ['n1'] } }, new Date(2026, 0, 2).getTime())
    expect(nextDay.daily.steals).toBe(0)
    expect(nextDay.daily.catches).toBe(0)
    expect(nextDay.daily.caughtFromNeighborIds).toEqual([])
    expect(nextDay.daily.dateKey).toBe('2026-01-02')
    // 同日再调用不重置
    const again = resetDailyIfNeeded(nextDay, new Date(2026, 0, 2, 12).getTime())
    expect(again.daily.steals).toBe(0)
    expect(again.daily.dateKey).toBe('2026-01-02')
  })
})

describe('FR-400 邻居生成', () => {
  it('首次生成 4 个固定邻居，相同种子结果一致', () => {
    const a = generateNeighbors(777, NOW, NORMAL_CONFIG)
    const b = generateNeighbors(777, NOW, NORMAL_CONFIG)
    expect(a.neighbors).toHaveLength(4)
    expect(a.neighbors.map((n) => n.id)).toEqual(['n1', 'n2', 'n3', 'n4'])
    expect(a.neighbors.map((n) => n.name)).toEqual(['阿土伯', '花婶', '铁蛋', '小美'])
    expect(a.neighbors).toEqual(b.neighbors)
    expect(a.nextSeed).toBe(b.nextSeed)
  })

  it('邻居农场有可偷的成熟作物', () => {
    const { neighbors } = generateNeighbors(777, NOW, NORMAL_CONFIG)
    const hasMature = neighbors.some((n) => n.farm.plots.some((p) => p.crop !== null && p.crop.readyAt <= NOW && NOW < p.crop.witherAt))
    expect(hasMature).toBe(true)
  })

  it('邻居牧场有成年动物可抓', () => {
    const { neighbors } = generateNeighbors(1, NOW, NORMAL_CONFIG)
    const hasAdult = neighbors.some((n) => n.ranch.pens.some((p) => p.animal !== null && p.animal.adultAt <= NOW))
    expect(hasAdult).toBe(true)
  })
})

describe('存档生成', () => {
  it('初始状态符合 §15', () => {
    const s: SaveGame = createSave(NOW, 1)
    expect(s.player).toEqual({ name: '我', level: 1, exp: 0, gold: 300 })
    expect(s.inventory.items.radish).toBe(6)
    expect(s.inventory.items.fertilizer).toBe(1)
    expect(s.inventory.items.pesticide).toBe(2)
    expect(s.inventory.items.feed).toBe(4)
    expect(s.farm.plots.filter((p) => p.unlocked)).toHaveLength(6)
    expect(s.ranch.pens.filter((p) => p.unlocked)).toHaveLength(2)
  })
})
