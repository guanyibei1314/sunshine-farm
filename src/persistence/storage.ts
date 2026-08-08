/** 存档读写（§21.4）：主存档 + 备份 + 损坏诊断，读取失败回退链。 */

import type { SaveGame } from '../game/types'

export const SAVE_KEY = 'pocket-farm-save'
export const BACKUP_KEY = 'pocket-farm-save-backup'
export const DIAG_KEY = 'pocket-farm-save-diagnostic'

export interface LoadSaveResult {
  save: SaveGame | null
  source: 'main' | 'backup' | 'none'
}

/** 保存前把旧档写入备份，再写主档。 */
export function persistSave(save: SaveGame): void {
  try {
    const raw = JSON.stringify(save)
    const prev = localStorage.getItem(SAVE_KEY)
    if (prev !== null && prev !== raw) localStorage.setItem(BACKUP_KEY, prev)
    localStorage.setItem(SAVE_KEY, raw)
  } catch (err) {
    // localStorage 满/禁用时至少尝试备份，失败不阻断游戏
    console.error('[pocket-farm] 保存失败', err)
  }
}

function parse(raw: string | null): SaveGame | null {
  if (raw === null) return null
  try {
    return JSON.parse(raw) as SaveGame
  } catch {
    return null
  }
}

/** 读取：主存档 → 备份 → 无；损坏原文写入诊断 key（§21.4 第 3 步）。 */
export function loadSave(): LoadSaveResult {
  const mainRaw = localStorage.getItem(SAVE_KEY)
  const main = parse(mainRaw)
  if (main) return { save: main, source: 'main' }
  if (mainRaw !== null && mainRaw !== '') {
    try {
      localStorage.setItem(DIAG_KEY, mainRaw.slice(0, 10_000))
    } catch { /* 诊断写入失败不影响回退 */ }
  }
  const backup = parse(localStorage.getItem(BACKUP_KEY))
  if (backup) return { save: backup, source: 'backup' }
  return { save: null, source: 'none' }
}

/** 节流持久化：交易类操作调用方显式 persistNow()，其余订阅走节流。 */
export function throttledPersist(getSave: () => SaveGame, intervalMs = 500): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null
  return () => {
    if (timer !== null) return
    timer = setTimeout(() => {
      timer = null
      persistSave(getSave())
    }, intervalMs)
  }
}

export function clearSave(): void {
  localStorage.removeItem(SAVE_KEY)
  localStorage.removeItem(BACKUP_KEY)
}
