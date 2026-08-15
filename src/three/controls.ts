/**
 * 触控轨道相机。
 *
 * 没有直接用 three 的 OrbitControls，原因是它默认的手感偏"看模型"（阻尼、缩放曲线、
 * 键盘平移都是为桌面浏览器调的），而这里需要的是手机上单手能转、并且**松手之后镜头
 * 会自己缓慢漂移**的电影感。后者是 OrbitControls 没有的，硬加要跟它的内部状态打架。
 *
 * 交互：单指拖拽 = 环绕；双指捏合 = 推拉；松手有惯性；闲置数秒后自动缓慢环绕。
 */

import { MathUtils, type PerspectiveCamera, Spherical, Vector3 } from 'three'

export interface OrbitLimits {
  minDistance: number
  maxDistance: number
  /** 极角下限（弧度），越小越俯视 */
  minPolar: number
  /** 极角上限，必须小于 π/2 才不会穿到地面以下 */
  maxPolar: number
}

const DEFAULT_LIMITS: OrbitLimits = {
  minDistance: 12,
  maxDistance: 42,
  minPolar: 0.35,
  maxPolar: 1.28,
}

export class OrbitCamera {
  readonly target = new Vector3(0, 1.2, 0)

  private readonly camera: PerspectiveCamera
  private readonly element: HTMLElement
  private readonly limits: OrbitLimits
  private readonly spherical = new Spherical(26, 1.0, 0.6)

  /** 拖拽速度，松手后按指数衰减形成惯性 */
  private velocityTheta = 0
  private velocityPhi = 0
  private zoomVelocity = 0

  private readonly pointers = new Map<number, { x: number; y: number }>()
  private lastPinchDistance = 0
  private idleTime = 0
  private enabled = true

  private readonly onPointerDown: (e: PointerEvent) => void
  private readonly onPointerMove: (e: PointerEvent) => void
  private readonly onPointerUp: (e: PointerEvent) => void
  private readonly onWheel: (e: WheelEvent) => void

  constructor(camera: PerspectiveCamera, element: HTMLElement, limits: Partial<OrbitLimits> = {}) {
    this.camera = camera
    this.element = element
    this.limits = { ...DEFAULT_LIMITS, ...limits }

    this.onPointerDown = (e) => {
      if (!this.enabled) return
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      this.idleTime = 0
      // 第二根手指落下时重置捏合基准，避免第一帧算出巨大的缩放增量
      if (this.pointers.size === 2) this.lastPinchDistance = this.pinchDistance()
    }

    this.onPointerMove = (e) => {
      if (!this.enabled) return
      const prev = this.pointers.get(e.pointerId)
      if (!prev) return
      const dx = e.clientX - prev.x
      const dy = e.clientY - prev.y
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      this.idleTime = 0

      if (this.pointers.size === 1) {
        // 以元素宽度归一化，保证不同屏宽下手感一致
        const w = this.element.clientWidth || 1
        this.velocityTheta -= (dx / w) * 5.5
        this.velocityPhi -= (dy / w) * 5.5
      } else if (this.pointers.size === 2) {
        const dist = this.pinchDistance()
        if (this.lastPinchDistance > 0) {
          this.zoomVelocity -= (dist - this.lastPinchDistance) * 0.06
        }
        this.lastPinchDistance = dist
      }
    }

    this.onPointerUp = (e) => {
      this.pointers.delete(e.pointerId)
      if (this.pointers.size < 2) this.lastPinchDistance = 0
    }

    this.onWheel = (e) => {
      if (!this.enabled) return
      e.preventDefault()
      this.zoomVelocity += Math.sign(e.deltaY) * 0.9
      this.idleTime = 0
    }

    element.addEventListener('pointerdown', this.onPointerDown)
    element.addEventListener('pointermove', this.onPointerMove)
    element.addEventListener('pointerup', this.onPointerUp)
    element.addEventListener('pointercancel', this.onPointerUp)
    element.addEventListener('pointerleave', this.onPointerUp)
    element.addEventListener('wheel', this.onWheel, { passive: false })

    this.apply()
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled
    if (!enabled) this.pointers.clear()
  }

  /** 直接设定机位，用于切换农场/牧场时的转场。 */
  setView(distance: number, polar: number, azimuth: number): void {
    this.spherical.radius = MathUtils.clamp(distance, this.limits.minDistance, this.limits.maxDistance)
    this.spherical.phi = MathUtils.clamp(polar, this.limits.minPolar, this.limits.maxPolar)
    this.spherical.theta = azimuth
    this.apply()
  }

  update(dt: number, allowIdleDrift: boolean): void {
    const interacting = this.pointers.size > 0
    this.idleTime = interacting ? 0 : this.idleTime + dt

    this.spherical.theta += this.velocityTheta * dt
    this.spherical.phi += this.velocityPhi * dt
    this.spherical.radius += this.zoomVelocity * dt

    // 闲置 4 秒后镜头开始极缓慢地环绕，画面就"活"了
    if (allowIdleDrift && this.idleTime > 4) {
      const ramp = Math.min(1, (this.idleTime - 4) / 3)
      this.spherical.theta += 0.02 * ramp * dt
    }

    this.spherical.phi = MathUtils.clamp(this.spherical.phi, this.limits.minPolar, this.limits.maxPolar)
    this.spherical.radius = MathUtils.clamp(
      this.spherical.radius,
      this.limits.minDistance,
      this.limits.maxDistance,
    )

    // 指数衰减的惯性：约 0.12 秒时间常数，跟手且不拖沓
    const decay = Math.exp(-dt / 0.12)
    this.velocityTheta *= decay
    this.velocityPhi *= decay
    this.zoomVelocity *= decay

    this.apply()
  }

  private pinchDistance(): number {
    const [a, b] = [...this.pointers.values()]
    if (!a || !b) return 0
    return Math.hypot(a.x - b.x, a.y - b.y)
  }

  private apply(): void {
    this.camera.position.setFromSpherical(this.spherical).add(this.target)
    this.camera.lookAt(this.target)
  }

  dispose(): void {
    this.element.removeEventListener('pointerdown', this.onPointerDown)
    this.element.removeEventListener('pointermove', this.onPointerMove)
    this.element.removeEventListener('pointerup', this.onPointerUp)
    this.element.removeEventListener('pointercancel', this.onPointerUp)
    this.element.removeEventListener('pointerleave', this.onPointerUp)
    this.element.removeEventListener('wheel', this.onWheel)
    this.pointers.clear()
  }
}
