/** 存档迁移（§23）：按版本顺序执行；新字段与缺失字段合并默认值。 */

import type { SaveGame } from '../game/types'
import { makeFarm, makePens, makePlots, makeRanch } from '../game/initialState'

const MIGRATIONS: Record<number, (save: Record<string, unknown>) => Record<string, unknown>> = {
  // schemaVersion 1 为首个版本，暂无迁移；后续结构变更在此按版本追加
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

export function migrateSave(input: unknown): SaveGame {
  if (!isRecord(input)) throw new Error('存档格式无效')
  let version = typeof input.schemaVersion === 'number' ? input.schemaVersion : 1
  let save: Record<string, unknown> = { ...input, schemaVersion: 1 }
  while (MIGRATIONS[version]) {
    save = MIGRATIONS[version](save)
    version++
    save.schemaVersion = version
  }
  return mergeDefaults(save)
}

/** 深层合并默认值：任何缺失字段回落到新档默认值，旧档不因新增字段崩溃（NFR-003）。 */
function mergeDefaults(input: Record<string, unknown>): SaveGame {
  const now = Date.now()
  const d = {
    schemaVersion: 1,
    createdAt: now,
    updatedAt: now,
    lastSeenAt: now,
    rngSeed: 1,
    runtimeMode: 'normal',
    player: { name: '我', level: 1, exp: 0, gold: 300 },
    inventory: { items: {} },
    farm: makeFarm(),
    ranch: makeRanch(),
    social: {
      neighbors: [],
      daily: { dateKey: '', steals: 0, catches: 0, caughtFromNeighborIds: [] },
      cooldowns: { stealReadyAt: 0, catchReadyAt: 0 },
    },
    tutorial: { completed: false, skipped: false, step: 0 },
    settings: { vibration: true, sound: true, reducedMotion: false },
    stats: { cropsHarvested: 0, productsCollected: 0, goldEarned: 0, stealsSucceeded: 0, catchesSucceeded: 0 },
    pendingOfflineReport: null,
  }
  const merged = deepMerge(d, input) as unknown as SaveGame
  if (!merged.social.neighbors?.length) merged.social.neighbors = []
  if (!Array.isArray(merged.farm?.plots) || merged.farm.plots.length === 0) merged.farm = makeFarm()
  if (!Array.isArray(merged.ranch?.pens) || merged.ranch.pens.length === 0) merged.ranch = makeRanch()
  // 地块/栏位数量不足时补齐（新版本新增地块时旧档自动扩容）
  if (merged.farm.plots.length < 12) {
    const extra = makePlots(12, 0).slice(merged.farm.plots.length)
    merged.farm.plots = [...merged.farm.plots, ...extra]
  }
  if (merged.ranch.pens.length < 6) {
    const extra = makePens(6, 0).slice(merged.ranch.pens.length)
    merged.ranch.pens = [...merged.ranch.pens, ...extra]
  }
  return merged
}

function deepMerge(target: Record<string, unknown>, source: unknown): unknown {
  if (!isRecord(source)) return source === undefined ? target : source
  const out: Record<string, unknown> = { ...target }
  for (const [k, v] of Object.entries(source)) {
    out[k] = deepMerge(isRecord(out[k]) ? (out[k] as Record<string, unknown>) : {}, v)
  }
  return out
}
