/** 离线引擎（§24、FR-206、FR-403）。纯函数：
 *  - elapsed = clamp(now - lastSeenAt, 0, maxOfflineMs)，时间倒退按 0 处理；
 *  - 结果一次性消费：store 应用后更新 lastSeenAt 与 rngSeed，同区间重复结算不改变状态；
 *  - 随机事件使用持久化种子，重载后结果可复现。 */

import type { EntityId, GameRuntimeConfig, OfflineReport, SaveGame } from './types'
import { ANIMAL_BY_ID, CROP_BY_ID } from './catalogs'
import { ESCAPE_CHANCE, MAX_STOLEN_RATIO, MIN_OFFLINE_SOCIAL_MS, OFFLINE_STOLEN_RATIO_CAP } from './config'
import { getCropHarvestResult, getCropStage } from './farmRules'
import { getAnimalAgeStage, getCollectableCycles, isSeverelyHungry } from './ranchRules'
import { chance, nextInt, range } from './random'

export interface OfflineChanges {
  report: OfflineReport | null
  /** 玩家作物被偷（plotId → 新增偷取量） */
  plotStolen: Array<{ plotId: string; addedStolen: number }>
  /** 逃走的玩家动物（栏位清空） */
  escapedAnimalIds: EntityId[]
  /** 被邻居抓走的玩家动物（栏位清空） */
  caughtAnimalIds: EntityId[]
  /** 判定过逃走风险的动物更新后的种子 */
  animalSeedUpdates: Array<{ instanceId: string; rngSeed: number }>
  nextSeed: number
}

export function calculateOfflineChanges(
  save: SaveGame,
  from: number,
  to: number,
  config: GameRuntimeConfig,
  seed: number,
): OfflineChanges {
  const empty: OfflineChanges = {
    report: null,
    plotStolen: [],
    escapedAnimalIds: [],
    caughtAnimalIds: [],
    animalSeedUpdates: [],
    nextSeed: seed,
  }

  const elapsed = Math.min(Math.max(to - from, 0), config.maxOfflineMs)
  if (elapsed <= 0) return empty

  // 短时间（在线期间的 30 秒检查点）只推进 lastSeenAt，不产生报告与损失事件
  if (elapsed < MIN_OFFLINE_SOCIAL_MS) return empty

  const report: OfflineReport = {
    from: to - elapsed,
    to,
    maturedCropCount: 0,
    collectableProductCount: 0,
    animalsBecameHungry: 0,
    animalsEscaped: [],
    stolenCrops: [],
    caughtAnimals: [],
    notes: [],
  }
  if (to - from > config.maxOfflineMs) report.notes.push(`离线超过 ${config.maxOfflineMs / 3_600_000} 小时，按上限结算`)

  const plotStolen: OfflineChanges['plotStolen'] = []
  const escapedAnimalIds: EntityId[] = []
  const caughtAnimalIds: EntityId[] = []
  const animalSeedUpdates: OfflineChanges['animalSeedUpdates'] = []
  let s = seed

  // 统计：离线期间成熟的作物、可收取产物、开始饥饿的动物
  for (const plot of save.farm.plots) {
    const crop = plot.crop
    if (!crop) continue
    if (crop.readyAt > report.from && crop.readyAt <= report.to) report.maturedCropCount++
  }
  for (const pen of save.ranch.pens) {
    const a = pen.animal
    if (!a) continue
    const t = ANIMAL_BY_ID[a.animalId]
    if (getCollectableCycles(a, t, report.to, config) > 0) report.collectableProductCount++
    if (a.hungryAt > report.from && a.hungryAt <= report.to) report.animalsBecameHungry++
  }

  // NPC 偷玩家成熟作物（FR-403）：最多 2 块，单块 ≤20%，至少保留 1
  const mature = save.farm.plots
    .map((p) => p.crop && p.crop)
    .filter((c): c is NonNullable<typeof c> => c !== null && getCropStage(c, report.to) === 'mature')
  const stealCandidates = [...mature]
  for (let i = 0; i < 2 && stealCandidates.length > 0; i++) {
    const pickIdx = nextInt(s, 0, stealCandidates.length - 1)
    s = pickIdx.nextSeed
    const crop = stealCandidates[pickIdx.value]
    stealCandidates.splice(pickIdx.value, 1)
    const template = CROP_BY_ID[crop.cropId]
    const totalYield = getCropHarvestResult(crop, template, report.to).yieldAmount
    const sessionCap = Math.max(1, Math.floor(totalYield * OFFLINE_STOLEN_RATIO_CAP))
    const globalCap = Math.max(1, Math.floor(totalYield * MAX_STOLEN_RATIO))
    const remaining = Math.max(0, globalCap - crop.stolenAmount)
    if (remaining <= 0) continue
    const ratio = range(s, 0.1, 0.2)
    s = ratio.nextSeed
    const amount = Math.min(Math.max(1, Math.floor(totalYield * ratio.value)), sessionCap, remaining)
    if (amount <= 0) continue
    const plot = save.farm.plots.find((p) => p.crop?.instanceId === crop.instanceId)
    if (plot) {
      plotStolen.push({ plotId: plot.id, addedStolen: amount })
      report.stolenCrops.push({ cropName: template.name, amount })
    }
  }

  // 玩家动物逃走（FR-206）：严重饥饿才有风险；每只每次结算最多判定一次；单次最多逃走 1 只
  for (const pen of save.ranch.pens) {
    const a = pen.animal
    if (!a) continue
    if (report.to < a.escapeRiskAt) continue
    const roll = chance(a.rngSeed, ESCAPE_CHANCE)
    animalSeedUpdates.push({ instanceId: a.instanceId, rngSeed: roll.nextSeed })
    if (roll.value) {
      escapedAnimalIds.push(a.instanceId)
      report.animalsEscaped.push({ animalName: ANIMAL_BY_ID[a.animalId].name, penIndex: pen.index })
      break // 单次离线最多逃走 1 只
    }
  }

  // NPC 抓玩家动物（FR-403）：最多 1 只；新购买或最近 30 分钟内喂养的受保护
  const PROTECTED_MS = 30 * 60_000
  const catchable = save.ranch.pens
    .map((p) => p.animal)
    .filter((a): a is NonNullable<typeof a> => {
      if (!a) return false
      const t = ANIMAL_BY_ID[a.animalId]
      return (
        getAnimalAgeStage(a, t, report.to) === 'adult' &&
        !isSeverelyHungry(a, report.to) &&
        a.bornAt <= report.to - PROTECTED_MS &&
        a.lastFedAt <= report.to - PROTECTED_MS
      )
    })
  if (catchable.length > 0) {
    const pickIdx = nextInt(s, 0, catchable.length - 1)
    s = pickIdx.nextSeed
    const animal = catchable[pickIdx.value]
    caughtAnimalIds.push(animal.instanceId)
    report.caughtAnimals.push({ animalName: ANIMAL_BY_ID[animal.animalId].name })
  }

  return {
    report,
    plotStolen,
    escapedAnimalIds,
    caughtAnimalIds,
    animalSeedUpdates,
    nextSeed: s,
  }
}
