/** Store 层回归测试：经验结算（未升级也持久化）、收获入账、升级奖励与牧场解锁赠礼。 */

import { describe, expect, it, beforeEach } from 'vitest'
import { useGameStore } from '../store/gameStore'
import { toSaveGame } from '../store/actions'
import { createSave, makePlots, makePens } from '../game/initialState'
import { ANIMAL_BY_ID } from '../game/catalogs'
import { getDailyTasks } from '../game/questRules'
import type { SaveGame } from '../game/types'

const NOW = Date.now()

beforeEach(() => {
  localStorage.clear()
})

function saveWithMatureRadish(): SaveGame {
  const s = createSave(NOW, 42)
  const plots = makePlots(12, 12).map((p) => (p.index === 0 ? { ...p } : p))
  plots[0].crop = {
    instanceId: 'crop-0',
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
    rngSeed: 1,
  }
  return { ...s, farm: { plots, decor: Array(6).fill(null) } }
}

/** 收获后重新在 1 号地种一棵成熟白萝卜（模拟连续收获）。 */
function replantMatureRadish(): void {
  const s = useGameStore.getState()
  const plots = s.farm.plots.map((p, i) =>
    i === 0
      ? {
          ...p,
          crop: {
            instanceId: `crop-r-${Date.now()}`,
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
            rngSeed: 1,
          },
        }
      : p,
  )
  useGameStore.setState({ farm: { ...s.farm, plots } })
}

describe('收获与经验（FR-107/FR-303）', () => {
  it('收获增加经验并入库，未升级也保留经验', () => {
    localStorage.setItem('pocket-farm-save', JSON.stringify(saveWithMatureRadish()))
    useGameStore.getState().init()
    useGameStore.getState().harvest('plot-0')

    const s = useGameStore.getState()
    expect(s.player.exp).toBe(8) // 白萝卜收获经验
    expect(s.inventory.items.radish).toBe(6 - 0 + 4) // 初始 6 + 收获 4
    expect(s.farm.plots[0].crop).toBeNull()
    expect(s.stats.cropsHarvested).toBe(1)
  })

  it('连续收获触发升级并发放金币奖励', () => {
    localStorage.setItem('pocket-farm-save', JSON.stringify(saveWithMatureRadish()))
    useGameStore.getState().init()
    for (let i = 0; i < 10; i++) {
      replantMatureRadish()
      useGameStore.getState().harvest('plot-0')
    }
    const s = useGameStore.getState()
    expect(s.player.level).toBeGreaterThan(1)
    expect(s.player.exp).toBeGreaterThanOrEqual(0)
    // 升级奖励金币
    expect(s.player.gold).toBeGreaterThan(300)
  })

  it('升到 3 级解锁牧场并赠送鸡幼崽与饲料（FR-200）', () => {
    const s = { ...saveWithMatureRadish(), player: { name: '我', level: 2, exp: 100, gold: 300 } }
    localStorage.setItem('pocket-farm-save', JSON.stringify(s))
    useGameStore.getState().init()
    // 2 级需 140 经验：100 + 5×8 = 140 → 升 3 级解锁牧场
    for (let i = 0; i < 5; i++) {
      replantMatureRadish()
      useGameStore.getState().harvest('plot-0')
    }
    const st = useGameStore.getState()
    expect(st.ranch.unlocked).toBe(true)
    expect(st.ranch.pens[0].animal?.animalId).toBe('chicken')
    expect(st.inventory.items.feed).toBe(4 + 3) // 初始 4 + 赠礼 3
  })

  it('购买与出售原子更新（FR-301/302）', () => {
    localStorage.setItem('pocket-farm-save', JSON.stringify(saveWithMatureRadish()))
    useGameStore.getState().init()
    useGameStore.getState().buyItem('radish', 2) // 20 金币
    expect(useGameStore.getState().player.gold).toBe(280)
    expect(useGameStore.getState().inventory.items.radish).toBe(8)
    useGameStore.getState().sellItem('radish', 3) // +12
    expect(useGameStore.getState().player.gold).toBe(292)
    expect(useGameStore.getState().inventory.items.radish).toBe(5)
  })

  it('金币不足购买失败，存档不变化', () => {
    const s = { ...saveWithMatureRadish(), player: { name: '我', level: 1, exp: 0, gold: 5 } }
    localStorage.setItem('pocket-farm-save', JSON.stringify(s))
    useGameStore.getState().init()
    useGameStore.getState().buyItem('radish', 1)
    expect(useGameStore.getState().player.gold).toBe(5)
    expect(useGameStore.getState().inventory.items.radish).toBe(6)
  })

  it('toSaveGame 不包含 UI 字段', () => {
    localStorage.setItem('pocket-farm-save', JSON.stringify(saveWithMatureRadish()))
    useGameStore.getState().init()
    const saved = toSaveGame(useGameStore.getState())
    expect(saved).not.toHaveProperty('now')
    expect(saved).not.toHaveProperty('toasts')
  })
})

describe('P2 成就与每日任务（store 集成）', () => {
  it('播种/收获自动解锁成就并发放金币，重复操作不重复发奖', () => {
    localStorage.setItem('pocket-farm-save', JSON.stringify(saveWithMatureRadish()))
    useGameStore.getState().init()
    const store = useGameStore.getState()
    // 播种一次 → first-plant
    store.plant('plot-1', 'radish')
    let s = useGameStore.getState()
    expect(s.achievements.unlocked).toContain('first-plant')
    const goldAfterPlant = s.player.gold // 300 + 20
    expect(goldAfterPlant).toBe(320)
    // 再播种一次 → 不重复发奖
    useGameStore.getState().plant('plot-2', 'radish')
    s = useGameStore.getState()
    expect(s.player.gold).toBe(goldAfterPlant)
    expect(s.stats.cropsPlanted).toBe(2)
  })

  it('每日任务进度累积并可领取金币', () => {
    localStorage.setItem('pocket-farm-save', JSON.stringify(saveWithMatureRadish()))
    useGameStore.getState().init()
    const store = useGameStore.getState()
    store.plant('plot-1', 'radish')
    store.plant('plot-2', 'radish')
    store.plant('plot-3', 'radish')
    const s = useGameStore.getState()
    const plantTask = s.dailyTasks.dateKey
    // 找到今天的播种任务
    const taskId = getDailyTasks(s.dailyTasks.dateKey).find((t) => t.id === 'plant-crops')
    if (taskId) {
      expect((s.dailyTasks.progress['plant-crops'] ?? 0)).toBeGreaterThanOrEqual(3)
      const goldBefore = s.player.gold
      useGameStore.getState().claimTask('plant-crops')
      const after = useGameStore.getState()
      expect(after.player.gold).toBe(goldBefore + taskId.reward)
      expect(after.dailyTasks.claimed).toContain('plant-crops')
      void plantTask
    }
  })
})

describe('P2 繁殖与装饰（store 集成）', () => {
  function saveWithTwoChickens(): SaveGame {
    const s = { ...saveWithMatureRadish(), player: { ...saveWithMatureRadish().player, level: 3, gold: 1000 }, ranch: { unlocked: true, pens: makePens(6, 6) } }
    const t = ANIMAL_BY_ID.chicken
    const mk = (id: string) => ({
      instanceId: id,
      animalId: 'chicken',
      bornAt: NOW - t.growDurationMs * 2,
      adultAt: NOW - t.growDurationMs,
      lastFedAt: NOW,
      hungryAt: NOW + t.feedIntervalMs,
      escapeRiskAt: NOW + t.feedIntervalMs * 2,
      lastCollectedAt: NOW - t.produceDurationMs,
      dirtyAt: null,
      cleanedAt: null,
      manureProgress: 0,
      rngSeed: 1,
      breedCooldownAt: 0,
    })
    s.ranch.pens[0].animal = mk('c1')
    s.ranch.pens[1].animal = mk('c2')
    return s
  }

  it('繁殖扣除费用、幼崽入栏、父母冷却', () => {
    localStorage.setItem('pocket-farm-save', JSON.stringify(saveWithTwoChickens()))
    useGameStore.getState().init()
    const store = useGameStore.getState()
    const fee = Math.round(ANIMAL_BY_ID.chicken.babyCost * 0.3)
    const goldBefore = store.player.gold
    store.breed('pen-0')
    const s = useGameStore.getState()
    expect(s.player.gold).toBe(goldBefore - fee)
    expect(s.ranch.pens[2].animal?.animalId).toBe('chicken')
    expect(s.ranch.pens[0].animal!.breedCooldownAt).toBeGreaterThan(s.now)
  })

  it('装饰摆放与收回', () => {
    localStorage.setItem('pocket-farm-save', JSON.stringify(saveWithMatureRadish()))
    useGameStore.getState().init()
    const store = useGameStore.getState()
    store.buyItem('decor_tree', 1)
    expect(useGameStore.getState().inventory.items.decor_tree).toBe(1)
    useGameStore.getState().placeDecor(0, 'decor_tree')
    let s = useGameStore.getState()
    expect(s.farm.decor[0]?.itemId).toBe('decor_tree')
    expect(s.inventory.items.decor_tree).toBe(0)
    useGameStore.getState().removeDecor(0)
    s = useGameStore.getState()
    expect(s.farm.decor[0]).toBeNull()
    expect(s.inventory.items.decor_tree).toBe(1)
  })
})
