/**
 * 农场场景：地块网格 + 作物 + 院子装饰 + 环境。
 *
 * 只读游戏状态，不写。所有玩法判定仍旧走 `game/` 里的纯函数（这里通过 selectors
 * 的 getPlotView 取），3D 层不重新实现任何规则——否则视觉和结算迟早对不上。
 */

import { Group, Vector3 } from 'three'
import type { SaveGame } from '../game/types'
import { getPlotView } from '../game/selectors'
import { DECOR_TEMPLATES } from '../game/catalogs'
import type { MaterialLibrary } from './materials'
import type { QualityProfile } from './quality'
import type { WorldAnchor } from './anchors'
import { createCropView, swayCrop, updateCropView, type CropView } from './geometry/crops'
import {
  PLOT_GAP,
  PLOT_SIZE,
  createDecor,
  createLantern,
  createPlotBed,
  createWeedTuft,
} from './geometry/structures'
import { animateWater, createEnvironment, type Environment } from './geometry/terrain'
import { disposeTree } from './engine'

const COLS = 4
const PITCH = PLOT_SIZE + PLOT_GAP

/** 第 index 块地的世界坐标（网格居中于原点）。 */
export function plotPosition(index: number): Vector3 {
  const col = index % COLS
  const row = Math.floor(index / COLS)
  const rows = 3
  return new Vector3(
    (col - (COLS - 1) / 2) * PITCH,
    0,
    (row - (rows - 1) / 2) * PITCH,
  )
}

/** 第 slot 个装饰位的世界坐标：沿院子前缘一字排开。 */
export function decorPosition(slot: number): Vector3 {
  const total = 6
  return new Vector3((slot - (total - 1) / 2) * 2.6, 0, PITCH * 1.5 + 2.8)
}

interface PlotNode {
  group: Group
  bed: Group
  crop: CropView | null
  cropId: string | null
  weeds: Group | null
  unlocked: boolean
}

export class FarmScene {
  readonly group = new Group()

  private readonly materials: MaterialLibrary
  private readonly quality: QualityProfile
  private readonly environment: Environment
  private readonly plots: PlotNode[] = []
  private readonly decorNodes: Array<{ group: Group; itemId: string | null }> = []
  private readonly lanternGlass: Array<{ material: { emissiveIntensity: number } }> = []
  private readonly anchors: WorldAnchor[] = []

  constructor(materials: MaterialLibrary, quality: QualityProfile, plotCount: number, decorCount: number) {
    this.materials = materials
    this.quality = quality

    this.environment = createEnvironment(materials, quality)
    this.group.add(this.environment.group)

    // ── 地块
    for (let i = 0; i < plotCount; i++) {
      const node: PlotNode = {
        group: new Group(),
        bed: createPlotBed(materials, true),
        crop: null,
        cropId: null,
        weeds: null,
        unlocked: true,
      }
      node.group.position.copy(plotPosition(i))
      node.group.add(node.bed)
      this.group.add(node.group)
      this.plots.push(node)

      // 锚点要抬到**作物之上**。之前设 0.9，正好和作物同高，44px 的热区把作物整个
      // 盖住了——玩家最想看的东西被按钮挡了。抬到 2.0 让徽标浮在植株顶上。
      this.anchors.push({ id: `plot-${i}`, position: node.group.position.clone().setY(2) })
    }

    // ── 装饰位
    for (let i = 0; i < decorCount; i++) {
      const g = new Group()
      g.position.copy(decorPosition(i))
      this.group.add(g)
      this.decorNodes.push({ group: g, itemId: null })
      this.anchors.push({ id: `decor-${i}`, position: g.position.clone().setY(0.7) })
    }

    // ── 夜灯：四角各一盏，保证暗场里地块仍然可辨认
    for (const [x, z] of [
      [-PITCH * 2.2, -PITCH * 1.9],
      [PITCH * 2.2, -PITCH * 1.9],
      [-PITCH * 2.2, PITCH * 1.9],
      [PITCH * 2.2, PITCH * 1.9],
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

  /** 把存档状态映射到场景。每次状态变化调用一次，不在帧循环里调。 */
  sync(save: SaveGame, now: number): void {
    for (let i = 0; i < this.plots.length; i++) {
      const node = this.plots[i]
      const plot = save.farm.plots[i]
      if (!plot) continue

      // 解锁状态变了要换床（未解锁的床上盖着杂草）
      if (node.unlocked !== plot.unlocked) {
        node.group.remove(node.bed)
        disposeTree(node.bed)
        node.bed = createPlotBed(this.materials, plot.unlocked)
        node.group.add(node.bed)
        node.unlocked = plot.unlocked
      }

      const view = plot.crop ? getPlotView(save, i, now) : null

      // 作物种类变了（或被铲除）就重建
      const wantCropId = plot.crop?.cropId ?? null
      if (wantCropId !== node.cropId) {
        if (node.crop) {
          node.group.remove(node.crop.group)
          node.crop = null
        }
        if (wantCropId) {
          // 相位用地块序号错开，相邻作物不会整齐划一地摆动
          node.crop = createCropView(wantCropId, this.materials, i * 1.7)
          node.crop.group.position.y = 0.26
          node.group.add(node.crop.group)
        }
        node.cropId = wantCropId
      }

      if (node.crop && view) {
        updateCropView(node.crop, view.stage, view.progress, this.materials)
      }

      // 浇过水的地块换成湿土材质——这是玩家最需要一眼看出的状态
      const watered = plot.crop?.wateredAt != null
      const soilMat = watered ? this.materials.soilWet : this.materials.soilDry
      for (const child of node.bed.children) {
        const mesh = child as { material?: unknown; isMesh?: boolean }
        if (mesh.isMesh && (mesh.material === this.materials.soilDry || mesh.material === this.materials.soilWet)) {
          mesh.material = soilMat
        }
      }

      // 杂草
      const wantWeeds = view?.weed ?? false
      if (wantWeeds && !node.weeds) {
        node.weeds = createWeedTuft(this.materials)
        node.group.add(node.weeds)
      } else if (!wantWeeds && node.weeds) {
        node.group.remove(node.weeds)
        disposeTree(node.weeds)
        node.weeds = null
      }
    }

    // ── 装饰位
    for (let i = 0; i < this.decorNodes.length; i++) {
      const node = this.decorNodes[i]
      const slot = save.farm.decor[i]
      const wantId = slot?.itemId ?? null
      if (wantId === node.itemId) continue

      disposeTree(node.group)
      node.itemId = wantId
      if (wantId && DECOR_TEMPLATES.some((d) => d.id === wantId)) {
        const decor = createDecor(wantId, this.materials)
        if (decor) node.group.add(decor)
      }
    }
  }

  /** 帧更新：摇曳、水面、夜灯。 */
  update(elapsed: number, nightAmount: number, windStrength: number): void {
    animateWater(this.environment.water, elapsed)

    if (this.quality.animation) {
      for (const node of this.plots) {
        if (node.crop) swayCrop(node.crop, elapsed, windStrength)
      }
    }

    // 天黑到一半时灯亮起来
    const glow = Math.max(0, (nightAmount - 0.45) / 0.55) * 2.4
    for (const glass of this.lanternGlass) glass.material.emissiveIntensity = glow
  }

  dispose(): void {
    disposeTree(this.group)
  }
}
