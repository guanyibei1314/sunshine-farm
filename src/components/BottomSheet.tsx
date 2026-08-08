/** 底部操作抽屉（§28）：最高 85vh、内部滚动、背景滚动锁定、遮罩点击关闭。 */

import { useEffect, type ReactNode } from 'react'

interface Props {
  open: boolean
  title?: string
  onClose: () => void
  children: ReactNode
  'aria-label'?: string
}

export function BottomSheet({ open, title, onClose, children, 'aria-label': ariaLabel }: Props) {
  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null
  return (
    <div className="sheet-overlay" onClick={onClose}>
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel ?? title ?? '操作面板'}
        onClick={(e) => e.stopPropagation()}
      >
        {title && <h3>{title}</h3>}
        {children}
      </div>
    </div>
  )
}
