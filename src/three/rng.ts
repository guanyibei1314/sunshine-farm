/**
 * 场景生成用的流式 PRNG。
 *
 * 刻意不复用 `src/game/random.ts`：那套是"种子穿线"式的纯函数，服务于会被持久化、
 * 必须可复现的结算逻辑；这里只用于装饰性摆放（树的位置、草丛朝向、粒子初值），
 * 混用会让人误以为视觉随机数也进了存档。两者保持隔离。
 */

export interface SceneRandom {
  /** [0,1) */
  next(): number
  /** [min, max) */
  range(min: number, max: number): number
  /** [min, max] 整数 */
  int(min: number, max: number): number
  /** 以概率 p 为真 */
  chance(p: number): boolean
  pick<T>(items: readonly T[]): T
}

export function createSceneRandom(seed: number): SceneRandom {
  let a = seed >>> 0
  const next = (): number => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return {
    next,
    range: (min, max) => min + next() * (max - min),
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    chance: (p) => next() < p,
    pick: (items) => items[Math.floor(next() * items.length)],
  }
}
