/** 派生状态选择器（供 UI 使用，不包含任何规则逻辑）。 */

import type { FarmState, GameRuntimeConfig, NeighborState, RanchState, SaveGame } from './types'
import { ANIMAL_BY_ID, CROP_BY_ID } from './catalogs'
import { getCropHarvestResult, getCropProgress, getCropStage, getRemainingMs, hasPest, hasWeed } from './farmRules'
import {
  getAnimalAgeProgress,
  getAnimalAgeStage,
  getCollectableCycles,
  isDirty,
  isHungry,
  isSeverelyHungry,
} from './ranchRules'
import { neighborHasCatchable, neighborHasStealable } from './socialRules'

export interface PlotView {
  stage: ReturnType<typeof getCropStage>
  progress: number
  remainingMs: number
  weed: boolean
  pest: boolean
  harvestYield: number
  harvestExp: number
  wilted: boolean
}

export function getPlotView(save: SaveGame, index: number, now: number): PlotView | null {
  const plot = save.farm.plots[index]
  const crop = plot.crop
  if (!crop) return null
  const template = CROP_BY_ID[crop.cropId]
  const stage = getCropStage(crop, now)
  const result = getCropHarvestResult(crop, template, now)
  return {
    stage,
    progress: getCropProgress(crop, now),
    remainingMs: getRemainingMs(crop, now),
    weed: hasWeed(crop, now),
    pest: hasPest(crop, now),
    harvestYield: result.yieldAmount,
    harvestExp: result.expGained,
    wilted: stage === 'wilted',
  }
}

export interface AnimalView {
  ageStage: ReturnType<typeof getAnimalAgeStage>
  ageProgress: number
  hungry: boolean
  severeHungry: boolean
  dirty: boolean
  collectableCycles: number
  productAmount: number
  fertilizerReady: number
}

export function getAnimalView(ranch: RanchState, index: number, now: number, config: GameRuntimeConfig): AnimalView | null {
  const animal = ranch.pens[index]?.animal
  if (!animal) return null
  const t = ANIMAL_BY_ID[animal.animalId]
  const cycles = getCollectableCycles(animal, t, now, config)
  return {
    ageStage: getAnimalAgeStage(animal, t, now),
    ageProgress: getAnimalAgeProgress(animal, t, now),
    hungry: isHungry(animal, now),
    severeHungry: isSeverelyHungry(animal, now),
    dirty: isDirty(animal, now),
    collectableCycles: cycles,
    productAmount: cycles * t.yieldPerCycle,
    fertilizerReady: Math.floor((animal.manureProgress + cycles) / 2),
  }
}

export function countMaturePlots(farm: FarmState, now: number): number {
  return farm.plots.filter((p) => p.crop !== null && getCropStage(p.crop, now) === 'mature').length
}

export function countAdultAnimals(ranch: RanchState, now: number): number {
  return ranch.pens.filter((p) => p.animal !== null && p.animal.adultAt <= now).length
}

export interface NeighborSummary {
  id: string
  name: string
  avatar: string
  level: number
  stealable: boolean
  catchable: boolean
  maturePlots: number
  animals: number
}

export function summarizeNeighbor(n: NeighborState, now: number): NeighborSummary {
  return {
    id: n.id,
    name: n.name,
    avatar: n.avatar,
    level: n.level,
    stealable: neighborHasStealable(n, now),
    catchable: neighborHasCatchable(n, now),
    maturePlots: countMaturePlots(n.farm, now),
    animals: n.ranch.pens.filter((p) => p.animal !== null).length,
  }
}
