/** 仓库（FR-003）：按类别查看、单个/批量出售、保留作物提示、隐藏零数量。 */

import { useMemo, useState } from 'react'
import { useGameStore } from '../store/gameStore'
import { CROP_TEMPLATES, ITEM_META } from '../game/catalogs'
import type { ItemKind } from '../game/catalogs'
import type { ItemId } from '../game/types'
import { ConfirmSheet } from '../components/ConfirmSheet'
import { BottomSheet } from '../components/BottomSheet'

type Filter = 'all' | ItemKind

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'crop', label: '作物' },
  { id: 'product', label: '动物产物' },
  { id: 'item', label: '种子/道具' },
  { id: 'decor', label: '装饰' },
]

export function InventoryScreen({ onClose }: { onClose: () => void }) {
  const state = useGameStore()
  const [filter, setFilter] = useState<Filter>('all')
  const [hideZero, setHideZero] = useState(true)
  const [confirmSell, setConfirmSell] = useState<{ itemId: ItemId; qty: number } | null>(null)

  const rows = useMemo(() => {
    return Object.entries(state.inventory.items)
      .map(([id, count]) => ({ meta: ITEM_META[id], count }))
      .filter((r) => r.meta !== undefined)
      .filter((r) => (filter === 'all' ? true : r.meta.kind === filter))
      .filter((r) => !hideZero || r.count > 0)
      .sort((a, b) => a.meta.kind.localeCompare(b.meta.kind))
  }, [state.inventory.items, filter, hideZero])

  const feedableCrops = useMemo(() => {
    return CROP_TEMPLATES.filter((c) => (state.inventory.items[c.id] ?? 0) > 0).map((c) => c.name)
  }, [state.inventory.items])

  return (
    <>
      <BottomSheet open onClose={onClose} title="仓库" aria-label="仓库">
        <div className="filter-chips">
          {FILTERS.map((f) => (
            <button key={f.id} className={`cat-chip${filter === f.id ? ' active' : ''}`} style={{ flex: '0 0 auto' }} onClick={() => setFilter(f.id)}>
              {f.label}
            </button>
          ))}
          <button className="cat-chip" style={{ flex: '0 0 auto' }} onClick={() => setHideZero(!hideZero)}>
            {hideZero ? '显示空物品' : '隐藏空物品'}
          </button>
        </div>

        {feedableCrops.length > 0 && (
          <p className="muted">💡 作物可用来喂牧场动物：{feedableCrops.join('、')}</p>
        )}

        {rows.length === 0 && <p className="muted">仓库空空如也。</p>}

        {rows.map((r) => (
          <div key={r.meta.id} className="item-card">
            <span className="item-emoji" aria-hidden="true">
              {r.meta.emoji}
            </span>
            <div className="item-info">
              <div className="item-name">
                {r.meta.name}
                <span className="owned"> ×{r.count}</span>
              </div>
              <div className="item-sub">
                {r.meta.sellPrice !== null ? `可出售 🪙${r.meta.sellPrice}/个` : '不可出售'}
                {r.meta.kind === 'crop' && ' · 可作为动物饲料'}
              </div>
            </div>
            {r.meta.sellPrice !== null && (
              <div className="item-actions">
                <button
                  className="btn btn-sm"
                  aria-label={`出售1个${r.meta.name}`}
                  onClick={() => state.sellItem(r.meta.id, 1)}
                >
                  卖1
                </button>
                {r.count > 1 && (
                  <button
                    className="btn btn-sm btn-danger"
                    aria-label={`全部出售${r.meta.name}`}
                    onClick={() => setConfirmSell({ itemId: r.meta.id, qty: r.count })}
                  >
                    全卖
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
      </BottomSheet>

      <ConfirmSheet
        open={confirmSell !== null}
        title="批量出售？"
        message={
          confirmSell
            ? `将出售 ${ITEM_META[confirmSell.itemId].name}×${confirmSell.qty}，预计获得 🪙${confirmSell.qty * (ITEM_META[confirmSell.itemId].sellPrice ?? 0)}`
            : ''
        }
        confirmLabel="出售"
        onConfirm={() => {
          if (confirmSell) state.sellItem(confirmSell.itemId, confirmSell.qty)
          setConfirmSell(null)
        }}
        onClose={() => setConfirmSell(null)}
      />
    </>
  )
}
