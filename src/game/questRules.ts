/** P2 成就与每日任务（纯函数）。
 *  - 成就：里程碑达成即自动解锁并发放金币，仅一次；
 *  - 每日任务：每天从任务池确定性抽取 3 个（由日期键哈希派生，重载不变化），
 *    进度按事件累积，完成后手动领取金币；日期变化自动重置。 */

import type { AchievementId, DailyTasksState, SaveGame, TaskType } from './types'
import { nextInt } from './random'
import { getDateKey } from './socialRules'

export interface TaskDef {
  id: TaskType
  name: string
  emoji: string
  description: string
  target: number
  reward: number
}

export const TASK_TEMPLATES: TaskDef[] = [
  { id: 'plant-crops', name: '播种', emoji: '🌱', description: '种下作物', target: 3, reward: 50 },
  { id: 'water-crops', name: '浇水', emoji: '💧', description: '给作物浇水', target: 3, reward: 30 },
  { id: 'harvest-crops', name: '收获', emoji: '🧺', description: '收获作物', target: 5, reward: 80 },
  { id: 'collect-products', name: '收取产物', emoji: '🥚', description: '收取动物产物', target: 3, reward: 60 },
  { id: 'feed-animals', name: '喂食', emoji: '🌾', description: '喂养动物', target: 2, reward: 40 },
  { id: 'sell-items', name: '出售', emoji: '🪙', description: '在仓库出售物品', target: 3, reward: 50 },
]

/** 日期键字符串哈希（确定性，跨重载稳定） */
export function hashString(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0
  return h
}

/** 当日任务：从任务池确定性抽取 3 个（种子 = 日期键哈希，同一天结果一致） */
export function getDailyTasks(dateKey: string): TaskDef[] {
  let seed = hashString(dateKey)
  const pool = [...TASK_TEMPLATES]
  const picked: TaskDef[] = []
  while (picked.length < 3 && pool.length > 0) {
    const r = nextInt(seed, 0, pool.length - 1)
    seed = r.nextSeed
    picked.push(pool.splice(r.value, 1)[0])
  }
  return picked
}

/** 日期变化时重置进度与已领取；同日不重置（§26 同规则） */
export function resetDailyTasksIfNeeded(tasks: DailyTasksState, now: number): DailyTasksState {
  const key = getDateKey(now)
  if (tasks.dateKey === key) return tasks
  return { dateKey: key, progress: {}, claimed: [] }
}

/** 事件驱动进度累积（重复事件在完成目标后不再计数） */
export function bumpTask(tasks: DailyTasksState, now: number, event: TaskType): DailyTasksState {
  const t = resetDailyTasksIfNeeded(tasks, now)
  const today = getDailyTasks(t.dateKey)
  if (!today.some((d) => d.id === event)) return t
  const current = t.progress[event] ?? 0
  const target = today.find((d) => d.id === event)!.target
  if (current >= target) return t
  return { ...t, progress: { ...t.progress, [event]: current + 1 } }
}

export interface ClaimResult {
  tasks: DailyTasksState
  gold: number
  ok: boolean
  reason: string
}

/** 领取任务奖励：进度达标且未领取 → 发放金币，标记已领取 */
export function claimTask(tasks: DailyTasksState, now: number, taskId: TaskType): ClaimResult {
  const t = resetDailyTasksIfNeeded(tasks, now)
  const def = getDailyTasks(t.dateKey).find((d) => d.id === taskId)
  if (!def) return { tasks: t, gold: 0, ok: false, reason: 'not-today' }
  if (t.claimed.includes(taskId)) return { tasks: t, gold: 0, ok: false, reason: 'claimed' }
  if ((t.progress[taskId] ?? 0) < def.target) return { tasks: t, gold: 0, ok: false, reason: 'incomplete' }
  return {
    tasks: { ...t, claimed: [...t.claimed, taskId] },
    gold: def.reward,
    ok: true,
    reason: 'ok',
  }
}

export interface AchievementDef {
  id: AchievementId
  name: string
  emoji: string
  description: string
  reward: number
  condition: (save: SaveGame) => boolean
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first-plant', name: '第一次播种', emoji: '🌱', description: '种下第一颗种子', reward: 20, condition: (s) => s.stats.cropsPlanted >= 1 },
  { id: 'first-harvest', name: '第一次收获', emoji: '🧺', description: '收获第一批作物', reward: 30, condition: (s) => s.stats.cropsHarvested >= 1 },
  { id: 'first-ranch', name: '牧场主', emoji: '🐄', description: '解锁牧场', reward: 150, condition: (s) => s.ranch.unlocked },
  { id: 'level-5', name: '小有名气', emoji: '⭐', description: '达到 5 级', reward: 200, condition: (s) => s.player.level >= 5 },
  { id: 'level-10', name: '庄园主', emoji: '👑', description: '达到 10 级', reward: 800, condition: (s) => s.player.level >= 10 },
  { id: 'rich-1000', name: '第一桶金', emoji: '🪙', description: '累计赚到 1000 金币', reward: 300, condition: (s) => s.stats.goldEarned >= 1000 },
  { id: 'steal-10', name: '神偷手', emoji: '🤏', description: '成功偷菜 10 次', reward: 200, condition: (s) => s.stats.stealsSucceeded >= 10 },
  { id: 'catch-5', name: '驯兽师', emoji: '🐾', description: '成功抓动物 5 次', reward: 200, condition: (s) => s.stats.catchesSucceeded >= 5 },
  { id: 'harvest-50', name: '丰收达人', emoji: '🌾', description: '累计收获 50 次', reward: 500, condition: (s) => s.stats.cropsHarvested >= 50 },
  { id: 'products-50', name: '满仓满库', emoji: '🥚', description: '累计收取 50 次产物', reward: 400, condition: (s) => s.stats.productsCollected >= 50 },
]

export interface AchievementCheckResult {
  newly: AchievementDef[]
  gold: number
}

/** 检查新达成成就（未解锁的返回；已解锁的不重复发奖） */
export function checkAchievements(save: SaveGame): AchievementCheckResult {
  const unlocked = new Set(save.achievements?.unlocked ?? [])
  const newly = ACHIEVEMENTS.filter((a) => !unlocked.has(a.id) && a.condition(save))
  return { newly, gold: newly.reduce((sum, a) => sum + a.reward, 0) }
}
