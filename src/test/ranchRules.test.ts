/** 牧场规则测试（SPEC §41：FR-202/203/205/206）。 */

import { describe, expect, it } from 'vitest'
import {
  breedAnimals,
  checkBreedable,
  cleanAnimal,
  collectProducts,
  createAnimal,
  feedAnimal,
  getAnimalAgeStage,
  getCollectableCycles,
  isDirty,
  isHungry,
  isSeverelyHungry,
} from '../game/ranchRules'
import { makePens } from '../game/initialState'
import { NORMAL_CONFIG } from '../game/config'
import { ANIMAL_BY_ID } from '../game/catalogs'
import type { AnimalInstance } from '../game/types'

const CHICKEN = ANIMAL_BY_ID.chicken // 成长 20min / 产蛋周期 10min / 喂养间隔 30min
const T0 = 2_000_000_000_000

function adultChicken(now = T0): AnimalInstance {
  return {
    instanceId: 'a1',
    animalId: 'chicken',
    bornAt: now - CHICKEN.growDurationMs,
    adultAt: now,
    lastFedAt: now,
    hungryAt: now + CHICKEN.feedIntervalMs,
    escapeRiskAt: now + CHICKEN.feedIntervalMs * 2,
    lastCollectedAt: now,
    dirtyAt: null,
    cleanedAt: null,
    manureProgress: 0,
    rngSeed: 1,
    breedCooldownAt: 0,
  }
}

describe('FR-202 年龄与饥饿叠加', () => {
  it('饥饿状态不改变年龄阶段', () => {
    const a = adultChicken()
    expect(getAnimalAgeStage(a, CHICKEN, T0)).toBe('adult')
    const hungry = { ...a, hungryAt: T0 - 1, escapeRiskAt: T0 + 60_000 }
    expect(isHungry(hungry, T0)).toBe(true)
    expect(getAnimalAgeStage(hungry, CHICKEN, T0)).toBe('adult')
    expect(isSeverelyHungry(hungry, T0 + 60_001)).toBe(true)
  })

  it('幼崽 <50%，成长 50%~100%', () => {
    const { animal } = createAnimal({ animalId: 'chicken', now: T0, config: NORMAL_CONFIG, seed: 7 })
    expect(getAnimalAgeStage(animal, CHICKEN, T0)).toBe('baby')
    expect(getAnimalAgeStage(animal, CHICKEN, T0 + CHICKEN.growDurationMs * 0.75)).toBe('growing')
    expect(getAnimalAgeStage(animal, CHICKEN, T0 + CHICKEN.growDurationMs)).toBe('adult')
  })
})

describe('FR-203 喂食', () => {
  it('饱食时拒绝浪费饲料', () => {
    const a = adultChicken()
    const r = feedAnimal(a, CHICKEN, { kind: 'feed' }, T0, NORMAL_CONFIG)
    expect(r.reason).toBe('not-hungry')
    expect(r.consumed).toBeNull()
  })

  it('喂食重置饥饿并缩短幼崽剩余成长', () => {
    const { animal } = createAnimal({ animalId: 'chicken', now: T0, config: NORMAL_CONFIG, seed: 7 })
    const hungryBaby = { ...animal, hungryAt: T0 } // 饿了的幼崽
    const r = feedAnimal(hungryBaby, CHICKEN, { kind: 'feed' }, T0, NORMAL_CONFIG)
    expect(r.reason).toBe('ok')
    expect(r.consumed).toEqual({ itemId: 'feed', amount: 1 })
    expect(r.animal.hungryAt).toBe(T0 + CHICKEN.feedIntervalMs)
    // 剩余成长 20min 缩短 10% = 2min
    expect(r.animal.adultAt).toBe(T0 + CHICKEN.growDurationMs - Math.round(CHICKEN.growDurationMs * 0.1))
  })

  it('指定作物饲料额外 +10% 加速（共 20%）', () => {
    const { animal } = createAnimal({ animalId: 'chicken', now: T0, config: NORMAL_CONFIG, seed: 7 })
    const hungryBaby = { ...animal, hungryAt: T0 }
    const r = feedAnimal(hungryBaby, CHICKEN, { kind: 'crop', cropId: 'corn' }, T0, NORMAL_CONFIG)
    expect(r.reason).toBe('ok')
    expect(r.animal.adultAt).toBe(T0 + CHICKEN.growDurationMs - Math.round(CHICKEN.growDurationMs * 0.2))
  })

  it('非偏爱作物拒绝', () => {
    const a = { ...adultChicken(), hungryAt: T0 }
    const r = feedAnimal(a, CHICKEN, { kind: 'crop', cropId: 'tomato' }, T0, NORMAL_CONFIG)
    expect(r.reason).toBe('bad-feed')
  })
})

describe('FR-205 产出', () => {
  it('最多累积 3 个完整周期', () => {
    const a = adultChicken()
    expect(getCollectableCycles(a, CHICKEN, T0 + 35 * 60_000, NORMAL_CONFIG)).toBe(3)
    expect(getCollectableCycles(a, CHICKEN, T0 + 25 * 60_000, NORMAL_CONFIG)).toBe(2)
  })

  it('饥饿期间产出速度减半', () => {
    // 饱食时 20min → 2 周期；前 10min 正常后开始饥饿 → 1 周期
    const a = { ...adultChicken(), hungryAt: T0 + 10 * 60_000 }
    expect(getCollectableCycles(a, CHICKEN, T0 + 20 * 60_000, NORMAL_CONFIG)).toBe(1)
  })

  it('严重饥饿暂停累计', () => {
    const a = { ...adultChicken(), hungryAt: T0 + 10 * 60_000, escapeRiskAt: T0 + 15 * 60_000 }
    // 正常段 [0,10min] = 1 周期；[10,15min] 半速 = 0.25 → 0
    expect(getCollectableCycles(a, CHICKEN, T0 + 60 * 60_000, NORMAL_CONFIG)).toBe(1)
  })

  it('脏污时产量 -25%（收取后变脏）', () => {
    const a = adultChicken(T0 - 20 * 60_000) // 成年且已产 2 周期
    const r = collectProducts(a, CHICKEN, T0, NORMAL_CONFIG)
    expect(r.cycles).toBe(2)
    expect(r.productAmount).toBe(4)
    expect(r.becameDirty).toBe(true)
    expect(isDirty(r.animal, T0)).toBe(true)
    // 变脏后再收 1 周期：2 × 0.75 = 1.5 → floor 1
    const r2 = collectProducts(r.animal, CHICKEN, T0 + 10 * 60_000, NORMAL_CONFIG)
    expect(r2.cycles).toBe(1)
    expect(r2.productAmount).toBe(1)
  })

  it('每 2 个周期获得 1 肥料，进度跨次累计', () => {
    // 饥饿时间推远，避免影响周期计算
    const a = { ...adultChicken(T0 - 20 * 60_000), hungryAt: T0 + 60 * 60_000, escapeRiskAt: T0 + 120 * 60_000 }
    const r1 = collectProducts(a, CHICKEN, T0, NORMAL_CONFIG)
    expect(r1.cycles).toBe(2)
    expect(r1.fertilizerAmount).toBe(1)
    expect(r1.animal.manureProgress).toBe(0)
    const r2 = collectProducts(r1.animal, CHICKEN, T0 + 20 * 60_000, NORMAL_CONFIG)
    expect(r2.cycles).toBe(2)
    expect(r2.fertilizerAmount).toBe(1)
    // 单个周期不产肥料：再收 1 周期 → floor((0+1)/2)=0
    const r3 = collectProducts(r2.animal, CHICKEN, T0 + 30 * 60_000, NORMAL_CONFIG)
    expect(r3.cycles).toBe(1)
    expect(r3.fertilizerAmount).toBe(0)
  })

  it('未成年的动物不产出', () => {
    const { animal } = createAnimal({ animalId: 'chicken', now: T0, config: NORMAL_CONFIG, seed: 7 })
    expect(getCollectableCycles(animal, CHICKEN, T0 + 5 * 60_000, NORMAL_CONFIG)).toBe(0)
  })
})

describe('P2 动物繁殖', () => {
  function twoAdultChickens(): ReturnType<typeof makePens> {
    const pens = makePens(6, 6)
    pens[0].animal = adultChicken()
    pens[1].animal = { ...adultChicken(), instanceId: 'a2' }
    return pens
  }

  it('两只成年同种 + 空闲栏位 → 可繁殖，费用 = 幼崽价 ×30%', () => {
    const pens = twoAdultChickens()
    const ranch = { unlocked: true, pens }
    const c = checkBreedable(ranch, 'pen-0', T0)
    expect(c.ok).toBe(true)
    expect(c.matePenId).toBe('pen-1')
    expect(c.freePenId).toBe('pen-2')
    expect(c.fee).toBe(Math.round(CHICKEN.babyCost * 0.3))
  })

  it('繁殖成功：幼崽入空闲栏位，父母进入冷却', () => {
    const ranch = { unlocked: true, pens: twoAdultChickens() }
    const r = breedAnimals(ranch, 'pen-0', T0, NORMAL_CONFIG, 99)
    expect(r.ok).toBe(true)
    expect(r.ranch.pens[2].animal?.animalId).toBe('chicken')
    expect(r.ranch.pens[2].animal?.adultAt).toBeGreaterThan(T0) // 幼崽
    const cooldown = T0 + CHICKEN.growDurationMs * 2
    expect(r.ranch.pens[0].animal!.breedCooldownAt).toBe(cooldown)
    expect(r.ranch.pens[1].animal!.breedCooldownAt).toBe(cooldown)
    // 冷却期内不能再繁殖
    expect(checkBreedable(r.ranch, 'pen-0', T0 + 1).reason).toBe('cooldown')
  })

  it('缺配对/未成年/空栏位均拒绝', () => {
    // 只有 1 只成年 → no-mate
    const onePen = makePens(6, 6)
    onePen[0].animal = adultChicken()
    expect(checkBreedable({ unlocked: true, pens: onePen }, 'pen-0', T0).reason).toBe('no-mate')
    // 幼崽不能繁殖
    const { animal: baby } = createAnimal({ animalId: 'chicken', now: T0, config: NORMAL_CONFIG, seed: 1 })
    const pensWithBaby = makePens(6, 6)
    pensWithBaby[0].animal = baby
    pensWithBaby[1].animal = { ...adultChicken(), instanceId: 'a2' }
    expect(checkBreedable({ unlocked: true, pens: pensWithBaby }, 'pen-0', T0).reason).toBe('not-adult')
    // 空栏位
    const pensEmpty = makePens(6, 0) // 0 个解锁栏位
    expect(checkBreedable({ unlocked: true, pens: pensEmpty }, 'pen-0', T0).reason).toBe('empty')
  })

  it('栏位满时提示 no-space', () => {
    const pens = twoAdultChickens().map((p, i) => (i >= 2 ? { ...p, animal: { ...adultChicken(), instanceId: `a${i}` } } : p))
    expect(checkBreedable({ unlocked: true, pens }, 'pen-0', T0).reason).toBe('no-space')
  })
})

describe('FR-204 清理', () => {
  it('清理有冷却，脏了才可清理', () => {
    const a = { ...adultChicken(), dirtyAt: T0, cleanedAt: null }
    const r1 = cleanAnimal(a, T0)
    expect(r1.reason).toBe('ok')
    expect(r1.animal.cleanedAt).toBe(T0)
    // 清理后已干净，再次点击 → not-dirty（按钮消失，天然防连点）
    expect(cleanAnimal(r1.animal, T0 + 1000).reason).toBe('not-dirty')
    // 清理后又变脏，且距上次清理不足 5 秒 → cooldown
    const redirtied = { ...r1.animal, dirtyAt: T0 + 2_000 }
    expect(cleanAnimal(redirtied, T0 + 3_000).reason).toBe('cooldown')
    expect(cleanAnimal({ ...redirtied, dirtyAt: T0 + 60_000, cleanedAt: T0 - 60_000 }, T0 + 60_000).reason).toBe('ok')
    expect(cleanAnimal({ ...a, dirtyAt: null }, T0).reason).toBe('not-dirty')
  })
})

