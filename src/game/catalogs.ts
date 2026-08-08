/** 配置表（PROJECT_SPEC.md §16/17/18）。所有时长是"业务时长"，使用时经 realMs 换算。 */

import type { AnimalTemplate, CropTemplate, EntityId, ItemId, ItemTemplate } from './types'

export const CROP_TEMPLATES: CropTemplate[] = [
  { id: 'radish', name: '白萝卜', emoji: '🥕', seedCost: 10, sellPrice: 4, baseYield: 4, growDurationMs: 5 * 60_000, harvestExp: 8, unlockLevel: 1 },
  { id: 'corn', name: '玉米', emoji: '🌽', seedCost: 20, sellPrice: 7, baseYield: 5, growDurationMs: 10 * 60_000, harvestExp: 12, unlockLevel: 2 },
  { id: 'tomato', name: '番茄', emoji: '🍅', seedCost: 40, sellPrice: 12, baseYield: 5, growDurationMs: 20 * 60_000, harvestExp: 18, unlockLevel: 3 },
  { id: 'strawberry', name: '草莓', emoji: '🍓', seedCost: 75, sellPrice: 20, baseYield: 5, growDurationMs: 35 * 60_000, harvestExp: 26, unlockLevel: 5 },
  { id: 'pumpkin', name: '南瓜', emoji: '🎃', seedCost: 120, sellPrice: 34, baseYield: 5, growDurationMs: 60 * 60_000, harvestExp: 40, unlockLevel: 7 },
  { id: 'rose', name: '玫瑰', emoji: '🌹', seedCost: 200, sellPrice: 60, baseYield: 4, growDurationMs: 90 * 60_000, harvestExp: 60, unlockLevel: 10 },
]

/** 喂养间隔 = 3 个生产周期（配置值，使用时缩放）。偏爱作物：与该作物解锁等级近似匹配。 */
export const ANIMAL_TEMPLATES: AnimalTemplate[] = [
  { id: 'chicken', name: '鸡', emoji: '🐔', babyCost: 120, productItemId: 'chicken_egg', productName: '鸡蛋', productEmoji: '🥚', productSellPrice: 6, yieldPerCycle: 2, growDurationMs: 20 * 60_000, produceDurationMs: 10 * 60_000, feedIntervalMs: 30 * 60_000, collectExp: 10, unlockLevel: 3, preferredCropIds: ['corn'] },
  { id: 'duck', name: '鸭', emoji: '🦆', babyCost: 220, productItemId: 'duck_egg', productName: '鸭蛋', productEmoji: '🥚', productSellPrice: 11, yieldPerCycle: 2, growDurationMs: 40 * 60_000, produceDurationMs: 15 * 60_000, feedIntervalMs: 45 * 60_000, collectExp: 14, unlockLevel: 4, preferredCropIds: ['radish'] },
  { id: 'rabbit', name: '兔', emoji: '🐇', babyCost: 320, productItemId: 'rabbit_wool', productName: '兔毛', productEmoji: '🧶', productSellPrice: 28, yieldPerCycle: 1, growDurationMs: 60 * 60_000, produceDurationMs: 20 * 60_000, feedIntervalMs: 60 * 60_000, collectExp: 18, unlockLevel: 6, preferredCropIds: ['strawberry'] },
  { id: 'cow', name: '牛', emoji: '🐄', babyCost: 700, productItemId: 'cow_milk', productName: '牛奶', productEmoji: '🥛', productSellPrice: 35, yieldPerCycle: 2, growDurationMs: 120 * 60_000, produceDurationMs: 30 * 60_000, feedIntervalMs: 90 * 60_000, collectExp: 28, unlockLevel: 8, preferredCropIds: ['pumpkin'] },
  { id: 'sheep', name: '羊', emoji: '🐑', babyCost: 900, productItemId: 'sheep_wool', productName: '羊毛', productEmoji: '🧶', productSellPrice: 45, yieldPerCycle: 2, growDurationMs: 180 * 60_000, produceDurationMs: 45 * 60_000, feedIntervalMs: 135 * 60_000, collectExp: 36, unlockLevel: 10, preferredCropIds: ['rose'] },
  { id: 'goose', name: '鹅', emoji: '🪿', babyCost: 1400, productItemId: 'goose_egg', productName: '鹅蛋', productEmoji: '🥚', productSellPrice: 80, yieldPerCycle: 2, growDurationMs: 240 * 60_000, produceDurationMs: 60 * 60_000, feedIntervalMs: 180 * 60_000, collectExp: 50, unlockLevel: 12, preferredCropIds: ['tomato'] },
]

export const ITEM_TEMPLATES: Record<ItemId, ItemTemplate> = {
  fertilizer: { id: 'fertilizer', name: '肥料', emoji: '💩', price: 25, description: '单轮作物产量 +25%' },
  pesticide: { id: 'pesticide', name: '农药', emoji: '🧴', price: 12, description: '清除 1 次虫害' },
  feed: { id: 'feed', name: '通用饲料', emoji: '🌾', price: 8, description: '喂养 1 次（缩短成长）' },
}

/** P2 装饰系统：院子装饰品（纯装饰，不占地块） */
export const DECOR_TEMPLATES: ItemTemplate[] = [
  { id: 'decor_fence', name: '木栅栏', emoji: '🚧', price: 50, description: '围起你的院子' },
  { id: 'decor_path', name: '石板小路', emoji: '🛤️', price: 80, description: '铺一条小路' },
  { id: 'decor_sunflower', name: '向日葵', emoji: '🌻', price: 120, description: '向着太阳微笑' },
  { id: 'decor_well', name: '小水井', emoji: '🕳️', price: 250, description: '院子里的水井' },
  { id: 'decor_tree', name: '苹果树', emoji: '🍎', price: 300, description: '一棵苹果树' },
  { id: 'decor_scarecrow', name: '稻草人', emoji: '🧑‍🌾', price: 400, description: '守护你的田地' },
]

export const CROP_BY_ID: Record<EntityId, CropTemplate> = Object.fromEntries(
  CROP_TEMPLATES.map((c) => [c.id, c]),
)
export const ANIMAL_BY_ID: Record<EntityId, AnimalTemplate> = Object.fromEntries(
  ANIMAL_TEMPLATES.map((a) => [a.id, a]),
)

export type ItemKind = 'crop' | 'product' | 'item' | 'decor'

export interface ItemMeta {
  id: ItemId
  name: string
  emoji: string
  kind: ItemKind
  sellPrice: number | null // 可出售单价（种子/工具/装饰/活体不可出售，FR-302）
  unlockLevel: number | null
  shopPrice: number | null // 商店售价（非商店商品为 null）
}

const productMeta: Record<ItemId, ItemMeta> = {}
for (const a of ANIMAL_TEMPLATES) {
  productMeta[a.productItemId] = {
    id: a.productItemId,
    name: a.productName,
    emoji: a.productEmoji,
    kind: 'product',
    sellPrice: a.productSellPrice,
    unlockLevel: a.unlockLevel,
    shopPrice: null,
  }
}

export const ITEM_META: Record<ItemId, ItemMeta> = {
  ...productMeta,
  ...Object.fromEntries(
    CROP_TEMPLATES.map((c) => [
      c.id,
      { id: c.id, name: c.name, emoji: c.emoji, kind: 'crop' as const, sellPrice: c.sellPrice, unlockLevel: c.unlockLevel, shopPrice: c.seedCost },
    ]),
  ),
  ...Object.fromEntries(
    Object.entries(ITEM_TEMPLATES).map(([id, t]) => [
      id,
      { id, name: t.name, emoji: t.emoji, kind: 'item' as const, sellPrice: null, unlockLevel: 1, shopPrice: t.price },
    ]),
  ),
  ...Object.fromEntries(
    DECOR_TEMPLATES.map((d) => [
      d.id,
      { id: d.id, name: d.name, emoji: d.emoji, kind: 'decor' as const, sellPrice: null, unlockLevel: 1, shopPrice: d.price },
    ]),
  ),
}
