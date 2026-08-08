/** 顶部状态栏（FR-002）：等级、经验、金币、肥料、仓库与设置入口。 */

import { useGameStore } from '../store/gameStore'
import { requiredExp } from '../game/economyRules'

interface Props {
  onOpenInventory: () => void
  onOpenSettings: () => void
  onOpenQuests: () => void
}

export function TopStatusBar({ onOpenInventory, onOpenSettings, onOpenQuests }: Props) {
  const player = useGameStore((s) => s.player)
  const fertilizer = useGameStore((s) => s.inventory.items.fertilizer ?? 0)
  const mode = useGameStore((s) => s.runtimeMode)
  const expPct = Math.min(1, player.exp / requiredExp(player.level))

  return (
    <header className="topbar">
      <span className="level-chip" aria-label={`等级 ${player.level}`}>
        Lv.{player.level}
      </span>
      {mode === 'fast' && <span className="mode-badge">快速模式</span>}
      <span className="stat" aria-label={`金币 ${player.gold}`}>
        🪙{player.gold}
      </span>
      <span className="stat" aria-label={`肥料 ${fertilizer}`}>
        💩{fertilizer}
      </span>
      <span className="spacer" />
      <button className="icon-btn" aria-label="成就与任务" onClick={onOpenQuests}>
        🏆
      </button>
      <button className="icon-btn" aria-label="仓库" onClick={onOpenInventory}>
        🎒
      </button>
      <button className="icon-btn" aria-label="设置" onClick={onOpenSettings}>
        ⚙️
      </button>
      <div className="exp-bar" aria-label={`经验 ${player.exp}/${requiredExp(player.level)}`}>
        <i style={{ width: `${expPct * 100}%` }} />
      </div>
    </header>
  )
}
