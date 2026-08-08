/** 经济与成长规则（FR-300 ~ FR-303）。纯函数。 */

import type { InventoryState, PlayerProfile } from './types'
import { MAX_LEVEL } from './config'

/** 升级所需经验（FR-303）：80 + (level-1) × 60 */
export function requiredExp(level: number): number {
  return 80 + (level - 1) * 60
}

export interface ExpResult {
  level: number
  exp: number
  levelsGained: number
}

/** 一次结算可连续升多级（FR-303）。 */
export function applyExperience(player: PlayerProfile, amount: number): ExpResult {
  let { level, exp } = player
  exp += amount
  let gained = 0
  while (level < MAX_LEVEL && exp >= requiredExp(level)) {
    exp -= requiredExp(level)
    level++
    gained++
  }
  if (level >= MAX_LEVEL) exp = 0
  return { level, exp, levelsGained: gained }
}

export function goldRewardForLevel(level: number): number {
  return 40 + level * 10
}

export function getLevelUpRewards(fromLevel: number, toLevel: number): number {
  let gold = 0
  for (let l = fromLevel + 1; l <= toLevel; l++) gold += goldRewardForLevel(l)
  return gold
}

/** 地块/栏位随等级解锁（升级奖励的一部分，推导式解锁）。 */
export const PLOT_UNLOCK_LEVELS = [2, 3, 4, 6, 8, 11] // 共 12 块
export const PEN_UNLOCK_LEVELS = [5, 7, 9, 12] // 共 6 个栏位

export function plotsUnlockedAt(level: number): number {
  return 6 + PLOT_UNLOCK_LEVELS.filter((l) => level >= l).length
}

export function pensUnlockedAt(level: number): number {
  return 2 + PEN_UNLOCK_LEVELS.filter((l) => level >= l).length
}

/** 牧场解锁（FR-200）：3 级解锁。 */
export function isRanchUnlocked(level: number): boolean {
  return level >= 3
}

export function addItems(inventory: InventoryState, itemId: string, amount: number): InventoryState {
  const items = { ...inventory.items }
  items[itemId] = (items[itemId] ?? 0) + amount
  return { items }
}

export interface RemoveResult {
  inventory: InventoryState
  ok: boolean
}

export function removeItems(inventory: InventoryState, itemId: string, amount: number): RemoveResult {
  const have = inventory.items[itemId] ?? 0
  if (have < amount) return { inventory, ok: false }
  const items = { ...inventory.items, [itemId]: have - amount }
  return { inventory: { items }, ok: true }
}

export function canAfford(gold: number, price: number, qty: number): boolean {
  return gold >= price * qty
}
