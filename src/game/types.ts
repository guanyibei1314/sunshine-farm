/** 核心数据模型（见 PROJECT_SPEC.md §22）。所有时间戳为真实 Unix 毫秒。 */

export type UnixMs = number
export type EntityId = string
export type ItemId = string
export type GameMode = 'normal' | 'fast'
export type QualitySetting = 'auto' | 'low' | 'medium' | 'high'

export interface GameRuntimeConfig {
  mode: GameMode
  timeScale: number
  maxOfflineMs: number
  uiTickMs: number
}

export interface CropTemplate {
  id: EntityId
  name: string
  emoji: string
  seedCost: number
  sellPrice: number
  baseYield: number
  growDurationMs: number
  harvestExp: number
  unlockLevel: number
}

export interface AnimalTemplate {
  id: EntityId
  name: string
  emoji: string
  babyCost: number
  productItemId: ItemId
  productName: string
  productEmoji: string
  productSellPrice: number
  yieldPerCycle: number
  growDurationMs: number
  produceDurationMs: number
  feedIntervalMs: number
  collectExp: number
  unlockLevel: number
  preferredCropIds: EntityId[]
}

export interface ItemTemplate {
  id: ItemId
  name: string
  emoji: string
  price: number
  description: string
}

export type CropStage = 'sprout' | 'seedling' | 'growing' | 'mature' | 'wilted'
export type AnimalAgeStage = 'baby' | 'growing' | 'adult'

export interface CropInstance {
  instanceId: EntityId
  cropId: EntityId
  plantedAt: UnixMs
  readyAt: UnixMs
  witherAt: UnixMs
  wateredAt: UnixMs | null
  fertilizedAt: UnixMs | null
  weedScheduledAt: UnixMs | null
  weedClearedAt: UnixMs | null
  pestScheduledAt: UnixMs | null
  pestClearedAt: UnixMs | null
  stolenAmount: number
  rngSeed: number
}

export interface PlotState {
  id: EntityId
  index: number
  unlocked: boolean
  crop: CropInstance | null
}

export interface DecorSlot {
  itemId: EntityId
  placedAt: UnixMs
}

export interface FarmState {
  plots: PlotState[]
  /** 院子装饰位（P2 装饰系统），null = 空位 */
  decor: Array<DecorSlot | null>
}

export interface AnimalInstance {
  instanceId: EntityId
  animalId: EntityId
  bornAt: UnixMs
  adultAt: UnixMs
  lastFedAt: UnixMs
  hungryAt: UnixMs
  escapeRiskAt: UnixMs
  lastCollectedAt: UnixMs
  dirtyAt: UnixMs | null
  cleanedAt: UnixMs | null
  manureProgress: number
  rngSeed: number
  /** 繁殖冷却（P2 动物繁殖）：此时间前不能再次繁殖 */
  breedCooldownAt: UnixMs
}

export interface PenState {
  id: EntityId
  index: number
  unlocked: boolean
  animal: AnimalInstance | null
}

export interface RanchState {
  unlocked: boolean
  pens: PenState[]
}

export interface PlayerProfile {
  name: string
  level: number
  exp: number
  gold: number
}

export interface InventoryState {
  items: Record<ItemId, number>
}

export interface DailyCounters {
  dateKey: string // 本地日期 YYYY-MM-DD
  steals: number
  catches: number
  caughtFromNeighborIds: EntityId[]
}

export interface CooldownState {
  stealReadyAt: UnixMs
  catchReadyAt: UnixMs
}

export interface NeighborState {
  id: EntityId
  name: string
  avatar: string
  level: number
  farm: FarmState
  ranch: RanchState
  rngSeed: number
}

export interface SocialState {
  neighbors: NeighborState[]
  daily: DailyCounters
  cooldowns: CooldownState
}

export interface OfflineReport {
  from: UnixMs
  to: UnixMs
  maturedCropCount: number
  collectableProductCount: number
  animalsBecameHungry: number
  animalsEscaped: Array<{ animalName: string; penIndex: number }>
  stolenCrops: Array<{ cropName: string; amount: number }>
  caughtAnimals: Array<{ animalName: string }>
  notes: string[]
}

export type AchievementId = string

/** 每日任务类型（P2 成就与每日任务） */
export type TaskType =
  | 'plant-crops'
  | 'water-crops'
  | 'harvest-crops'
  | 'collect-products'
  | 'feed-animals'
  | 'sell-items'

export interface DailyTasksState {
  dateKey: string
  progress: Partial<Record<TaskType, number>>
  claimed: TaskType[]
}

export interface SaveGame {
  schemaVersion: number
  createdAt: UnixMs
  updatedAt: UnixMs
  lastSeenAt: UnixMs
  rngSeed: number
  runtimeMode: GameMode
  player: PlayerProfile
  inventory: InventoryState
  farm: FarmState
  ranch: RanchState
  social: SocialState
  tutorial: {
    completed: boolean
    skipped: boolean
    step: number
  }
  settings: {
    vibration: boolean
    sound: boolean
    reducedMotion: boolean
    /** 3D 画质档位。'auto' 由设备性能推断。 */
    quality: QualitySetting
  }
  stats: {
    cropsHarvested: number
    productsCollected: number
    goldEarned: number
    stealsSucceeded: number
    catchesSucceeded: number
    cropsPlanted: number
    animalsFed: number
    itemsSold: number
  }
  achievements: {
    unlocked: AchievementId[]
  }
  dailyTasks: DailyTasksState
  pendingOfflineReport: OfflineReport | null
}
