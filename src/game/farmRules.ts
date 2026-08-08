/** 农场规则（FR-101 ~ FR-108）。全部为纯函数，`now` 由调用方传入。 */

import type { CropInstance, CropStage, CropTemplate, FarmState, GameRuntimeConfig, PlotState } from './types'
import { CROP_BY_ID } from './catalogs'
import {
  FERTILIZE_YIELD_BONUS,
  PEST_YIELD_PENALTY,
  PEST_CHANCE,
  WATER_GROWTH_CUT,
  WEED_YIELD_PENALTY,
  WEED_CHANCE,
  realMs,
} from './config'
import { chance, range } from './random'

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v))
}

/** 生长进度 [0,1]（FR-102） */
export function getCropProgress(crop: CropInstance, now: number): number {
  const dur = crop.readyAt - crop.plantedAt
  if (dur <= 0) return 1
  return clamp((now - crop.plantedAt) / dur, 0, 1)
}

/** 阶段由时间戳推导，不持久化（FR-102） */
export function getCropStage(crop: CropInstance, now: number): CropStage {
  if (now >= crop.witherAt) return 'wilted'
  const p = getCropProgress(crop, now)
  if (p >= 1) return 'mature'
  if (p < 0.2) return 'sprout'
  if (p < 0.5) return 'seedling'
  return 'growing'
}

export function getRemainingMs(crop: CropInstance, now: number): number {
  return Math.max(0, crop.readyAt - now)
}

export function hasWeed(crop: CropInstance, now: number): boolean {
  return crop.weedScheduledAt !== null && crop.weedClearedAt === null && now >= crop.weedScheduledAt
}

export function hasPest(crop: CropInstance, now: number): boolean {
  return crop.pestScheduledAt !== null && crop.pestClearedAt === null && now >= crop.pestScheduledAt
}

export interface PlantResult {
  plot: PlotState
  crop: CropInstance
  nextSeed: number
}

/** 播种（FR-101）：写入 plantedAt/readyAt/witherAt，用持久化随机种子生成本轮杂草/虫害计划（FR-105）。 */
export function plantCrop(plot: PlotState, cropId: string, now: number, seed: number, config: GameRuntimeConfig): PlantResult {
  const template = CROP_BY_ID[cropId]
  const grow = realMs(template.growDurationMs, config)
  const grace = Math.max(
    Math.round(grow * 0.5),
    realMs(15 * 60_000, config), // 枯萎宽限期（FR-106）：max(生长×50%, 15 分钟)
  )
  let s = seed
  const weed = chance(s, WEED_CHANCE)
  s = weed.nextSeed
  const pest = chance(s, PEST_CHANCE)
  s = pest.nextSeed
  const weedRatio = range(s, 0.35, 0.8)
  s = weedRatio.nextSeed
  const pestRatio = range(s, 0.35, 0.8)
  s = pestRatio.nextSeed

  const crop: CropInstance = {
    instanceId: `crop-${now}-${cropId}-${s.toString(36)}`,
    cropId,
    plantedAt: now,
    readyAt: now + grow,
    witherAt: now + grow + grace,
    wateredAt: null,
    fertilizedAt: null,
    weedScheduledAt: weed.value ? now + Math.round(grow * weedRatio.value) : null,
    weedClearedAt: null,
    pestScheduledAt: pest.value ? now + Math.round(grow * pestRatio.value) : null,
    pestClearedAt: null,
    stolenAmount: 0,
    rngSeed: seed,
  }
  return { plot: { ...plot, crop }, crop, nextSeed: s }
}

export interface WaterResult {
  crop: CropInstance
  alreadyWatered: boolean
}

/** 浇水（FR-103）：每轮一次，剩余时间缩短 10%；修改 readyAt/witherAt，不动 plantedAt。 */
export function waterCrop(crop: CropInstance, now: number): WaterResult {
  if (crop.wateredAt !== null || now >= crop.readyAt) {
    return { crop, alreadyWatered: true }
  }
  const cut = Math.round((crop.readyAt - now) * WATER_GROWTH_CUT)
  return {
    crop: { ...crop, wateredAt: now, readyAt: crop.readyAt - cut, witherAt: crop.witherAt - cut },
    alreadyWatered: false,
  }
}

export interface FertilizeResult {
  crop: CropInstance
  alreadyFertilized: boolean
}

/** 施肥（FR-104）：每轮一次，标记 fertilizedAt。 */
export function fertilizeCrop(crop: CropInstance, now: number): FertilizeResult {
  if (crop.fertilizedAt !== null) return { crop, alreadyFertilized: true }
  return { crop: { ...crop, fertilizedAt: now }, alreadyFertilized: false }
}

export function clearWeed(crop: CropInstance, now: number): CropInstance {
  return { ...crop, weedClearedAt: now }
}

export function clearPest(crop: CropInstance, now: number): CropInstance {
  return { ...crop, pestClearedAt: now }
}

export interface HarvestResult {
  yieldAmount: number
  expGained: number
}

/** 收获结算（FR-107）：基础产量 → 施肥 → 杂草/虫害 → 被偷 → 至少为 1。 */
export function getCropHarvestResult(crop: CropInstance, template: CropTemplate, now: number): HarvestResult {
  if (getCropStage(crop, now) !== 'mature') return { yieldAmount: 0, expGained: 0 }
  let yieldAmount = template.baseYield
  if (crop.fertilizedAt !== null) {
    yieldAmount += Math.max(1, Math.floor(yieldAmount * FERTILIZE_YIELD_BONUS))
  }
  if (hasWeed(crop, now)) {
    yieldAmount -= Math.round(yieldAmount * WEED_YIELD_PENALTY)
  }
  if (hasPest(crop, now)) {
    yieldAmount -= Math.round(yieldAmount * PEST_YIELD_PENALTY)
  }
  yieldAmount -= crop.stolenAmount
  yieldAmount = Math.max(1, yieldAmount)
  return { yieldAmount, expGained: template.harvestExp }
}

/** 铲除（FR-108）：清空地块，不返还资源。 */
export function removeCrop(plot: PlotState): PlotState {
  return { ...plot, crop: null }
}

/** P2 装饰系统：摆放到院子装饰位（纯装饰，不占地块）。 */
export interface DecorResult {
  farm: FarmState
  ok: boolean
  reason: string
}

export function placeDecor(farm: FarmState, slotIndex: number, itemId: string, now: number): DecorResult {
  const slot = farm.decor[slotIndex]
  if (slotIndex < 0 || slotIndex >= farm.decor.length) return { farm, ok: false, reason: 'invalid-slot' }
  if (slot !== null) return { farm, ok: false, reason: 'occupied' }
  const decor = [...farm.decor]
  decor[slotIndex] = { itemId, placedAt: now }
  return { farm: { ...farm, decor }, ok: true, reason: 'ok' }
}

/** 移除装饰：放回仓库（道具不丢失）。返回被移除的 itemId。 */
export function removeDecor(farm: FarmState, slotIndex: number): { farm: FarmState; itemId: string | null } {
  const slot = farm.decor[slotIndex]
  if (!slot) return { farm, itemId: null }
  const decor = [...farm.decor]
  decor[slotIndex] = null
  return { farm: { ...farm, decor }, itemId: slot.itemId }
}
