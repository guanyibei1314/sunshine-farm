/** 农场规则测试（SPEC §41：FR-102/103/104/105/107/108）。 */

import { describe, expect, it } from 'vitest'
import {
  clearPest,
  clearWeed,
  fertilizeCrop,
  getCropHarvestResult,
  getCropProgress,
  getCropStage,
  placeDecor,
  plantCrop,
  removeCrop,
  removeDecor,
  waterCrop,
} from '../game/farmRules'
import { NORMAL_CONFIG } from '../game/config'
import { CROP_BY_ID } from '../game/catalogs'
import type { CropInstance, PlotState } from '../game/types'

const RADISH = CROP_BY_ID.radish // 5 分钟成熟
const T0 = 1_000_000_000_000

function emptyPlot(): PlotState {
  return { id: 'plot-0', index: 0, unlocked: true, crop: null }
}

function planted(seed = 42): { plot: PlotState; crop: CropInstance } {
  const r = plantCrop(emptyPlot(), 'radish', T0, seed, NORMAL_CONFIG)
  return { plot: r.plot, crop: r.crop }
}

describe('FR-102 阶段边界', () => {
  it('0%/20%/50%/100%/枯萎边界正确', () => {
    const { crop } = planted()
    const grow = RADISH.growDurationMs // 300_000
    const witherGrace = Math.max(grow * 0.5, 15 * 60_000) // 15 分钟
    expect(crop.readyAt).toBe(T0 + grow)
    expect(crop.witherAt).toBe(T0 + grow + witherGrace)

    expect(getCropStage(crop, T0)).toBe('sprout')
    expect(getCropStage(crop, T0 + grow * 0.2)).toBe('seedling')
    expect(getCropStage(crop, T0 + grow * 0.5)).toBe('growing')
    expect(getCropStage(crop, T0 + grow)).toBe('mature')
    expect(getCropStage(crop, T0 + grow + witherGrace)).toBe('wilted')
    expect(getCropProgress(crop, T0 + grow * 0.5)).toBeCloseTo(0.5)
  })
})

describe('FR-103 浇水', () => {
  it('只生效一次，缩短剩余时间 10%，不修改 plantedAt', () => {
    const { crop } = planted()
    const mid = T0 + RADISH.growDurationMs * 0.5
    const r1 = waterCrop(crop, mid)
    expect(r1.alreadyWatered).toBe(false)
    expect(r1.crop.readyAt).toBe(crop.readyAt - Math.round((crop.readyAt - mid) * 0.1))
    expect(r1.crop.plantedAt).toBe(crop.plantedAt)
    const r2 = waterCrop(r1.crop, mid + 1000)
    expect(r2.alreadyWatered).toBe(true)
    expect(r2.crop.readyAt).toBe(r1.crop.readyAt)
  })

  it('成熟后浇水无收益', () => {
    const { crop } = planted()
    const r = waterCrop(crop, crop.readyAt + 1)
    expect(r.alreadyWatered).toBe(true)
  })
})

describe('FR-104 施肥', () => {
  it('只生效一次，产量 +25% 且至少 +1', () => {
    const { crop } = planted()
    const f1 = fertilizeCrop(crop, T0)
    expect(f1.alreadyFertilized).toBe(false)
    const f2 = fertilizeCrop(f1.crop, T0)
    expect(f2.alreadyFertilized).toBe(true)
    // radish 4 → 4 + max(1, floor(1)) = 5
    const mature = { ...f1.crop, readyAt: T0, witherAt: T0 + 60_000, plantedAt: T0 - 60_000 }
    expect(getCropHarvestResult(mature, RADISH, T0).yieldAmount).toBe(5)
  })
})

describe('FR-105 杂草/虫害', () => {
  function withEvents(): CropInstance {
    return {
      ...planted().crop,
      readyAt: T0 - 1,
      witherAt: T0 + 60_000,
      plantedAt: T0 - 300_000,
      weedScheduledAt: T0 - 10_000,
      pestScheduledAt: T0 - 10_000,
    }
  }

  it('未处理时各 -15% 且叠加，最终至少为 1', () => {
    // 4 + 1(施肥) = 5 → 杂草 5-1=4 → 虫害 4-1=3
    const crop = { ...withEvents(), fertilizedAt: T0 }
    expect(getCropHarvestResult(crop, RADISH, T0).yieldAmount).toBe(3)
  })

  it('处理后立即移除负面状态', () => {
    const c1 = clearWeed(withEvents(), T0)
    expect(getCropHarvestResult(c1, RADISH, T0).yieldAmount).toBe(3) // 虫害仍在：4-1
    const c2 = clearPest(c1, T0)
    expect(getCropHarvestResult(c2, RADISH, T0).yieldAmount).toBe(4)
  })

  it('产量下限为 1', () => {
    const crop = { ...withEvents(), stolenAmount: 99 }
    expect(getCropHarvestResult(crop, RADISH, T0).yieldAmount).toBe(1)
  })
})

describe('FR-107 收获结算顺序', () => {
  it('基础 → 施肥 → 杂草/虫害 → 被偷，至少 1', () => {
    const crop: CropInstance = {
      ...planted().crop,
      plantedAt: T0 - 300_000,
      readyAt: T0 - 1,
      witherAt: T0 + 60_000,
      fertilizedAt: T0 - 60_000,
      weedScheduledAt: T0 - 10_000,
      stolenAmount: 1,
    }
    // 4 + 1 = 5 → 杂草 -1 = 4 → 被偷 1 = 3
    expect(getCropHarvestResult(crop, RADISH, T0)).toEqual({ yieldAmount: 3, expGained: 8 })
  })

  it('未成熟不结算', () => {
    const { crop } = planted()
    expect(getCropHarvestResult(crop, RADISH, T0).yieldAmount).toBe(0)
  })
})

describe('FR-108 铲除', () => {
  it('不返还资源（只清空地块）', () => {
    const { plot } = planted()
    const cleared = removeCrop(plot)
    expect(cleared.crop).toBeNull()
    expect(cleared.id).toBe('plot-0')
  })
})

describe('P2 装饰系统', () => {
  it('摆放占用空位、移除放回、占用与越界拒绝', () => {
    const farm = { plots: [], decor: Array(6).fill(null) }
    const r1 = placeDecor(farm, 0, 'decor_tree', T0)
    expect(r1.ok).toBe(true)
    expect(r1.farm.decor[0]).toEqual({ itemId: 'decor_tree', placedAt: T0 })
    expect(placeDecor(r1.farm, 0, 'decor_path', T0).reason).toBe('occupied')
    expect(placeDecor(r1.farm, 99, 'decor_path', T0).reason).toBe('invalid-slot')
    const removed = removeDecor(r1.farm, 0)
    expect(removed.itemId).toBe('decor_tree')
    expect(removed.farm.decor[0]).toBeNull()
    expect(removeDecor(removed.farm, 0).itemId).toBeNull()
  })
})

describe('随机计划（§25）', () => {
  it('相同种子重载后复现相同杂草/虫害计划', () => {
    const a = plantCrop(emptyPlot(), 'radish', T0, 12345, NORMAL_CONFIG)
    const b = plantCrop(emptyPlot(), 'radish', T0, 12345, NORMAL_CONFIG)
    expect(a.crop.weedScheduledAt).toBe(b.crop.weedScheduledAt)
    expect(a.crop.pestScheduledAt).toBe(b.crop.pestScheduledAt)
    expect(a.nextSeed).toBe(b.nextSeed)
  })
})
