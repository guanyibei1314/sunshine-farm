/**
 * GameView：3D 表现层对 React 的唯一门面。
 *
 * React 只做四件事——挂载/卸载、把存档喂进来、注册热区 DOM 元素、切换场景。
 * 帧内的一切（相机、动画、投影、渲染）都在这里闭环，不触发任何 React 重渲染。
 * 热区位置直接改 element.style，**绝不每帧 setState**：18 个热区 × 60fps 就是
 * 每秒上千次状态更新，React 会被打死。
 */

import type { GameRuntimeConfig, SaveGame } from '../game/types'
import { getRuntimeConfig } from '../game/config'
import { Engine } from './engine'
import { FarmScene } from './farmScene'
import { RanchScene } from './ranchScene'
import { OrbitCamera } from './controls'
import { projectAnchors, type ScreenAnchor, type WorldAnchor } from './anchors'
import { EffectSystem, type EffectKind } from './effects'
import { resolveQuality, type QualitySetting } from './quality'

export type SceneKind = 'farm' | 'ranch'

export interface GameViewOptions {
  canvas: HTMLCanvasElement
  /** 承载热区按钮的容器，尺寸须与 canvas 一致 */
  overlay: HTMLElement
  quality: QualitySetting
  reducedMotion: boolean
}

/** 每个场景的默认机位：距离、极角、方位角、视点高度与前移量。 */
const VIEWPOINTS: Record<SceneKind, { distance: number; polar: number; azimuth: number; targetZ: number }> = {
  // 取景要同时装下 12 块地和周边树线——只看见土地的画面是没有纵深的
  farm: { distance: 30, polar: 0.95, azimuth: 0.62, targetZ: 1.4 },
  // 牧场要带到谷仓，所以拉远一点、视点后移
  ranch: { distance: 28, polar: 0.9, azimuth: 0.16, targetZ: -0.8 },
}

export class GameView {
  private readonly engine: Engine
  private readonly farm: FarmScene
  private readonly ranch: RanchScene
  private readonly controls: OrbitCamera
  private readonly effects = new EffectSystem()
  private readonly overlay: HTMLElement
  private readonly canvas: HTMLCanvasElement

  /** id → 热区 DOM 元素 */
  private readonly hotspots = new Map<string, HTMLElement>()
  private readonly screenAnchors = new Map<string, ScreenAnchor>()
  private readonly resizeObserver: ResizeObserver | null

  private scene: SceneKind = 'farm'
  private runtimeConfig: GameRuntimeConfig = getRuntimeConfig('normal')
  private width = 1
  private height = 1

  constructor(options: GameViewOptions) {
    const quality = resolveQuality(options.quality, options.reducedMotion)
    this.canvas = options.canvas
    this.overlay = options.overlay

    this.engine = new Engine(options.canvas, quality)
    this.farm = new FarmScene(this.engine.materials, quality, 12, 6)
    this.ranch = new RanchScene(this.engine.materials, quality, 6)
    this.engine.add(this.farm.group)
    this.engine.add(this.ranch.group)
    this.ranch.group.visible = false
    this.engine.add(this.effects.points)

    this.controls = new OrbitCamera(this.engine.camera, options.canvas)
    this.applyViewpoint('farm')

    this.engine.onFrame((dt, elapsed) => this.frame(dt, elapsed))

    this.resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => this.handleResize()) : null
    this.resizeObserver?.observe(options.canvas.parentElement ?? options.canvas)

    this.handleResize()
    this.engine.start()
  }

  /** 注册一个热区元素；传 null 表示注销。 */
  registerHotspot(id: string, element: HTMLElement | null): void {
    if (element) this.hotspots.set(id, element)
    else this.hotspots.delete(id)
  }

  /** 切换农场/牧场。整组显隐，光照与天空不动。 */
  setScene(scene: SceneKind): void {
    if (scene === this.scene) return
    this.scene = scene
    this.farm.group.visible = scene === 'farm'
    this.ranch.group.visible = scene === 'ranch'
    this.applyViewpoint(scene)
    // 切场景后上一场景的热区不再投影，先全部藏起来免得残留在屏幕上
    for (const element of this.hotspots.values()) element.style.visibility = 'hidden'
  }

  /** 存档变化时调用（不在帧循环里）。 */
  sync(save: SaveGame, now: number): void {
    this.runtimeConfig = getRuntimeConfig(save.runtimeMode)
    this.farm.sync(save, now)
    this.ranch.sync(save, now, this.runtimeConfig)
  }

  /**
   * 在某个热区所在的位置播放一次特效。
   * 找不到锚点就静默忽略——特效是锦上添花，不该因为 id 拼错而抛错打断玩法。
   */
  playEffect(kind: EffectKind, anchorId: string): void {
    const anchors: readonly WorldAnchor[] =
      this.scene === 'farm' ? this.farm.getAnchors() : this.ranch.getAnchors()
    const anchor = anchors.find((a) => a.id === anchorId)
    if (!anchor) return
    this.effects.emit(kind, anchor.position)
  }

  /** 打开抽屉时暂停相机操作，免得手势穿透到 canvas。 */
  setInteractive(interactive: boolean): void {
    this.controls.setEnabled(interactive)
  }

  private applyViewpoint(scene: SceneKind): void {
    const vp = VIEWPOINTS[scene]
    this.controls.target.set(0, 0.6, vp.targetZ)
    this.controls.setView(vp.distance, vp.polar, vp.azimuth)
  }

  private handleResize(): void {
    const parent = this.canvas.parentElement
    const width = parent?.clientWidth || window.innerWidth
    const height = parent?.clientHeight || window.innerHeight
    this.width = width
    this.height = height
    this.engine.setSize(width, height)
  }

  private frame(dt: number, elapsed: number): void {
    const night = this.engine.atmosphere.currentTime.nightAmount
    const animate = this.engine.quality.animation

    this.controls.update(dt)

    if (this.scene === 'farm') {
      // 下雨时风更大，作物摆得更凶
      const wind = 0.6 + this.engine.atmosphere.wetness * 0.9
      this.farm.update(elapsed, night, animate ? wind : 0)
    } else {
      this.ranch.update(dt, elapsed, night)
    }

    this.effects.update(dt)
    this.updateHotspots()
  }

  /** 把锚点投影结果写进热区元素的 style。这是每帧最热的路径，避免任何分配。 */
  private updateHotspots(): void {
    if (this.hotspots.size === 0) return
    const anchors: readonly WorldAnchor[] =
      this.scene === 'farm' ? this.farm.getAnchors() : this.ranch.getAnchors()
    projectAnchors(anchors, this.engine.camera, this.width, this.height, this.screenAnchors)

    for (const [id, element] of this.hotspots) {
      const anchor = this.screenAnchors.get(id)
      if (!anchor) continue
      if (!anchor.visible) {
        // 用 visibility 而不是 display，避免每帧触发重排
        element.style.visibility = 'hidden'
        continue
      }
      element.style.visibility = 'visible'
      // 取整到整像素：亚像素抖动既让热区文字发糊，也会让自动化点击判定为"元素不稳定"。
      //
      // 这里刻意**不**把坐标钳进"顶栏/底栏之间的安全区"。试过，代价更大：被钳住的
      // 热区会在边界上互相重叠，点击落到被压在上面的那个热区对应的地块，玩家点 A
      // 却操作了 B。宁可让个别热区暂时被 HUD 挡住（转一下镜头即可），也不能让点击
      // 作用在错误的对象上。
      element.style.transform = `translate3d(${Math.round(anchor.x)}px, ${Math.round(anchor.y)}px, 0) translate(-50%, -50%) scale(${anchor.scale.toFixed(2)})`
      // 近的盖住远的
      element.style.zIndex = String(1000 - Math.round(anchor.distance))
    }
  }

  dispose(): void {
    this.resizeObserver?.disconnect()
    this.controls.dispose()
    this.farm.dispose()
    this.ranch.dispose()
    this.effects.dispose()
    this.engine.dispose()
    this.hotspots.clear()
    this.screenAnchors.clear()
    this.overlay.replaceChildren()
  }
}
