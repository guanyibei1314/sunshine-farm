/** 离线引擎测试（SPEC §41：72h 封顶、时间倒退、幂等、报告一次性消费、种子复现）。 */

import { describe, expect, it, beforeEach } from 'vitest'
import { calculateOfflineChanges } from '../game/offlineEngine'
import { NORMAL_CONFIG } from '../game/config'
import { createSave, makePlots, makePens } from '../game/initialState'
import { ANIMAL_BY_ID } from '../game/catalogs'
import { chance } from '../game/random'
import type { AnimalInstance, SaveGame } from '../game/types'
import { useGameStore } from '../store/gameStore'
import { toSaveGame } from '../store/actions'

const NOW = 3_000_000_000_000

function baseSave(): SaveGame {
  const s = createSave(NOW - 60_000, 42)
  return s
}

/** 在 1 号地种一棵已成熟作物，2 号地种一棵已成熟作物 */
function withMatureCrops(s: SaveGame): SaveGame {
  const plots = makePlots(12, 12).map((p, i) => {
    if (i === 0 || i === 1) {
      return {
        ...p,
        crop: {
          instanceId: `crop-${i}`,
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
          rngSeed: i,
        },
      }
    }
    return p
  })
  return { ...s, farm: { plots, decor: Array(6).fill(null) } }
}

/** 严重饥饿的成年鸡（栏位 0/1） */
function withStarvingAnimals(s: SaveGame, seeds: number[]): SaveGame {
  const pens = makePens(6, 6).map((p, i) => {
    if (seeds[i] !== undefined) {
      const a: AnimalInstance = {
        instanceId: `animal-${i}`,
        animalId: 'chicken',
        bornAt: NOW - ANIMAL_BY_ID.chicken.growDurationMs * 2,
        adultAt: NOW - ANIMAL_BY_ID.chicken.growDurationMs,
        lastFedAt: NOW - 3_600_000,
        hungryAt: NOW - 60_000,
        escapeRiskAt: NOW - 1,
        lastCollectedAt: NOW - 3_600_000,
        dirtyAt: null,
        cleanedAt: null,
        manureProgress: 0,
        rngSeed: seeds[i],
        breedCooldownAt: 0,
      }
      return { ...p, animal: a }
    }
    return p
  })
  return { ...s, ranch: { ...s.ranch, unlocked: true, pens } }
}

describe('§24.3 离线时间', () => {
  it('72 小时封顶生效', () => {
    const s = { ...baseSave(), lastSeenAt: NOW - 100 * 3_600_000 }
    const r = calculateOfflineChanges(s, s.lastSeenAt, NOW, NORMAL_CONFIG, 1)
    expect(r.report!.from).toBe(NOW - NORMAL_CONFIG.maxOfflineMs)
    expect(r.report!.notes.some((n) => n.includes('72'))).toBe(true)
  })

  it('时间倒退按 0 处理，不产生报告与事件', () => {
    const s = { ...baseSave(), lastSeenAt: NOW + 3_600_000 }
    const r = calculateOfflineChanges(s, s.lastSeenAt, NOW, NORMAL_CONFIG, 1)
    expect(r.report).toBeNull()
    expect(r.plotStolen).toHaveLength(0)
    expect(r.escapedAnimalIds).toHaveLength(0)
  })

  it('短间隔（在线检查点）不产生报告', () => {
    const s = { ...withMatureCrops(baseSave()), lastSeenAt: NOW - 30_000 }
    const r = calculateOfflineChanges(s, s.lastSeenAt, NOW, NORMAL_CONFIG, 1)
    expect(r.report).toBeNull()
  })
})

describe('幂等与种子复现（§24.3、§25）', () => {
  it('相同输入两次结算结果完全一致', () => {
    const s = withMatureCrops({ ...baseSave(), lastSeenAt: NOW - 2 * 3_600_000 })
    const a = calculateOfflineChanges(s, s.lastSeenAt, NOW, NORMAL_CONFIG, 123)
    const b = calculateOfflineChanges(s, s.lastSeenAt, NOW, NORMAL_CONFIG, 123)
    expect(a).toEqual(b)
    expect(a.nextSeed).toBe(b.nextSeed)
  })
})

describe('FR-403 离线被偷', () => {
  it('最多影响 2 块地，单块 ≤20%，且不重复偷同区间', () => {
    const s = withMatureCrops({ ...baseSave(), lastSeenAt: NOW - 2 * 3_600_000 })
    const r = calculateOfflineChanges(s, s.lastSeenAt, NOW, NORMAL_CONFIG, 99)
    expect(r.plotStolen.length).toBeLessThanOrEqual(2)
    for (const st of r.plotStolen) {
      // radish 基础 4：单块最多 floor(4*0.2)=1，且累计不超过 floor(4*0.3)=1
      expect(st.addedStolen).toBeGreaterThanOrEqual(1)
      expect(st.addedStolen).toBeLessThanOrEqual(1)
    }
    // 同一区间重复结算（纯函数）不产生额外偷取
    const r2 = calculateOfflineChanges(s, s.lastSeenAt, NOW, NORMAL_CONFIG, 99)
    expect(r2.plotStolen).toEqual(r.plotStolen)
  })
})

describe('FR-206 逃走', () => {
  it('单次离线最多逃走 1 只', () => {
    // 找两个必然逃走的种子
    const successSeeds: number[] = []
    for (let seed = 1; seed < 10_000 && successSeeds.length < 2; seed++) {
      if (chance(seed, 0.15).value) successSeeds.push(seed)
    }
    expect(successSeeds.length).toBe(2)
    const s = withStarvingAnimals({ ...baseSave(), lastSeenAt: NOW - 3_600_000 }, [successSeeds[0], successSeeds[1]])
    const r = calculateOfflineChanges(s, s.lastSeenAt, NOW, NORMAL_CONFIG, 1)
    expect(r.escapedAnimalIds).toHaveLength(1)
    expect(r.animalSeedUpdates.length).toBeGreaterThanOrEqual(1)
  })

  it('判定会推进种子（下一次结算重新判定）', () => {
    const failSeed = (() => {
      for (let seed = 1; seed < 10_000; seed++) {
        if (!chance(seed, 0.15).value) return seed
      }
      return 1
    })()
    const s = withStarvingAnimals({ ...baseSave(), lastSeenAt: NOW - 3_600_000 }, [failSeed])
    const r = calculateOfflineChanges(s, s.lastSeenAt, NOW, NORMAL_CONFIG, 1)
    expect(r.escapedAnimalIds).toHaveLength(0)
    expect(r.animalSeedUpdates[0].rngSeed).not.toBe(failSeed)
  })

  it('严重饥饿前无逃走风险', () => {
    const s = withStarvingAnimals({ ...baseSave(), lastSeenAt: NOW - 3_600_000 }, [1])
    const pens = s.ranch.pens.map((p) =>
      p.animal ? { ...p, animal: { ...p.animal, escapeRiskAt: NOW + 3_600_000 } } : p,
    )
    const safe = { ...s, ranch: { ...s.ranch, pens } }
    const r = calculateOfflineChanges(safe, safe.lastSeenAt, NOW, NORMAL_CONFIG, 1)
    expect(r.escapedAnimalIds).toHaveLength(0)
  })
})

describe('离线报告一次性消费（§24.4）', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('报告只展示一次，关闭后刷新不重复弹', () => {
    // 构造 2 小时前最后在线的存档
    const s = withMatureCrops({ ...baseSave(), lastSeenAt: Date.now() - 2 * 3_600_000 })
    localStorage.setItem('pocket-farm-save', JSON.stringify(s))

    const store = useGameStore.getState()
    store.init()
    expect(useGameStore.getState().pendingOfflineReport).not.toBeNull()
    useGameStore.getState().dismissReport()
    expect(useGameStore.getState().pendingOfflineReport).toBeNull()

    // 模拟刷新：重新 init，lastSeenAt 已推进 → 不再产生报告
    localStorage.setItem('pocket-farm-save', JSON.stringify(toSaveGame(useGameStore.getState())))
    useGameStore.getState().init()
    expect(useGameStore.getState().pendingOfflineReport).toBeNull()
  })
})
