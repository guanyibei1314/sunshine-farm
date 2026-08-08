/** 底部导航（FR-001）：农场/牧场/商店/邻居，切换不重置状态。 */

import type { Tab } from '../app/App'
import { useGameStore } from '../store/gameStore'

interface Props {
  tab: Tab
  onChange: (tab: Tab) => void
}

const TABS: Array<{ id: Tab; label: string; emoji: string }> = [
  { id: 'farm', label: '农场', emoji: '🌾' },
  { id: 'ranch', label: '牧场', emoji: '🐄' },
  { id: 'shop', label: '商店', emoji: '🛒' },
  { id: 'neighbors', label: '邻居', emoji: '🏘️' },
]

export function BottomNav({ tab, onChange }: Props) {
  const ranchUnlocked = useGameStore((s) => s.ranch.unlocked)
  return (
    <nav className="bottomnav" aria-label="主导航">
      {TABS.map((t) => (
        <button
          key={t.id}
          className={`nav-tab${tab === t.id ? ' active' : ''}`}
          aria-current={tab === t.id ? 'page' : undefined}
          aria-label={t.id === 'ranch' && !ranchUnlocked ? '牧场（3 级解锁）' : t.label}
          onClick={() => onChange(t.id)}
        >
          <span className="emoji">{t.emoji}</span>
          {t.label}
        </button>
      ))}
    </nav>
  )
}
