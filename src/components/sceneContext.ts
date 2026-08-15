/**
 * 3D 场景对外暴露的 Context 与 hook。
 *
 * 单独成文件是为了让 `SceneProvider.tsx` 只导出组件——组件文件里混着导出常量或
 * hook 会让 Vite 的 Fast Refresh 失效（每次改动整个模块重载，组件状态丢失）。
 */

import { createContext, useContext } from 'react'

export type SceneKind = 'farm' | 'ranch'
export type EffectKind = 'harvest' | 'water' | 'fertilize' | 'collect' | 'plant'

export interface SceneApi {
  /** 3D 是否已启用。false 时各屏幕应渲染 2D 网格。 */
  active: boolean
  /** 注册热区 DOM 元素；传 null 表示注销。 */
  registerHotspot: (id: string, element: HTMLElement | null) => void
  /** 抽屉打开时关掉相机手势，避免手势穿透。 */
  setInteractive: (interactive: boolean) => void
  /** 切换到农场或牧场场景。 */
  setScene: (scene: SceneKind) => void
  /** 在指定热区处播放一次动作特效。无 3D 时是空操作。 */
  playEffect: (kind: EffectKind, anchorId: string) => void
}

const noop = () => {}

export const SceneContext = createContext<SceneApi>({
  active: false,
  registerHotspot: noop,
  setInteractive: noop,
  setScene: noop,
  playEffect: noop,
})

export function useScene(): SceneApi {
  return useContext(SceneContext)
}
