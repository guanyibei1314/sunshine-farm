/**
 * 作物的程序化建模。
 *
 * 六种作物各建一套几何体，**每种只建一次**然后在 12 块地之间共享 BufferGeometry，
 * 所以场上作物再多，显存里也只有六份。每株作物合并成"茎叶"和"果实"两个 mesh：
 * 果实单独分出来，是因为它要在成熟时才显形，也要用不同的材质。
 *
 * 生长阶段不换模型，只改缩放——真实植物长大就是这个样子，也省掉了阶段间的突变感。
 */

import {
  BoxGeometry,
  type BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  Euler,
  Group,
  Matrix4,
  Mesh,
  type MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { MaterialLibrary } from '../materials'
import { createSceneRandom } from '../rng'
import type { CropStage } from '../../game/types'

interface Part {
  geo: BufferGeometry
  pos?: [number, number, number]
  rot?: [number, number, number]
  scale?: [number, number, number]
}

/** 把若干带变换的几何体烘焙成一个 BufferGeometry。 */
function mergeParts(parts: Part[]): BufferGeometry {
  const matrix = new Matrix4()
  const euler = new Euler()
  const quaternion = new Quaternion()
  const position = new Vector3()
  const scale = new Vector3()

  const baked = parts.map((p) => {
    const geo = p.geo.clone()
    position.set(...(p.pos ?? [0, 0, 0]))
    euler.set(...(p.rot ?? [0, 0, 0]))
    quaternion.setFromEuler(euler)
    scale.set(...(p.scale ?? [1, 1, 1]))
    matrix.compose(position, quaternion, scale)
    geo.applyMatrix4(matrix)
    return geo
  })
  const merged = mergeGeometries(baked, false)
  for (const g of baked) g.dispose()
  if (!merged) throw new Error('作物几何体合并失败')
  return merged
}

export interface CropModel {
  /** 茎叶部分 */
  foliage: BufferGeometry
  /** 果实/可收获部分，成熟时才显示 */
  fruit: BufferGeometry
  /** 果实材质颜色 */
  fruitColor: number
  /** 成株高度，用于摆放状态图标锚点 */
  height: number
}

const SEG = 6 // 统一的低分段数：手机上看不出差别，顶点数省一半

function buildRadish(): CropModel {
  const rand = createSceneRandom(101)
  const leaf = new BoxGeometry(0.06, 0.42, 0.16)
  const parts: Part[] = []
  // 一簇向外张开的叶片
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + rand.range(-0.2, 0.2)
    parts.push({
      geo: leaf,
      pos: [Math.cos(a) * 0.09, 0.21, Math.sin(a) * 0.09],
      rot: [rand.range(0.25, 0.5) * Math.cos(a + Math.PI / 2), -a, rand.range(0.25, 0.5) * Math.sin(a)],
    })
  }
  leaf.dispose()
  // 露出土面的一截根部
  const bulb = new ConeGeometry(0.13, 0.3, SEG + 2)
  const fruit = mergeParts([{ geo: bulb, pos: [0, 0.06, 0], rot: [Math.PI, 0, 0] }])
  bulb.dispose()
  return { foliage: mergeParts(parts), fruit, fruitColor: 0xe8e2d6, height: 0.45 }
}

function buildCorn(): CropModel {
  const rand = createSceneRandom(202)
  const stalk = new CylinderGeometry(0.035, 0.055, 1.35, SEG)
  const blade = new BoxGeometry(0.045, 0.62, 0.13)
  const parts: Part[] = [{ geo: stalk, pos: [0, 0.68, 0] }]
  // 沿茎交替生出的长叶
  for (let i = 0; i < 6; i++) {
    const a = i * 2.1
    const h = 0.35 + i * 0.16
    parts.push({
      geo: blade,
      pos: [Math.cos(a) * 0.16, h, Math.sin(a) * 0.16],
      rot: [0.75 * Math.cos(a + Math.PI / 2), -a, 0.75 * Math.sin(a) + rand.range(-0.1, 0.1)],
    })
  }
  // 顶端雄穗
  const tassel = new ConeGeometry(0.05, 0.24, 5)
  parts.push({ geo: tassel, pos: [0, 1.45, 0] })
  stalk.dispose()
  blade.dispose()
  tassel.dispose()

  const ear = new CylinderGeometry(0.075, 0.06, 0.34, SEG)
  const fruit = mergeParts([
    { geo: ear, pos: [0.13, 0.78, 0.02], rot: [0, 0, -0.28] },
    { geo: ear, pos: [-0.12, 0.58, -0.04], rot: [0, 1.2, 0.3] },
  ])
  ear.dispose()
  return { foliage: mergeParts(parts), fruit, fruitColor: 0xe0b53f, height: 1.55 }
}

function buildTomato(): CropModel {
  const rand = createSceneRandom(303)
  const stem = new CylinderGeometry(0.03, 0.045, 0.95, SEG)
  const stake = new CylinderGeometry(0.022, 0.022, 1.1, 4)
  const leaf = new BoxGeometry(0.22, 0.03, 0.16)
  const parts: Part[] = [
    { geo: stem, pos: [0, 0.48, 0] },
    { geo: stake, pos: [0.12, 0.55, 0.05] },
  ]
  for (let i = 0; i < 9; i++) {
    const a = i * 1.9
    const h = 0.28 + i * 0.075
    parts.push({
      geo: leaf,
      pos: [Math.cos(a) * 0.19, h, Math.sin(a) * 0.19],
      rot: [rand.range(-0.25, 0.25), -a, rand.range(0.1, 0.35)],
    })
  }
  stem.dispose()
  stake.dispose()
  leaf.dispose()

  const berry = new SphereGeometry(0.088, SEG + 2, SEG)
  const fruitParts: Part[] = []
  for (let i = 0; i < 5; i++) {
    const a = i * 1.4
    fruitParts.push({ geo: berry, pos: [Math.cos(a) * 0.16, 0.4 + i * 0.1, Math.sin(a) * 0.16] })
  }
  berry.dispose()
  return { foliage: mergeParts(parts), fruit: mergeParts(fruitParts), fruitColor: 0xc7362b, height: 1.05 }
}

function buildStrawberry(): CropModel {
  const rand = createSceneRandom(404)
  const leaf = new BoxGeometry(0.19, 0.028, 0.15)
  const parts: Part[] = []
  // 贴地铺开的三出复叶
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + rand.range(-0.25, 0.25)
    const r = rand.range(0.1, 0.24)
    parts.push({
      geo: leaf,
      pos: [Math.cos(a) * r, rand.range(0.1, 0.2), Math.sin(a) * r],
      rot: [rand.range(-0.3, 0.3), -a, rand.range(-0.2, 0.2)],
    })
  }
  leaf.dispose()

  const berry = new ConeGeometry(0.062, 0.13, SEG)
  const fruitParts: Part[] = []
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26 + 0.4
    fruitParts.push({
      geo: berry,
      pos: [Math.cos(a) * 0.17, 0.09, Math.sin(a) * 0.17],
      rot: [Math.PI + 0.3 * Math.cos(a), 0, 0.3 * Math.sin(a)],
    })
  }
  berry.dispose()
  return { foliage: mergeParts(parts), fruit: mergeParts(fruitParts), fruitColor: 0xd6303f, height: 0.32 }
}

function buildPumpkin(): CropModel {
  const rand = createSceneRandom(505)
  const leaf = new BoxGeometry(0.3, 0.032, 0.26)
  const vine = new CylinderGeometry(0.022, 0.022, 0.5, 4)
  const parts: Part[] = []
  // 匍匐藤蔓 + 大叶片
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + rand.range(-0.2, 0.2)
    const r = rand.range(0.16, 0.34)
    parts.push({
      geo: leaf,
      pos: [Math.cos(a) * r, rand.range(0.13, 0.24), Math.sin(a) * r],
      rot: [rand.range(-0.25, 0.25), -a, rand.range(-0.25, 0.25)],
    })
    parts.push({ geo: vine, pos: [Math.cos(a) * r * 0.5, 0.06, Math.sin(a) * r * 0.5], rot: [Math.PI / 2, a, 0] })
  }
  leaf.dispose()
  vine.dispose()

  // 压扁的球做南瓜，再加个梗
  const body = new SphereGeometry(0.26, SEG + 4, SEG + 1)
  const stemGeo = new CylinderGeometry(0.032, 0.045, 0.14, 5)
  const fruit = mergeParts([
    { geo: body, pos: [0.06, 0.2, -0.04], scale: [1, 0.78, 1] },
    { geo: stemGeo, pos: [0.06, 0.4, -0.04] },
  ])
  body.dispose()
  stemGeo.dispose()
  return { foliage: mergeParts(parts), fruit, fruitColor: 0xd97521, height: 0.5 }
}

function buildRose(): CropModel {
  const rand = createSceneRandom(606)
  const stem = new CylinderGeometry(0.02, 0.028, 0.8, 5)
  const leaf = new BoxGeometry(0.13, 0.022, 0.09)
  const parts: Part[] = []
  const heads: Array<[number, number, number]> = []
  // 三支花茎，各自略微歪斜
  for (let s = 0; s < 3; s++) {
    const a = (s / 3) * Math.PI * 2
    const x = Math.cos(a) * 0.1
    const z = Math.sin(a) * 0.1
    const tilt = rand.range(0.05, 0.16)
    parts.push({ geo: stem, pos: [x, 0.4, z], rot: [tilt * Math.cos(a), 0, tilt * Math.sin(a)] })
    for (let i = 0; i < 3; i++) {
      const h = 0.28 + i * 0.16
      parts.push({
        geo: leaf,
        pos: [x + Math.cos(a + i) * 0.09, h, z + Math.sin(a + i) * 0.09],
        rot: [0, -a - i, rand.range(-0.3, 0.3)],
      })
    }
    heads.push([x + tilt * Math.cos(a) * 0.4, 0.82, z + tilt * Math.sin(a) * 0.4])
  }
  stem.dispose()
  leaf.dispose()

  // 花头用两层锥体叠出层次
  const petalOuter = new SphereGeometry(0.085, SEG + 2, SEG)
  const petalInner = new ConeGeometry(0.05, 0.09, SEG)
  const fruitParts: Part[] = []
  for (const [x, y, z] of heads) {
    fruitParts.push({ geo: petalOuter, pos: [x, y, z], scale: [1, 0.8, 1] })
    fruitParts.push({ geo: petalInner, pos: [x, y + 0.05, z] })
  }
  petalOuter.dispose()
  petalInner.dispose()
  return { foliage: mergeParts(parts), fruit: mergeParts(fruitParts), fruitColor: 0xb5203a, height: 0.95 }
}

const BUILDERS: Record<string, () => CropModel> = {
  radish: buildRadish,
  corn: buildCorn,
  tomato: buildTomato,
  strawberry: buildStrawberry,
  pumpkin: buildPumpkin,
  rose: buildRose,
}

const modelCache = new Map<string, CropModel>()

export function getCropModel(cropId: string): CropModel {
  let model = modelCache.get(cropId)
  if (!model) {
    model = (BUILDERS[cropId] ?? buildRadish)()
    modelCache.set(cropId, model)
  }
  return model
}

/**
 * 作物整体放大系数。
 * 建模时用的是接近真实的比例，但在 30 个世界单位外的机位下，萝卜这类矮作物几乎
 * 看不见。适度夸张比物理正确更重要——玩家要一眼分辨出种的是什么。
 */
const CROP_SCALE = 1.55

/** 每个生长阶段的整体缩放。枯萎单独处理。 */
const STAGE_SCALE: Record<CropStage, number> = {
  sprout: 0.22,
  seedling: 0.48,
  growing: 0.76,
  mature: 1,
  wilted: 0.88,
}

export interface CropView {
  group: Group
  foliage: Mesh
  fruit: Mesh
  model: CropModel
  /** 摇曳相位，让相邻作物不同步摆动 */
  phase: number
  /** 是否枯萎，决定摇曳动画是否停摆 */
  wilted: boolean
}

export function createCropView(cropId: string, materials: MaterialLibrary, phase: number): CropView {
  const model = getCropModel(cropId)
  const group = new Group()

  const foliage = new Mesh(model.foliage, materials.foliage)
  foliage.castShadow = true
  const fruit = new Mesh(model.fruit, materials.solid(model.fruitColor, { roughness: 0.55 }))
  fruit.castShadow = true
  fruit.visible = false

  group.add(foliage, fruit)
  return { group, foliage, fruit, model, phase, wilted: false }
}

/** 按阶段刷新外观：缩放、果实显隐、枯萎变色。 */
export function updateCropView(
  view: CropView,
  stage: CropStage,
  progress: number,
  materials: MaterialLibrary,
): void {
  const wilted = stage === 'wilted'
  // 阶段内也按进度插值，作物是连续长大的而不是一跳一跳的
  const base = STAGE_SCALE[stage]
  const nextStage: Record<CropStage, CropStage> = {
    sprout: 'seedling',
    seedling: 'growing',
    growing: 'mature',
    mature: 'mature',
    wilted: 'wilted',
  }
  const target = STAGE_SCALE[nextStage[stage]]
  const scale =
    (wilted ? base : base + (target - base) * Math.max(0, Math.min(1, progress))) * CROP_SCALE

  // 枯萎的植株整体塌下去，所以 y 单独给一个更矮的比例（用 set 而非 *=，
  // 否则每帧调用都会在上一帧的结果上再乘一次，作物会一路缩没）
  view.group.scale.set(scale, wilted ? scale * 0.6 : scale, scale)
  view.fruit.visible = stage === 'mature'
  view.wilted = wilted

  const foliageMat: MeshStandardMaterial = wilted
    ? materials.solid(0x8a7042, { roughness: 0.95, doubleSide: true })
    : materials.foliage
  if (view.foliage.material !== foliageMat) view.foliage.material = foliageMat
}

/**
 * 风吹摇曳：整株绕根部小幅摆动，频率与相位错开。
 * 枯萎的植株保持歪倒姿态、不再摆动——死掉的东西不该还在随风起舞。
 */
export function swayCrop(view: CropView, elapsed: number, windStrength: number): void {
  if (view.wilted) {
    view.group.rotation.set(0, 0, 0.28)
    return
  }
  const t = elapsed * 1.35 + view.phase
  view.group.rotation.x = Math.sin(t) * 0.035 * windStrength
  view.group.rotation.z = Math.cos(t * 0.8) * 0.045 * windStrength
}

export function disposeCropModels(): void {
  for (const m of modelCache.values()) {
    m.foliage.dispose()
    m.fruit.dispose()
  }
  modelCache.clear()
}
