/** 持久化测试（SPEC §41：损坏回退、迁移默认值、净化）。 */

import { describe, expect, it } from 'vitest'
import { loadSave, persistSave, SAVE_KEY, BACKUP_KEY, DIAG_KEY } from '../persistence/storage'
import { migrateSave } from '../persistence/migrations'
import { sanitizeSave } from '../persistence/validation'
import { createSave } from '../game/initialState'

const NOW = Date.now()

describe('§21.4 读取回退链', () => {
  it('主档损坏 → 回退备份', () => {
    const backup = createSave(NOW, 1)
    localStorage.setItem(SAVE_KEY, '{broken json')
    localStorage.setItem(BACKUP_KEY, JSON.stringify(backup))
    const r = loadSave()
    expect(r.source).toBe('backup')
    expect(r.save?.player.gold).toBe(300)
    expect(localStorage.getItem(DIAG_KEY)).toContain('broken')
  })

  it('主档与备份都损坏 → 无存档（由调用方新建）', () => {
    localStorage.setItem(SAVE_KEY, 'not-json')
    localStorage.setItem(BACKUP_KEY, 'also-broken')
    expect(loadSave().source).toBe('none')
  })

  it('保存时先备份旧档', () => {
    const v1 = createSave(NOW, 1)
    persistSave(v1)
    const v2 = { ...v1, player: { ...v1.player, gold: 999 } }
    persistSave(v2)
    expect(JSON.parse(localStorage.getItem(BACKUP_KEY)!).player.gold).toBe(300)
    expect(JSON.parse(localStorage.getItem(SAVE_KEY)!).player.gold).toBe(999)
  })
})

describe('§23 迁移与默认值合并', () => {
  it('缺字段旧档补齐默认值，不崩溃', () => {
    const migrated = migrateSave({ schemaVersion: 1, player: { level: 2 } })
    expect(migrated.player.level).toBe(2)
    expect(migrated.player.gold).toBe(300)
    expect(migrated.farm.plots).toHaveLength(12)
    expect(migrated.ranch.pens).toHaveLength(6)
    expect(migrated.inventory.items).toEqual({})
    expect(migrated.tutorial.completed).toBe(false)
    expect(migrated.social.neighbors).toEqual([])
  })

  it('非法输入抛出错误', () => {
    expect(() => migrateSave(null)).toThrow()
    expect(() => migrateSave('str')).toThrow()
  })
})

describe('§23/NFR-003 净化', () => {
  it('NaN/负数/Infinity 归一化', () => {
    const s = createSave(NOW, 1) as unknown as Record<string, unknown>
    s.player = { name: '我', level: Number.NaN, exp: -5, gold: Number.POSITIVE_INFINITY }
    s.inventory = { items: { radish: -3 } }
    const clean = sanitizeSave(s as never, NOW)
    expect(clean.player.level).toBe(1)
    expect(clean.player.exp).toBe(0)
    expect(clean.player.gold).toBe(0)
    expect(clean.inventory.items.radish).toBe(0)
  })

  it('未来异常时间戳回退到模板时长', () => {
    const s = createSave(NOW, 1)
    const crop = {
      instanceId: 'x',
      cropId: 'radish',
      plantedAt: NOW + 3_600_000, // 未来 1 小时
      readyAt: NOW + 9_000_000_000, // 远超模板时长
      witherAt: NOW + 9_900_000_000,
      wateredAt: null,
      fertilizedAt: null,
      weedScheduledAt: null,
      weedClearedAt: null,
      pestScheduledAt: null,
      pestClearedAt: null,
      stolenAmount: 0,
      rngSeed: 1,
    }
    s.farm.plots[0].crop = crop
    const clean = sanitizeSave(s, NOW)
    const c = clean.farm.plots[0].crop!
    expect(c.plantedAt).toBe(NOW) // 未来时间回退
    expect(c.readyAt - c.plantedAt).toBe(300_000) // 白萝卜 5 分钟
    expect(c.witherAt).toBeGreaterThan(c.readyAt)
  })
})
