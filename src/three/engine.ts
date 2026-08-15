/**
 * 渲染引擎：把 renderer / scene / camera / 大气 / 后处理装配成一个可驱动的整体。
 *
 * 这是一个命令式单例，不走 React 协调器——场景每帧都要更新，走 React 会把重建
 * 虚拟树的开销摊到每一帧上，移动端撑不住。React 只负责"挂载/卸载"和"把游戏状态
 * 喂进来"，帧内的一切由这里接管。
 */

import {
  ACESFilmicToneMapping,
  Clock,
  Group,
  type Object3D,
  PCFSoftShadowMap,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
} from 'three'
import { Atmosphere } from './atmosphere'
import { createMaterials, type MaterialLibrary } from './materials'
import { createPostPipeline, type PostPipeline } from './postfx'
import { effectivePixelRatio, type QualityProfile } from './quality'

export type FrameCallback = (dt: number, elapsed: number) => void

export class Engine {
  readonly scene = new Scene()
  readonly camera: PerspectiveCamera
  readonly renderer: WebGLRenderer
  readonly atmosphere: Atmosphere
  readonly materials: MaterialLibrary
  readonly quality: QualityProfile
  /** 场景内容挂在这个组下，切换农场/牧场时整组换掉，不动光照与天空 */
  readonly world = new Group()

  private readonly post: PostPipeline | null
  private readonly clock = new Clock()
  private readonly frameCallbacks = new Set<FrameCallback>()
  private rafId: number | null = null
  private elapsed = 0
  private running = false
  private contextLost = false
  private readonly canvas: HTMLCanvasElement
  private readonly onContextLost: (e: Event) => void
  private readonly onContextRestored: () => void

  constructor(canvas: HTMLCanvasElement, quality: QualityProfile) {
    this.canvas = canvas
    this.quality = quality

    this.renderer = new WebGLRenderer({
      canvas,
      // 开了后处理就由 SMAA 负责抗锯齿，再开 MSAA 是白花填充率
      antialias: !quality.postProcessing,
      alpha: false,
      powerPreference: 'high-performance',
      stencil: false,
    })
    this.renderer.setPixelRatio(effectivePixelRatio(quality))
    this.renderer.outputColorSpace = SRGBColorSpace
    // ACES 是电影调色的事实标准：高光滚降柔和，不会一亮就死白
    this.renderer.toneMapping = ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.05
    this.renderer.shadowMap.enabled = quality.shadows
    this.renderer.shadowMap.type = PCFSoftShadowMap

    // fov 38° ≈ 全画幅 50mm，接近人眼透视，比游戏常用的 60~75° 更"电影"
    this.camera = new PerspectiveCamera(38, 1, 0.5, 4000)
    this.camera.position.set(0, 14, 22)
    this.camera.lookAt(0, 0, 0)

    this.scene.add(this.world)
    this.materials = createMaterials(quality)
    this.atmosphere = new Atmosphere(this.scene, quality)
    this.post = quality.postProcessing
      ? createPostPipeline(this.renderer, this.scene, this.camera, quality)
      : null

    // WebGL 上下文可能被系统回收（后台标签页、显存吃紧），必须优雅处理
    this.onContextLost = (e: Event) => {
      e.preventDefault()
      this.contextLost = true
    }
    this.onContextRestored = () => {
      this.contextLost = false
      this.clock.getDelta() // 丢弃恢复期间累积的时间差
    }
    canvas.addEventListener('webglcontextlost', this.onContextLost)
    canvas.addEventListener('webglcontextrestored', this.onContextRestored)
  }

  add(object: Object3D): void {
    this.world.add(object)
  }

  remove(object: Object3D): void {
    this.world.remove(object)
  }

  /** 注册每帧回调，返回取消函数。 */
  onFrame(cb: FrameCallback): () => void {
    this.frameCallbacks.add(cb)
    return () => this.frameCallbacks.delete(cb)
  }

  setSize(width: number, height: number): void {
    if (width <= 0 || height <= 0) return
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(width, height, false)
    this.post?.setSize(width, height, effectivePixelRatio(this.quality))
  }

  start(): void {
    if (this.running) return
    this.running = true
    this.clock.getDelta()
    const loop = () => {
      if (!this.running) return
      this.rafId = requestAnimationFrame(loop)
      this.renderFrame()
    }
    this.rafId = requestAnimationFrame(loop)
  }

  stop(): void {
    this.running = false
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId)
      this.rafId = null
    }
  }

  private renderFrame(): void {
    if (this.contextLost) return
    // 切回前台时 delta 可能是几十秒，钳制住免得动画瞬移、粒子飞出场景
    const dt = Math.min(this.clock.getDelta(), 0.1)
    this.elapsed += dt

    this.atmosphere.update(dt, new Date())
    for (const cb of this.frameCallbacks) cb(dt, this.elapsed)

    if (this.post) {
      this.post.update(dt, this.atmosphere.currentTime.nightAmount)
      this.post.composer.render(dt)
    } else {
      this.renderer.render(this.scene, this.camera)
    }
  }

  dispose(): void {
    this.stop()
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost)
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored)
    this.frameCallbacks.clear()
    this.atmosphere.dispose()
    this.post?.dispose()
    disposeTree(this.world)
    this.materials.dispose()
    this.renderer.dispose()
  }
}

/** 递归释放一棵子树的几何体（材质由 MaterialLibrary 统一持有，这里不动）。 */
export function disposeTree(root: Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as Object3D & { geometry?: { dispose(): void } }
    mesh.geometry?.dispose()
  })
  root.clear()
}
