/** 危险确认弹层（§29）：不使用浏览器 confirm()；遮罩不可误触关闭，只能通过按钮决定。 */

import { useEffect } from 'react'

interface Props {
  open: boolean
  title: string
  message?: string
  confirmLabel?: string
  onConfirm: () => void
  onClose: () => void
}

export function ConfirmSheet({ open, title, message, confirmLabel = '确认', onConfirm, onClose }: Props) {
  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  if (!open) return null
  return (
    <div className="confirm-overlay">
      <div className="confirm-box" role="alertdialog" aria-modal="true" aria-label={title}>
        <h3 style={{ margin: 0 }}>{title}</h3>
        {message && <p className="confirm-msg">{message}</p>}
        <div className="sheet-actions">
          <button className="btn btn-ghost grow" onClick={onClose}>
            取消
          </button>
          <button
            className="btn btn-danger grow"
            onClick={() => {
              onConfirm()
              onClose()
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
