/** 设置（§5、FR-501）：画质、震动、声音、动效、快速模式、重置存档。 */

import { useState } from 'react'
import { useGameStore } from '../store/gameStore'
import type { QualitySetting } from '../game/types'
import { BottomSheet } from '../components/BottomSheet'
import { ConfirmSheet } from '../components/ConfirmSheet'
import { useScene } from '../components/sceneContext'

const QUALITY_OPTIONS: Array<{ value: QualitySetting; label: string; sub: string }> = [
  { value: 'auto', label: '自动', sub: '按设备性能推断' },
  { value: 'low', label: '流畅', sub: '关阴影与后处理' },
  { value: 'medium', label: '均衡', sub: '阴影 + 泛光' },
  { value: 'high', label: '精细', sub: '高分辨率阴影 + 抗锯齿' },
]

export function SettingsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const state = useGameStore()
  const scene = useScene()
  const [confirmReset, setConfirmReset] = useState(false)
  const mode = state.runtimeMode

  return (
    <>
      <BottomSheet open={open} onClose={onClose} title="设置">
        {/* 画质只在 3D 实际启用时才有意义，无 WebGL 时整块隐藏免得给出无效开关 */}
        {scene.active && (
          <div className="item-card" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
            <div className="item-info">
              <div className="item-name">画质</div>
              <div className="item-sub">调低可提升帧率；切换会重建 3D 场景</div>
            </div>
            <div className="tool-row" role="group" aria-label="画质">
              {QUALITY_OPTIONS.map((o) => (
                <button
                  key={o.value}
                  className="btn btn-sm"
                  style={
                    state.settings.quality === o.value ? { background: 'var(--green)', color: '#fff' } : undefined
                  }
                  aria-pressed={state.settings.quality === o.value}
                  aria-label={`画质${o.label}`}
                  onClick={() => state.setSettings({ quality: o.value })}
                >
                  {o.label}
                </button>
              ))}
            </div>
            <div className="item-sub">
              {QUALITY_OPTIONS.find((o) => o.value === state.settings.quality)?.sub}
            </div>
          </div>
        )}
        <SettingRow
          label="减弱动效"
          sub="关闭作物摇曳、动物走动、镜头漂移与粒子"
          checked={state.settings.reducedMotion}
          onChange={(v) => state.setSettings({ reducedMotion: v })}
        />
        <SettingRow
          label="震动反馈"
          sub="操作成功时轻震动（10–20ms）"
          checked={state.settings.vibration}
          onChange={(v) => state.setSettings({ vibration: v })}
        />
        <SettingRow
          label="音效与音乐"
          sub="Web Audio 合成音效与背景音乐（无需素材）"
          checked={state.settings.sound}
          onChange={(v) => state.setSettings({ sound: v })}
        />
        <SettingRow
          label="快速模式（开发用）"
          sub={mode === 'fast' ? '当前 60 倍速，仅用于演示验证' : '当前正常速度'}
          checked={mode === 'fast'}
          onChange={(v) => state.setRuntimeMode(v ? 'fast' : 'normal')}
        />
        <div className="sheet-actions">
          <button className="btn btn-danger grow" onClick={() => setConfirmReset(true)}>
            🗑️ 重置存档
          </button>
        </div>
        <p className="muted" style={{ marginTop: 12, lineHeight: 1.6 }}>
          口袋庄园 · 农场与牧场（非官方复刻，与原产品权利方无关联）。
          <br />
          存档仅保存在当前浏览器（localStorage），清除浏览器数据将丢失进度。
        </p>
      </BottomSheet>

      <ConfirmSheet
        open={confirmReset}
        title="重置存档？"
        message="所有金币、作物、动物和等级将清空，且无法恢复。"
        confirmLabel="重置"
        onConfirm={() => state.resetSave()}
        onClose={() => setConfirmReset(false)}
      />
    </>
  )
}

function SettingRow({ label, sub, checked, onChange }: { label: string; sub: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="item-card" style={{ alignItems: 'center' }}>
      <div className="item-info">
        <div className="item-name">{label}</div>
        <div className="item-sub">{sub}</div>
      </div>
      <button
        className="btn btn-sm"
        style={checked ? { background: 'var(--green)', color: '#fff' } : undefined}
        aria-pressed={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
      >
        {checked ? '开' : '关'}
      </button>
    </div>
  )
}
