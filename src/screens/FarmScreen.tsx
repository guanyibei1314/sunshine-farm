/** 农场主界面（FR-100 ~ FR-108）：地块 + 底部操作抽屉。
 *
 *  两套呈现共用同一批按钮与同一套操作流程：
 *  - 3D 模式：按钮变成浮在场景上的热区，位置由 GameView 每帧投影写入 style；
 *  - 2D 模式（无 WebGL）：按钮退回原来的网格布局。
 *  无论哪种模式，`aria-label` 与点击行为都不变——这是无障碍与测试的契约。 */

import { useEffect, useMemo, useState } from 'react'
import { useGameStore } from '../store/gameStore'
import { getPlotView } from '../game/selectors'
import { CROP_BY_ID, CROP_TEMPLATES, DECOR_TEMPLATES } from '../game/catalogs'
import { PLOT_UNLOCK_LEVELS } from '../game/economyRules'
import { BottomSheet } from '../components/BottomSheet'
import { ConfirmSheet } from '../components/ConfirmSheet'
import { ProgressBar } from '../components/ProgressBar'
import { useScene } from '../components/sceneContext'

function formatMs(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000))
  const m = Math.floor(s / 60)
  const h = Math.floor(m / 60)
  if (h > 0) return `${h}小时${m % 60}分`
  if (m > 0) return `${m}分${s % 60}秒`
  return `${s}秒`
}

export function FarmScreen() {
  const state = useGameStore()
  const scene = useScene()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [confirmTill, setConfirmTill] = useState(false)
  const [selectedSeed, setSelectedSeed] = useState<string>('radish')
  const [decorSlot, setDecorSlot] = useState<number | null>(null)

  const now = state.now
  const selectedPlot = selectedId ? state.farm.plots.find((p) => p.id === selectedId) ?? null : null
  const selectedView = selectedPlot?.crop ? getPlotView(state, selectedPlot.index, now) : null

  const seedOptions = useMemo(
    () => CROP_TEMPLATES.filter((c) => c.unlockLevel <= state.player.level),
    [state.player.level],
  )

  // 进入本屏时把 3D 场景切到农场
  useEffect(() => {
    scene.setScene('farm')
  }, [scene])

  // 抽屉打开时冻结相机，否则在抽屉上滑动会连带转动镜头
  const sheetOpen = selectedPlot !== null || decorSlot !== null || confirmTill
  useEffect(() => {
    scene.setInteractive(!sheetOpen)
    return () => scene.setInteractive(true)
  }, [scene, sheetOpen])

  function openPlot(plotId: string) {
    const plot = state.farm.plots.find((p) => p.id === plotId)!
    if (!plot.unlocked) {
      const need = PLOT_UNLOCK_LEVELS[plot.index - 6] ?? 20
      state.showToast(`这块地 ${need} 级解锁`, 'warn')
      return
    }
    setSelectedId(plotId)
    if (!plot.crop && state.tutorial.step === 0 && !state.tutorial.completed && !state.tutorial.skipped) {
      state.advanceTutorial(1)
    }
  }

  const plot = selectedPlot
  const view = selectedView
  const is3D = scene.active

  return (
    <div className={is3D ? 'screen screen-3d' : 'screen'}>
      {!is3D && <h2 className="screen-title">我的农场</h2>}

      <div className={is3D ? 'hotspot-layer' : 'grid-farm'}>
        {state.farm.plots.map((p, index) => {
          const v = p.crop ? getPlotView(state, p.index, now) : null
          const template = p.crop ? CROP_BY_ID[p.crop.cropId] : null
          return (
            <button
              key={p.id}
              ref={(el) => scene.registerHotspot(`plot-${index}`, el)}
              className={
                is3D
                  ? `hotspot hotspot-plot${p.unlocked ? '' : ' locked'}${v?.stage === 'mature' ? ' ready' : ''}`
                  : `plot${p.unlocked ? '' : ' locked'}`
              }
              aria-label={p.unlocked ? (template ? `${template.name}地块` : '空地') : '未解锁地块'}
              onClick={() => openPlot(p.id)}
            >
              {/* 3D 模式下作物由场景呈现，热区只保留状态徽标 */}
              {!p.unlocked && <span className="plot-label">🔒</span>}
              {p.unlocked && !p.crop && <span className="plot-label">{is3D ? '＋' : '空地'}</span>}
              {p.unlocked && p.crop && template && v && (
                <>
                  {!is3D && (
                    <span className={`crop-emoji ${v.stage}`} aria-hidden="true">
                      {v.stage === 'wilted' ? '🥀' : template.emoji}
                    </span>
                  )}
                  {is3D && v.stage === 'wilted' && (
                    <span className="plot-label" aria-hidden="true">
                      🥀
                    </span>
                  )}
                  {v.weed && (
                    <span className="badge" title="杂草（-15% 产量）">
                      🌿
                    </span>
                  )}
                  {v.pest && (
                    <span className="badge" title="虫害（-15% 产量）" style={{ top: 22 }}>
                      🐛
                    </span>
                  )}
                  {v.stage === 'mature' && (
                    <span className="badge pulse" title="可以收获了">
                      ⭐
                    </span>
                  )}
                  {v.stage !== 'mature' && v.stage !== 'wilted' && (
                    <span className="plot-progress">
                      <ProgressBar value={v.progress} thin />
                    </span>
                  )}
                </>
              )}
            </button>
          )
        })}
      </div>

      {/* 院子装饰（P2 装饰系统） */}
      {!is3D && (
        <h2 className="screen-title" style={{ marginTop: 18 }}>
          我的院子
        </h2>
      )}
      <div
        className={is3D ? 'hotspot-layer' : 'grid-pens'}
        style={is3D ? undefined : { gridTemplateColumns: 'repeat(6, 1fr)', gap: 6 }}
      >
        {state.farm.decor.map((slot, i) => {
          const template = slot ? DECOR_TEMPLATES.find((d) => d.id === slot.itemId) : null
          return (
            <button
              key={i}
              ref={(el) => scene.registerHotspot(`decor-${i}`, el)}
              className={is3D ? `hotspot hotspot-decor${slot ? '' : ' empty'}` : 'mini-plot'}
              style={!is3D && !slot ? { borderStyle: 'dashed', opacity: 0.6 } : undefined}
              aria-label={slot ? `${template?.name ?? ''}装饰位` : `院子装饰位${i + 1}`}
              onClick={() => setDecorSlot(i)}
            >
              {slot ? (
                <span aria-hidden="true">{is3D ? '✦' : template?.emoji ?? '❓'}</span>
              ) : (
                <span className="muted" aria-hidden="true">
                  ＋
                </span>
              )}
            </button>
          )
        })}
      </div>

      {/* 装饰选择抽屉 */}
      <BottomSheet open={decorSlot !== null} onClose={() => setDecorSlot(null)} title="摆放装饰">
        {decorSlot !== null && state.farm.decor[decorSlot] !== null && (
          <>
            <p className="muted">这里已经摆了装饰，可以收回仓库。</p>
            <div className="sheet-actions">
              <button
                className="btn btn-danger grow"
                onClick={() => {
                  state.removeDecor(decorSlot)
                  setDecorSlot(null)
                }}
              >
                🏠 收回装饰
              </button>
            </div>
          </>
        )}
        <p className="muted">选择要摆放的装饰（不占地块，只做点缀）。</p>
        {DECOR_TEMPLATES.map((d) => {
          const owned = state.inventory.items[d.id] ?? 0
          return (
            <div key={d.id} className="item-card">
              <span className="item-emoji" aria-hidden="true">
                {d.emoji}
              </span>
              <div className="item-info">
                <div className="item-name">
                  {d.name} <span className="owned">×{owned}</span>
                </div>
                <div className="item-sub">{d.description} · 🪙{d.price}</div>
              </div>
              <button
                className="btn btn-primary btn-sm"
                disabled={owned <= 0}
                aria-label={`摆放${d.name}`}
                onClick={() => {
                  state.placeDecor(decorSlot!, d.id)
                  setDecorSlot(null)
                }}
              >
                摆放
              </button>
            </div>
          )
        })}
      </BottomSheet>

      {/* 地块操作抽屉 */}
      <BottomSheet
        open={selectedPlot !== null}
        onClose={() => setSelectedId(null)}
        title={plot?.crop ? CROP_BY_ID[plot.crop.cropId]?.name : '空地'}
      >
        {plot && !plot.crop && (
          <>
            <p className="muted">选择种子（拥有 {state.inventory.items[selectedSeed] ?? 0} 个）</p>
            <div className="seed-list">
              {seedOptions.map((c) => (
                <button
                  key={c.id}
                  className={`seed-option${selectedSeed === c.id ? ' selected' : ''}`}
                  disabled={(state.inventory.items[c.id] ?? 0) <= 0}
                  onClick={() => {
                    setSelectedSeed(c.id)
                    if (state.tutorial.step === 1 && !state.tutorial.completed && !state.tutorial.skipped) {
                      state.advanceTutorial(2)
                    }
                  }}
                  aria-label={`选择${c.name}种子`}
                >
                  <span className="so-emoji">{c.emoji}</span>
                  <span className="so-name">{c.name}</span>
                  <span className="muted">×{(state.inventory.items[c.id] ?? 0)}</span>
                </button>
              ))}
            </div>
            <div className="sheet-actions">
              <button
                className="btn btn-primary btn-lg btn-block"
                disabled={(state.inventory.items[selectedSeed] ?? 0) <= 0}
                onClick={() => {
                  state.plant(plot.id, selectedSeed)
                  scene.playEffect('plant', `plot-${plot.index}`)
                  setSelectedId(null)
                }}
              >
                🌱 播种
              </button>
            </div>
          </>
        )}

        {plot && plot.crop && view && (
          <>
            {view.stage !== 'mature' && view.stage !== 'wilted' ? (
              <>
                <div className="row">
                  <span className="grow">
                    进度 <ProgressBar value={view.progress} />
                  </span>
                </div>
                <p className="muted">
                  剩余 {formatMs(view.remainingMs)} · 当前：{STAGE_NAMES[view.stage]}
                </p>
                <div className="tool-row">
                  <button
                    className="btn btn-sm"
                    disabled={plot.crop.wateredAt !== null}
                    onClick={() => {
                      state.water(plot.id)
                      scene.playEffect('water', `plot-${plot.index}`)
                    }}
                    aria-label="浇水"
                  >
                    💧 浇水{plot.crop.wateredAt !== null ? '（已浇）' : ''}
                  </button>
                  <button
                    className="btn btn-sm"
                    disabled={plot.crop.fertilizedAt !== null || (state.inventory.items.fertilizer ?? 0) <= 0}
                    onClick={() => {
                      state.fertilize(plot.id)
                      scene.playEffect('fertilize', `plot-${plot.index}`)
                    }}
                    aria-label="施肥"
                  >
                    💩 施肥{plot.crop.fertilizedAt !== null ? '（已施）' : ''}
                  </button>
                  {view.weed && (
                    <button className="btn btn-sm" onClick={() => state.clearWeed(plot.id)}>
                      🌿 除草
                    </button>
                  )}
                  {view.pest && (
                    <button
                      className="btn btn-sm"
                      disabled={(state.inventory.items.pesticide ?? 0) <= 0}
                      onClick={() => state.clearPest(plot.id)}
                    >
                      🐛 除虫
                    </button>
                  )}
                </div>
                <div className="sheet-actions">
                  <button className="btn btn-danger grow" onClick={() => setConfirmTill(true)}>
                    铲除
                  </button>
                </div>
              </>
            ) : view.stage === 'mature' ? (
              <>
                <p className="muted">作物成熟了！收获可得 {view.harvestYield} 个、经验 +{view.harvestExp}</p>
                <div className="sheet-actions">
                  <button
                    className="btn btn-primary btn-lg grow"
                    onClick={() => {
                      scene.playEffect('harvest', `plot-${plot.index}`)
                      state.harvest(plot.id)
                    }}
                  >
                    🧺 收获 ×{view.harvestYield}
                  </button>
                  <button className="btn btn-danger grow" onClick={() => setConfirmTill(true)}>
                    铲除
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="muted">作物已枯萎，无法收获。铲除后重新种植。</p>
                <div className="sheet-actions">
                  <button className="btn btn-danger btn-lg grow" onClick={() => setConfirmTill(true)}>
                    🪓 铲除枯萎作物
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </BottomSheet>

      <ConfirmSheet
        open={confirmTill}
        title="确认铲除？"
        message="铲除后作物、种子和投入的金币都不会返还。"
        confirmLabel="铲除"
        onConfirm={() => {
          if (plot) state.till(plot.id)
          setSelectedId(null)
        }}
        onClose={() => setConfirmTill(false)}
      />
    </div>
  )
}

const STAGE_NAMES: Record<string, string> = {
  sprout: '发芽',
  seedling: '幼苗',
  growing: '成长',
}
