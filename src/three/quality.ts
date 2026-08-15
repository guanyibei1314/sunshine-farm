/**
 * 画质分级与 WebGL 能力检测。
 *
 * 目标机型是移动端，所以默认走"自动"：根据 GPU 层级、设备内存和逻辑核心数推断
 * 一个档位，再由用户在设置里覆盖。所有渲染模块只读 QualityProfile，不自己做判断。
 */

import type { QualitySetting } from '../game/types'

export type QualityTier = 'low' | 'medium' | 'high'
export type { QualitySetting }

export interface QualityProfile {
  tier: QualityTier
  /** 渲染分辨率上限（devicePixelRatio 的封顶值） */
  pixelRatio: number
  /** 是否投射阴影 */
  shadows: boolean
  /** 阴影贴图边长 */
  shadowMapSize: number
  /** 是否启用后处理（Bloom / 抗锯齿 / 调色） */
  postProcessing: boolean
  /** 是否启用泛光 */
  bloom: boolean
  /** 环境粒子（光尘、花粉）数量 */
  ambientParticles: number
  /** 天气粒子（雨雪）数量 */
  weatherParticles: number
  /** 远景装饰（树线、远山）密度系数 0~1 */
  sceneryDensity: number
  /** 作物/动物是否播放摇曳与待机动画 */
  animation: boolean
  /** 各向异性过滤级别 */
  anisotropy: number
}

const PROFILES: Record<QualityTier, Omit<QualityProfile, 'tier'>> = {
  low: {
    pixelRatio: 1,
    shadows: false,
    shadowMapSize: 512,
    postProcessing: false,
    bloom: false,
    ambientParticles: 0,
    weatherParticles: 120,
    sceneryDensity: 0.35,
    animation: true,
    anisotropy: 1,
  },
  medium: {
    pixelRatio: 1.5,
    shadows: true,
    shadowMapSize: 1024,
    postProcessing: true,
    bloom: true,
    ambientParticles: 120,
    weatherParticles: 320,
    sceneryDensity: 0.7,
    animation: true,
    anisotropy: 4,
  },
  high: {
    pixelRatio: 2,
    shadows: true,
    shadowMapSize: 2048,
    postProcessing: true,
    bloom: true,
    ambientParticles: 260,
    weatherParticles: 600,
    sceneryDensity: 1,
    animation: true,
    anisotropy: 8,
  },
}

/** WebGL2 是否可用。jsdom / 老设备 / 禁用硬件加速时返回 false，调用方据此降级到 2D。 */
export function detectWebGL(): boolean {
  if (typeof document === 'undefined') return false
  // 先看构造函数在不在。jsdom 没有实现 WebGL，直接调 getContext 会打印一堆
  // "Not implemented" 噪音污染测试输出，这个守卫能在真正调用前就短路掉。
  if (typeof WebGL2RenderingContext === 'undefined') return false
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2')
    if (!gl) return false
    // 立刻归还上下文，避免占用浏览器有限的 WebGL 上下文配额
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return true
  } catch {
    return false
  }
}

/** 依据设备特征猜一个档位。宁可保守：掉帧比画面朴素更伤体验。 */
export function detectTier(): QualityTier {
  if (typeof navigator === 'undefined') return 'medium'

  const nav = navigator as Navigator & { deviceMemory?: number }
  const memory = nav.deviceMemory ?? 4
  const cores = nav.hardwareConcurrency ?? 4
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
  // 屏幕像素总量：小屏高 DPR 手机的填充压力其实不比平板小
  const pixels = typeof window !== 'undefined' ? window.innerWidth * window.innerHeight * dpr * dpr : 1e6

  let score = 0
  if (memory >= 8) score += 2
  else if (memory >= 4) score += 1
  if (cores >= 8) score += 2
  else if (cores >= 4) score += 1
  if (pixels < 1.5e6) score += 1
  if (pixels > 4e6) score -= 1

  if (score >= 4) return 'high'
  if (score >= 2) return 'medium'
  return 'low'
}

export function resolveQuality(setting: QualitySetting, reducedMotion = false): QualityProfile {
  // 存档可能被手改或来自更新的版本，档位对不上时退回自动推断而不是崩掉
  const tier: QualityTier = setting !== 'auto' && setting in PROFILES ? setting : detectTier()
  const base = PROFILES[tier]
  return {
    tier,
    ...base,
    // 无障碍优先：用户要求减少动态效果时，关掉一切自发运动
    animation: base.animation && !reducedMotion,
    ambientParticles: reducedMotion ? 0 : base.ambientParticles,
    weatherParticles: reducedMotion ? 0 : base.weatherParticles,
  }
}

/** 实际使用的 devicePixelRatio。 */
export function effectivePixelRatio(profile: QualityProfile): number {
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
  return Math.min(dpr, profile.pixelRatio)
}
