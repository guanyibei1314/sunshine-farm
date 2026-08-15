/**
 * GameView：3D 表现层对 React 的唯一门面。
 *
 * React 只做三件事——挂载/卸载、把存档喂进来、注册热区 DOM 元素。帧内的一切
 * （相机、动画、投影、渲染）都在这里闭环，不触发任何 React 重渲染。
 * 热区位置直接改 element.style，**绝不每帧 setState**：12 个热区 × 60fps 就是
 * 每秒 720 次状态更新，React 会被打死。
 */

import type { SaveGame } from '../game/types'
import { Engine } from './engine'
import { FarmScene } from './farmScene'
import { OrbitCamera } from './controls'
import { projectAnchors, type ScreenAnchor } from './anchors'
import { resolveQuality, type QualitySetting } from './quality'

export interface GameViewOptions {
  canvas: HTMLCanvasElement
  /** 承载热区按钮的容器，尺寸须与 canvas 一致 */
  overlay: HTMLElement
  quality: QualitySetting
  reducedMotion: boolean
}

export class GameView {
  private readonly engine: Engine
  private readonly farm: FarmScene
  private readonly controls: OrbitCamera
  private readonly overlay: HTMLElement
  private readonly canvas: HTMLCanvasElement

  /** id → 热区 DOM 元素 */
  private readonly hotspots = new Map<string, HTMLElement>()
  private readonly screenAnchors = new Map<string, ScreenAnchor>()
  private readonly resizeObserver: ResizeObserver | null

  private width = 1
  private height = 1

  constructor(options: GameViewOptions) {
    const quality = resolveQuality(options.quality, options.reducedMotion)
    this.canvas = options.canvas
    this.overlay = options.overlay

    this.engine = new Engine(options.canvas, quality)
    this.farm = new FarmScene(this.engine.materials, quality, 12, 6)
    this.engine.add(this.farm.group)

    // 取景要同时装下 12 块地、地平线和树线——只看见土地的画面是没有纵深的。
    // 地块网格约 12×9，装饰位还往前伸到 z≈7，所以视点中心略微前移。
    this.controls = new OrbitCamera(this.engine.camera, options.canvas)
    this.controls.target.set(0, 0.6, 1.4)
    // 极角 0.72rad ≈ 离顶 41°，是既能俯视全局又留得住天空的角度；正对着看会很呆板，
    // 所以方位角给一点偏移
    this.controls.setView(30, 0.95, 0.62)

    this.engine.onFrame((dt, elapsed) => this.frame(dt, elapsed))

    this.resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => this.handleResize())
        : null
    this.resizeObserver?.observe(options.canvas.parentElement ?? options.canvas)

    this.handleResize()
    this.engine.start()
  }

  /** 注册一个热区元素；返回注销函数。 */
  registerHotspot(id: string, element: HTMLElement | null): void {
    if (element) this.hotspots.set(id, element)
    else this.hotspots.delete(id)
  }

  /** 存档变化时调用（不在帧循环里）。 */
  sync(save: SaveGame, now: number): void {
    this.farm.sync(save, now)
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

    this.controls.update(dt, animate)

    // 下雨时风更大，作物摆得更凶
    const wind = 0.6 + this.engine.atmosphere.wetness * 0.9
    this.farm.update(elapsed, night, animate ? wind : 0)

    this.updateHotspots()
  }

  /** 把锚点投影结果写进热区元素的 style。这是每帧最热的路径，避免任何分配。 */
  private updateHotspots(): void {
    if (this.hotspots.size === 0) return
    projectAnchors(this.farm.getAnchors(), this.engine.camera, this.width, this.height, this.screenAnchors)

    for (const [id, element] of this.hotspots) {
      const anchor = this.screenAnchors.get(id)
      if (!anchor) continue
      if (!anchor.visible) {
        // 用 visibility 而不是 display，避免每帧触发重排
        element.style.visibility = 'hidden'
        continue
      }
      element.style.visibility = 'visible'
      element.style.transform = `translate3d(${anchor.x}px, ${anchor.y}px, 0) translate(-50%, -50%) scale(${anchor.scale.toFixed(3)})`
      // 近的盖住远的
      element.style.zIndex = String(1000 - Math.round(anchor.distance))
    }
  }

  /** 打开抽屉时暂停相机操作，免得手势穿透到 canvas。 */
  setInteractive(interactive: boolean): void {
    this.controls.setEnabled(interactive)
  }

  dispose(): void {
    this.resizeObserver?.disconnect()
    this.controls.dispose()
    this.farm.dispose()
    this.engine.dispose()
    this.hotspots.clear()
    this.screenAnchors.clear()
    this.overlay.replaceChildren()
  }
}
