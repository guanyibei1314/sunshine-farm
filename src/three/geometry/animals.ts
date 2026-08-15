/**
 * 动物的程序化低模。
 *
 * 六种动物共用一套"躯干 + 头 + 腿 + 特征件"的搭法，靠比例、颜色和特征件区分种类。
 * 和作物一样：每种只建一次几何体，多只动物共享。
 *
 * 幼崽不用单独建模——按比例缩小并把头放大（幼体头身比更大，这是所有幼崽都有的
 * 特征），比另建一套省事得多，识别度也够。
 */

import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  SphereGeometry,
} from 'three'
import type { MaterialLibrary } from '../materials'

export interface AnimalModel {
  group: Group
  /** 头部，用于低头吃草与呼吸动画 */
  head: Group
  /** 躯干，用于呼吸起伏 */
  body: Mesh
  /** 躯干的基准 y 缩放。呼吸动画在此基础上乘一个系数，
   *  而不是在上一帧的结果上累乘——后者会随浮点误差慢慢漂移。 */
  baseBodyScaleY: number
  /** 成年体高，用于摆放状态图标 */
  height: number
}

interface AnimalSpec {
  bodyColor: number
  accentColor: number
  /** 躯干尺寸 [长, 高, 宽] */
  body: [number, number, number]
  headRadius: number
  legHeight: number
  legRadius: number
  /** 四足还是两足 */
  legs: 2 | 4
  /** 特征件构造 */
  features?: (g: Group, m: MaterialLibrary, spec: AnimalSpec) => void
}

function addBeak(group: Group, materials: MaterialLibrary, color: number, z: number, y: number): void {
  const beak = new Mesh(new ConeGeometry(0.055, 0.14, 5), materials.solid(color, { roughness: 0.5 }))
  beak.position.set(0, y, z)
  beak.rotation.x = Math.PI / 2
  group.add(beak)
}

function addComb(group: Group, materials: MaterialLibrary, y: number): void {
  const comb = new Mesh(new BoxGeometry(0.04, 0.1, 0.16), materials.solid(0xcc3a2e, { roughness: 0.6 }))
  comb.position.set(0, y, 0.02)
  group.add(comb)
}

function addEars(group: Group, materials: MaterialLibrary, color: number, length: number, y: number): void {
  for (const x of [-0.07, 0.07]) {
    const ear = new Mesh(new CylinderGeometry(0.035, 0.02, length, 5), materials.solid(color, { roughness: 0.85 }))
    ear.position.set(x, y + length * 0.4, -0.02)
    ear.rotation.z = x > 0 ? -0.16 : 0.16
    group.add(ear)
  }
}

function addHorns(group: Group, materials: MaterialLibrary, y: number): void {
  for (const x of [-0.1, 0.1]) {
    const horn = new Mesh(new ConeGeometry(0.035, 0.14, 5), materials.solid(0xe6dcc4, { roughness: 0.5 }))
    horn.position.set(x, y, 0)
    horn.rotation.z = x > 0 ? -0.5 : 0.5
    group.add(horn)
  }
}

function addTail(group: Group, materials: MaterialLibrary, color: number, z: number, y: number): void {
  const tail = new Mesh(new SphereGeometry(0.07, 6, 5), materials.solid(color, { roughness: 0.9 }))
  tail.position.set(0, y, z)
  group.add(tail)
}

const SPECS: Record<string, AnimalSpec> = {
  chicken: {
    bodyColor: 0xf2ede2,
    accentColor: 0xe8a33d,
    body: [0.34, 0.3, 0.28],
    headRadius: 0.13,
    legHeight: 0.16,
    legRadius: 0.022,
    legs: 2,
    features: (g, m) => {
      addBeak(g, m, 0xe8a33d, 0.14, 0)
      addComb(g, m, 0.13)
    },
  },
  duck: {
    bodyColor: 0xe8e4d8,
    accentColor: 0xe0a92e,
    body: [0.42, 0.28, 0.3],
    headRadius: 0.12,
    legHeight: 0.13,
    legRadius: 0.024,
    legs: 2,
    features: (g, m) => {
      // 鸭喙是扁的，用压扁的盒子而不是锥体
      const bill = new Mesh(new BoxGeometry(0.11, 0.04, 0.16), m.solid(0xe0a92e, { roughness: 0.5 }))
      bill.position.set(0, -0.01, 0.15)
      g.add(bill)
    },
  },
  rabbit: {
    bodyColor: 0xd8d2c8,
    accentColor: 0xf0e8e0,
    body: [0.34, 0.28, 0.26],
    headRadius: 0.12,
    legHeight: 0.1,
    legRadius: 0.028,
    legs: 4,
    features: (g, m) => addEars(g, m, 0xe4ded4, 0.26, 0.08),
  },
  cow: {
    bodyColor: 0xf0ece4,
    accentColor: 0x33302c,
    body: [0.92, 0.6, 0.5],
    headRadius: 0.22,
    legHeight: 0.42,
    legRadius: 0.055,
    legs: 4,
    features: (g, m) => {
      addHorns(g, m, 0.16)
      // 奶牛的黑斑
      for (const [x, y, z, s] of [
        [0.12, 0.05, 0.2, 0.16],
        [-0.15, -0.02, -0.12, 0.13],
      ] as Array<[number, number, number, number]>) {
        const spot = new Mesh(new SphereGeometry(s, 7, 6), m.solid(0x33302c, { roughness: 0.9 }))
        spot.position.set(x, y, z)
        spot.scale.set(1, 0.7, 0.6)
        g.add(spot)
      }
    },
  },
  sheep: {
    bodyColor: 0xf4f1ea,
    accentColor: 0x3a3530,
    body: [0.62, 0.52, 0.44],
    headRadius: 0.15,
    legHeight: 0.3,
    legRadius: 0.04,
    legs: 4,
    features: (g, m) => {
      // 羊毛：躯干外面再糊几团球，做出蓬松感
      for (const [x, y, z] of [
        [0.18, 0.14, 0.1],
        [-0.18, 0.14, -0.1],
        [0, 0.2, 0.16],
        [0, 0.16, -0.18],
      ] as Array<[number, number, number]>) {
        const puff = new Mesh(new SphereGeometry(0.2, 7, 6), m.solid(0xf7f5f0, { roughness: 1 }))
        puff.position.set(x, y, z)
        g.add(puff)
      }
    },
  },
  goose: {
    bodyColor: 0xfafaf6,
    accentColor: 0xe08a2e,
    body: [0.46, 0.34, 0.32],
    headRadius: 0.11,
    legHeight: 0.2,
    legRadius: 0.026,
    legs: 2,
    features: (g, m) => {
      addBeak(g, m, 0xe08a2e, 0.13, 0)
      // 鹅的长脖子
      const neck = new Mesh(new CylinderGeometry(0.055, 0.07, 0.3, 6), m.solid(0xfafaf6, { roughness: 0.85 }))
      neck.position.set(0, -0.2, -0.01)
      g.add(neck)
    },
  },
}

const cache = new Map<string, AnimalSpec>()

/** 构造一只动物。每次调用都建新的 Group（动物要各自动画），但几何体开销很小。 */
export function createAnimal(animalId: string, materials: MaterialLibrary): AnimalModel {
  let spec = cache.get(animalId)
  if (!spec) {
    spec = SPECS[animalId] ?? SPECS.chicken
    cache.set(animalId, spec)
  }

  const group = new Group()
  const [bl, bh, bw] = spec.body
  const bodyMat = materials.solid(spec.bodyColor, { roughness: 0.88 })

  // 躯干：用球压成椭球，比盒子更像活物
  const body = new Mesh(new SphereGeometry(0.5, 10, 8), bodyMat)
  body.scale.set(bw, bh, bl)
  body.position.y = spec.legHeight + bh * 0.5
  body.castShadow = true
  group.add(body)

  // 头：单独成组，方便做低头动作
  const head = new Group()
  const skull = new Mesh(new SphereGeometry(spec.headRadius, 9, 7), bodyMat)
  skull.castShadow = true
  head.add(skull)

  for (const x of [-spec.headRadius * 0.45, spec.headRadius * 0.45]) {
    const eye = new Mesh(new SphereGeometry(spec.headRadius * 0.18, 5, 4), materials.solid(0x1a1714, { roughness: 0.3 }))
    eye.position.set(x, spec.headRadius * 0.2, spec.headRadius * 0.82)
    head.add(eye)
  }

  spec.features?.(head, materials, spec)

  // 两足动物头在躯干正上方，四足动物头在前端
  head.position.set(
    0,
    spec.legHeight + bh * (spec.legs === 2 ? 0.95 : 0.75),
    spec.legs === 2 ? bl * 0.18 : bl * 0.52,
  )
  group.add(head)

  // 腿
  const legMat = materials.solid(spec.accentColor, { roughness: 0.7 })
  const legGeo = new CylinderGeometry(spec.legRadius, spec.legRadius, spec.legHeight, 5)
  const legPositions: Array<[number, number]> =
    spec.legs === 2
      ? [
          [-bw * 0.28, 0],
          [bw * 0.28, 0],
        ]
      : [
          [-bw * 0.32, bl * 0.32],
          [bw * 0.32, bl * 0.32],
          [-bw * 0.32, -bl * 0.32],
          [bw * 0.32, -bl * 0.32],
        ]
  for (const [x, z] of legPositions) {
    const leg = new Mesh(legGeo, legMat)
    leg.position.set(x, spec.legHeight * 0.5, z)
    leg.castShadow = true
    group.add(leg)
  }

  if (spec.legs === 4) addTail(group, materials, spec.bodyColor, -bl * 0.55, spec.legHeight + bh * 0.7)

  return { group, head, body, baseBodyScaleY: bh, height: spec.legHeight + bh + spec.headRadius * 2 }
}

/** 幼崽：整体缩小，但头相对放大——幼体头身比更大是通用特征，一眼就能认出。 */
export function applyAgeScale(model: AnimalModel, ageStage: 'baby' | 'growing' | 'adult'): void {
  const scale = ageStage === 'baby' ? 0.45 : ageStage === 'growing' ? 0.72 : 1
  model.group.scale.setScalar(scale)
  model.head.scale.setScalar(ageStage === 'baby' ? 1.35 : ageStage === 'growing' ? 1.15 : 1)
}

export interface AnimalAnimState {
  /** 相位偏移，让同栏动物不同步 */
  phase: number
  /** 当前朝向角，走动时平滑转向 */
  heading: number
  /** 在栏内的相对位置 */
  offsetX: number
  offsetZ: number
  /** 下一次改变目标的倒计时 */
  wanderTimer: number
  targetX: number
  targetZ: number
}

export function createAnimState(seed: number): AnimalAnimState {
  return {
    phase: (seed % 100) / 100 * Math.PI * 2,
    heading: 0,
    offsetX: 0,
    offsetZ: 0,
    wanderTimer: (seed % 37) / 10,
    targetX: 0,
    targetZ: 0,
  }
}

/**
 * 待机动画：呼吸起伏 + 偶尔踱步 + 低头。
 * 动物完全静止会让整个牧场看起来像标本陈列，这点动静很便宜但效果显著。
 */
export function animateAnimal(
  model: AnimalModel,
  state: AnimalAnimState,
  dt: number,
  elapsed: number,
  radius: number,
): void {
  // 呼吸：躯干做极小幅度的缩放脉动
  const breath = 1 + Math.sin(elapsed * 1.6 + state.phase) * 0.022
  model.body.scale.y = model.baseBodyScaleY * breath

  // 低头啄食/吃草：大部分时间抬头，偶尔埋头一会儿
  const graze = Math.max(0, Math.sin(elapsed * 0.35 + state.phase * 1.7) - 0.6) / 0.4
  model.head.rotation.x = graze * 0.75

  // 踱步：每隔几秒挑一个新目标点，然后慢慢挪过去
  state.wanderTimer -= dt
  if (state.wanderTimer <= 0) {
    state.wanderTimer = 3 + Math.random() * 5
    const a = Math.random() * Math.PI * 2
    const r = Math.random() * radius
    state.targetX = Math.cos(a) * r
    state.targetZ = Math.sin(a) * r
  }

  const dx = state.targetX - state.offsetX
  const dz = state.targetZ - state.offsetZ
  const dist = Math.hypot(dx, dz)
  if (dist > 0.02) {
    const speed = Math.min(dist, 0.35 * dt)
    state.offsetX += (dx / dist) * speed
    state.offsetZ += (dz / dist) * speed
    // 转向朝着移动方向，插值避免瞬间打转
    const want = Math.atan2(dx, dz)
    let delta = want - state.heading
    while (delta > Math.PI) delta -= Math.PI * 2
    while (delta < -Math.PI) delta += Math.PI * 2
    state.heading += delta * Math.min(1, dt * 3)
  }

  model.group.position.x = state.offsetX
  model.group.position.z = state.offsetZ
  model.group.rotation.y = state.heading
}
