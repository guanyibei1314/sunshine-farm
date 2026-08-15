/**
 * 牧场场景：谷仓 + 围栏畜栏 + 动物。
 *
 * 与 FarmScene 同构：只读存档，规则判定一律走 `game/selectors` 的 getAnimalView。
 * 畜栏排成三行两列（竖屏更适合纵深排布），谷仓摆在后方当视觉锚点。
 */

import { Group, Vector3 } from 'three'
import type { GameRuntimeConfig, SaveGame } from '../game/types'
import { getAnimalView } from '../game/selectors'
import type { MaterialLibrary } from './materials'
import type { QualityProfile } from './quality'
import type { WorldAnchor } from './anchors'
import {
  animateAnimal,
  applyAgeScale,
  createAnimState,
  createAnimal,
  type AnimalAnimState,
  type AnimalModel,
} from './geometry/animals'
import { createBarn, createFenceSegment, createLantern, createTrough } from './geometry/structures'
import { animateWater, createEnvironment, type Environment } from './geometry/terrain'
import { disposeTree } from './engine'

// 栏位尺寸按动物体型定：4.6 太空旷，一只鸡站在里面像丢在广场上
const PEN_SIZE = 3.6
// 竖屏排 3 列会把两边的栏挤出画面，改成 2 列 3 行——竖屏本来就该往纵深里排
const PEN_COLS = 2
const PEN_ROWS = 3
const PEN_PITCH = PEN_SIZE + 0.55
/** 动物在栏内的活动半径，留出边距免得穿模到围栏上 */
const WANDER_RADIUS = PEN_SIZE * 0.28

export function penPosition(index: number): Vector3 {
  const col = index % PEN_COLS
  const row = Math.floor(index / PEN_COLS)
  return new Vector3(
    (col - (PEN_COLS - 1) / 2) * PEN_PITCH,
    0,
    (row - (PEN_ROWS - 1) / 2) * PEN_PITCH + 1.6,
  )
}

interface PenNode {
  group: Group
  /** 动物挂在这个子组下，方便整体替换 */
  animalHolder: Group
  model: AnimalModel | null
  animState: AnimalAnimState | null
  animalId: string | null
  instanceId: string | null
  unlocked: boolean
  fence: Group | null
}

export class RanchScene {
  readonly group = new Group()

  private readonly materials: MaterialLibrary
  private readonly quality: QualityProfile
  private readonly environment: Environment
  private readonly pens: PenNode[] = []
  private readonly lanternGlass: Array<{ material: { emissiveIntensity: number } }> = []
  private readonly barnWindows: Array<{ material: { emissiveIntensity: number } }> = []
  private readonly anchors: WorldAnchor[] = []

  constructor(materials: MaterialLibrary, quality: QualityProfile, penCount: number) {
    this.materials = materials
    this.quality = quality

    this.environment = createEnvironment(materials, quality)
    this.group.add(this.environment.group)

    // ── 谷仓：摆在畜栏后方，是这个场景的视觉重心
    const barn = createBarn(materials)
    barn.position.set(0, 0, -6.4)
    barn.rotation.y = 0.18
    this.group.add(barn)
    for (const child of barn.children) {
      if (child.userData.isWindow) {
        this.barnWindows.push(child as unknown as { material: { emissiveIntensity: number } })
      }
    }

    // ── 畜栏
    for (let i = 0; i < penCount; i++) {
      const node: PenNode = {
        group: new Group(),
        animalHolder: new Group(),
        model: null,
        animState: null,
        animalId: null,
        instanceId: null,
        unlocked: true,
        fence: null,
      }
      node.group.position.copy(penPosition(i))
      node.group.add(node.animalHolder)

      // 四边围栏
      const fence = new Group()
      for (let side = 0; side < 4; side++) {
        const seg = createFenceSegment(materials, PEN_SIZE)
        seg.rotation.y = (side * Math.PI) / 2
        const offset = PEN_SIZE / 2
        seg.position.set(
          side === 1 ? offset : side === 3 ? -offset : 0,
          0,
          side === 0 ? offset : side === 2 ? -offset : 0,
        )
        fence.add(seg)
      }
      node.fence = fence
      node.group.add(fence)

      // 食槽靠在栏的一角
      const trough = createTrough(materials)
      trough.position.set(-PEN_SIZE * 0.26, 0, -PEN_SIZE * 0.3)
      trough.rotation.y = 0.4
      node.group.add(trough)

      this.group.add(node.group)
      this.pens.push(node)
      this.anchors.push({ id: `pen-${i}`, position: node.group.position.clone().setY(1.5) })
    }

    // ── 夜灯
    for (const [x, z] of [
      [-5.4, 7.4],
      [5.4, 7.4],
    ]) {
      const { group, glass } = createLantern(materials)
      group.position.set(x, 0, z)
      this.group.add(group)
      this.lanternGlass.push(glass as unknown as { material: { emissiveIntensity: number } })
    }
  }

  getAnchors(): readonly WorldAnchor[] {
    return this.anchors
  }

  sync(save: SaveGame, now: number, config: GameRuntimeConfig): void {
    for (let i = 0; i < this.pens.length; i++) {
      const node = this.pens[i]
      const pen = save.ranch.pens[i]
      if (!pen) continue

      // 未解锁的栏位把围栏压暗一点，一眼能看出还没开放
      if (node.unlocked !== pen.unlocked) {
        node.unlocked = pen.unlocked
        if (node.fence) node.fence.visible = true
        node.group.visible = true
      }

      const animal = pen.animal
      // 换了动物（或空栏）就重建。用 instanceId 判断，因为同种动物换了个体也要重建
      const wantInstance = animal?.instanceId ?? null
      if (wantInstance !== node.instanceId) {
        disposeTree(node.animalHolder)
        node.model = null
        node.animState = null
        node.animalId = animal?.animalId ?? null
        node.instanceId = wantInstance

        if (animal) {
          const model = createAnimal(animal.animalId, this.materials)
          node.model = model
          node.animState = createAnimState(animal.rngSeed)
          node.animalHolder.add(model.group)
        }
      }

      if (node.model && animal) {
        const view = getAnimalView(save.ranch, i, now, config)
        if (view) applyAgeScale(node.model, view.ageStage)
      }
    }
  }

  update(dt: number, elapsed: number, nightAmount: number): void {
    animateWater(this.environment.water, elapsed)

    if (this.quality.animation) {
      for (const node of this.pens) {
        if (node.model && node.animState) {
          animateAnimal(node.model, node.animState, dt, elapsed, WANDER_RADIUS)
        }
      }
    }

    const glow = Math.max(0, (nightAmount - 0.45) / 0.55)
    for (const glass of this.lanternGlass) glass.material.emissiveIntensity = glow * 2.4
    for (const win of this.barnWindows) win.material.emissiveIntensity = glow * 1.6
  }

  dispose(): void {
    disposeTree(this.group)
  }
}
