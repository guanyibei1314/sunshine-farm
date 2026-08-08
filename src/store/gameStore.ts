/** Zustand 单一状态（§21.3）：UI 唯一状态入口。 */

import { create } from 'zustand'
import type { SaveGame } from '../game/types'
import { seedFromTime } from '../game/config'
import { createSave } from '../game/initialState'
import { createActions, type GameActions } from './actions'

export interface Toast {
  id: number
  msg: string
  kind: 'info' | 'success' | 'warn'
}

export type GameStore = SaveGame & {
  /** 当前展示时间（UI 刷新用，游戏进度以持久化时间戳为事实源） */
  now: number
  toasts: Toast[]
} & GameActions

const boot = Date.now()

export const useGameStore = create<GameStore>()((set, get) => ({
  ...createSave(boot, seedFromTime(boot)),
  now: boot,
  toasts: [],
  ...createActions(set, get),
}))
