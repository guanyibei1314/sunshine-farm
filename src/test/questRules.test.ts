/** P2 成就与每日任务规则测试。 */

import { describe, expect, it } from 'vitest'
import {
  ACHIEVEMENTS,
  bumpTask,
  checkAchievements,
  claimTask,
  getDailyTasks,
  hashString,
  resetDailyTasksIfNeeded,
} from '../game/questRules'
import { createSave } from '../game/initialState'
import type { DailyTasksState, TaskType } from '../game/types'

// 2026-08-08 12:00 本地时间（与 daily() 的 dateKey 一致）
const NOW = new Date(2026, 7, 8, 12, 0, 0).getTime()

function daily(): DailyTasksState {
  return { dateKey: '2026-08-08', progress: {}, claimed: [] }
}

describe('每日任务', () => {
  it('同一天抽取结果确定，且每次恰好 3 个', () => {
    const a = getDailyTasks('2026-08-08')
    const b = getDailyTasks('2026-08-08')
    expect(a).toHaveLength(3)
    expect(a).toEqual(b)
    const c = getDailyTasks('2026-08-09')
    expect(c).not.toEqual(a) // 不同日期任务不同（哈希不同）
  })

  it('日期变化重置进度；同日不重置', () => {
    const t: DailyTasksState = { ...daily(), progress: { 'plant-crops': 3 }, claimed: ['plant-crops'] as TaskType[] }
    const nextDay = resetDailyTasksIfNeeded(t, new Date(2026, 7, 9).getTime()) // 2026-08-09
    expect(nextDay.progress).toEqual({})
    expect(nextDay.claimed).toEqual([])
    expect(nextDay.dateKey).toBe('2026-08-09')
    const sameDay = resetDailyTasksIfNeeded(t, new Date(2026, 7, 8, 12).getTime())
    expect(sameDay.progress).toEqual(t.progress)
  })

  it('bumpTask 只推进当日任务且封顶于目标', () => {
    const today = getDailyTasks(daily().dateKey)
    const todayIds = today.map((t) => t.id)
    let t = daily()
    t = bumpTask(t, NOW, todayIds[0])
    expect(t.progress[todayIds[0]]).toBe(1)
    // 非当日任务不推进
    const other = TASK_IDS.find((id) => !todayIds.includes(id))!
    expect(other).toBeDefined() // 每天只抽 3 个，必然存在未入选的任务
    t = bumpTask(t, NOW, other)
    expect(t.progress[other]).toBeUndefined()
  })

  it('claimTask：达标才能领取，只能领一次，奖励金币', () => {
    const today = getDailyTasks(daily().dateKey)[0]
    const incomplete = claimTask(daily(), NOW, today.id)
    expect(incomplete.ok).toBe(false)
    expect(incomplete.reason).toBe('incomplete')

    const progress = { [today.id]: today.target } as DailyTasksState['progress']
    const ready = claimTask({ ...daily(), progress }, NOW, today.id)
    expect(ready.ok).toBe(true)
    expect(ready.gold).toBe(today.reward)
    expect(ready.tasks.claimed).toContain(today.id)

    const again = claimTask(ready.tasks, NOW, today.id)
    expect(again.ok).toBe(false)
    expect(again.reason).toBe('claimed')
  })
})

describe('成就', () => {
  it('首次达成自动解锁并累计奖励，重复检查不重复发奖', () => {
    const s = createSave(NOW, 1)
    s.stats.cropsPlanted = 1
    s.stats.cropsHarvested = 1
    const r1 = checkAchievements(s)
    expect(r1.newly.map((a) => a.id)).toContain('first-plant')
    expect(r1.newly.map((a) => a.id)).toContain('first-harvest')
    expect(r1.gold).toBe(20 + 30)

    // 已解锁后不再返回
    s.achievements.unlocked = r1.newly.map((a) => a.id)
    const r2 = checkAchievements(s)
    expect(r2.newly).toHaveLength(0)
    expect(r2.gold).toBe(0)
  })

  it('等级/牧场/经济里程碑成就', () => {
    const s = createSave(NOW, 1)
    s.player.level = 10
    s.ranch.unlocked = true
    s.stats.goldEarned = 1000
    s.stats.stealsSucceeded = 10
    s.stats.catchesSucceeded = 5
    s.stats.cropsHarvested = 50
    s.stats.productsCollected = 50
    const r = checkAchievements(s)
    const ids = r.newly.map((a) => a.id)
    expect(ids).toEqual(expect.arrayContaining(['first-ranch', 'level-5', 'level-10', 'rich-1000', 'steal-10', 'catch-5', 'harvest-50', 'products-50']))
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(10)
  })

  it('日期哈希确定性', () => {
    expect(hashString('2026-08-08')).toBe(hashString('2026-08-08'))
    expect(hashString('2026-08-08')).not.toBe(hashString('2026-08-09'))
  })
})

const TASK_IDS = ['plant-crops', 'water-crops', 'harvest-crops', 'collect-products', 'feed-animals', 'sell-items'] as const
