/** 牧场主界面（FR-200 ~ FR-207）：栏位 + 底部操作抽屉。
 *
 *  与 FarmScreen 同构：3D 模式下栏位按钮变成浮在场景上的热区，无 WebGL 时退回
 *  原有网格。两种模式的 aria-label 与操作流程完全一致。 */

import { useEffect, useState } from 'react'
import { useGameStore } from '../store/gameStore'
import { getAnimalView } from '../game/selectors'
import { ANIMAL_BY_ID, ANIMAL_TEMPLATES, CROP_TEMPLATES } from '../game/catalogs'
import { getRuntimeConfig } from '../game/config'
import { checkBreedable, getAnimalAgeStage } from '../game/ranchRules'
import { PEN_UNLOCK_LEVELS } from '../game/economyRules'
import type { AnimalInstance } from '../game/types'
import { BottomSheet } from '../components/BottomSheet'
import { ConfirmSheet } from '../components/ConfirmSheet'
import { ProgressBar } from '../components/ProgressBar'
import { useScene } from '../components/sceneContext'

export function RanchScreen() {
  const state = useGameStore()
  const scene = useScene()
  const config = getRuntimeConfig(state.runtimeMode)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [feedMode, setFeedMode] = useState(false)

  // 进入本屏时把 3D 场景切到牧场
  useEffect(() => {
    scene.setScene('ranch')
  }, [scene])

  // 抽屉打开时冻结相机
  const sheetOpen = selectedId !== null || confirmRemove
  useEffect(() => {
    scene.setInteractive(!sheetOpen)
    return () => scene.setInteractive(true)
  }, [scene, sheetOpen])

  const selectedPen = selectedId ? state.ranch.pens.find((p) => p.id === selectedId) ?? null : null
  const selectedAnimal = selectedPen?.animal ?? null
  const view = selectedAnimal ? getAnimalView(state.ranch, selectedPen!.index, state.now, config) : null
  const breedInfo = selectedPen ? checkBreedable(state.ranch, selectedPen.id, state.now) : null

  if (!state.ranch.unlocked) {
    return (
      <div>
        <h2 className="screen-title">我的牧场</h2>
        <div className="item-card">
          <span className="item-emoji">🐄</span>
          <div className="item-info">
            <div className="item-name">牧场未解锁</div>
            <div className="item-sub">达到 3 级后解锁牧场，解锁即赠送 1 只鸡幼崽和饲料。</div>
          </div>
        </div>
      </div>
    )
  }

  const is3D = scene.active

  return (
    <div className={is3D ? 'screen screen-3d' : 'screen'}>
      {!is3D && <h2 className="screen-title">我的牧场</h2>}
      <div className={is3D ? 'hotspot-layer' : 'grid-pens'}>
        {state.ranch.pens.map((p, index) => {
          const animal = p.animal
          const template = animal ? ANIMAL_BY_ID[animal.animalId] : null
          const v = animal ? getAnimalView(state.ranch, p.index, state.now, config) : null
          const alert = v ? v.hungry || v.dirty : false
          return (
            <button
              key={p.id}
              ref={(el) => scene.registerHotspot(`pen-${index}`, el)}
              className={
                is3D
                  ? `hotspot hotspot-pen${p.unlocked ? '' : ' locked'}${
                      v && v.collectableCycles > 0 ? ' ready' : ''
                    }${alert ? ' alert' : ''}`
                  : `pen${p.unlocked ? '' : ' locked'}`
              }
              onClick={() => p.unlocked && setSelectedId(p.id)}
              aria-label={p.unlocked ? (template ? `${template.name}栏位` : '空栏位') : '未解锁栏位'}
            >
              {p.unlocked && !animal && (
                <>
                  <span className="animal-emoji">➕</span>
                  {!is3D && <span className="pen-status">点击购买幼崽</span>}
                </>
              )}
              {p.unlocked && animal && template && v && (
                <>
                  {/* 3D 模式下动物由场景呈现，热区只留名字与状态 */}
                  {!is3D && (
                    <span className={`animal-emoji ${v.ageStage}`} aria-hidden="true">
                      {template.emoji}
                    </span>
                  )}
                  <span className="animal-name">{template.name}</span>
                  {!is3D && <span className="pen-status">{AGE_NAMES[v.ageStage]}</span>}
                  {v.ageStage !== 'adult' && <ProgressBar value={v.ageProgress} thin />}
                  <span className="pen-badges">
                    {v.hungry && (
                      <span className={`pen-badge ${v.severeHungry ? 'danger' : 'warn'}`}>
                        {v.severeHungry ? '🆘 快饿跑了' : '🍽️ 饿了'}
                      </span>
                    )}
                    {v.dirty && <span className="pen-badge warn">🧹 脏了</span>}
                    {v.collectableCycles > 0 && (
                      <span className="pen-badge ok">
                        {template.productEmoji}×{v.productAmount}
                      </span>
                    )}
                  </span>
                </>
              )}
              {!p.unlocked && (
                <>
                  <span className="animal-emoji">🔒</span>
                  {!is3D && (
                    <span className="pen-status">{PEN_UNLOCK_LEVELS[p.index - 2] ?? 20} 级解锁</span>
                  )}
                </>
              )}
            </button>
          )
        })}
      </div>

      {/* 栏位操作抽屉 */}
      <BottomSheet
        open={selectedPen !== null}
        onClose={() => {
          setSelectedId(null)
          setFeedMode(false)
        }}
        title={selectedAnimal ? ANIMAL_BY_ID[selectedAnimal.animalId]?.name : '空栏位'}
      >
        {selectedPen && !selectedAnimal && (
          <>
            <p className="muted">选择幼崽（需空闲且已解锁栏位）</p>
            {ANIMAL_TEMPLATES.map((t) => {
              const locked = state.player.level < t.unlockLevel
              const unaffordable = state.player.gold < t.babyCost
              return (
                <div key={t.id} className="item-card">
                  <span className="item-emoji">{t.emoji}</span>
                  <div className="item-info">
                    <div className="item-name">
                      {t.name} {locked && <span className="tag">{t.unlockLevel} 级解锁</span>}
                    </div>
                    <div className="item-sub">
                      🪙{t.babyCost} · 产物 {t.productEmoji}
                      {t.productName} · 成长 {Math.round(t.growDurationMs / 60_000)} 分钟
                    </div>
                  </div>
                  <button
                    className="btn btn-primary btn-sm"
                    disabled={locked || unaffordable}
                    onClick={() => {
                      state.buyAnimal(t.id)
                      setSelectedId(null)
                    }}
                  >
                    购买
                  </button>
                </div>
              )
            })}
          </>
        )}

        {selectedPen && selectedAnimal && view && (
          <>
            {!feedMode ? (
              <>
                <div className="row">
                  <span className="grow">
                    年龄进度 <ProgressBar value={view.ageProgress} />
                  </span>
                </div>
                <p className="muted">
                  阶段：{AGE_NAMES[view.ageStage]}
                  {view.ageStage !== 'adult' && ' · 喂食可加速成长'}
                  {view.hungry && (view.severeHungry ? ' · 严重饥饿，产出暂停！' : ' · 饥饿中，产出减半')}
                  {view.dirty && ' · 脏污，产量 -25%'}
                </p>
                {view.collectableCycles > 0 && (
                  <p className="muted" style={{ color: 'var(--green-dark)', fontWeight: 700 }}>
                    可收取：{ANIMAL_BY_ID[selectedAnimal.animalId].productEmoji}×{view.productAmount}
                    {view.fertilizerReady > 0 ? ` + 💩×${view.fertilizerReady}` : ''}
                  </p>
                )}
                <div className="tool-row">
                  <button className="btn btn-sm" onClick={() => setFeedMode(true)}>
                    🌾 喂食
                  </button>
                  {view.dirty && (
                    <button className="btn btn-sm" onClick={() => state.clean(selectedPen.id)}>
                      🧹 清理（+{EXP_CLEAN}经验）
                    </button>
                  )}
                  {view.collectableCycles > 0 && (
                    <button
                      className="btn btn-sm"
                      style={{ background: 'var(--sun)' }}
                      onClick={() => {
                        scene.playEffect('collect', `pen-${selectedPen.index}`)
                        state.collect(selectedPen.id)
                      }}
                    >
                      🧺 收取产物
                    </button>
                  )}
                  {breedInfo?.ok && (
                    <button
                      className="btn btn-sm"
                      style={{ background: 'var(--green-light)' }}
                      disabled={state.player.gold < breedInfo.fee}
                      aria-label="繁殖"
                      onClick={() => state.breed(selectedPen.id)}
                    >
                      💞 繁殖（🪙{breedInfo.fee}）
                    </button>
                  )}
                </div>
                {breedInfo && !breedInfo.ok && breedInfo.reason === 'no-mate' && (
                  <p className="muted">还需要一只成年同类即可繁殖</p>
                )}
                {breedInfo && !breedInfo.ok && breedInfo.reason === 'no-space' && (
                  <p className="muted">需要空闲栏位才能繁殖</p>
                )}
                {breedInfo && !breedInfo.ok && breedInfo.reason === 'cooldown' && (
                  <p className="muted">这只动物刚繁殖过，休息中</p>
                )}
                <div className="sheet-actions">
                  <button className="btn btn-danger grow" onClick={() => setConfirmRemove(true)}>
                    放归田野
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="muted">选择饲料：通用饲料缩短成长，作物饲料额外 +10% 加速</p>
                <div className="tool-row">
                  <button
                    className="btn btn-sm"
                    disabled={(state.inventory.items.feed ?? 0) <= 0}
                    onClick={() => {
                      state.feed(selectedPen.id, { kind: 'feed' })
                      setFeedMode(false)
                    }}
                  >
                    🌾 通用饲料 ×{(state.inventory.items.feed ?? 0)}
                  </button>
                  {CROP_TEMPLATES.filter((c) => ANIMAL_BY_ID[selectedAnimal.animalId].preferredCropIds.includes(c.id)).map((c) => (
                    <button
                      key={c.id}
                      className="btn btn-sm"
                      disabled={(state.inventory.items[c.id] ?? 0) <= 0}
                      onClick={() => {
                        state.feed(selectedPen.id, { kind: 'crop', cropId: c.id })
                        setFeedMode(false)
                      }}
                    >
                      {c.emoji} {c.name}（加速！）×{(state.inventory.items[c.id] ?? 0)}
                    </button>
                  ))}
                </div>
                <div className="sheet-actions">
                  <button className="btn btn-ghost grow" onClick={() => setFeedMode(false)}>
                    返回
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </BottomSheet>

      <ConfirmSheet
        open={confirmRemove}
        title="确认放归田野？"
        message={
          selectedAnimal && hasPendingProducts(selectedAnimal, state.now)
            ? '这只动物还有未收取的产物，放归后产物将消失。幼崽成本不返还。'
            : '放归后幼崽成本不返还。'
        }
        confirmLabel="放归"
        onConfirm={() => {
          if (selectedPen) state.removeAnimal(selectedPen.id)
          setSelectedId(null)
          setFeedMode(false)
        }}
        onClose={() => setConfirmRemove(false)}
      />
    </div>
  )
}

function hasPendingProducts(animal: AnimalInstance, now: number): boolean {
  const t = ANIMAL_BY_ID[animal.animalId]
  return getAnimalAgeStage(animal, t, now) === 'adult' && now > Math.max(animal.adultAt, animal.lastCollectedAt)
}

const AGE_NAMES: Record<string, string> = { baby: '幼崽', growing: '成长中', adult: '成年' }
const EXP_CLEAN = 5
