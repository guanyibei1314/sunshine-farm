/**
 * 大气层：天空、太阳/月亮、昼夜光照、云、天气。
 *
 * 时间取玩家本地真实时钟——这个游戏本来就是"离线也在长"的挂机农场，让画面跟着
 * 现实时间走，早上开是晨光，晚上开是月色，和玩法的时间感是一致的。
 * 天气按"日期 + 小时段"确定性地生成，所以刷新页面不会闪变，也不需要存档。
 */

import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  FogExp2,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  NormalBlending,
  PlaneGeometry,
  Points,
  PointsMaterial,
  Scene,
  SphereGeometry,
  Vector3,
} from 'three'
import { Sky } from 'three/addons/objects/Sky.js'
import type { QualityProfile } from './quality'
import { cloudTexture, sparkTexture } from './textures'

export type WeatherKind = 'clear' | 'cloudy' | 'rain'

export interface TimeOfDay {
  /** 一天中的归一化位置，0 = 午夜，0.5 = 正午 */
  dayT: number
  /** 太阳仰角（度），负数表示在地平线以下 */
  elevationDeg: number
  azimuthDeg: number
  sunDir: Vector3
  /** 夜晚程度 0~1，用于星空、灯光、月光的淡入淡出 */
  nightAmount: number
  /** 金色时刻程度 0~1，日出日落时最高 */
  goldenAmount: number
}

const SUN_MAX_ELEVATION = 62

export function computeTimeOfDay(date: Date): TimeOfDay {
  const dayT = (date.getHours() * 3600 + date.getMinutes() * 60 + date.getSeconds()) / 86400
  const elevationDeg = SUN_MAX_ELEVATION * Math.sin(Math.PI * 2 * (dayT - 0.25))
  const azimuthDeg = -90 + (dayT - 0.25) * 360

  const phi = ((90 - elevationDeg) * Math.PI) / 180
  const theta = (azimuthDeg * Math.PI) / 180
  const sunDir = new Vector3(
    Math.sin(phi) * Math.sin(theta),
    Math.cos(phi),
    Math.sin(phi) * Math.cos(theta),
  ).normalize()

  // -6°（民用暮光）到 +8° 之间做过渡，避免天亮天黑的硬切换
  const nightAmount = smoothstep(8, -6, elevationDeg)
  // 太阳贴近地平线时最"金"，高过 18° 就没有了
  const goldenAmount = elevationDeg < -4 ? 0 : 1 - smoothstep(0, 18, Math.abs(elevationDeg))

  return { dayT, elevationDeg, azimuthDeg, sunDir, nightAmount, goldenAmount }
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** 由日期与小时段确定性推出天气，同一小时内稳定，跨小时平滑过渡。 */
export function computeWeather(date: Date): { kind: WeatherKind; wetness: number } {
  const dayKey = date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate()
  const block = Math.floor(date.getHours() / 3) // 一天 8 个天气段
  let h = (dayKey * 31 + block * 2654435761) >>> 0
  h ^= h >>> 15
  h = Math.imul(h, 0x2545f491)
  h ^= h >>> 13
  const roll = (h >>> 0) / 4294967296

  // 65% 晴 / 25% 多云 / 10% 雨
  const kind: WeatherKind = roll < 0.65 ? 'clear' : roll < 0.9 ? 'cloudy' : 'rain'
  return { kind, wetness: kind === 'rain' ? 1 : kind === 'cloudy' ? 0.25 : 0 }
}

export class Atmosphere {
  readonly sunLight: DirectionalLight
  readonly moonLight: DirectionalLight
  readonly hemiLight: HemisphereLight
  readonly group = new Group()

  private readonly scene: Scene
  private readonly quality: QualityProfile
  private readonly sky: Sky
  private readonly stars: Points
  private readonly moon: Mesh
  private readonly clouds: Group
  private readonly rain: Points | null
  private readonly rainVelocity: Float32Array
  private readonly fog: FogExp2

  private weather: { kind: WeatherKind; wetness: number } = { kind: 'clear', wetness: 0 }
  private time: TimeOfDay = computeTimeOfDay(new Date())
  /** 平滑后的天气强度，避免跨小时段时画面突变 */
  private cloudiness = 0
  private rainStrength = 0

  constructor(scene: Scene, quality: QualityProfile) {
    this.scene = scene
    this.quality = quality

    // ── 天空盒（Preetham 大气散射模型）
    this.sky = new Sky()
    this.sky.scale.setScalar(6000)
    const u = this.sky.material.uniforms
    u.turbidity.value = 4
    u.rayleigh.value = 2.2
    u.mieCoefficient.value = 0.006
    u.mieDirectionalG.value = 0.8
    this.group.add(this.sky)

    // ── 星空：半球上的随机点，白天透明度归零
    this.stars = createStars(quality.tier === 'low' ? 400 : 1200)
    this.group.add(this.stars)

    // ── 月亮
    this.moon = new Mesh(
      new SphereGeometry(28, 20, 16),
      new MeshBasicMaterial({ color: 0xf2f0e4, fog: false, transparent: true }),
    )
    this.group.add(this.moon)

    // ── 云层：高空广告牌，慢速漂移
    this.clouds = createClouds(Math.max(4, Math.round(14 * quality.sceneryDensity)))
    this.group.add(this.clouds)

    // ── 光照
    this.sunLight = new DirectionalLight(0xfff2df, 3)
    this.sunLight.castShadow = quality.shadows
    if (quality.shadows) {
      const cam = this.sunLight.shadow.camera
      cam.near = 1
      cam.far = 160
      cam.left = -34
      cam.right = 34
      cam.top = 34
      cam.bottom = -34
      this.sunLight.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize)
      this.sunLight.shadow.bias = -0.0012
      this.sunLight.shadow.normalBias = 0.035
      this.sunLight.shadow.radius = 2
    }
    this.group.add(this.sunLight)
    this.group.add(this.sunLight.target)

    this.moonLight = new DirectionalLight(0x9fb6d8, 0)
    this.group.add(this.moonLight)
    this.group.add(this.moonLight.target)

    this.hemiLight = new HemisphereLight(0x9ec5f0, 0x5a5342, 1)
    this.group.add(this.hemiLight)

    // ── 雨
    if (quality.weatherParticles > 0) {
      const { points, velocity } = createRain(quality.weatherParticles)
      this.rain = points
      this.rainVelocity = velocity
      this.group.add(this.rain)
    } else {
      this.rain = null
      this.rainVelocity = new Float32Array(0)
    }

    this.fog = new FogExp2(0x9fb4c8, 0.012)
    scene.fog = this.fog
    scene.add(this.group)
  }

  get currentTime(): TimeOfDay {
    return this.time
  }

  get currentWeather(): WeatherKind {
    return this.weather.kind
  }

  /** 地面湿润程度 0~1，供地块材质切换使用。 */
  get wetness(): number {
    return this.rainStrength
  }

  update(dt: number, date: Date): void {
    this.time = computeTimeOfDay(date)
    this.weather = computeWeather(date)

    // 天气强度做时间常数约 6 秒的指数逼近，跨段过渡看不出跳变
    const k = 1 - Math.exp(-dt / 6)
    const targetCloud = this.weather.kind === 'clear' ? 0.15 : this.weather.kind === 'cloudy' ? 0.75 : 1
    this.cloudiness = lerp(this.cloudiness, targetCloud, k)
    this.rainStrength = lerp(this.rainStrength, this.weather.kind === 'rain' ? 1 : 0, k)

    this.updateSky()
    this.updateLights()
    this.updateClouds(dt)
    this.updateRain(dt)
  }

  private updateSky(): void {
    const { sunDir, nightAmount } = this.time
    const u = this.sky.material.uniforms
    // 阴天提高浑浊度和 Mie 散射，天空变白、太阳变成一团糊光
    u.turbidity.value = lerp(3.2, 14, this.cloudiness)
    u.rayleigh.value = lerp(2.6, 0.6, this.cloudiness)
    u.mieCoefficient.value = lerp(0.005, 0.03, this.cloudiness)
    u.sunPosition.value.copy(sunDir)

    const starMat = this.stars.material as PointsMaterial
    starMat.opacity = nightAmount * (1 - this.cloudiness * 0.8)
    this.stars.visible = starMat.opacity > 0.01

    // 月亮固定在太阳的对侧
    this.moon.position.copy(sunDir).multiplyScalar(-1800)
    const moonMat = this.moon.material as MeshBasicMaterial
    moonMat.opacity = nightAmount * (1 - this.cloudiness * 0.85)
    this.moon.visible = moonMat.opacity > 0.02
  }

  private updateLights(): void {
    const { sunDir, elevationDeg, nightAmount, goldenAmount } = this.time
    const above = Math.max(0, Math.sin((elevationDeg * Math.PI) / 180))

    // ── 太阳：低角度时橙红且弱，正午时接近白光
    const sunIntensity = above * lerp(4.8, 2.2, this.cloudiness)
    this.sunLight.intensity = sunIntensity
    this.sunLight.visible = sunIntensity > 0.01
    this.sunLight.color.set(
      new Color().setHSL(
        lerp(0.06, 0.12, above), // 色相：日出日落偏橙 → 正午偏中性
        lerp(0.55, 0.12, above) * (1 - this.cloudiness * 0.6), // 饱和度
        lerp(0.55, 0.72, above),
      ),
    )
    this.sunLight.position.copy(sunDir).multiplyScalar(70)
    this.sunLight.target.position.set(0, 0, 0)

    // ── 月光：冷蓝、弱、只在夜里生效
    this.moonLight.intensity = nightAmount * lerp(0.55, 0.12, this.cloudiness)
    this.moonLight.visible = this.moonLight.intensity > 0.01
    this.moonLight.position.copy(sunDir).multiplyScalar(-70)
    this.moonLight.target.position.set(0, 0, 0)

    // ── 环境：天空色 / 地面反弹色，随昼夜变化
    const skyTint = new Color()
      .setHSL(lerp(0.58, 0.6, nightAmount), lerp(0.5, 0.35, nightAmount), lerp(0.72, 0.16, nightAmount))
      .lerp(new Color(0xc8ccd2), this.cloudiness * 0.5)
    const groundTint = new Color().setHSL(0.1, 0.25, lerp(0.3, 0.07, nightAmount))
    this.hemiLight.color.copy(skyTint)
    this.hemiLight.groundColor.copy(groundTint)
    this.hemiLight.intensity = lerp(1.35, 0.4, nightAmount) * lerp(1, 1.25, this.cloudiness)

    // ── 雾：颜色贴合地平线，日落时染金，夜里压到深蓝
    const fogColor = new Color()
      .copy(skyTint)
      .lerp(new Color(0xffb066), goldenAmount * 0.55)
      .lerp(new Color(0x0b1420), nightAmount * 0.75)
    this.fog.color.copy(fogColor)
    this.fog.density = lerp(0.0042, 0.0105, this.cloudiness) + this.rainStrength * 0.006
    this.scene.background = fogColor
  }

  private updateClouds(dt: number): void {
    if (!this.quality.animation) return
    this.clouds.rotation.y += dt * 0.0035
    const opacity = Math.min(1, this.cloudiness * 1.15)
    const { nightAmount, goldenAmount } = this.time
    for (const child of this.clouds.children) {
      const mat = (child as Mesh).material as MeshBasicMaterial
      mat.opacity = opacity * (child.userData.baseOpacity as number)
      // 云被夕阳染成暖色、夜里压暗
      mat.color
        .setRGB(1, 1, 1)
        .lerp(new Color(0xff9d5c), goldenAmount * 0.6)
        .lerp(new Color(0x2a3448), nightAmount * 0.8)
    }
    this.clouds.visible = opacity > 0.02
  }

  private updateRain(dt: number): void {
    if (!this.rain) return
    const active = this.rainStrength > 0.02
    this.rain.visible = active
    const mat = this.rain.material as PointsMaterial
    mat.opacity = this.rainStrength * 0.55
    if (!active || !this.quality.animation) return

    const pos = this.rain.geometry.getAttribute('position') as BufferAttribute
    const arr = pos.array as Float32Array
    for (let i = 0; i < arr.length; i += 3) {
      arr[i] += this.rainVelocity[i] * dt
      arr[i + 1] += this.rainVelocity[i + 1] * dt
      arr[i + 2] += this.rainVelocity[i + 2] * dt
      if (arr[i + 1] < 0) {
        // 落到地面就回到云底重新下落，位置随机化避免出现可见的柱状规律
        arr[i] = (Math.random() - 0.5) * 70
        arr[i + 1] = 26 + Math.random() * 10
        arr[i + 2] = (Math.random() - 0.5) * 70
      }
    }
    pos.needsUpdate = true
  }

  dispose(): void {
    this.scene.remove(this.group)
    this.scene.fog = null
    this.sky.geometry.dispose()
    this.sky.material.dispose()
    this.stars.geometry.dispose()
    ;(this.stars.material as PointsMaterial).dispose()
    this.moon.geometry.dispose()
    ;(this.moon.material as MeshBasicMaterial).dispose()
    for (const c of this.clouds.children) {
      ;(c as Mesh).geometry.dispose()
      ;((c as Mesh).material as MeshBasicMaterial).dispose()
    }
    if (this.rain) {
      this.rain.geometry.dispose()
      ;(this.rain.material as PointsMaterial).dispose()
    }
  }
}

function createStars(count: number): Points {
  const positions = new Float32Array(count * 3)
  const sizes = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    // 只在地平线以上撒点，地平线以下看不见还浪费顶点
    const theta = Math.random() * Math.PI * 2
    const y = Math.random() * 0.95 + 0.05
    const r = Math.sqrt(1 - y * y)
    positions[i * 3] = Math.cos(theta) * r * 2400
    positions[i * 3 + 1] = y * 2400
    positions[i * 3 + 2] = Math.sin(theta) * r * 2400
    sizes[i] = Math.random()
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new BufferAttribute(positions, 3))
  geo.setAttribute('aSize', new BufferAttribute(sizes, 1))
  const mat = new PointsMaterial({
    color: 0xfdfbf2,
    size: 9,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
    blending: AdditiveBlending,
    map: sparkTexture(),
  })
  const points = new Points(geo, mat)
  points.frustumCulled = false
  return points
}

function createClouds(count: number): Group {
  const group = new Group()
  const geo = new PlaneGeometry(1, 1)
  for (let i = 0; i < count; i++) {
    const mat = new MeshBasicMaterial({
      map: cloudTexture(8642 + (i % 4) * 313),
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: NormalBlending,
      opacity: 0,
    })
    const mesh = new Mesh(geo, mat)
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4
    const radius = 320 + Math.random() * 260
    const scale = 220 + Math.random() * 260
    mesh.position.set(Math.cos(angle) * radius, 130 + Math.random() * 90, Math.sin(angle) * radius)
    mesh.scale.set(scale, scale * 0.5, 1)
    mesh.lookAt(0, mesh.position.y * 0.35, 0)
    mesh.userData.baseOpacity = 0.5 + Math.random() * 0.4
    mesh.renderOrder = -1
    group.add(mesh)
  }
  return group
}

function createRain(count: number): { points: Points; velocity: Float32Array } {
  const positions = new Float32Array(count * 3)
  const velocity = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 70
    positions[i * 3 + 1] = Math.random() * 34
    positions[i * 3 + 2] = (Math.random() - 0.5) * 70
    // 略带斜度，看起来有风
    velocity[i * 3] = -1.6
    velocity[i * 3 + 1] = -(16 + Math.random() * 10)
    velocity[i * 3 + 2] = -0.8
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new BufferAttribute(positions, 3))
  const mat = new PointsMaterial({
    color: 0xc9dcea,
    size: 0.09,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  })
  const points = new Points(geo, mat)
  points.frustumCulled = false
  return { points, velocity }
}
