/**
 * 3D 场景的 React 宿主。
 *
 * 职责边界很窄：挂载/卸载 GameView、把存档变化喂进去、向下层提供"注册热区"的能力。
 * 它**不**参与每帧渲染——热区位置由 GameView 直接改 DOM style，React 在帧内是静止的。
 *
 * 没有 WebGL 时（jsdom、老设备、禁用硬件加速）整个 3D 层不挂载，`active` 为 false，
 * 各屏幕据此回退到原来的 2D 网格布局。这条降级路径是硬要求：单测就跑在这上面。
 *
 * three.js 走动态 import，会被打成独立 chunk——不支持 WebGL 的设备根本不会下载它。
 */

import { useEffect, useMemo, useRef, useSyncExternalStore, type ReactNode } from 'react'
import type { SaveGame } from '../game/types'
import { useGameStore } from '../store/gameStore'
import type { GameView } from '../three/gameView'
import { detectWebGL } from '../three/quality'
import { SceneContext, type SceneApi } from './sceneContext'

type SceneStatus = 'pending' | 'active' | 'failed'

/**
 * GameView 的挂载状态是一个**外部系统**的状态，不是渲染的产物。
 * 用外部 store + useSyncExternalStore 订阅它，而不是在 effect 里 setState——
 * 后者会引发级联渲染，React 的 lint 规则也会拦。
 */
function createStatusStore() {
  let status: SceneStatus = 'pending'
  const listeners = new Set<() => void>()
  return {
    get: () => status,
    set(next: SceneStatus) {
      if (next === status) return
      status = next
      for (const listener of listeners) listener()
    },
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

export function SceneProvider({ children }: { children: ReactNode }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const overlayRef = useRef<HTMLDivElement | null>(null)
  const viewRef = useRef<GameView | null>(null)
  /** GameView 就绪前收到的注册请求先存这里，就绪后补发 */
  const pendingRef = useRef(new Map<string, HTMLElement>())

  // 能力检测只做一次：它会创建并丢弃一个 WebGL 上下文，重复调用是浪费。
  // VITE_DISABLE_3D 让 E2E 默认跑 2D 降级路径；?force3d=1 可以就地覆盖回来。
  const supported = useMemo(() => {
    const forced =
      typeof location !== 'undefined' && new URLSearchParams(location.search).get('force3d') === '1'
    if (import.meta.env.VITE_DISABLE_3D === '1' && !forced) return false
    return detectWebGL()
  }, [])
  const statusStore = useMemo(() => createStatusStore(), [])
  const status = useSyncExternalStore(statusStore.subscribe, statusStore.get, () => 'pending' as SceneStatus)

  const reducedMotion = useGameStore((s) => s.settings.reducedMotion)
  const quality = useGameStore((s) => s.settings.quality)

  useEffect(() => {
    if (!supported) return
    const canvas = canvasRef.current
    const overlay = overlayRef.current
    if (!canvas || !overlay) return

    let disposed = false
    let view: GameView | null = null
    let unsubscribe: (() => void) | null = null

    // three 体积不小，动态加载让它单独成 chunk
    void import('../three/gameView')
      .then(({ GameView: GameViewCtor }) => {
        if (disposed) return
        view = new GameViewCtor({ canvas, overlay, quality, reducedMotion })
        viewRef.current = view

        for (const [id, el] of pendingRef.current) view.registerHotspot(id, el)
        pendingRef.current.clear()

        view.sync(useGameStore.getState() as SaveGame, Date.now())

        // 存档变化时同步场景。不做节流：sync 只遍历 12 块地，
        // 而 store 的更新频率本来就受 uiTickMs 限制。
        unsubscribe = useGameStore.subscribe((state) => {
          view?.sync(state as SaveGame, state.now)
        })

        statusStore.set('active')
      })
      .catch((err) => {
        // 加载或初始化失败（驱动异常、着色器编译失败）不能让整个应用崩掉，静默退回 2D
        console.warn('[pocket-farm] 3D 场景初始化失败，回退到 2D 界面', err)
        statusStore.set('failed')
      })

    return () => {
      disposed = true
      unsubscribe?.()
      viewRef.current = null
      view?.dispose()
      statusStore.set('pending')
    }
    // 画质或减弱动效变了要整个重建 GameView——渲染器、阴影贴图、后处理管线
    // 都是按 profile 一次性配置的，不支持热改
  }, [supported, reducedMotion, quality, statusStore])

  const api = useMemo<SceneApi>(
    () => ({
      active: status === 'active',
      registerHotspot: (id, element) => {
        const view = viewRef.current
        if (view) {
          view.registerHotspot(id, element)
        } else if (element) {
          pendingRef.current.set(id, element)
        } else {
          pendingRef.current.delete(id)
        }
      },
      setInteractive: (interactive) => viewRef.current?.setInteractive(interactive),
      setScene: (scene) => viewRef.current?.setScene(scene),
      playEffect: (kind, anchorId) => viewRef.current?.playEffect(kind, anchorId),
    }),
    [status],
  )

  return (
    <SceneContext.Provider value={api}>
      {supported && status !== 'failed' && (
        <div className="scene-root" aria-hidden="true">
          <canvas ref={canvasRef} className="scene-canvas" />
        </div>
      )}
      <div ref={overlayRef} className="scene-overlay" hidden />
      {children}
    </SceneContext.Provider>
  )
}
