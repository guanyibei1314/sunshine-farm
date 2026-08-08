/** 全局 Toast/飘字层（FR-501）。 */

import { useGameStore } from '../store/gameStore'

export function ToastHost() {
  const toasts = useGameStore((s) => s.toasts)
  if (toasts.length === 0) return null
  return (
    <div className="toast-host" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`}>
          {t.msg}
        </div>
      ))}
    </div>
  )
}
