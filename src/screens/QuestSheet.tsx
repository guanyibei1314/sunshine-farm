/** P2 成就与每日任务面板（顶部 🏆 入口）。 */

import { useState } from 'react'
import { useGameStore } from '../store/gameStore'
import { ACHIEVEMENTS, getDailyTasks } from '../game/questRules'
import { BottomSheet } from '../components/BottomSheet'
import { ProgressBar } from '../components/ProgressBar'

export function QuestSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const state = useGameStore()
  const [tab, setTab] = useState<'achievements' | 'tasks'>('achievements')

  const daily = state.dailyTasks
  const todayTasks = getDailyTasks(daily.dateKey || getTodayKey())
  const hasDaily = daily.dateKey !== ''

  return (
    <BottomSheet open={open} onClose={onClose} title="成就与任务" aria-label="成就与任务">
      <div className="shop-cats">
        <button className={`cat-chip${tab === 'achievements' ? ' active' : ''}`} onClick={() => setTab('achievements')}>
          🏆 成就
        </button>
        <button className={`cat-chip${tab === 'tasks' ? ' active' : ''}`} onClick={() => setTab('tasks')}>
          📋 每日任务
        </button>
      </div>

      {tab === 'achievements' && (
        <>
          <p className="muted">达成里程碑自动解锁并发放金币奖励（每个成就仅一次）。</p>
          {ACHIEVEMENTS.map((a) => {
            const unlocked = state.achievements.unlocked.includes(a.id)
            return (
              <div key={a.id} className="item-card">
                <span className="item-emoji" aria-hidden="true">
                  {a.emoji}
                </span>
                <div className="item-info">
                  <div className="item-name">
                    {a.name} {unlocked && <span className="tag" style={{ background: '#c8e6c9', color: 'var(--green-dark)' }}>已达成</span>}
                  </div>
                  <div className="item-sub">{a.description} · 奖励 🪙{a.reward}</div>
                </div>
              </div>
            )
          })}
        </>
      )}

      {tab === 'tasks' && (
        <>
          {!hasDaily ? (
            <p className="muted">今天还没有任务记录，完成任意操作后任务将出现。</p>
          ) : (
            todayTasks.map((t) => {
              const progress = Math.min(daily.progress[t.id] ?? 0, t.target)
              const claimed = daily.claimed.includes(t.id)
              const done = progress >= t.target
              return (
                <div key={t.id} className="item-card">
                  <span className="item-emoji" aria-hidden="true">
                    {t.emoji}
                  </span>
                  <div className="item-info">
                    <div className="item-name">
                      {t.name} · {t.description}
                    </div>
                    <div className="item-sub">
                      进度 {progress}/{t.target} · 奖励 🪙{t.reward}
                    </div>
                    <ProgressBar value={progress / t.target} thin />
                  </div>
                  <button
                    className={`btn btn-sm${done && !claimed ? ' btn-primary' : ''}`}
                    disabled={!done || claimed}
                    aria-label={`领取${t.name}任务奖励`}
                    onClick={() => state.claimTask(t.id)}
                  >
                    {claimed ? '已领取' : done ? '领取' : '进行中'}
                  </button>
                </div>
              )
            })
          )}
        </>
      )}
    </BottomSheet>
  )
}

function getTodayKey(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
