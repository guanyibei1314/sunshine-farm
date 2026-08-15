import type { SaveGame } from '../src/game/types'
import { makePens, makePlots } from '../src/game/initialState'

/** 构造可直接写入 localStorage 的测试存档（相对真实时间，快速模式下 radish=5s 成熟）。 */
export function makeSave(overrides: Partial<SaveGame> = {}): SaveGame {
  const now = Date.now()
  return {
    schemaVersion: 1,
    createdAt: now,
    updatedAt: now,
    lastSeenAt: now,
    rngSeed: 12345,
    runtimeMode: 'fast',
    player: { name: '我', level: 1, exp: 0, gold: 300 },
    inventory: { items: { radish: 6, fertilizer: 1, pesticide: 2, feed: 4 } },
    farm: { plots: makePlots(12, 12), decor: Array(6).fill(null) },
    ranch: { unlocked: false, pens: makePens(6, 6) },
    social: {
      neighbors: [],
      daily: { dateKey: '', steals: 0, catches: 0, caughtFromNeighborIds: [] },
      cooldowns: { stealReadyAt: 0, catchReadyAt: 0 },
    },
    tutorial: { completed: false, skipped: false, step: 0 },
    settings: { vibration: false, sound: false, reducedMotion: false, quality: 'auto' },
    achievements: { unlocked: [] },
    dailyTasks: { dateKey: '', progress: {}, claimed: [] },
    stats: { cropsHarvested: 0, productsCollected: 0, goldEarned: 0, stealsSucceeded: 0, catchesSucceeded: 0, cropsPlanted: 0, animalsFed: 0, itemsSold: 0 },
    pendingOfflineReport: null,
    ...overrides,
  }
}

export const SAVE_KEY = 'pocket-farm-save'
