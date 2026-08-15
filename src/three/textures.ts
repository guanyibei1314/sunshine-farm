/**
 * 程序化贴图工厂。
 *
 * 项目坚持"零美术素材"（原本是 Emoji/CSS），所以 3D 化之后所有贴图仍旧在运行时
 * 用 Canvas2D 现画：值噪声 + fBm 叠加出草地、泥土、木纹、石材，再由 `materials.ts`
 * 组装成 PBR 材质。好处是包体不变大、离线可用；代价是首帧多花几毫秒，用缓存摊平。
 */

import {
  CanvasTexture,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RGBAFormat,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from 'three'

/** 确定性 PRNG（mulberry32），保证同一台机器每次生成的贴图一致。 */
function makeRandom(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 可平铺的值噪声：格点随机值 + 平滑插值，格点数取模保证左右/上下无缝。 */
function makeValueNoise(seed: number, gridSize: number) {
  const rand = makeRandom(seed)
  const grid = new Float32Array(gridSize * gridSize)
  for (let i = 0; i < grid.length; i++) grid[i] = rand()

  const at = (x: number, y: number) => grid[(y % gridSize) * gridSize + (x % gridSize)]
  const fade = (t: number) => t * t * (3 - 2 * t)

  return (x: number, y: number): number => {
    const xi = Math.floor(x)
    const yi = Math.floor(y)
    const xf = fade(x - xi)
    const yf = fade(y - yi)
    const x0 = ((xi % gridSize) + gridSize) % gridSize
    const y0 = ((yi % gridSize) + gridSize) % gridSize
    const x1 = (x0 + 1) % gridSize
    const y1 = (y0 + 1) % gridSize
    const top = at(x0, y0) * (1 - xf) + at(x1, y0) * xf
    const bottom = at(x0, y1) * (1 - xf) + at(x1, y1) * xf
    return top * (1 - yf) + bottom * yf
  }
}

/** 多倍频叠加，得到自然的粗糙感。频率按 2 倍递增且都整除 gridSize，保持可平铺。 */
function makeFbm(seed: number, octaves = 4, baseGrid = 8) {
  const layers = Array.from({ length: octaves }, (_, i) => ({
    noise: makeValueNoise(seed + i * 977, baseGrid * 2 ** i),
    freq: baseGrid * 2 ** i,
    amp: 0.5 ** i,
  }))
  const total = layers.reduce((sum, l) => sum + l.amp, 0)

  return (u: number, v: number): number => {
    let sum = 0
    for (const l of layers) sum += l.noise(u * l.freq, v * l.freq) * l.amp
    return sum / total
  }
}

const textureCache = new Map<string, Texture>()

interface DrawOptions {
  size: number
  /** 采样函数返回 [r, g, b]，取值 0~255 */
  sample: (u: number, v: number, fbm: (u: number, v: number) => number) => [number, number, number]
  seed: number
  /** 颜色贴图需要 sRGB，粗糙度/法线等数据贴图必须保持线性 */
  colorSpace?: 'srgb' | 'linear'
  repeat?: number
}

function buildTexture(key: string, opts: DrawOptions): Texture {
  const cached = textureCache.get(key)
  if (cached) return cached

  const { size, sample, seed, colorSpace = 'srgb', repeat = 1 } = opts
  const fbm = makeFbm(seed)
  const data = new Uint8Array(size * size * 4)

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size
      const v = y / size
      const [r, g, b] = sample(u, v, fbm)
      const i = (y * size + x) * 4
      data[i] = r
      data[i + 1] = g
      data[i + 2] = b
      data[i + 3] = 255
    }
  }

  // 直接用 DataTexture 而非 Canvas，省掉一次 2D 上下文分配，jsdom 下也不会炸
  const texture = new DataTexture(data, size, size, RGBAFormat)
  texture.wrapS = RepeatWrapping
  texture.wrapT = RepeatWrapping
  texture.repeat.set(repeat, repeat)
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  if (colorSpace === 'srgb') texture.colorSpace = SRGBColorSpace
  texture.needsUpdate = true

  textureCache.set(key, texture)
  return texture
}

const clamp255 = (n: number) => Math.max(0, Math.min(255, Math.round(n)))

/** 草地：底色偏冷绿，用 fbm 打出斑驳的黄绿过渡，再叠一层细高频模拟草叶。 */
export function grassTexture(repeat = 24): Texture {
  return buildTexture(`grass:${repeat}`, {
    size: 256,
    seed: 1337,
    repeat,
    sample: (u, v, fbm) => {
      const n = fbm(u, v)
      const detail = fbm(u * 6 + 3.1, v * 6 + 7.7)
      const t = n * 0.75 + detail * 0.25
      // 从深墨绿到干枯的黄绿
      const r = 42 + t * 78
      const g = 74 + t * 84
      const b = 34 + t * 40
      // 稀疏的枯草斑
      const patch = detail > 0.78 ? (detail - 0.78) * 2.6 : 0
      return [clamp255(r + patch * 70), clamp255(g + patch * 46), clamp255(b + patch * 10)]
    },
  })
}

export function grassRoughness(repeat = 24): Texture {
  return buildTexture(`grassR:${repeat}`, {
    size: 128,
    seed: 4211,
    repeat,
    colorSpace: 'linear',
    sample: (u, v, fbm) => {
      const n = fbm(u * 3, v * 3)
      const r = clamp255(170 + n * 70)
      return [r, r, r]
    },
  })
}

/** 泥土：耕作过的土壤，深褐带颗粒。 */
export function soilTexture(repeat = 3): Texture {
  return buildTexture(`soil:${repeat}`, {
    size: 256,
    seed: 90210,
    repeat,
    sample: (u, v, fbm) => {
      const n = fbm(u, v)
      const grain = fbm(u * 9 + 1.7, v * 9 + 4.3)
      const t = n * 0.6 + grain * 0.4
      const r = 58 + t * 62
      const g = 40 + t * 44
      const b = 28 + t * 28
      // 零星小石子
      const pebble = grain > 0.86 ? (grain - 0.86) * 4 : 0
      return [clamp255(r + pebble * 90), clamp255(g + pebble * 84), clamp255(b + pebble * 76)]
    },
  })
}

export function soilRoughness(repeat = 3): Texture {
  return buildTexture(`soilR:${repeat}`, {
    size: 128,
    seed: 5150,
    repeat,
    colorSpace: 'linear',
    sample: (u, v, fbm) => {
      const n = fbm(u * 4, v * 4)
      const r = clamp255(200 + n * 55)
      return [r, r, r]
    },
  })
}

/** 木材：沿 v 方向拉长的年轮条纹 + 竖直板缝。 */
export function woodTexture(repeat = 2): Texture {
  return buildTexture(`wood:${repeat}`, {
    size: 256,
    seed: 24680,
    repeat,
    sample: (u, v, fbm) => {
      // 年轮：正弦条纹被噪声扰动
      const warp = fbm(u * 1.5, v * 0.35) * 0.35
      const rings = Math.sin((u + warp) * Math.PI * 18) * 0.5 + 0.5
      const grain = fbm(u * 10, v * 1.2)
      const t = rings * 0.6 + grain * 0.4
      let r = 74 + t * 68
      let g = 50 + t * 48
      let b = 32 + t * 30
      // 板缝：每 1/4 宽度一道暗缝
      const seam = Math.abs(((u * 4) % 1) - 0.5)
      if (seam > 0.47) {
        r *= 0.45
        g *= 0.45
        b *= 0.45
      }
      return [clamp255(r), clamp255(g), clamp255(b)]
    },
  })
}

/** 石材：冷灰，用于小路与井台。 */
export function stoneTexture(repeat = 4): Texture {
  return buildTexture(`stone:${repeat}`, {
    size: 256,
    seed: 71717,
    repeat,
    sample: (u, v, fbm) => {
      const n = fbm(u, v)
      const speck = fbm(u * 12 + 2.2, v * 12 + 8.8)
      const t = n * 0.7 + speck * 0.3
      const base = 92 + t * 78
      // 石块缝隙
      const gx = Math.abs(((u * 3) % 1) - 0.5)
      const gy = Math.abs(((v * 3) % 1) - 0.5)
      const joint = Math.max(gx, gy) > 0.455 ? 0.5 : 1
      return [clamp255(base * joint), clamp255(base * joint * 0.99), clamp255(base * joint * 1.03)]
    },
  })
}

/** 干草/饲料：暖黄，带明显纤维感。 */
export function strawTexture(repeat = 2): Texture {
  return buildTexture(`straw:${repeat}`, {
    size: 128,
    seed: 33221,
    repeat,
    sample: (u, v, fbm) => {
      const fiber = fbm(u * 2, v * 14)
      const t = fiber
      return [clamp255(150 + t * 78), clamp255(118 + t * 74), clamp255(52 + t * 46)]
    },
  })
}

/** 云朵：中心厚、边缘化开的软 alpha 贴图，贴在高空广告牌上做体积感近似。 */
export function cloudTexture(seed = 8642): Texture {
  const key = `cloud:${seed}`
  const cached = textureCache.get(key)
  if (cached) return cached

  const size = 256
  const fbm = makeFbm(seed, 5, 4)
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size
      const v = y / size
      // 椭圆形遮罩，让云团有大致轮廓而不是铺满整张图
      const dx = (u - 0.5) * 2
      const dy = (v - 0.5) * 2.6
      const mask = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy))
      const n = fbm(u, v)
      const alpha = Math.max(0, Math.pow(mask, 1.6) * (n * 1.45 - 0.32))
      const i = (y * size + x) * 4
      // 云体本身接近白色，具体染色交给光照和材质 color
      data[i] = 255
      data[i + 1] = 255
      data[i + 2] = 255
      data[i + 3] = clamp255(Math.min(1, alpha) * 255)
    }
  }
  const texture = new DataTexture(data, size, size, RGBAFormat)
  texture.magFilter = LinearFilter
  texture.minFilter = LinearFilter
  texture.needsUpdate = true
  textureCache.set(key, texture)
  return texture
}

/** 圆形柔和衰减的贴图，用于粒子（光尘、雨滴高光、爆裂碎片）。 */
export function sparkTexture(): Texture {
  const key = 'spark'
  const cached = textureCache.get(key)
  if (cached) return cached as CanvasTexture

  const size = 64
  const data = new Uint8Array(size * size * 4)
  const c = (size - 1) / 2
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - c) / c
      const dy = (y - c) / c
      const d = Math.sqrt(dx * dx + dy * dy)
      // smoothstep 反向衰减，中心亮边缘透明
      const a = d >= 1 ? 0 : Math.pow(1 - d, 2.2)
      const i = (y * size + x) * 4
      data[i] = 255
      data[i + 1] = 255
      data[i + 2] = 255
      data[i + 3] = clamp255(a * 255)
    }
  }
  const texture = new DataTexture(data, size, size, RGBAFormat)
  texture.magFilter = LinearFilter
  texture.minFilter = LinearFilter
  texture.needsUpdate = true
  textureCache.set(key, texture)
  return texture
}

/** 释放全部缓存贴图（仅在整个 3D 视图卸载时调用）。 */
export function disposeTextureCache(): void {
  for (const t of textureCache.values()) t.dispose()
  textureCache.clear()
}
