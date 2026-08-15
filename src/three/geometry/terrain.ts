/**
 * 环境层：地面、远山、树线、池塘。
 *
 * 这一层不承载任何玩法，纯粹是为了**纵深**。电影感很大程度上来自"画面里有远近层次"：
 * 近景地块 → 中景树篱与池塘 → 远景树线 → 更远的山脊 → 天空。少了中间任何一层，
 * 画面都会塌成一张贴纸。远处物体靠雾自然衰减，不需要 LOD。
 */

import {
  BufferAttribute,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  type Object3D,
  PlaneGeometry,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three'
import type { MaterialLibrary } from '../materials'
import type { QualityProfile } from '../quality'
import { createSceneRandom } from '../rng'

/** 农场活动区的半径，地块与建筑都摆在这个范围内。 */
export const FARM_RADIUS = 16

/**
 * 地面：一块大平面，顶点按低频噪声起伏。
 * 起伏幅度刻意很小（±0.35），既避免地块悬空，又能让掠射光打出明暗坡度。
 */
function createGround(materials: MaterialLibrary): Mesh {
  const size = 240
  const segments = 64
  const geo = new PlaneGeometry(size, size, segments, segments)
  const pos = geo.getAttribute('position') as BufferAttribute
  const rand = createSceneRandom(20240815)

  // 预生成一张低分辨率高度场再双线性采样，比逐顶点噪声更平滑
  const gridN = 16
  const heights = new Float32Array(gridN * gridN)
  for (let i = 0; i < heights.length; i++) heights[i] = rand.next()

  const sampleHeight = (u: number, v: number): number => {
    const x = u * (gridN - 1)
    const y = v * (gridN - 1)
    const x0 = Math.floor(x)
    const y0 = Math.floor(y)
    const x1 = Math.min(x0 + 1, gridN - 1)
    const y1 = Math.min(y0 + 1, gridN - 1)
    const fx = x - x0
    const fy = y - y0
    const h00 = heights[y0 * gridN + x0]
    const h10 = heights[y0 * gridN + x1]
    const h01 = heights[y1 * gridN + x0]
    const h11 = heights[y1 * gridN + x1]
    return (h00 * (1 - fx) + h10 * fx) * (1 - fy) + (h01 * (1 - fx) + h11 * fx) * fy
  }

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const dist = Math.sqrt(x * x + y * y)
    // 农场核心区压平，越往外起伏越大，保证地块永远坐在平地上
    const falloff = Math.min(1, Math.max(0, (dist - FARM_RADIUS) / 40))
    const h = (sampleHeight((x / size + 0.5) % 1, (y / size + 0.5) % 1) - 0.5) * 2
    pos.setZ(i, h * 0.35 * falloff + falloff * falloff * 2.2)
  }
  geo.computeVertexNormals()

  const mesh = new Mesh(geo, materials.grass)
  mesh.rotation.x = -Math.PI / 2
  mesh.receiveShadow = true
  return mesh
}

/** 远山：环形排布的压扁球体。距离足够远，用最粗的几何体也看不出破绽。 */
function createHills(materials: MaterialLibrary, quality: QualityProfile): Group {
  const group = new Group()
  const rand = createSceneRandom(778899)
  const count = Math.max(6, Math.round(14 * quality.sceneryDensity))
  const geo = new SphereGeometry(1, 10, 6)

  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + rand.range(-0.18, 0.18)
    const dist = rand.range(150, 230)
    const mesh = new Mesh(geo, materials.foliageDark)
    mesh.position.set(Math.cos(angle) * dist, rand.range(-6, -2), Math.sin(angle) * dist)
    mesh.scale.set(rand.range(45, 90), rand.range(14, 30), rand.range(45, 90))
    group.add(mesh)
  }
  return group
}

/**
 * 树线：农场外围一圈树。用 InstancedMesh，几百棵树也只有 2 个 draw call。
 * 树冠与树干分成两个 InstancedMesh，因为它们材质不同。
 */
function createTreeLine(materials: MaterialLibrary, quality: QualityProfile): Group {
  const group = new Group()
  const count = Math.max(18, Math.round(90 * quality.sceneryDensity))
  const rand = createSceneRandom(31415)

  const trunkGeo = new CylinderGeometry(0.16, 0.26, 1, 5)
  const crownGeo = new ConeGeometry(1, 1, 7)
  const trunks = new InstancedMesh(trunkGeo, materials.bark, count)
  const crowns = new InstancedMesh(crownGeo, materials.foliage, count)
  trunks.castShadow = quality.shadows
  crowns.castShadow = quality.shadows

  const matrix = new Matrix4()
  const position = new Vector3()
  const quaternion = new Quaternion()
  const scale = new Vector3()

  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + rand.range(-0.09, 0.09)
    // 树线要紧贴农场边缘。摆得太远就完全落在取景范围外，画面只剩一片空地——
    // 周边的树才是这个视角下唯一能提供纵深的东西。
    const dist = rand.range(FARM_RADIUS + 1, FARM_RADIUS + 16)
    const height = rand.range(5, 10.5)
    const x = Math.cos(angle) * dist
    const z = Math.sin(angle) * dist

    position.set(x, height * 0.3, z)
    scale.set(1, height * 0.6, 1)
    matrix.compose(position, quaternion, scale)
    trunks.setMatrixAt(i, matrix)

    const crownH = height * 0.85
    position.set(x, height * 0.55 + crownH * 0.4, z)
    scale.set(rand.range(1.5, 2.6), crownH, rand.range(1.5, 2.6))
    matrix.compose(position, quaternion, scale)
    crowns.setMatrixAt(i, matrix)
  }
  trunks.instanceMatrix.needsUpdate = true
  crowns.instanceMatrix.needsUpdate = true

  group.add(trunks, crowns)
  return group
}

/** 池塘：一圈土坡 + 一张水面。水面略低于地面，边缘用土色环遮住接缝。 */
function createPond(materials: MaterialLibrary): Group {
  const group = new Group()

  const bank = new Mesh(new CircleGeometry(4.6, 28), materials.soilDry)
  bank.rotation.x = -Math.PI / 2
  bank.position.set(-19, 0.04, 11)
  bank.receiveShadow = true

  const water = new Mesh(new CircleGeometry(4.1, 28), materials.water)
  water.rotation.x = -Math.PI / 2
  water.position.set(-19, 0.07, 11)

  group.add(bank, water)
  return group
}

export interface Environment {
  group: Group
  /** 水面 mesh，供每帧做轻微起伏 */
  water: Mesh
}

export function createEnvironment(materials: MaterialLibrary, quality: QualityProfile): Environment {
  const group = new Group()
  group.add(createGround(materials))
  group.add(createHills(materials, quality))
  group.add(createTreeLine(materials, quality))

  const pond = createPond(materials)
  group.add(pond)
  const water = pond.children[1] as Mesh

  return { group, water }
}

/** 水面的呼吸式起伏：只动 y 和缩放，比顶点动画便宜得多，远看足够。 */
export function animateWater(water: Mesh, elapsed: number): void {
  water.position.y = 0.07 + Math.sin(elapsed * 0.7) * 0.012
}

/** 把物体贴到地面高度（当前地面核心区是平的，保留此钩子便于后续做起伏地形）。 */
export function groundHeightAt(_x: number, _z: number): number {
  return 0
}

/** 供外部遍历释放。 */
export function collectMeshes(root: Object3D): Mesh[] {
  const out: Mesh[] = []
  root.traverse((o) => {
    if ((o as Mesh).isMesh) out.push(o as Mesh)
  })
  return out
}
