/**
 * 动作反馈特效：收获爆裂、浇水水花、施肥尘土、收取产物的星光。
 *
 * 用一个固定容量的粒子池，所有特效共用同一个 Points 与同一份 buffer——每次触发
 * 就从池里领一段粒子写入初值，播完自动归还。这样无论触发多频繁，都不会有新的
 * 几何体分配，也就不会有 GC 抖动。
 */

import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  NormalBlending,
  Points,
  ShaderMaterial,
  type Vector3,
} from 'three'
import { sparkTexture } from './textures'

export type EffectKind = 'harvest' | 'water' | 'fertilize' | 'collect' | 'plant'

interface EffectPreset {
  count: number
  color: number
  /** 初速度大小范围 */
  speed: [number, number]
  /** 重力加速度，正数向下 */
  gravity: number
  life: [number, number]
  size: number
  /** 向上发射的偏置：1 = 全部向上，0 = 各向同性 */
  upBias: number
  additive: boolean
}

const PRESETS: Record<EffectKind, EffectPreset> = {
  // 收获：金色碎屑向上炸开再落下
  harvest: { count: 26, color: 0xffc861, speed: [2.2, 4.6], gravity: 7.5, life: [0.6, 1.1], size: 0.16, upBias: 0.75, additive: true },
  // 浇水：蓝白水花，低、快、散得开
  water: { count: 20, color: 0x9fd8f0, speed: [1.2, 2.6], gravity: 9.5, life: [0.35, 0.7], size: 0.11, upBias: 0.5, additive: false },
  // 施肥：褐色尘土，慢且往外飘
  fertilize: { count: 16, color: 0xa98d63, speed: [0.6, 1.6], gravity: 2.2, life: [0.7, 1.3], size: 0.13, upBias: 0.3, additive: false },
  // 收取产物：白色星光，慢慢上升
  collect: { count: 18, color: 0xfff2c4, speed: [0.8, 1.8], gravity: -1.2, life: [0.7, 1.2], size: 0.14, upBias: 0.9, additive: true },
  // 播种：少量土粒
  plant: { count: 12, color: 0x8d7355, speed: [0.8, 1.8], gravity: 6, life: [0.35, 0.6], size: 0.1, upBias: 0.6, additive: false },
}

const POOL_SIZE = 400

const vertexShader = /* glsl */ `
  attribute float aSize;
  attribute float aLife;
  attribute vec3 aColor;
  varying float vLife;
  varying vec3 vColor;
  void main() {
    vLife = aLife;
    vColor = aColor;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    // 近大远小；乘 aLife 让粒子在消散时同时缩小
    gl_PointSize = aSize * aLife * 320.0 / max(1.0, -mv.z);
    gl_Position = projectionMatrix * mv;
  }
`

const fragmentShader = /* glsl */ `
  uniform sampler2D uTexture;
  varying float vLife;
  varying vec3 vColor;
  void main() {
    if (vLife <= 0.0) discard;
    vec4 tex = texture2D(uTexture, gl_PointCoord);
    gl_FragColor = vec4(vColor, tex.a * vLife);
  }
`

interface Particle {
  vx: number
  vy: number
  vz: number
  gravity: number
  life: number
  maxLife: number
}

export class EffectSystem {
  readonly points: Points

  private readonly positions: Float32Array
  private readonly sizes: Float32Array
  private readonly lives: Float32Array
  private readonly colors: Float32Array
  private readonly particles: Particle[] = []
  private readonly geometry: BufferGeometry
  private readonly material: ShaderMaterial
  private cursor = 0
  private activeCount = 0

  constructor() {
    this.positions = new Float32Array(POOL_SIZE * 3)
    this.sizes = new Float32Array(POOL_SIZE)
    this.lives = new Float32Array(POOL_SIZE)
    this.colors = new Float32Array(POOL_SIZE * 3)

    for (let i = 0; i < POOL_SIZE; i++) {
      this.particles.push({ vx: 0, vy: 0, vz: 0, gravity: 0, life: 0, maxLife: 1 })
    }

    this.geometry = new BufferGeometry()
    this.geometry.setAttribute('position', new BufferAttribute(this.positions, 3))
    this.geometry.setAttribute('aSize', new BufferAttribute(this.sizes, 1))
    this.geometry.setAttribute('aLife', new BufferAttribute(this.lives, 1))
    this.geometry.setAttribute('aColor', new BufferAttribute(this.colors, 3))

    this.material = new ShaderMaterial({
      uniforms: { uTexture: { value: sparkTexture() } },
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    })

    this.points = new Points(this.geometry, this.material)
    // 粒子会飞出包围盒，关掉视锥剔除免得整簇突然消失
    this.points.frustumCulled = false
    this.points.visible = false
  }

  /** 在指定世界位置触发一次特效。 */
  emit(kind: EffectKind, origin: Vector3): void {
    const preset = PRESETS[kind]
    const color = new Color(preset.color)
    // 加法混合适合发光的（收获、星光），普通混合适合泥土水花。
    // 一个 Points 只能有一种混合模式，取触发频率更高的那类为准。
    this.material.blending = preset.additive ? AdditiveBlending : NormalBlending

    for (let n = 0; n < preset.count; n++) {
      const i = this.cursor
      this.cursor = (this.cursor + 1) % POOL_SIZE

      const p = this.particles[i]
      const speed = preset.speed[0] + Math.random() * (preset.speed[1] - preset.speed[0])
      // 在球面上取方向，再按 upBias 把它往上掰
      const theta = Math.random() * Math.PI * 2
      const y = Math.random() * 2 - 1
      const r = Math.sqrt(Math.max(0, 1 - y * y))
      const uy = y * (1 - preset.upBias) + preset.upBias

      p.vx = Math.cos(theta) * r * speed
      p.vy = uy * speed
      p.vz = Math.sin(theta) * r * speed
      p.gravity = preset.gravity
      p.maxLife = preset.life[0] + Math.random() * (preset.life[1] - preset.life[0])
      p.life = p.maxLife

      this.positions[i * 3] = origin.x
      this.positions[i * 3 + 1] = origin.y
      this.positions[i * 3 + 2] = origin.z
      this.sizes[i] = preset.size
      this.lives[i] = 1
      this.colors[i * 3] = color.r
      this.colors[i * 3 + 1] = color.g
      this.colors[i * 3 + 2] = color.b
    }

    this.points.visible = true
  }

  update(dt: number): void {
    if (!this.points.visible) return

    let active = 0
    for (let i = 0; i < POOL_SIZE; i++) {
      const p = this.particles[i]
      if (p.life <= 0) {
        this.lives[i] = 0
        continue
      }

      p.life -= dt
      if (p.life <= 0) {
        this.lives[i] = 0
        continue
      }

      p.vy -= p.gravity * dt
      this.positions[i * 3] += p.vx * dt
      this.positions[i * 3 + 1] += p.vy * dt
      this.positions[i * 3 + 2] += p.vz * dt

      // 落到地面就停住，免得穿到地下去
      if (this.positions[i * 3 + 1] < 0.02) {
        this.positions[i * 3 + 1] = 0.02
        p.vx *= 0.4
        p.vz *= 0.4
        p.vy = 0
      }

      this.lives[i] = p.life / p.maxLife
      active++
    }

    this.activeCount = active
    this.points.visible = active > 0

    ;(this.geometry.getAttribute('position') as BufferAttribute).needsUpdate = true
    ;(this.geometry.getAttribute('aLife') as BufferAttribute).needsUpdate = true
    ;(this.geometry.getAttribute('aSize') as BufferAttribute).needsUpdate = true
    ;(this.geometry.getAttribute('aColor') as BufferAttribute).needsUpdate = true
  }

  get active(): number {
    return this.activeCount
  }

  dispose(): void {
    this.geometry.dispose()
    this.material.dispose()
  }
}
