/** 存档净化（§23、NFR-003）：非法负数、NaN、Infinity 归一化；未来异常时间戳回退。 */

import type { AnimalInstance, CropInstance, SaveGame } from '../game/types'
import { ANIMAL_BY_ID, CROP_BY_ID } from '../game/catalogs'
import { getRuntimeConfig, realMs } from '../game/config'

const FUTURE_TOLERANCE_MS = 10 * 60_000

function finiteNonNegative(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : fallback
}

function intNonNegative(v: unknown, fallback: number): number {
  return Math.floor(finiteNonNegative(v, fallback))
}

export function sanitizeSave(save: SaveGame, now: number): SaveGame {
  const config = getRuntimeConfig(save.runtimeMode === 'fast' ? 'fast' : 'normal')

  const player = {
    ...save.player,
    level: Math.min(20, intNonNegative(save.player?.level, 1) || 1),
    exp: intNonNegative(save.player?.exp, 0),
    gold: intNonNegative(save.player?.gold, 0),
  }

  const inventory = { items: {} as Record<string, number> }
  for (const [id, n] of Object.entries(save.inventory?.items ?? {})) {
    inventory.items[id] = intNonNegative(n, 0)
  }

  const plots = (save.farm?.plots ?? []).map((plot) => ({
    ...plot,
    unlocked: Boolean(plot.unlocked),
    crop: plot.crop ? sanitizeCrop(plot.crop, now, config.mode) : null,
  }))
  const decor = Array.isArray(save.farm?.decor)
    ? save.farm.decor.slice(0, 6).map((slot) =>
        slot === null
          ? null
          : {
              itemId: typeof slot?.itemId === 'string' ? slot.itemId : 'decor_fence',
              placedAt: finiteNonNegative(slot?.placedAt, now),
            },
      )
    : Array(6).fill(null)
  while (decor.length < 6) decor.push(null)

  const ranch = {
    unlocked: Boolean(save.ranch?.unlocked),
    pens: (save.ranch?.pens ?? []).map((pen) => ({
      ...pen,
      unlocked: Boolean(pen.unlocked),
      animal: pen.animal ? sanitizeAnimal(pen.animal, now, config.mode) : null,
    })),
  }

  const social = {
    neighbors: Array.isArray(save.social?.neighbors) ? save.social.neighbors : [],
    daily: {
      dateKey: typeof save.social?.daily?.dateKey === 'string' ? save.social.daily.dateKey : '',
      steals: intNonNegative(save.social?.daily?.steals, 0),
      catches: intNonNegative(save.social?.daily?.catches, 0),
      caughtFromNeighborIds: Array.isArray(save.social?.daily?.caughtFromNeighborIds)
        ? save.social.daily.caughtFromNeighborIds
        : [],
    },
    cooldowns: {
      stealReadyAt: finiteNonNegative(save.social?.cooldowns?.stealReadyAt, 0),
      catchReadyAt: finiteNonNegative(save.social?.cooldowns?.catchReadyAt, 0),
    },
  }

  return {
    ...save,
    player,
    inventory,
    farm: { plots, decor },
    ranch,
    social,
    achievements: {
      unlocked: Array.isArray(save.achievements?.unlocked) ? save.achievements.unlocked.filter((x): x is string => typeof x === 'string') : [],
    },
    dailyTasks: {
      dateKey: typeof save.dailyTasks?.dateKey === 'string' ? save.dailyTasks.dateKey : '',
      progress: (save.dailyTasks?.progress ?? {}) as SaveGame['dailyTasks']['progress'],
      claimed: Array.isArray(save.dailyTasks?.claimed) ? save.dailyTasks.claimed.filter((x): x is SaveGame['dailyTasks']['claimed'][number] => typeof x === 'string') : [],
    },
    stats: {
      cropsHarvested: intNonNegative(save.stats?.cropsHarvested, 0),
      productsCollected: intNonNegative(save.stats?.productsCollected, 0),
      goldEarned: intNonNegative(save.stats?.goldEarned, 0),
      stealsSucceeded: intNonNegative(save.stats?.stealsSucceeded, 0),
      catchesSucceeded: intNonNegative(save.stats?.catchesSucceeded, 0),
      cropsPlanted: intNonNegative(save.stats?.cropsPlanted, 0),
      animalsFed: intNonNegative(save.stats?.animalsFed, 0),
      itemsSold: intNonNegative(save.stats?.itemsSold, 0),
    },
    schemaVersion: intNonNegative(save.schemaVersion, 2) || 2,
    lastSeenAt: finiteNonNegative(save.lastSeenAt, now),
    rngSeed: intNonNegative(save.rngSeed, 1) || 1,
  }
}

function sanitizeCrop(crop: CropInstance, now: number, mode: 'normal' | 'fast'): CropInstance {
  const t = CROP_BY_ID[crop.cropId]
  const config = getRuntimeConfig(mode)
  const grow = t ? realMs(t.growDurationMs, config) : 60_000
  let plantedAt = finiteNonNegative(crop.plantedAt, now)
  if (plantedAt > now + FUTURE_TOLERANCE_MS) plantedAt = now
  let readyAt = finiteNonNegative(crop.readyAt, plantedAt + grow)
  const dur = readyAt - plantedAt
  if (dur <= 0 || dur > grow * 3) readyAt = plantedAt + grow
  let witherAt = finiteNonNegative(crop.witherAt, readyAt + Math.max(Math.round(grow * 0.5), 15 * 60_000))
  if (witherAt <= readyAt) witherAt = readyAt + Math.max(Math.round(grow * 0.5), 15 * 60_000)
  return {
    ...crop,
    plantedAt,
    readyAt,
    witherAt,
    stolenAmount: Math.max(0, intNonNegative(crop.stolenAmount, 0)),
    rngSeed: intNonNegative(crop.rngSeed, 1) || 1,
    wateredAt: crop.wateredAt === null ? null : finiteNonNegative(crop.wateredAt, 0) || null,
    fertilizedAt: crop.fertilizedAt === null ? null : finiteNonNegative(crop.fertilizedAt, 0) || null,
    weedScheduledAt: crop.weedScheduledAt === null ? null : finiteNonNegative(crop.weedScheduledAt, 0) || null,
    weedClearedAt: crop.weedClearedAt === null ? null : finiteNonNegative(crop.weedClearedAt, 0) || null,
    pestScheduledAt: crop.pestScheduledAt === null ? null : finiteNonNegative(crop.pestScheduledAt, 0) || null,
    pestClearedAt: crop.pestClearedAt === null ? null : finiteNonNegative(crop.pestClearedAt, 0) || null,
  }
}

function sanitizeAnimal(animal: AnimalInstance, now: number, mode: 'normal' | 'fast'): AnimalInstance {
  const t = ANIMAL_BY_ID[animal.animalId]
  const config = getRuntimeConfig(mode)
  const grow = t ? realMs(t.growDurationMs, config) : 60_000
  const interval = t ? realMs(t.feedIntervalMs, config) : 60_000
  let bornAt = finiteNonNegative(animal.bornAt, now)
  if (bornAt > now + FUTURE_TOLERANCE_MS) bornAt = now
  let adultAt = finiteNonNegative(animal.adultAt, bornAt + grow)
  if (adultAt - bornAt <= 0 || adultAt - bornAt > grow * 3) adultAt = bornAt + grow
  let hungryAt = finiteNonNegative(animal.hungryAt, bornAt + interval)
  if (hungryAt < bornAt) hungryAt = bornAt + interval
  return {
    ...animal,
    bornAt,
    adultAt,
    hungryAt,
    escapeRiskAt: Math.max(finiteNonNegative(animal.escapeRiskAt, hungryAt + interval), hungryAt + interval),
    lastFedAt: Math.min(finiteNonNegative(animal.lastFedAt, bornAt), now + FUTURE_TOLERANCE_MS),
    lastCollectedAt: Math.min(finiteNonNegative(animal.lastCollectedAt, bornAt), now + FUTURE_TOLERANCE_MS),
    dirtyAt: animal.dirtyAt === null ? null : finiteNonNegative(animal.dirtyAt, 0) || null,
    cleanedAt: animal.cleanedAt === null ? null : finiteNonNegative(animal.cleanedAt, 0) || null,
    manureProgress: intNonNegative(animal.manureProgress, 0),
    rngSeed: intNonNegative(animal.rngSeed, 1) || 1,
    breedCooldownAt: finiteNonNegative(animal.breedCooldownAt ?? 0, 0),
  }
}
