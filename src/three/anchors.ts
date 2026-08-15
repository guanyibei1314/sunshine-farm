/**
 * 世界坐标 → 屏幕坐标的投影。
 *
 * 这是 3D 场景与 React/DOM 之间唯一的桥：3D 负责好看，**交互仍然由真实的 DOM 按钮
 * 承担**，按钮被定位到对应 3D 物体的屏幕投影位置上。这样做的理由有三个：
 *   1. 现有单测与 E2E 依赖具体的 aria-label 按钮，射线拾取会让它们全部失效；
 *   2. 无障碍与键盘导航不退化——canvas 里的射线拾取对读屏软件是不存在的；
 *   3. 没有 WebGL 时，这些按钮退回普通网格布局就是原来的 2D 界面。
 */

import type { Camera, Vector3 } from 'three'
import { Vector3 as Vec3 } from 'three'

export interface WorldAnchor {
  id: string
  position: Vector3
}

export interface ScreenAnchor {
  id: string
  /** 相对画布左上角的像素坐标 */
  x: number
  y: number
  /** 是否在相机前方且落在视口内 */
  visible: boolean
  /** 透视缩放系数，近大远小；可用于让远处的热区标签小一些 */
  scale: number
  /** 到相机的距离，用于排序（近的盖住远的） */
  distance: number
}

const projected = new Vec3()

/**
 * 批量投影。结果写进传入的 Map 以避免每帧分配新对象——这个函数每帧都会调用。
 */
export function projectAnchors(
  anchors: readonly WorldAnchor[],
  camera: Camera,
  width: number,
  height: number,
  out: Map<string, ScreenAnchor>,
): Map<string, ScreenAnchor> {
  for (const anchor of anchors) {
    projected.copy(anchor.position).project(camera)

    // project() 之后 z 在 [-1,1] 内表示在近远裁剪面之间；超出即在相机背后或太远
    const inFront = projected.z >= -1 && projected.z <= 1
    const x = (projected.x * 0.5 + 0.5) * width
    const y = (-projected.y * 0.5 + 0.5) * height

    const distance = camera.position.distanceTo(anchor.position)
    // 留一点边距容差，避免贴边的热区反复闪进闪出
    const inView = x >= -80 && x <= width + 80 && y >= -80 && y <= height + 80

    let entry = out.get(anchor.id)
    if (!entry) {
      entry = { id: anchor.id, x, y, visible: false, scale: 1, distance }
      out.set(anchor.id, entry)
    }
    entry.x = x
    entry.y = y
    entry.visible = inFront && inView
    entry.distance = distance
    // 以 18 个世界单位为基准距离，越近越大，钳制在 0.65~1.35 之间免得过分夸张
    entry.scale = Math.max(0.65, Math.min(1.35, 18 / Math.max(1, distance)))
  }
  return out
}
