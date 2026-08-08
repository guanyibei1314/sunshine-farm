/** 邻居与社交规则（FR-400 ~ FR-403、§26 每日重置）。纯函数。 */

import type {
  AnimalInstance,
  GameRuntimeConfig,
  NeighborState,
  PenState,
  PlotState,
  SocialState,
} from './types'
import { ANIMAL_BY_ID, ANIMAL_TEMPLATES, CROP_BY_ID, CROP_TEMPLATES } from './catalogs'
import {
  CATCH_COOLDOWN_MS,
  MAX_CATCHES_PER_DAY,
  MAX_STEALS_PER_DAY,
  MAX_STOLEN_RATIO,
  STEAL_COOLDOWN_MS,
  realMs,
} from './config'
import { getCropHarvestResult, getCropStage } from './farmRules'
import { getAnimalAgeStage, isSeverelyHungry, createAnimal } from './ranchRules'
import { makePlots, makePens, TOTAL_PLOTS, TOTAL_PENS } from './initialState'
import { plotsUnlockedAt, pensUnlockedAt } from './economyRules'
import { nextRandom, pick, range } from './random'

/** 本地日期键 YYYY-MM-DD（§26，不使用 24 小时制）。 */
export function getDateKey(now: number): string {
  const d = new Date(now)
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${mm}-${dd}`
}

/** 每日重置（§26）：日期变化时清零计数；同日重复调用不重置。 */
export function resetDailyIfNeeded(social: SocialState, now: number): SocialState {
  const key = getDateKey(now)
  if (social.daily.dateKey === key) return social
  return {
    ...social,
    daily: { dateKey: key, steals: 0, catches: 0, caughtFromNeighborIds: [] },
  }
}

export interface StealResult {
  ok: boolean
  reason: string
  amount: number
  social: SocialState
  plot: PlotState
  nextSeed: number
}

/** 偷菜（FR-401）：10%~20% 剩余产量，至少 1 最多 3；单块累计最多被偷 30%。 */
export function stealCrop(
  neighbor: NeighborState,
  plotIndex: number,
  now: number,
  social: SocialState,
): StealResult {
  const s = resetDailyIfNeeded(social, now)
  if (s.daily.steals >= MAX_STEALS_PER_DAY) return fail('daily-limit', s, neighbor, plotIndex, neighbor.rngSeed)
  if (now < s.cooldowns.stealReadyAt) return fail('cooldown', s, neighbor, plotIndex, neighbor.rngSeed)

  const plot = neighbor.farm.plots[plotIndex]
  const crop = plot?.crop
  if (!crop) return fail('empty', s, neighbor, plotIndex, neighbor.rngSeed)
  if (getCropStage(crop, now) !== 'mature') return fail('not-mature', s, neighbor, plotIndex, neighbor.rngSeed)

  const template = CROP_BY_ID[crop.cropId]
  const totalYield = getCropHarvestResult(crop, template, now).yieldAmount
  const maxStealable = Math.max(1, Math.floor(totalYield * MAX_STOLEN_RATIO))
  const remaining = maxStealable - crop.stolenAmount
  if (remaining <= 0) return fail('nothing-left', s, neighbor, plotIndex, neighbor.rngSeed)

  const r = range(neighbor.rngSeed, 0.1, 0.2)
  const amount = Math.min(Math.max(1, Math.round(totalYield * r.value)), 3, remaining)
  if (amount <= 0) return fail('nothing-left', s, neighbor, plotIndex, r.nextSeed)

  return {
    ok: true,
    reason: 'ok',
    amount,
    nextSeed: r.nextSeed,
    social: {
      ...s,
      daily: { ...s.daily, steals: s.daily.steals + 1 },
      cooldowns: { ...s.cooldowns, stealReadyAt: now + STEAL_COOLDOWN_MS },
    },
    plot: { ...plot, crop: { ...crop, stolenAmount: crop.stolenAmount + amount } },
  }
}

function fail(reason: string, social: SocialState, neighbor: NeighborState, plotIndex: number, seed: number): StealResult {
  return { ok: false, reason, amount: 0, social, plot: neighbor.farm.plots[plotIndex], nextSeed: seed }
}

export interface CatchResult {
  ok: boolean
  reason: string
  animal: AnimalInstance | null
  social: SocialState
  pen: PenState
  neighborRngSeed: number
}

/** 抓动物（FR-402）：每日 2 次、冷却 30 分钟、每邻居每天 1 只、邻居保留最低保护数量。
 *  成功时邻居栏位由新的随机成年动物补位（FR-400 邻居保持稳定状态）。 */
export function catchAnimal(
  neighbor: NeighborState,
  penIndex: number,
  now: number,
  social: SocialState,
  config: GameRuntimeConfig,
): CatchResult {
  const s = resetDailyIfNeeded(social, now)
  const base: Omit<CatchResult, 'ok' | 'reason' | 'animal'> = {
    social: s,
    pen: neighbor.ranch.pens[penIndex],
    neighborRngSeed: neighbor.rngSeed,
  }
  if (s.daily.catches >= MAX_CATCHES_PER_DAY) return { ...base, ok: false, reason: 'daily-limit', animal: null }
  if (now < s.cooldowns.catchReadyAt) return { ...base, ok: false, reason: 'cooldown', animal: null }
  if (s.daily.caughtFromNeighborIds.includes(neighbor.id)) return { ...base, ok: false, reason: 'neighbor-limit', animal: null }

  const pen = neighbor.ranch.pens[penIndex]
  const animal = pen?.animal
  if (!animal) return { ...base, ok: false, reason: 'empty', animal: null }
  const template = ANIMAL_BY_ID[animal.animalId]
  if (getAnimalAgeStage(animal, template, now) !== 'adult') return { ...base, ok: false, reason: 'not-adult', animal: null }
  if (isSeverelyHungry(animal, now)) return { ...base, ok: false, reason: 'severe-hungry', animal: null }
  const animalCount = neighbor.ranch.pens.filter((p) => p.animal !== null).length
  if (animalCount <= 1) return { ...base, ok: false, reason: 'protected', animal: null }

  const created = createAnimal({ animalId: animal.animalId, now, config, seed: neighbor.rngSeed, asAdult: true })
  const replacement = createAnimal({ animalId: animal.animalId, now, config, seed: created.nextSeed, asAdult: true })

  return {
    ok: true,
    reason: 'ok',
    animal: created.animal,
    neighborRngSeed: replacement.nextSeed,
    social: {
      ...s,
      daily: {
        ...s.daily,
        catches: s.daily.catches + 1,
        caughtFromNeighborIds: [...s.daily.caughtFromNeighborIds, neighbor.id],
      },
      cooldowns: { ...s.cooldowns, catchReadyAt: now + CATCH_COOLDOWN_MS },
    },
    pen: { ...pen, animal: replacement.animal },
  }
}

/** 首次创建存档时生成 4 个邻居（FR-400）：固定 ID/名称/头像/等级，农场和牧场由时间戳推进。 */
export function generateNeighbors(
  seed: number,
  now: number,
  config: GameRuntimeConfig,
): { neighbors: NeighborState[]; nextSeed: number } {
  const defs = [
    { id: 'n1', name: '阿土伯', avatar: '👨‍🌾', level: 8 },
    { id: 'n2', name: '花婶', avatar: '👩‍🌾', level: 12 },
    { id: 'n3', name: '铁蛋', avatar: '👦', level: 5 },
    { id: 'n4', name: '小美', avatar: '👧', level: 15 },
  ]
  let s = seed
  const neighbors: NeighborState[] = []
  for (const def of defs) {
    const r = nextRandom(s)
    s = r.nextSeed
    const nSeed = Math.floor(r.value * 0xffffffff) >>> 0
    neighbors.push({
      id: def.id,
      name: def.name,
      avatar: def.avatar,
      level: def.level,
      farm: makeNeighborFarm(nSeed, now, config, def.level),
      ranch: makeNeighborRanch(nSeed, now, config, def.level),
      rngSeed: nSeed,
    })
  }
  return { neighbors, nextSeed: s }
}

function makeNeighborFarm(seed: number, now: number, config: GameRuntimeConfig, level: number) {
  const plots = makePlots(TOTAL_PLOTS, Math.min(TOTAL_PLOTS, plotsUnlockedAt(level)))
  const crops = CROP_TEMPLATES.filter((c) => c.unlockLevel <= level)
  // 3 块地：成熟 / 生长中 / 发芽，其余空地
  const idxMature = pick(seed, [0, 1, 3, 4, 6, 7])
  const matureCrop = pick(idxMature.nextSeed, crops)
  const idxGrowing = pick(matureCrop.nextSeed, [2, 5, 8, 9])
  const growingCrop = pick(idxGrowing.nextSeed, crops)
  const idxSprout = pick(growingCrop.nextSeed, [0, 2, 5, 10, 11])
  const sproutCrop = pick(idxSprout.nextSeed, crops)

  for (const p of plots) {
    if (p.index === idxMature.value) {
      const grow = realMs(matureCrop.value.growDurationMs, config)
      const grace = Math.max(Math.round(grow * 0.5), realMs(15 * 60_000, config))
      p.crop = {
        instanceId: `n-crop-${p.id}`,
        cropId: matureCrop.value.id,
        plantedAt: now - grow + realMs(2 * 60_000, config),
        readyAt: now - realMs(2 * 60_000, config),
        witherAt: now - realMs(2 * 60_000, config) + grace,
        wateredAt: null,
        fertilizedAt: null,
        weedScheduledAt: now - realMs(60_000, config), // 带杂草的成熟作物（风味）
        weedClearedAt: null,
        pestScheduledAt: null,
        pestClearedAt: null,
        stolenAmount: 0,
        rngSeed: 0,
      }
    } else if (p.index === idxGrowing.value) {
      const grow = realMs(growingCrop.value.growDurationMs, config)
      p.crop = {
        instanceId: `n-crop-${p.id}`,
        cropId: growingCrop.value.id,
        plantedAt: now - Math.round(grow * 0.45),
        readyAt: now + Math.round(grow * 0.55),
        witherAt: now + Math.round(grow * 0.55) + Math.max(Math.round(grow * 0.5), realMs(15 * 60_000, config)),
        wateredAt: null,
        fertilizedAt: null,
        weedScheduledAt: null,
        weedClearedAt: null,
        pestScheduledAt: null,
        pestClearedAt: null,
        stolenAmount: 0,
        rngSeed: 0,
      }
    } else if (p.index === idxSprout.value) {
      const grow = realMs(sproutCrop.value.growDurationMs, config)
      p.crop = {
        instanceId: `n-crop-${p.id}`,
        cropId: sproutCrop.value.id,
        plantedAt: now - Math.round(grow * 0.1),
        readyAt: now + Math.round(grow * 0.9),
        witherAt: now + Math.round(grow * 0.9) + Math.max(Math.round(grow * 0.5), realMs(15 * 60_000, config)),
        wateredAt: null,
        fertilizedAt: null,
        weedScheduledAt: null,
        weedClearedAt: null,
        pestScheduledAt: null,
        pestClearedAt: null,
        stolenAmount: 0,
        rngSeed: 0,
      }
    }
  }
  return { plots, decor: Array(6).fill(null) }
}

function makeNeighborRanch(seed: number, now: number, config: GameRuntimeConfig, level: number) {
  const unlocked = level >= 3
  const pens = makePens(TOTAL_PENS, unlocked ? pensUnlockedAt(level) : 0)
  if (!unlocked) return { unlocked, pens }
  const animals = ANIMAL_TEMPLATES.filter((a) => a.unlockLevel <= level)
  const count = Math.min(3, pensUnlockedAt(level))
  for (let i = 0; i < count; i++) {
    const r = pick(seed, animals)
    seed = r.nextSeed
    const t = r.value
    const grow = realMs(t.growDurationMs, config)
    const interval = realMs(t.feedIntervalMs, config)
    const produce = realMs(t.produceDurationMs, config)
    pens[i].animal = {
      instanceId: `n-animal-${pens[i].id}`,
      animalId: t.id,
      bornAt: now - grow * 2,
      adultAt: now - grow,
      lastFedAt: now - grow,
      hungryAt: now + interval,
      escapeRiskAt: now + interval * 2,
      lastCollectedAt: now - produce * 2, // 已累计 2 个周期（风味展示）
      dirtyAt: null,
      cleanedAt: null,
      manureProgress: 0,
      rngSeed: 0,
      breedCooldownAt: 0,
    }
  }
  return { unlocked, pens }
}

/** 邻居的动物/作物可交互状态（供 UI 使用）。 */
export function neighborHasStealable(neighbor: NeighborState, now: number): boolean {
  return neighbor.farm.plots.some((p) => p.crop !== null && getCropStage(p.crop, now) === 'mature' && p.crop.stolenAmount < Math.max(1, Math.floor(getCropHarvestResult(p.crop, CROP_BY_ID[p.crop.cropId], now).yieldAmount * MAX_STOLEN_RATIO)))
}

export function neighborHasCatchable(neighbor: NeighborState, now: number): boolean {
  const count = neighbor.ranch.pens.filter((p) => p.animal !== null).length
  if (count <= 1) return false
  return neighbor.ranch.pens.some((p) => {
    if (!p.animal) return false
    const t = ANIMAL_BY_ID[p.animal.animalId]
    return getAnimalAgeStage(p.animal, t, now) === 'adult' && !isSeverelyHungry(p.animal, now)
  })
}
