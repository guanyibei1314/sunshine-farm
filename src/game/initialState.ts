/** 初始状态（PROJECT_SPEC.md §15）。 */

import type { FarmState, PlotState, RanchState, SaveGame } from './types'
import { DECOR_SLOT_COUNT } from './config'

export const TOTAL_PLOTS = 12
export const INITIAL_UNLOCKED_PLOTS = 6
export const TOTAL_PENS = 6
export const INITIAL_UNLOCKED_PENS = 2

export function makePlots(count: number, unlocked: number): PlotState[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `plot-${i}`,
    index: i,
    unlocked: i < unlocked,
    crop: null,
  }))
}

export function makePens(count: number, unlocked: number): RanchState['pens'] {
  return Array.from({ length: count }, (_, i) => ({
    id: `pen-${i}`,
    index: i,
    unlocked: i < unlocked,
    animal: null,
  }))
}

export function makeFarm(): FarmState {
  return { plots: makePlots(TOTAL_PLOTS, INITIAL_UNLOCKED_PLOTS), decor: Array(DECOR_SLOT_COUNT).fill(null) }
}

export function makeRanch(): RanchState {
  return { unlocked: false, pens: makePens(TOTAL_PENS, INITIAL_UNLOCKED_PENS) }
}

export function createSave(now: number, rngSeed: number, runtimeMode: SaveGame['runtimeMode'] = 'normal'): SaveGame {
  return {
    schemaVersion: 2,
    createdAt: now,
    updatedAt: now,
    lastSeenAt: now,
    rngSeed,
    runtimeMode,
    player: { name: '我', level: 1, exp: 0, gold: 300 },
    inventory: { items: { radish: 6, fertilizer: 1, pesticide: 2, feed: 4 } },
    farm: makeFarm(),
    ranch: makeRanch(),
    social: {
      neighbors: [],
      daily: { dateKey: '', steals: 0, catches: 0, caughtFromNeighborIds: [] },
      cooldowns: { stealReadyAt: 0, catchReadyAt: 0 },
    },
    tutorial: { completed: false, skipped: false, step: 0 },
    settings: { vibration: true, sound: true, reducedMotion: false, quality: 'auto' },
    stats: {
      cropsHarvested: 0,
      productsCollected: 0,
      goldEarned: 0,
      stealsSucceeded: 0,
      catchesSucceeded: 0,
      cropsPlanted: 0,
      animalsFed: 0,
      itemsSold: 0,
    },
    achievements: { unlocked: [] },
    dailyTasks: { dateKey: '', progress: {}, claimed: [] },
    pendingOfflineReport: null,
  }
}
