/**
 * 建筑与摆件：地块苗床、围栏、谷仓、食槽、装饰物。
 *
 * 和作物一样走"几何体建一次、多处共享"的路子。装饰物的 id 与 `game/catalogs.ts`
 * 里的 DECOR_TEMPLATES 一一对应，这样 3D 层不需要自己维护一份清单。
 */

import {
  BoxGeometry,
  type BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  SphereGeometry,
  TorusGeometry,
} from 'three'
import type { MaterialLibrary } from '../materials'
import { createSceneRandom } from '../rng'

/** 单块地的尺寸（世界单位）。地块网格与锚点投影都以此为准。 */
export const PLOT_SIZE = 2.4
export const PLOT_GAP = 0.55

/**
 * 地块苗床：一层土 + 四边木框 + 表面垄沟。
 * 垄沟是关键——平整的土块看起来像塑料，有垄才像被人翻过。
 */
export function createPlotBed(materials: MaterialLibrary, unlocked: boolean): Group {
  const group = new Group()
  const w = PLOT_SIZE
  const frameH = 0.16
  const frameT = 0.1

  const soil = new Mesh(new BoxGeometry(w - frameT, 0.24, w - frameT), materials.soilDry)
  soil.position.y = 0.12
  soil.receiveShadow = true
  group.add(soil)

  // 四边木框
  const long = new BoxGeometry(w, frameH, frameT)
  const short = new BoxGeometry(frameT, frameH, w - frameT * 2)
  const frameMat = unlocked ? materials.wood : materials.woodDark
  for (const [geo, x, z] of [
    [long, 0, w / 2 - frameT / 2],
    [long, 0, -w / 2 + frameT / 2],
    [short, w / 2 - frameT / 2, 0],
    [short, -w / 2 + frameT / 2, 0],
  ] as Array<[BufferGeometry, number, number]>) {
    const m = new Mesh(geo, frameMat)
    m.position.set(x, 0.22, z)
    m.castShadow = true
    m.receiveShadow = true
    group.add(m)
  }

  // 垄沟：几条平行的细长土埂
  const ridge = new BoxGeometry(w - frameT * 2.4, 0.05, 0.16)
  for (let i = -1; i <= 1; i++) {
    const m = new Mesh(ridge, materials.soilDry)
    m.position.set(0, 0.25, i * 0.52)
    m.receiveShadow = true
    group.add(m)
  }

  if (!unlocked) {
    // 未解锁的地块盖上杂草，视觉上就该是"还没开垦"
    const rand = createSceneRandom(9001)
    const tuft = new ConeGeometry(0.09, 0.26, 4)
    for (let i = 0; i < 14; i++) {
      const m = new Mesh(tuft, materials.foliageDark)
      m.position.set(rand.range(-w / 2 + 0.3, w / 2 - 0.3), 0.36, rand.range(-w / 2 + 0.3, w / 2 - 0.3))
      m.rotation.set(rand.range(-0.2, 0.2), rand.next() * Math.PI, rand.range(-0.2, 0.2))
      group.add(m)
    }
  }

  return group
}

/** 杂草簇：地块生杂草时叠加显示。 */
export function createWeedTuft(materials: MaterialLibrary): Group {
  const group = new Group()
  const rand = createSceneRandom(4242)
  const blade = new ConeGeometry(0.055, 0.3, 4)
  for (let i = 0; i < 9; i++) {
    const m = new Mesh(blade, materials.foliageDark)
    m.position.set(rand.range(-0.85, 0.85), 0.4, rand.range(-0.85, 0.85))
    m.rotation.set(rand.range(-0.3, 0.3), rand.next() * Math.PI, rand.range(-0.3, 0.3))
    group.add(m)
  }
  return group
}

/** 围栏段：两根立柱 + 两道横杆。 */
export function createFenceSegment(materials: MaterialLibrary, length: number): Group {
  const group = new Group()
  const post = new CylinderGeometry(0.07, 0.085, 1.05, 6)
  const rail = new BoxGeometry(length, 0.09, 0.05)

  for (const x of [-length / 2, length / 2]) {
    const m = new Mesh(post, materials.woodDark)
    m.position.set(x, 0.52, 0)
    m.castShadow = true
    group.add(m)
  }
  for (const y of [0.4, 0.75]) {
    const m = new Mesh(rail, materials.wood)
    m.position.set(0, y, 0)
    m.castShadow = true
    group.add(m)
  }
  return group
}

/** 谷仓：经典的红墙 + 双坡屋顶 + 大门，牧场的视觉锚点。 */
export function createBarn(materials: MaterialLibrary): Group {
  const group = new Group()
  const wallMat = materials.solid(0x8c3a2e, { roughness: 0.85 })

  const body = new Mesh(new BoxGeometry(6, 3.4, 4.4), wallMat)
  body.position.y = 1.7
  body.castShadow = true
  body.receiveShadow = true
  group.add(body)

  // 屋顶用一个 4 边棱锥压扁旋转 45°，得到双坡的感觉
  const roof = new Mesh(new ConeGeometry(4.1, 1.9, 4), materials.woodDark)
  roof.position.y = 4.35
  roof.rotation.y = Math.PI / 4
  roof.scale.set(1, 1, 0.76)
  roof.castShadow = true
  group.add(roof)

  const door = new Mesh(new BoxGeometry(1.8, 2.2, 0.12), materials.woodDark)
  door.position.set(0, 1.1, 2.24)
  group.add(door)

  // 夜里会亮的窗（自发光，配合 Bloom 出光晕）
  const windowMat = materials.solid(0x2a2418, { roughness: 0.3, emissive: 0xffc978, emissiveIntensity: 0 })
  for (const x of [-1.9, 1.9]) {
    const win = new Mesh(new BoxGeometry(0.9, 0.9, 0.1), windowMat)
    win.position.set(x, 2.3, 2.23)
    win.userData.isWindow = true
    group.add(win)
  }

  return group
}

/** 食槽：一个开口的木箱，里面堆着干草。 */
export function createTrough(materials: MaterialLibrary): Group {
  const group = new Group()
  const side = new BoxGeometry(1.5, 0.32, 0.08)
  const end = new BoxGeometry(0.08, 0.32, 0.62)

  for (const z of [-0.3, 0.3]) {
    const m = new Mesh(side, materials.wood)
    m.position.set(0, 0.22, z)
    m.castShadow = true
    group.add(m)
  }
  for (const x of [-0.73, 0.73]) {
    const m = new Mesh(end, materials.wood)
    m.position.set(x, 0.22, 0)
    group.add(m)
  }
  const hay = new Mesh(new BoxGeometry(1.4, 0.14, 0.55), materials.straw)
  hay.position.y = 0.2
  group.add(hay)
  return group
}

// ── 装饰物：id 对应 game/catalogs.ts 的 DECOR_TEMPLATES ──────────────────────

function decorFence(materials: MaterialLibrary): Group {
  const group = createFenceSegment(materials, 2.2)
  return group
}

function decorPath(materials: MaterialLibrary): Group {
  const group = new Group()
  const rand = createSceneRandom(5150)
  const slab = new CylinderGeometry(0.34, 0.34, 0.06, 6)
  for (let i = 0; i < 5; i++) {
    const m = new Mesh(slab, materials.stone)
    m.position.set(rand.range(-0.18, 0.18), 0.03, -1 + i * 0.5)
    m.rotation.y = rand.next() * Math.PI
    m.receiveShadow = true
    group.add(m)
  }
  return group
}

function decorSunflower(materials: MaterialLibrary): Group {
  const group = new Group()
  const rand = createSceneRandom(7070)
  const stem = new CylinderGeometry(0.035, 0.045, 1.5, 5)
  const petals = new CylinderGeometry(0.34, 0.34, 0.05, 12)
  const core = new SphereGeometry(0.16, 8, 6)
  const leaf = new BoxGeometry(0.28, 0.03, 0.16)

  for (let i = 0; i < 3; i++) {
    const x = rand.range(-0.35, 0.35)
    const z = rand.range(-0.3, 0.3)
    const h = rand.range(1.3, 1.7)

    const s = new Mesh(stem, materials.foliageDark)
    s.position.set(x, h / 2, z)
    s.scale.y = h / 1.5
    s.castShadow = true
    group.add(s)

    const p = new Mesh(petals, materials.solid(0xe8b62c, { roughness: 0.6, doubleSide: true }))
    p.position.set(x, h, z)
    p.rotation.x = Math.PI / 2.3
    p.castShadow = true
    group.add(p)

    const c = new Mesh(core, materials.solid(0x4a3520, { roughness: 0.9 }))
    c.position.set(x, h, z + 0.05)
    c.scale.z = 0.5
    group.add(c)

    const l = new Mesh(leaf, materials.foliage)
    l.position.set(x + 0.16, h * 0.5, z)
    l.rotation.z = 0.3
    group.add(l)
  }
  return group
}

function decorWell(materials: MaterialLibrary): Group {
  const group = new Group()

  const wall = new Mesh(new CylinderGeometry(0.62, 0.68, 0.75, 12), materials.stone)
  wall.position.y = 0.38
  wall.castShadow = true
  wall.receiveShadow = true
  group.add(wall)

  const water = new Mesh(new CylinderGeometry(0.54, 0.54, 0.04, 12), materials.water)
  water.position.y = 0.6
  group.add(water)

  // 井架与顶棚
  const post = new CylinderGeometry(0.06, 0.06, 1.3, 5)
  for (const x of [-0.55, 0.55]) {
    const m = new Mesh(post, materials.woodDark)
    m.position.set(x, 1.3, 0)
    m.castShadow = true
    group.add(m)
  }
  const roof = new Mesh(new ConeGeometry(0.95, 0.55, 4), materials.woodDark)
  roof.position.y = 2.15
  roof.rotation.y = Math.PI / 4
  roof.castShadow = true
  group.add(roof)

  const bucket = new Mesh(new CylinderGeometry(0.15, 0.13, 0.22, 8), materials.wood)
  bucket.position.y = 1.35
  group.add(bucket)

  return group
}

function decorTree(materials: MaterialLibrary): Group {
  const group = new Group()
  const rand = createSceneRandom(1212)

  const trunk = new Mesh(new CylinderGeometry(0.16, 0.24, 1.6, 7), materials.bark)
  trunk.position.y = 0.8
  trunk.castShadow = true
  group.add(trunk)

  // 三团球叠出树冠，比单个球有体积感
  const blob = new SphereGeometry(0.85, 9, 7)
  for (const [x, y, z, s] of [
    [0, 2.1, 0, 1],
    [0.55, 1.75, 0.25, 0.72],
    [-0.5, 1.85, -0.3, 0.66],
  ] as Array<[number, number, number, number]>) {
    const m = new Mesh(blob, materials.foliage)
    m.position.set(x, y, z)
    m.scale.setScalar(s)
    m.castShadow = true
    group.add(m)
  }

  // 挂几个苹果
  const apple = new SphereGeometry(0.1, 6, 5)
  const appleMat = materials.solid(0xc4302b, { roughness: 0.5 })
  for (let i = 0; i < 6; i++) {
    const a = rand.next() * Math.PI * 2
    const m = new Mesh(apple, appleMat)
    m.position.set(Math.cos(a) * rand.range(0.5, 0.85), rand.range(1.6, 2.4), Math.sin(a) * rand.range(0.5, 0.85))
    group.add(m)
  }
  return group
}

function decorScarecrow(materials: MaterialLibrary): Group {
  const group = new Group()

  const pole = new Mesh(new CylinderGeometry(0.06, 0.06, 1.9, 5), materials.woodDark)
  pole.position.y = 0.95
  pole.castShadow = true
  group.add(pole)

  const arms = new Mesh(new BoxGeometry(1.5, 0.09, 0.09), materials.woodDark)
  arms.position.y = 1.35
  arms.castShadow = true
  group.add(arms)

  const body = new Mesh(new BoxGeometry(0.6, 0.75, 0.32), materials.solid(0x6b7f47, { roughness: 0.9 }))
  body.position.y = 1.2
  body.castShadow = true
  group.add(body)

  const head = new Mesh(new SphereGeometry(0.24, 8, 7), materials.straw)
  head.position.y = 1.78
  head.castShadow = true
  group.add(head)

  // 草帽
  const brim = new Mesh(new CylinderGeometry(0.42, 0.42, 0.04, 10), materials.straw)
  brim.position.y = 1.94
  group.add(brim)
  const crown = new Mesh(new CylinderGeometry(0.2, 0.23, 0.22, 10), materials.straw)
  crown.position.y = 2.05
  group.add(crown)

  return group
}

const DECOR_BUILDERS: Record<string, (m: MaterialLibrary) => Group> = {
  decor_fence: decorFence,
  decor_path: decorPath,
  decor_sunflower: decorSunflower,
  decor_well: decorWell,
  decor_tree: decorTree,
  decor_scarecrow: decorScarecrow,
}

export function createDecor(itemId: string, materials: MaterialLibrary): Group | null {
  const builder = DECOR_BUILDERS[itemId]
  return builder ? builder(materials) : null
}

/** 夜间会亮起的提灯，用来在暗场里保住画面可读性。 */
export function createLantern(materials: MaterialLibrary): { group: Group; glass: Mesh } {
  const group = new Group()

  const pole = new Mesh(new CylinderGeometry(0.05, 0.06, 2.2, 6), materials.metal)
  pole.position.y = 1.1
  pole.castShadow = true
  group.add(pole)

  const arm = new Mesh(new TorusGeometry(0.22, 0.03, 4, 8, Math.PI / 2), materials.metal)
  arm.position.set(0, 2.2, 0)
  arm.rotation.y = Math.PI / 2
  group.add(arm)

  const glass = new Mesh(
    new BoxGeometry(0.26, 0.34, 0.26),
    materials.solid(0xffd9a0, { roughness: 0.2, emissive: 0xffb35c, emissiveIntensity: 0 }),
  )
  glass.position.set(0.22, 2.05, 0)
  group.add(glass)

  const cap = new Mesh(new ConeGeometry(0.2, 0.16, 4), materials.metal)
  cap.position.set(0.22, 2.3, 0)
  cap.rotation.y = Math.PI / 4
  group.add(cap)

  return { group, glass }
}
