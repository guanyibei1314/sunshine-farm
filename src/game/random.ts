/** 可持久化的轻量 PRNG（PROJECT_SPEC.md §25）。
 *  每个调用消费两次内部抽取：第一次产出 value，第二次产出 nextSeed。
 *  相同 seed 永远得到相同结果，禁止在结算逻辑中使用 Math.random()。 */

export interface RandomResult<T> {
  value: T
  nextSeed: number
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function draw(seed: number): [number, number] {
  const gen = mulberry32(seed)
  return [gen(), gen()]
}

/** [0,1) 均匀随机数 */
export function nextRandom(seed: number): RandomResult<number> {
  const [v, n] = draw(seed)
  return { value: v, nextSeed: Math.floor(n * 0xffffffff) >>> 0 }
}

/** [min, max] 整数（含两端） */
export function nextInt(seed: number, min: number, max: number): RandomResult<number> {
  const [v, n] = draw(seed)
  const span = max - min + 1
  return { value: min + Math.floor(v * span), nextSeed: Math.floor(n * 0xffffffff) >>> 0 }
}

/** [min, max) 浮点数 */
export function range(seed: number, min: number, max: number): RandomResult<number> {
  const [v, n] = draw(seed)
  return { value: min + v * (max - min), nextSeed: Math.floor(n * 0xffffffff) >>> 0 }
}

/** 以概率 p 为真 */
export function chance(seed: number, p: number): RandomResult<boolean> {
  const [v, n] = draw(seed)
  return { value: v < p, nextSeed: Math.floor(n * 0xffffffff) >>> 0 }
}

/** 从数组中随机取一个 */
export function pick<T>(seed: number, items: readonly T[]): RandomResult<T> {
  const [v, n] = draw(seed)
  return { value: items[Math.floor(v * items.length)], nextSeed: Math.floor(n * 0xffffffff) >>> 0 }
}
