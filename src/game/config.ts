import type { GameMode, GameRuntimeConfig } from './types'

/** 时间配置（PROJECT_SPEC.md §19）。业务配置时长通过 realMs 按 timeScale 换算为真实毫秒。 */
export const NORMAL_CONFIG: GameRuntimeConfig = {
  mode: 'normal',
  timeScale: 1,
  maxOfflineMs: 72 * 60 * 60 * 1000,
  uiTickMs: 1000,
}

export const FAST_CONFIG: GameRuntimeConfig = {
  mode: 'fast',
  timeScale: 60,
  maxOfflineMs: 72 * 60 * 60 * 1000,
  uiTickMs: 250,
}

export function getRuntimeConfig(mode: GameMode): GameRuntimeConfig {
  return mode === 'fast' ? FAST_CONFIG : NORMAL_CONFIG
}

/** 将"业务配置时长"按时间倍率换算为真实毫秒（快速模式下所有时长缩短）。 */
export function realMs(configuredMs: number, config: GameRuntimeConfig): number {
  return Math.max(1, Math.round(configuredMs / config.timeScale))
}

export const MIN_OFFLINE_SOCIAL_MS = 60_000 // 离线结算（偷/抓/逃走）最低离线时长
export const MAX_LEVEL = 20

/** 社交（FR-401/FR-402） */
export const MAX_STEALS_PER_DAY = 8
export const MAX_CATCHES_PER_DAY = 2
export const STEAL_COOLDOWN_MS = 5 * 60_000
export const CATCH_COOLDOWN_MS = 30 * 60_000
export const MAX_STOLEN_RATIO = 0.3 // 单块作物最多被偷 30%
export const OFFLINE_STOLEN_RATIO_CAP = 0.2 // 单次离线单块最多损失 20%

/** 牧场（FR-203/204/205/206） */
export const MAX_PRODUCT_CYCLES = 3
export const ESCAPE_CHANCE = 0.15
export const DIRTY_AFTER_CYCLES = 2 // 收取达到该周期数后变脏
export const DIRTY_YIELD_PENALTY = 0.25
export const CLEAN_COOLDOWN_MS = 5_000
export const FEED_GROWTH_BOOST = 0.1 // 通用饲料缩短剩余成长 10%
export const FEED_PREFERRED_EXTRA = 0.1 // 指定作物额外 +10%
export const HUNGRY_HALF_RATE = true // 饥饿期间产出速度减半

/** 农场（FR-103/104/105） */
export const WATER_GROWTH_CUT = 0.1
export const FERTILIZE_YIELD_BONUS = 0.25
export const WEED_YIELD_PENALTY = 0.15
export const PEST_YIELD_PENALTY = 0.15
export const WEED_CHANCE = 0.4
export const PEST_CHANCE = 0.35

/** 经验（FR-103/104/107/204） */
export const EXP_WATER = 2
export const EXP_FERTILIZE = 3
export const EXP_CLEAN = 5

/** P2 动物繁殖 */
export const BREED_FEE_RATIO = 0.3 // 繁殖费用 = 幼崽价 × 30%
export const BREED_COOLDOWN_FACTOR = 2 // 繁殖冷却 = 2 × 成长时长

/** P2 装饰系统 */
export const DECOR_SLOT_COUNT = 6

/** 首次生成存档的随机种子兜底（正常流程由时间派生） */
export function seedFromTime(now: number): number {
  return (Math.floor(now) ^ 0x9e3779b9) >>> 0
}
