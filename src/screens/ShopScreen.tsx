/** 商店（FR-300 ~ FR-302）：种子/道具/幼崽/饲料分类，单买与步进数量购买。 */

import { useState } from 'react'
import { useGameStore } from '../store/gameStore'
import { ANIMAL_TEMPLATES, CROP_TEMPLATES, DECOR_TEMPLATES, ITEM_TEMPLATES } from '../game/catalogs'
import type { ItemId } from '../game/types'

type Category = 'seeds' | 'items' | 'animals' | 'feed' | 'decor'

const CATS: Array<{ id: Category; label: string }> = [
  { id: 'seeds', label: '种子' },
  { id: 'items', label: '道具' },
  { id: 'animals', label: '幼崽' },
  { id: 'feed', label: '饲料' },
  { id: 'decor', label: '装饰' },
]

export function ShopScreen() {
  const state = useGameStore()
  const [cat, setCat] = useState<Category>('seeds')
  const [qty, setQty] = useState(1)

  const gold = state.player.gold
  const level = state.player.level

  function resetQty() {
    setQty(1)
  }

  return (
    <div>
      <h2 className="screen-title">商店 · 🪙{gold}</h2>
      <div className="shop-cats">
        {CATS.map((c) => (
          <button
            key={c.id}
            className={`cat-chip${cat === c.id ? ' active' : ''}`}
            onClick={() => {
              setCat(c.id)
              resetQty()
            }}
          >
            {c.label}
          </button>
        ))}
      </div>

      {cat === 'seeds' &&
        CROP_TEMPLATES.map((c) => (
          <ItemRow
            key={c.id}
            emoji={c.emoji}
            name={c.name}
            sub={`成熟 ${Math.round(c.growDurationMs / 60_000)} 分钟 · 产量 ${c.baseYield} · 收获 +${c.harvestExp} 经验`}
            price={c.seedCost}
            owned={state.inventory.items[c.id] ?? 0}
            locked={level < c.unlockLevel}
            affordable={gold >= c.seedCost}
            qty={qty}
            onQty={setQty}
            onBuy={(n) => state.buyItem(c.id, n)}
          />
        ))}

      {cat === 'items' &&
        (['fertilizer', 'pesticide'] as ItemId[]).map((id) => (
          <ItemRow
            key={id}
            emoji={ITEM_TEMPLATES[id].emoji}
            name={ITEM_TEMPLATES[id].name}
            sub={ITEM_TEMPLATES[id].description}
            price={ITEM_TEMPLATES[id].price}
            owned={state.inventory.items[id] ?? 0}
            locked={false}
            affordable={gold >= ITEM_TEMPLATES[id].price}
            qty={qty}
            onQty={setQty}
            onBuy={(n) => state.buyItem(id, n)}
          />
        ))}

      {cat === 'animals' &&
        ANIMAL_TEMPLATES.map((a) => (
          <ItemRow
            key={a.id}
            emoji={a.emoji}
            name={`${a.name}幼崽`}
            sub={`产物 ${a.productEmoji}${a.productName} · 成长 ${Math.round(a.growDurationMs / 60_000)} 分钟 · 收取 +${a.collectExp} 经验`}
            price={a.babyCost}
            owned={state.ranch.pens.filter((p) => p.animal?.animalId === a.id).length}
            ownedLabel="在栏"
            locked={level < a.unlockLevel || !state.ranch.unlocked}
            lockedLabel={!state.ranch.unlocked ? '3 级解锁牧场' : `${a.unlockLevel} 级解锁`}
            affordable={gold >= a.babyCost}
            qty={1}
            onQty={() => undefined}
            onBuy={() => state.buyAnimal(a.id)}
          />
        ))}

      {cat === 'feed' && (
        <ItemRow
          key="feed"
          emoji={ITEM_TEMPLATES.feed.emoji}
          name="通用饲料"
          sub={ITEM_TEMPLATES.feed.description}
          price={ITEM_TEMPLATES.feed.price}
          owned={state.inventory.items.feed ?? 0}
          locked={false}
          affordable={gold >= ITEM_TEMPLATES.feed.price}
          qty={qty}
          onQty={setQty}
          onBuy={(n) => state.buyItem('feed', n)}
        />
      )}

      {cat === 'decor' &&
        DECOR_TEMPLATES.map((d) => (
          <ItemRow
            key={d.id}
            emoji={d.emoji}
            name={d.name}
            sub={`${d.description} · 摆放在农场院子`}
            price={d.price}
            owned={state.inventory.items[d.id] ?? 0}
            locked={false}
            affordable={gold >= d.price}
            qty={1}
            onQty={() => undefined}
            onBuy={() => state.buyItem(d.id, 1)}
          />
        ))}
    </div>
  )
}

interface ItemRowProps {
  emoji: string
  name: string
  sub: string
  price: number
  owned: number
  ownedLabel?: string
  locked: boolean
  lockedLabel?: string
  affordable: boolean
  qty: number
  onQty: (n: number) => void
  onBuy: (qty: number) => void
}

function ItemRow({ emoji, name, sub, price, owned, ownedLabel = '持有', locked, lockedLabel, affordable, qty, onQty, onBuy }: ItemRowProps) {
  return (
    <div className="item-card">
      <span className="item-emoji" aria-hidden="true">
        {emoji}
      </span>
      <div className="item-info">
        <div className="item-name">
          {name}{' '}
          {locked ? (
            <span className="tag">{lockedLabel ?? '未解锁'}</span>
          ) : (
            <span className="owned">
              {ownedLabel}×{owned}
            </span>
          )}
        </div>
        <div className="item-sub">{sub}</div>
        <div className="item-sub">🪙{price}</div>
      </div>
      <div className="item-actions">
        {qty > 1 && (
          <div className="qty-stepper" aria-label="购买数量">
            <button aria-label="减少数量" onClick={() => onQty(Math.max(1, qty - 1))}>
              −
            </button>
            <span className="qty">{qty}</span>
            <button aria-label="增加数量" onClick={() => onQty(qty + 1)}>
              +
            </button>
          </div>
        )}
        <button
          className="btn btn-primary btn-sm"
          disabled={locked || !affordable}
          onClick={() => onBuy(qty)}
        >
          购买{locked ? '' : ` ${qty > 1 ? `×${qty} ` : ''}🪙${price * qty}`}
        </button>
      </div>
    </div>
  )
}
