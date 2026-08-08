/** 牧场规则（FR-200 ~ FR-207）。全部为纯函数，`now` 由调用方传入。 */

import type {
  AnimalAgeStage,
  AnimalInstance,
  AnimalTemplate,
  GameRuntimeConfig,
  EntityId,
  PenState,
  RanchState,
} from './types'
import { ANIMAL_BY_ID } from './catalogs'
import {
  BREED_COOLDOWN_FACTOR,
  BREED_FEE_RATIO,
  CLEAN_COOLDOWN_MS,
  DIRTY_AFTER_CYCLES,
  DIRTY_YIELD_PENALTY,
  FEED_GROWTH_BOOST,
  FEED_PREFERRED_EXTRA,
  MAX_PRODUCT_CYCLES,
  realMs,
} from './config'

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v))
}

/** 年龄进度 [0,1] */
export function getAnimalAgeProgress(animal: AnimalInstance, _template: AnimalTemplate, now: number): number {
  const dur = animal.adultAt - animal.bornAt
  if (dur <= 0) return 1
  return clamp((now - animal.bornAt) / dur, 0, 1)
}

/** 年龄阶段（FR-202）：幼崽 <50%，成长 50%~100%，成年 >=100%。 */
export function getAnimalAgeStage(animal: AnimalInstance, template: AnimalTemplate, now: number): AnimalAgeStage {
  const p = getAnimalAgeProgress(animal, template, now)
  if (p >= 1) return 'adult'
  if (p < 0.5) return 'baby'
  return 'growing'
}

/** 饥饿是叠加状态（FR-202），不替代年龄阶段。 */
export function isHungry(animal: AnimalInstance, now: number): boolean {
  return now >= animal.hungryAt
}

export function isSeverelyHungry(animal: AnimalInstance, now: number): boolean {
  return now >= animal.escapeRiskAt
}

export function isDirty(animal: AnimalInstance, _now: number): boolean {
  return animal.dirtyAt !== null && (animal.cleanedAt === null || animal.cleanedAt < animal.dirtyAt)
}

export type FeedType = { kind: 'feed' } | { kind: 'crop'; cropId: EntityId }

export interface FeedResult {
  animal: AnimalInstance
  consumed: { itemId: EntityId; amount: number } | null
  reason: 'ok' | 'not-hungry' | 'bad-feed'
}

/** 喂食（FR-203）：重置饥饿；幼崽/成长阶段缩短剩余成长；饱食时不允许浪费饲料。 */
export function feedAnimal(animal: AnimalInstance, template: AnimalTemplate, feed: FeedType, now: number, config: GameRuntimeConfig): FeedResult {
  if (now < animal.hungryAt) return { animal, consumed: null, reason: 'not-hungry' }

  let consumed: { itemId: EntityId; amount: number } | null
  let boost = FEED_GROWTH_BOOST
  if (feed.kind === 'feed') {
    consumed = { itemId: 'feed', amount: 1 }
  } else {
    if (!template.preferredCropIds.includes(feed.cropId)) return { animal, consumed: null, reason: 'bad-feed' }
    consumed = { itemId: feed.cropId, amount: 1 }
    boost += FEED_PREFERRED_EXTRA
  }

  const interval = realMs(template.feedIntervalMs, config)
  let a: AnimalInstance = {
    ...animal,
    lastFedAt: now,
    hungryAt: now + interval,
    escapeRiskAt: now + interval * 2,
  }
  if (getAnimalAgeStage(animal, template, now) !== 'adult') {
    const cut = Math.round((a.adultAt - now) * boost)
    a = { ...a, adultAt: a.adultAt - cut }
  }
  return { animal: a, consumed, reason: 'ok' }
}

/** 可收取的完整产出周期数（FR-205）：
 *  成年且未逃走；严重饥饿暂停累计；普通饥饿速度减半；最多 3 个周期。 */
export function getCollectableCycles(animal: AnimalInstance, template: AnimalTemplate, now: number, config: GameRuntimeConfig): number {
  if (getAnimalAgeStage(animal, template, now) !== 'adult') return 0
  const start = Math.max(animal.adultAt, animal.lastCollectedAt)
  const end = Math.min(now, animal.escapeRiskAt) // 严重饥饿期间暂停累计
  if (end <= start) return 0
  const dur = realMs(template.produceDurationMs, config)
  let cycles = 0
  const seg1End = Math.min(end, animal.hungryAt)
  if (seg1End > start) cycles += Math.floor((seg1End - start) / dur)
  const seg2Start = Math.max(start, animal.hungryAt)
  if (end > seg2Start) cycles += Math.floor((end - seg2Start) / (dur * 2)) // 饥饿期间速度减半
  return Math.min(MAX_PRODUCT_CYCLES, cycles)
}

export interface CollectResult {
  animal: AnimalInstance
  productItemId: EntityId
  productAmount: number
  fertilizerAmount: number
  cycles: number
  becameDirty: boolean
}

/** 收取（FR-205）：统一结算所有已完成周期；每 2 个周期得 1 肥料；收取多周期后可能变脏。 */
export function collectProducts(animal: AnimalInstance, template: AnimalTemplate, now: number, config: GameRuntimeConfig): CollectResult {
  const cycles = getCollectableCycles(animal, template, now, config)
  let amount = cycles * template.yieldPerCycle
  const dirty = isDirty(animal, now)
  if (dirty) amount = Math.max(1, Math.floor(amount * (1 - DIRTY_YIELD_PENALTY)))
  const manure = animal.manureProgress + cycles
  const becameDirty = !dirty && cycles >= DIRTY_AFTER_CYCLES
  return {
    productItemId: template.productItemId,
    productAmount: amount,
    fertilizerAmount: Math.floor(manure / 2),
    cycles,
    becameDirty,
    animal: {
      ...animal,
      lastCollectedAt: now,
      manureProgress: manure % 2,
      dirtyAt: becameDirty ? now : animal.dirtyAt,
    },
  }
}

export interface CleanResult {
  animal: AnimalInstance
  reason: 'ok' | 'not-dirty' | 'cooldown'
}

/** 清理（FR-204）：免费但有短交互冷却，防止连点。 */
export function cleanAnimal(animal: AnimalInstance, now: number): CleanResult {
  if (!isDirty(animal, now)) return { animal, reason: 'not-dirty' }
  if (animal.cleanedAt !== null && now - animal.cleanedAt < CLEAN_COOLDOWN_MS) return { animal, reason: 'cooldown' }
  return { animal: { ...animal, cleanedAt: now }, reason: 'ok' }
}

/** 创建新动物实例（购买/解锁赠礼/抓取共用）。 */
export interface NewAnimalInput {
  animalId: string
  now: number
  config: GameRuntimeConfig
  seed: number
  /** 直接以成年状态进入（抓取 FR-402） */
  asAdult?: boolean
}

export function createAnimal(input: NewAnimalInput): { animal: AnimalInstance; nextSeed: number } {
  const template = ANIMAL_BY_ID[input.animalId]
  const grow = realMs(template.growDurationMs, input.config)
  const interval = realMs(template.feedIntervalMs, input.config)
  const bornAt = input.now
  const adultAt = input.asAdult ? input.now : bornAt + grow
  return {
    animal: {
      instanceId: `animal-${input.now}-${input.animalId}-${input.seed.toString(36)}`,
      animalId: input.animalId,
      bornAt,
      adultAt,
      lastFedAt: input.now,
      hungryAt: input.asAdult ? input.now + Math.round(interval / 2) : bornAt + interval, // 抓取的动物半饱食
      escapeRiskAt: bornAt + interval * 2,
      lastCollectedAt: input.now,
      dirtyAt: null,
      cleanedAt: null,
      manureProgress: 0,
      rngSeed: input.seed,
      breedCooldownAt: 0,
    },
    nextSeed: (input.seed * 1103515245 + 12345) >>> 0,
  }
}

/** 主动移除动物（FR-207）：不返还成本；有未领取产物时调用方需额外提示。 */
export function removeAnimal(pen: PenState): PenState {
  return { ...pen, animal: null }
}

/** P2 动物繁殖：两只成年同种 + 空闲栏位 + 冷却结束 → 产幼崽。
 *  父母进入繁殖冷却；费用 = 幼崽价 × BREED_FEE_RATIO。 */
export interface BreedCheck {
  ok: boolean
  reason: string
  matePenId: string | null
  freePenId: string | null
  fee: number
}

export function checkBreedable(ranch: RanchState, penId: string, now: number): BreedCheck {
  const pen = ranch.pens.find((p) => p.id === penId)
  const animal = pen?.animal
  if (!animal) return { ok: false, reason: 'empty', matePenId: null, freePenId: null, fee: 0 }
  const template = ANIMAL_BY_ID[animal.animalId]
  if (getAnimalAgeStage(animal, template, now) !== 'adult') return { ok: false, reason: 'not-adult', matePenId: null, freePenId: null, fee: 0 }
  if (now < animal.breedCooldownAt) return { ok: false, reason: 'cooldown', matePenId: null, freePenId: null, fee: 0 }

  const mate = ranch.pens.find(
    (p) => p.id !== penId && p.animal !== null && p.animal.animalId === animal.animalId && now >= p.animal.breedCooldownAt && getAnimalAgeStage(p.animal, template, now) === 'adult',
  )
  if (!mate?.animal) return { ok: false, reason: 'no-mate', matePenId: null, freePenId: null, fee: 0 }
  const freePen = ranch.pens.find((p) => p.unlocked && p.animal === null)
  if (!freePen) return { ok: false, reason: 'no-space', matePenId: mate.id, freePenId: null, fee: 0 }
  return { ok: true, reason: 'ok', matePenId: mate.id, freePenId: freePen.id, fee: Math.max(1, Math.round(template.babyCost * BREED_FEE_RATIO)) }
}

export interface BreedResult {
  ranch: RanchState
  baby: AnimalInstance
  fee: number
  ok: boolean
  reason: string
  nextSeed: number
}

export function breedAnimals(ranch: RanchState, penId: string, now: number, config: GameRuntimeConfig, seed: number): BreedResult {
  const check = checkBreedable(ranch, penId, now)
  if (!check.ok || !check.freePenId || !check.matePenId) {
    return { ranch, baby: null as never, fee: check.fee, ok: false, reason: check.reason, nextSeed: seed }
  }
  const parent = ranch.pens.find((p) => p.id === penId)!.animal!
  const cooldown = now + realMs(ANIMAL_BY_ID[parent.animalId].growDurationMs * BREED_COOLDOWN_FACTOR, config)
  const created = createAnimal({ animalId: parent.animalId, now, config, seed })
  const pens = ranch.pens.map((p) => {
    if (p.id === penId || p.id === check.matePenId) {
      return p.animal ? { ...p, animal: { ...p.animal, breedCooldownAt: cooldown } } : p
    }
    if (p.id === check.freePenId) return { ...p, animal: created.animal }
    return p
  })
  return { ranch: { ...ranch, pens }, baby: created.animal, fee: check.fee, ok: true, reason: 'ok', nextSeed: created.nextSeed }
}
