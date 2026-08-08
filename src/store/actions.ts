/** Store 动作（§21.3）：UI 唯一状态入口；动作内调用规则层完成原子更新，交易后立即持久化。
 *  每次动作先执行 catchUp（§24.2），保证操作基于最新状态。 */

import type { StoreApi } from 'zustand'
import type { GameStore, Toast } from './gameStore'
import type { EntityId, GameMode, ItemId, PlotState, SaveGame, TaskType } from '../game/types'
import type { FeedType } from '../game/ranchRules'
import { ANIMAL_BY_ID, CROP_BY_ID, ITEM_META } from '../game/catalogs'
import { getRuntimeConfig, seedFromTime, EXP_CLEAN, EXP_FERTILIZE, EXP_WATER } from '../game/config'
import { createSave } from '../game/initialState'
import {
  clearPest,
  clearWeed,
  fertilizeCrop,
  getCropHarvestResult,
  placeDecor,
  plantCrop,
  removeCrop,
  removeDecor,
  waterCrop,
} from '../game/farmRules'
import {
  breedAnimals,
  checkBreedable,
  cleanAnimal,
  collectProducts,
  createAnimal,
  feedAnimal,
  removeAnimal as removeAnimalFromPen,
} from '../game/ranchRules'
import { addItems, applyExperience, canAfford, getLevelUpRewards, removeItems } from '../game/economyRules'
import { catchAnimal as catchNeighborAnimal, generateNeighbors, stealCrop as stealFromNeighbor } from '../game/socialRules'
import { bumpTask, checkAchievements, claimTask as claimDailyTask } from '../game/questRules'
import { calculateOfflineChanges } from '../game/offlineEngine'
import { playSfx, setSoundEnabled, startBgm, stopBgm, type SfxName } from '../audio/sfx'
import { loadSave, persistSave, SAVE_KEY, BACKUP_KEY } from '../persistence/storage'
import { migrateSave } from '../persistence/migrations'
import { sanitizeSave } from '../persistence/validation'

type SetFn = StoreApi<GameStore>['setState']
type GetFn = StoreApi<GameStore>['getState']

const STEAL_FAIL_REASONS: Record<string, string> = {
  'daily-limit': '今日偷菜次数已用完（8 次）',
  cooldown: '偷菜冷却中，稍后再来',
  empty: '这块地没有作物',
  'not-mature': '作物还没成熟',
  'nothing-left': '这块地已经没有可偷的了',
}

const CATCH_FAIL_REASONS: Record<string, string> = {
  'daily-limit': '今日抓动物次数已用完（2 次）',
  cooldown: '抓动物冷却中（30 分钟）',
  'neighbor-limit': '这位邻居今天已经被抓过了',
  empty: '这个栏位是空的',
  'not-adult': '动物还未成年',
  'severe-hungry': '动物快饿跑了，先放过它吧',
  protected: '邻居要保留最低数量的动物',
}

const BREED_FAIL_REASONS: Record<string, string> = {
  empty: '这个栏位没有动物',
  'not-adult': '动物还未成年，不能繁殖',
  cooldown: '这只动物刚繁殖过，还在休息',
  'no-mate': '还需要一只成年同类配对',
  'no-space': '没有空闲栏位安放幼崽',
}

function initialMode(): GameMode {
  return import.meta.env.VITE_GAME_MODE === 'fast' ? 'fast' : 'normal'
}

/** 去掉 UI 字段（now/toasts）后落盘，避免污染存档。 */
export function toSaveGame(s: GameStore): SaveGame {
  const { now, toasts, ...save } = s
  void now
  void toasts
  return save
}

export interface GameActions {
  init(): void
  tick(): void
  catchUp(): void
  plant(plotId: string, cropId: EntityId): void
  water(plotId: string): void
  fertilize(plotId: string): void
  clearWeed(plotId: string): void
  clearPest(plotId: string): void
  harvest(plotId: string): void
  till(plotId: string): void
  buyItem(itemId: ItemId, qty: number): void
  sellItem(itemId: ItemId, qty: number): void
  buyAnimal(animalId: EntityId): void
  feed(penId: string, feed: FeedType): void
  clean(penId: string): void
  collect(penId: string): void
  removeAnimal(penId: string): void
  stealCrop(neighborId: string, plotIndex: number): void
  catchAnimal(neighborId: string, penIndex: number): void
  claimTask(taskId: TaskType): void
  breed(penId: string): void
  placeDecor(slotIndex: number, itemId: ItemId): void
  removeDecor(slotIndex: number): void
  dismissReport(): void
  setSettings(patch: Partial<SaveGame['settings']>): void
  setRuntimeMode(mode: GameMode): void
  advanceTutorial(step: number): void
  skipTutorial(): void
  resetSave(): void
  showToast(msg: string, kind?: Toast['kind']): void
}

let toastId = 0

export function createActions(set: SetFn, get: GetFn): GameActions {
  /** 离线结算（§24）：启动、页面恢复、操作前调用。返回结算后状态。 */
  function settle(): GameStore {
    const s = get()
    const now = Date.now()
    if (now < s.lastSeenAt) {
      console.warn('[pocket-farm] 检测到系统时间倒退，离线时长按 0 处理')
    }
    const config = getRuntimeConfig(s.runtimeMode)
    const changes = calculateOfflineChanges(s, s.lastSeenAt, now, config, s.rngSeed)
    const plots = s.farm.plots.map((p) => {
      const st = changes.plotStolen.find((x) => x.plotId === p.id)
      return st && p.crop ? { ...p, crop: { ...p.crop, stolenAmount: p.crop.stolenAmount + st.addedStolen } } : p
    })
    const pens = s.ranch.pens.map((p) => {
      const animal = p.animal
      if (!animal) return p
      if (changes.escapedAnimalIds.includes(animal.instanceId) || changes.caughtAnimalIds.includes(animal.instanceId)) {
        return { ...p, animal: null }
      }
      const up = changes.animalSeedUpdates.find((u) => u.instanceId === animal.instanceId)
      return up ? { ...p, animal: { ...animal, rngSeed: up.rngSeed } } : p
    })
    const patch: Partial<GameStore> = {
      farm: { ...s.farm, plots },
      ranch: { ...s.ranch, pens },
      lastSeenAt: now,
      updatedAt: now,
      rngSeed: changes.nextSeed,
      now,
      // 未产生新报告时保留已有报告（避免检查点/重复 init 静默清掉未关闭的报告，§24.4）
      pendingOfflineReport: changes.report ?? s.pendingOfflineReport,
    }
    set(patch)
    if (changes.report !== null || changes.plotStolen.length > 0 || changes.escapedAnimalIds.length > 0 || changes.caughtAnimalIds.length > 0) {
      persistSave(toSaveGame(get()))
    }
    return get()
  }

  function vibrate(ms: number): void {
    const s = get()
    if (!s.settings.vibration) return
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(ms)
      } catch { /* 部分浏览器不允许自动震动 */ }
    }
  }

  /** 飘字 + 对应音效（P2：音效开关由 settings.sound 控制） */
  function toast(msg: string, kind: Toast['kind'] = 'info', sfx?: SfxName): void {
    get().showToast(msg, kind)
    playSfx(sfx ?? (kind === 'warn' ? 'warn' : kind === 'success' ? 'collect' : 'click'))
  }

  /** P2 成就与每日任务：事件后统一结算（新成就自动发奖 + 任务进度累积） */
  function questEvents(s: GameStore, event: TaskType | null): void {
    const ach = checkAchievements(s)
    const patch: Partial<GameStore> = {}
    if (ach.newly.length > 0) {
      patch.achievements = { unlocked: [...(s.achievements?.unlocked ?? []), ...ach.newly.map((a) => a.id)] }
      patch.player = { ...s.player, gold: s.player.gold + ach.gold }
    }
    if (event) {
      const tasks = bumpTask(s.dailyTasks, s.now, event)
      if (tasks !== s.dailyTasks) patch.dailyTasks = tasks
    }
    if (Object.keys(patch).length === 0) return
    set(patch)
    if (ach.newly.length > 0) {
      const names = ach.newly.map((a) => `${a.emoji}${a.name}`).join('、')
      toast(`🏆 成就达成：${names}（+${ach.gold} 金币）`, 'success', 'levelup')
      vibrate(20)
    }
  }

  /** 经验结算 + 升级奖励 + 牧场解锁赠礼（FR-200/303）。 */
  function grantExp(s: GameStore, amount: number): { patch: Partial<GameStore>; leveledUp: boolean; ranchJustUnlocked: boolean } {
    const now = s.now
    const config = getRuntimeConfig(s.runtimeMode)
    const res = applyExperience(s.player, amount)
    // 未升级也要持久化新增经验（FR-303）
    if (res.levelsGained === 0) {
      return { patch: { player: { ...s.player, exp: res.exp } }, leveledUp: false, ranchJustUnlocked: false }
    }

    const patch: Partial<GameStore> = {}
    patch.player = {
      ...s.player,
      level: res.level,
      exp: res.exp,
      gold: s.player.gold + getLevelUpRewards(s.player.level, res.level),
    }
    if (!s.ranch.unlocked && res.level >= 3) {
      const created = createAnimal({ animalId: 'chicken', now, config, seed: s.rngSeed })
      patch.ranch = { unlocked: true, pens: s.ranch.pens.map((p) => (p.index === 0 ? { ...p, animal: created.animal } : p)) }
      patch.inventory = addItems(s.inventory, 'feed', 3)
      patch.rngSeed = created.nextSeed
      toast('🎁 牧场解锁！已赠送 1 只鸡幼崽和饲料', 'success', 'levelup')
      return { patch, leveledUp: true, ranchJustUnlocked: true }
    }
    toast(`🎉 升级到 Lv.${res.level}！`, 'success', 'levelup')
    return { patch, leveledUp: true, ranchJustUnlocked: false }
  }

  function updatePlot(plotId: string, fn: (p: PlotState) => PlotState): void {
    const s = get()
    set({
      farm: { ...s.farm, plots: s.farm.plots.map((p) => (p.id === plotId ? fn(p) : p)) },
      updatedAt: s.now,
    })
  }

  return {
    init: () => {
      const now = Date.now()
      const { save, source } = loadSave()
      let base: SaveGame
      let recovered = false
      try {
        base = save ? migrateSave(save) : createSave(now, seedFromTime(now), initialMode())
        base = sanitizeSave(base, now)
      } catch (err) {
        console.error('[pocket-farm] 存档迁移失败，回退新存档', err)
        base = createSave(now, seedFromTime(now), initialMode())
        recovered = true
      }
      if (source === 'backup') recovered = true
      if (base.social.neighbors.length === 0) {
        const gen = generateNeighbors(base.rngSeed, now, getRuntimeConfig(base.runtimeMode))
        base = { ...base, social: { ...base.social, neighbors: gen.neighbors }, rngSeed: gen.nextSeed }
      }
      set({ ...base, now })
      const fresh = get()
      const config = getRuntimeConfig(fresh.runtimeMode)
      const changes = calculateOfflineChanges(fresh, fresh.lastSeenAt, now, config, fresh.rngSeed)
      const plots = fresh.farm.plots.map((p) => {
        const st = changes.plotStolen.find((x) => x.plotId === p.id)
        return st && p.crop ? { ...p, crop: { ...p.crop, stolenAmount: p.crop.stolenAmount + st.addedStolen } } : p
      })
      const pens = fresh.ranch.pens.map((p) => {
        const animal = p.animal
        if (!animal) return p
        if (changes.escapedAnimalIds.includes(animal.instanceId) || changes.caughtAnimalIds.includes(animal.instanceId)) return { ...p, animal: null }
        const up = changes.animalSeedUpdates.find((u) => u.instanceId === animal.instanceId)
        return up ? { ...p, animal: { ...animal, rngSeed: up.rngSeed } } : p
      })
      set({
        farm: { ...fresh.farm, plots },
        ranch: { ...fresh.ranch, pens },
        lastSeenAt: now,
        updatedAt: now,
        rngSeed: changes.nextSeed,
        pendingOfflineReport: changes.report ?? base.pendingOfflineReport,
      })
      persistSave(toSaveGame(get()))
      if (recovered) toast('存档损坏或不可用，已恢复', 'warn')
    },

    tick: () => set({ now: Date.now() }),

    catchUp: () => {
      settle()
    },

    plant: (plotId, cropId) => {
      const s = settle()
      const plot = s.farm.plots.find((p) => p.id === plotId)
      const template = CROP_BY_ID[cropId]
      if (!plot || !template) return
      if (!plot.unlocked) return toast('这块地尚未解锁')
      if (plot.crop) return toast('这块地已经有作物了')
      if (s.player.level < template.unlockLevel) return toast(`需要 ${template.unlockLevel} 级才能种 ${template.name}`)
      const seedResult = removeItems(s.inventory, cropId, 1)
      if (!seedResult.ok) return toast('种子不足，可去商店购买')
      const config = getRuntimeConfig(s.runtimeMode)
      const { plot: newPlot, nextSeed } = plantCrop(plot, cropId, s.now, s.rngSeed, config)
      const tutorial = s.tutorial
      if (tutorial.step === 2 && !tutorial.completed) tutorial.completed = true
      set({
        farm: { ...s.farm, plots: s.farm.plots.map((p) => (p.id === plotId ? newPlot : p)) },
        inventory: seedResult.inventory,
        rngSeed: nextSeed,
        tutorial,
        stats: { ...s.stats, cropsPlanted: s.stats.cropsPlanted + 1 },
        updatedAt: s.now,
      })
      questEvents(get(), 'plant-crops')
      persistSave(toSaveGame(get()))
      toast(`种下了${template.emoji}${template.name}`, 'success', 'plant')
      vibrate(15)
    },

    water: (plotId) => {
      const s = settle()
      const plot = s.farm.plots.find((p) => p.id === plotId)
      if (!plot?.crop) return
      const res = waterCrop(plot.crop, s.now)
      if (res.alreadyWatered) return toast('本轮已经浇过水了')
      updatePlot(plotId, () => ({ ...plot, crop: res.crop }))
      const exp = grantExp(get(), EXP_WATER)
      set(exp.patch)
      questEvents(get(), 'water-crops')
      persistSave(toSaveGame(get()))
      toast('浇水完成，成熟更快了', 'success', 'water')
    },

    fertilize: (plotId) => {
      const s = settle()
      const plot = s.farm.plots.find((p) => p.id === plotId)
      if (!plot?.crop) return
      const item = removeItems(s.inventory, 'fertilizer', 1)
      if (!item.ok) return toast('肥料不足，可去商店购买或从牧场获取')
      const res = fertilizeCrop(plot.crop, s.now)
      if (res.alreadyFertilized) {
        set({ inventory: item.inventory })
        return toast('本轮已经施过肥了')
      }
      updatePlot(plotId, () => ({ ...plot, crop: res.crop }))
      const exp = grantExp(get(), EXP_FERTILIZE)
      set({ ...exp.patch, inventory: item.inventory })
      questEvents(get(), null)
      persistSave(toSaveGame(get()))
      toast('施肥完成，产量 +25%', 'success')
    },

    clearWeed: (plotId) => {
      const s = settle()
      const plot = s.farm.plots.find((p) => p.id === plotId)
      if (!plot?.crop) return
      updatePlot(plotId, () => ({ ...plot, crop: clearWeed(plot.crop!, s.now) }))
      persistSave(toSaveGame(get()))
      toast('已清除杂草，产量不再减少', 'success')
    },

    clearPest: (plotId) => {
      const s = settle()
      const plot = s.farm.plots.find((p) => p.id === plotId)
      if (!plot?.crop) return
      const item = removeItems(s.inventory, 'pesticide', 1)
      if (!item.ok) return toast('农药不足，可去商店购买')
      updatePlot(plotId, () => ({ ...plot, crop: clearPest(plot.crop!, s.now) }))
      set({ inventory: item.inventory })
      persistSave(toSaveGame(get()))
      toast('已清除虫害，产量不再减少', 'success')
    },

    harvest: (plotId) => {
      const s = settle()
      const plot = s.farm.plots.find((p) => p.id === plotId)
      if (!plot?.crop) return
      const template = CROP_BY_ID[plot.crop.cropId]
      const result = getCropHarvestResult(plot.crop, template, s.now)
      if (result.yieldAmount <= 0) return toast('作物还没成熟')
      const exp = grantExp(s, result.expGained)
      const tutorial = s.tutorial
      set({
        farm: { ...s.farm, plots: s.farm.plots.map((p) => (p.id === plotId ? removeCrop(p) : p)) },
        inventory: addItems(s.inventory, plot.crop!.cropId, result.yieldAmount),
        ...exp.patch,
        tutorial,
        stats: { ...s.stats, cropsHarvested: s.stats.cropsHarvested + 1 },
        updatedAt: s.now,
      })
      questEvents(get(), 'harvest-crops')
      persistSave(toSaveGame(get()))
      toast(`收获 ${template.emoji}×${result.yieldAmount}`, 'success', exp.leveledUp ? 'levelup' : 'harvest')
      vibrate(15)
    },

    till: (plotId) => {
      const s = settle()
      const plot = s.farm.plots.find((p) => p.id === plotId)
      if (!plot?.crop) return
      updatePlot(plotId, () => removeCrop(plot))
      persistSave(toSaveGame(get()))
      toast('已铲除（种子和金币不返还）', 'warn')
    },

    buyItem: (itemId, qty) => {
      const s = settle()
      const meta = ITEM_META[itemId]
      if (!meta || meta.shopPrice === null) return
      if (s.player.level < (meta.unlockLevel ?? 1)) return toast(`需要 ${meta.unlockLevel} 级才能购买`)
      const price = meta.shopPrice * qty
      if (!canAfford(s.player.gold, meta.shopPrice, qty)) return toast(`金币不足，还差 ${price - s.player.gold} 金币`, 'warn')
      set({
        player: { ...s.player, gold: s.player.gold - price },
        inventory: addItems(s.inventory, itemId, qty),
        updatedAt: s.now,
      })
      persistSave(toSaveGame(get()))
      toast(`购买了 ${meta.name}×${qty}`, 'success')
    },

    sellItem: (itemId, qty) => {
      const s = settle()
      const meta = ITEM_META[itemId]
      if (!meta || meta.sellPrice === null) return toast('这个物品不能出售')
      const have = s.inventory.items[itemId] ?? 0
      const actual = Math.min(qty, have)
      if (actual <= 0) return
      const item = removeItems(s.inventory, itemId, actual)
      set({
        player: { ...s.player, gold: s.player.gold + meta.sellPrice * actual },
        inventory: item.inventory,
        stats: { ...s.stats, goldEarned: s.stats.goldEarned + meta.sellPrice * actual, itemsSold: s.stats.itemsSold + actual },
        updatedAt: s.now,
      })
      questEvents(get(), 'sell-items')
      persistSave(toSaveGame(get()))
      toast(`出售 ${meta.name}×${actual}，获得 ${meta.sellPrice * actual} 金币`, 'success', 'coin')
    },

    buyAnimal: (animalId) => {
      const s = settle()
      const template = ANIMAL_BY_ID[animalId]
      if (!template) return
      if (!s.ranch.unlocked) return toast('达到 3 级解锁牧场')
      if (s.player.level < template.unlockLevel) return toast(`需要 ${template.unlockLevel} 级才能购买${template.name}`)
      if (!canAfford(s.player.gold, template.babyCost, 1)) return toast('金币不足', 'warn')
      const pen = s.ranch.pens.find((p) => p.unlocked && p.animal === null)
      if (!pen) return toast('没有空闲栏位')
      const config = getRuntimeConfig(s.runtimeMode)
      const created = createAnimal({ animalId, now: s.now, config, seed: s.rngSeed })
      set({
        player: { ...s.player, gold: s.player.gold - template.babyCost },
        ranch: { ...s.ranch, pens: s.ranch.pens.map((p) => (p.id === pen.id ? { ...p, animal: created.animal } : p)) },
        rngSeed: created.nextSeed,
        updatedAt: s.now,
      })
      persistSave(toSaveGame(get()))
      toast(`购入 ${template.emoji}${template.name} 幼崽`, 'success', 'coin')
      vibrate(15)
    },

    feed: (penId, feed) => {
      const s = settle()
      const pen = s.ranch.pens.find((p) => p.id === penId)
      const animal = pen?.animal
      if (!pen || !animal) return
      const template = ANIMAL_BY_ID[animal.animalId]
      const itemId = feed.kind === 'feed' ? 'feed' : feed.cropId
      const item = removeItems(s.inventory, itemId, 1)
      if (!item.ok) return toast(feed.kind === 'feed' ? '饲料不足，可去商店购买' : '仓库里没有这种作物')
      const config = getRuntimeConfig(s.runtimeMode)
      const res = feedAnimal(animal, template, feed, s.now, config)
      if (res.reason === 'not-hungry') {
        set({ inventory: item.inventory })
        return toast('动物还不饿，不要浪费饲料')
      }
      if (res.reason === 'bad-feed') {
        set({ inventory: item.inventory })
        return toast('这种作物不是它的食物')
      }
      set({
        ranch: { ...s.ranch, pens: s.ranch.pens.map((p) => (p.id === penId ? { ...p, animal: res.animal } : p)) },
        inventory: item.inventory,
        stats: { ...s.stats, animalsFed: s.stats.animalsFed + 1 },
        updatedAt: s.now,
      })
      questEvents(get(), 'feed-animals')
      persistSave(toSaveGame(get()))
      toast(feed.kind === 'crop' ? `喂食 ${CROP_BY_ID[feed.cropId].name}，成长加速！` : '喂食完成', 'success')
    },

    clean: (penId) => {
      const s = settle()
      const pen = s.ranch.pens.find((p) => p.id === penId)
      const animal = pen?.animal
      if (!pen || !animal) return
      const res = cleanAnimal(animal, s.now)
      if (res.reason === 'not-dirty') return toast('动物很干净')
      if (res.reason === 'cooldown') return toast('清理太频繁了，稍等一下')
      set({
        ranch: { ...s.ranch, pens: s.ranch.pens.map((p) => (p.id === penId ? { ...p, animal: res.animal } : p)) },
        ...grantExp(get(), EXP_CLEAN).patch,
        updatedAt: s.now,
      })
      questEvents(get(), null)
      persistSave(toSaveGame(get()))
      toast('清理完成，产量恢复', 'success')
    },

    collect: (penId) => {
      const s = settle()
      const pen = s.ranch.pens.find((p) => p.id === penId)
      const animal = pen?.animal
      if (!pen || !animal) return
      const template = ANIMAL_BY_ID[animal.animalId]
      const config = getRuntimeConfig(s.runtimeMode)
      const res = collectProducts(animal, template, s.now, config)
      if (res.cycles <= 0) return toast('还没有产出')
      const exp = grantExp(s, template.collectExp)
      set({
        ranch: { ...s.ranch, pens: s.ranch.pens.map((p) => (p.id === penId ? { ...p, animal: res.animal } : p)) },
        inventory: addItems(addItems(s.inventory, res.productItemId, res.productAmount), 'fertilizer', res.fertilizerAmount),
        ...exp.patch,
        stats: { ...s.stats, productsCollected: s.stats.productsCollected + res.productAmount },
        updatedAt: s.now,
      })
      questEvents(get(), 'collect-products')
      persistSave(toSaveGame(get()))
      toast(
        `收取 ${template.productEmoji}×${res.productAmount}${res.fertilizerAmount > 0 ? ` + 💩×${res.fertilizerAmount}` : ''}`,
        'success',
        'collect',
      )
      if (res.becameDirty) toast('动物变脏了，清理后可恢复产量', 'warn')
      vibrate(15)
    },

    removeAnimal: (penId) => {
      const s = settle()
      const pen = s.ranch.pens.find((p) => p.id === penId)
      if (!pen?.animal) return
      set({
        ranch: { ...s.ranch, pens: s.ranch.pens.map((p) => (p.id === penId ? removeAnimalFromPen(p) : p)) },
        updatedAt: s.now,
      })
      persistSave(toSaveGame(get()))
      toast('动物已放归田野（成本不返还）', 'warn')
    },

    stealCrop: (neighborId, plotIndex) => {
      const s = settle()
      const n = s.social.neighbors.find((x) => x.id === neighborId)
      if (!n) return
      const res = stealFromNeighbor(n, plotIndex, s.now, s.social)
      if (!res.ok) return toast(STEAL_FAIL_REASONS[res.reason] ?? res.reason, 'warn')
      const crop = n.farm.plots[plotIndex].crop
      set({
        social: res.social,
        inventory: crop ? addItems(s.inventory, crop.cropId, res.amount) : s.inventory,
        stats: { ...s.stats, stealsSucceeded: s.stats.stealsSucceeded + 1 },
        updatedAt: s.now,
      })
      // 更新邻居（stolenAmount + rngSeed）
      set((cur) => ({
        social: {
          ...cur.social,
          neighbors: cur.social.neighbors.map((x) =>
            x.id === neighborId
              ? { ...x, rngSeed: res.nextSeed, farm: { ...x.farm, plots: x.farm.plots.map((p, i) => (i === plotIndex ? res.plot : p)) } }
              : x,
          ),
        },
      }))
      questEvents(get(), null)
      persistSave(toSaveGame(get()))
      toast(`偷到 ${crop ? CROP_BY_ID[crop.cropId].name : ''}×${res.amount}`, 'success')
      vibrate(15)
    },

    catchAnimal: (neighborId, penIndex) => {
      const s = settle()
      const pen = s.ranch.pens.find((p) => p.unlocked && p.animal === null)
      if (!pen) return toast('没有空闲栏位，先清理牧场吧', 'warn')
      const n = s.social.neighbors.find((x) => x.id === neighborId)
      if (!n) return
      const config = getRuntimeConfig(s.runtimeMode)
      const res = catchNeighborAnimal(n, penIndex, s.now, s.social, config)
      if (!res.ok) return toast(CATCH_FAIL_REASONS[res.reason] ?? res.reason, 'warn')
      set((cur) => ({
        social: {
          ...res.social,
          neighbors: cur.social.neighbors.map((x) =>
            x.id === neighborId
              ? { ...x, rngSeed: res.neighborRngSeed, ranch: { ...x.ranch, pens: x.ranch.pens.map((p, i) => (i === penIndex ? res.pen : p)) } }
              : x,
          ),
        },
        ranch: { ...cur.ranch, pens: cur.ranch.pens.map((p) => (p.id === pen.id ? { ...p, animal: res.animal } : p)) },
        stats: { ...cur.stats, catchesSucceeded: cur.stats.catchesSucceeded + 1 },
        updatedAt: s.now,
      }))
      questEvents(get(), null)
      persistSave(toSaveGame(get()))
      toast(`抓到了一只${res.animal ? ANIMAL_BY_ID[res.animal.animalId].name : ''}！`, 'success')
      vibrate(20)
    },

    claimTask: (taskId) => {
      const s = settle()
      const res = claimDailyTask(s.dailyTasks, s.now, taskId)
      if (!res.ok) return toast('任务还未完成或已领取', 'warn')
      set({
        dailyTasks: res.tasks,
        player: { ...s.player, gold: s.player.gold + res.gold },
        updatedAt: s.now,
      })
      persistSave(toSaveGame(get()))
      toast(`任务完成，领取 ${res.gold} 金币`, 'success', 'coin')
    },

    breed: (penId) => {
      const s = settle()
      const config = getRuntimeConfig(s.runtimeMode)
      const check = checkBreedable(s.ranch, penId, s.now)
      if (!check.ok) return toast(BREED_FAIL_REASONS[check.reason] ?? check.reason, 'warn')
      if (!canAfford(s.player.gold, check.fee, 1)) return toast(`繁殖需要 ${check.fee} 金币`, 'warn')
      const res = breedAnimals(s.ranch, penId, s.now, config, s.rngSeed)
      if (!res.ok) return toast(BREED_FAIL_REASONS[res.reason] ?? res.reason, 'warn')
      set({
        ranch: res.ranch,
        player: { ...s.player, gold: s.player.gold - res.fee },
        rngSeed: res.nextSeed,
        updatedAt: s.now,
      })
      persistSave(toSaveGame(get()))
      toast(`繁殖成功！新${ANIMAL_BY_ID[res.baby.animalId].name}幼崽入住（-${res.fee} 金币）`, 'success', 'collect')
      vibrate(20)
    },

    placeDecor: (slotIndex, itemId) => {
      const s = settle()
      if ((s.inventory.items[itemId] ?? 0) <= 0) return toast('仓库里没有这件装饰', 'warn')
      const res = placeDecor(s.farm, slotIndex, itemId, s.now)
      if (!res.ok) return toast(res.reason === 'occupied' ? '这个位置已经有装饰了' : '无效位置', 'warn')
      const item = removeItems(s.inventory, itemId, 1)
      set({ farm: res.farm, inventory: item.inventory, updatedAt: s.now })
      persistSave(toSaveGame(get()))
      toast(`摆好了${ITEM_META[itemId].name}`, 'success', 'plant')
    },

    removeDecor: (slotIndex) => {
      const s = settle()
      const res = removeDecor(s.farm, slotIndex)
      if (!res.itemId) return
      set({ farm: res.farm, inventory: addItems(s.inventory, res.itemId, 1), updatedAt: s.now })
      persistSave(toSaveGame(get()))
      toast('装饰已收回仓库', 'info')
    },

    dismissReport: () => {
      set({ pendingOfflineReport: null })
      persistSave(toSaveGame(get()))
    },

    setSettings: (patch) => {
      const next = { ...get().settings, ...patch }
      set({ settings: next })
      if (patch.sound !== undefined) {
        setSoundEnabled(next.sound)
        if (next.sound) startBgm()
        else stopBgm()
      }
      persistSave(toSaveGame(get()))
    },

    setRuntimeMode: (mode) => {
      set({ runtimeMode: mode })
      persistSave(toSaveGame(get()))
      toast(mode === 'fast' ? '已切换到快速模式（仅用于开发演示）' : '已切换到正常模式', 'info')
    },

    advanceTutorial: (step) => {
      const t = get().tutorial
      if (t.completed || t.skipped) return
      set({ tutorial: { ...t, step: Math.max(t.step, step) } })
      persistSave(toSaveGame(get()))
    },

    skipTutorial: () => {
      set({ tutorial: { ...get().tutorial, skipped: true, step: 3 } })
      persistSave(toSaveGame(get()))
    },

    resetSave: () => {
      try {
        localStorage.removeItem(SAVE_KEY)
        localStorage.removeItem(BACKUP_KEY)
      } catch { /* 忽略 */ }
      window.location.reload()
    },

    showToast: (msg, kind = 'info') => {
      const id = ++toastId
      set({ toasts: [...get().toasts, { id, msg, kind }] })
      setTimeout(() => {
        set({ toasts: get().toasts.filter((t) => t.id !== id) })
      }, 2400)
    },
  }
}
