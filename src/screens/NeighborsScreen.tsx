/** 邻居（FR-400 ~ FR-402）：列表 + 详情（偷菜/抓动物）。 */

import { useState } from 'react'
import { useGameStore } from '../store/gameStore'
import { summarizeNeighbor } from '../game/selectors'
import { ANIMAL_BY_ID, CROP_BY_ID } from '../game/catalogs'
import { getCropHarvestResult, getCropStage } from '../game/farmRules'
import { MAX_STOLEN_RATIO } from '../game/config'
import { getAnimalAgeStage, isSeverelyHungry } from '../game/ranchRules'
import type { NeighborState } from '../game/types'

export function NeighborsScreen() {
  const state = useGameStore()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selected = selectedId ? state.social.neighbors.find((n) => n.id === selectedId) ?? null : null

  if (selected) {
    return <NeighborDetail neighbor={selected} onBack={() => setSelectedId(null)} />
  }

  return (
    <div>
      <h2 className="screen-title">邻居们</h2>
      <p className="muted">去邻居家看看：偷一点成熟作物，或者抓一只成年动物回来养。</p>
      {state.social.neighbors.map((n) => {
        const s = summarizeNeighbor(n, state.now)
        return (
          <button key={n.id} className="neighbor-card" onClick={() => setSelectedId(n.id)} aria-label={`访问${n.name}的农场`}>
            <span className="avatar" aria-hidden="true">
              {n.avatar}
            </span>
            <span>
              <span className="n-name">
                {n.name} Lv.{n.level}
              </span>
              <br />
              <span className="n-sub">
                成熟作物 {s.maturePlots} · 动物 {s.animals}
              </span>
            </span>
            <span className="n-tags">
              {s.stealable && <span className="tag hot">可偷</span>}
              {s.catchable && <span className="tag hot">可抓</span>}
              {!s.stealable && !s.catchable && <span className="tag">暂无</span>}
            </span>
          </button>
        )
      })}
    </div>
  )
}

function NeighborDetail({ neighbor, onBack }: { neighbor: NeighborState; onBack: () => void }) {
  const state = useGameStore()
  const now = state.now
  const daily = state.social.daily
  const stealsLeft = Math.max(0, 8 - daily.steals)
  const catchesLeft = Math.max(0, 2 - daily.catches)
  const catchCooldownLeft = Math.max(0, state.social.cooldowns.catchReadyAt - now)
  const stealCooldownLeft = Math.max(0, state.social.cooldowns.stealReadyAt - now)
  const alreadyCaught = daily.caughtFromNeighborIds.includes(neighbor.id)

  return (
    <div>
      <button className="back-btn" onClick={onBack}>
        ← 返回邻居列表
      </button>
      <h2 className="screen-title">
        {neighbor.avatar} {neighbor.name} Lv.{neighbor.level}
      </h2>
      <p className="muted">
        今日剩余：偷菜 {stealsLeft} 次 · 抓动物 {catchesLeft} 次
        {stealCooldownLeft > 0 && ` · 偷菜冷却 ${Math.ceil(stealCooldownLeft / 60000)} 分钟`}
        {catchCooldownLeft > 0 && ` · 抓动物冷却 ${Math.ceil(catchCooldownLeft / 60000)} 分钟`}
        {alreadyCaught && ' · 今天已从这家抓过'}
      </p>

      <h3 className="screen-title" style={{ fontSize: 15 }}>
        🌾 {neighbor.name}的农场
      </h3>
      <div className="mini-grid">
        {neighbor.farm.plots.map((p, i) => {
          const crop = p.crop
          const template = crop ? CROP_BY_ID[crop.cropId] : null
          const stage = crop ? getCropStage(crop, now) : null
          const yieldAmount = crop && template ? getCropHarvestResult(crop, template, now).yieldAmount : 0
          const maxStealable = Math.max(1, Math.floor(yieldAmount * MAX_STOLEN_RATIO))
          const stealable = !!crop && stage === 'mature' && crop.stolenAmount < maxStealable && stealsLeft > 0 && stealCooldownLeft <= 0
          return (
            <div key={p.id} className="mini-plot" style={p.unlocked ? undefined : { opacity: 0.4 }}>
              {crop && template ? (
                <>
                  <span aria-hidden="true">{stage === 'wilted' ? '🥀' : template.emoji}</span>
                  {stage === 'mature' && (
                    <button
                      className="steal-btn"
                      disabled={!stealable}
                      aria-label={`偷取${template.name}`}
                      onClick={() => state.stealCrop(neighbor.id, i)}
                    >
                      偷
                    </button>
                  )}
                </>
              ) : (
                <span className="muted">空</span>
              )}
            </div>
          )
        })}
      </div>

      <h3 className="screen-title" style={{ fontSize: 15, marginTop: 16 }}>
        🐄 {neighbor.name}的牧场
      </h3>
      {!neighbor.ranch.unlocked ? (
        <p className="muted">邻居还没有牧场</p>
      ) : (
        <div className="grid-pens">
          {neighbor.ranch.pens.map((pen, i) => {
            const animal = pen.animal
            const template = animal ? ANIMAL_BY_ID[animal.animalId] : null
            if (!animal || !template) return <div key={pen.id} className="mini-pen" />
            const adult = getAnimalAgeStage(animal, template, now) === 'adult'
            const catchable = adult && !isSeverelyHungry(animal, now) && catchesLeft > 0 && catchCooldownLeft <= 0 && !alreadyCaught
            const animalCount = neighbor.ranch.pens.filter((x) => x.animal !== null).length
            return (
              <div key={pen.id} className="mini-pen">
                <span aria-hidden="true">{template.emoji}</span>
                {adult && animalCount > 1 && (
                  <button
                    className="catch-btn"
                    disabled={!catchable}
                    aria-label={`抓${template.name}`}
                    onClick={() => state.catchAnimal(neighbor.id, i)}
                  >
                    抓
                  </button>
                )}
              </div>
            )
          })}
        </div>
      )}
      <p className="muted" style={{ marginTop: 10 }}>
        {neighbor.name}的作物和动物也会随时间推进。抓动物后，邻居会补充新的成年动物。
      </p>
    </div>
  )
}
