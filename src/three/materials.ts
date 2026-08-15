/**
 * 共享 PBR 材质库。
 *
 * 所有场景物件都从这里取材质，避免每个 mesh 各建一份导致 shader 变体爆炸。
 * 色调按"写实电影感"调：整体降饱和、提高粗糙度对比，让光影而不是固有色来塑造画面。
 */

import { Color, DoubleSide, FrontSide, MeshStandardMaterial, type Texture } from 'three'
import type { QualityProfile } from './quality'
import {
  grassRoughness,
  grassTexture,
  soilRoughness,
  soilTexture,
  stoneTexture,
  strawTexture,
  woodTexture,
} from './textures'

export interface MaterialLibrary {
  grass: MeshStandardMaterial
  soilDry: MeshStandardMaterial
  soilWet: MeshStandardMaterial
  wood: MeshStandardMaterial
  woodDark: MeshStandardMaterial
  stone: MeshStandardMaterial
  straw: MeshStandardMaterial
  metal: MeshStandardMaterial
  water: MeshStandardMaterial
  foliage: MeshStandardMaterial
  foliageDark: MeshStandardMaterial
  bark: MeshStandardMaterial
  /** 按需创建的纯色材质缓存（作物花果、动物毛色等） */
  solid: (hex: number, opts?: SolidOptions) => MeshStandardMaterial
  dispose: () => void
}

export interface SolidOptions {
  roughness?: number
  metalness?: number
  emissive?: number
  emissiveIntensity?: number
  doubleSide?: boolean
  transparent?: boolean
  opacity?: number
}

function applyAniso(texture: Texture, anisotropy: number): Texture {
  texture.anisotropy = anisotropy
  return texture
}

export function createMaterials(quality: QualityProfile): MaterialLibrary {
  const aniso = quality.anisotropy
  const owned: MeshStandardMaterial[] = []
  const track = <T extends MeshStandardMaterial>(m: T): T => {
    owned.push(m)
    return m
  }

  const grass = track(
    new MeshStandardMaterial({
      map: applyAniso(grassTexture(80), aniso),
      roughnessMap: applyAniso(grassRoughness(80), aniso),
      roughness: 0.95,
      metalness: 0,
      color: new Color(0x9fb27f),
      dithering: true,
    }),
  )

  const soilDry = track(
    new MeshStandardMaterial({
      map: applyAniso(soilTexture(2), aniso),
      roughnessMap: applyAniso(soilRoughness(2), aniso),
      roughness: 1,
      metalness: 0,
      color: new Color(0xb59c86),
    }),
  )

  // 浇过水的土：更暗、更亮面反射，靠 roughness 降低来体现湿润
  const soilWet = track(
    new MeshStandardMaterial({
      map: applyAniso(soilTexture(2), aniso),
      roughnessMap: applyAniso(soilRoughness(2), aniso),
      roughness: 0.55,
      metalness: 0.04,
      color: new Color(0x6f5b49),
    }),
  )

  const wood = track(
    new MeshStandardMaterial({
      map: applyAniso(woodTexture(1), aniso),
      roughness: 0.82,
      metalness: 0,
      color: new Color(0xc4a887),
    }),
  )

  const woodDark = track(
    new MeshStandardMaterial({
      map: applyAniso(woodTexture(2), aniso),
      roughness: 0.88,
      metalness: 0,
      color: new Color(0x7c6047),
    }),
  )

  const stone = track(
    new MeshStandardMaterial({
      map: applyAniso(stoneTexture(3), aniso),
      roughness: 0.9,
      metalness: 0.02,
      color: new Color(0xa8a49e),
    }),
  )

  const straw = track(
    new MeshStandardMaterial({
      map: applyAniso(strawTexture(1), aniso),
      roughness: 0.95,
      metalness: 0,
      color: new Color(0xd8bf82),
    }),
  )

  const metal = track(
    new MeshStandardMaterial({
      color: new Color(0x8d949c),
      roughness: 0.38,
      metalness: 0.85,
    }),
  )

  // 水面不做真实折射（移动端太贵），用低粗糙+高反射+半透明近似
  const water = track(
    new MeshStandardMaterial({
      color: new Color(0x2f5d6e),
      roughness: 0.08,
      metalness: 0.25,
      transparent: true,
      opacity: 0.86,
    }),
  )

  const foliage = track(
    new MeshStandardMaterial({
      color: new Color(0x5a7a44),
      roughness: 0.86,
      metalness: 0,
      side: DoubleSide,
    }),
  )

  const foliageDark = track(
    new MeshStandardMaterial({
      color: new Color(0x3c5730),
      roughness: 0.9,
      metalness: 0,
      side: DoubleSide,
    }),
  )

  const bark = track(
    new MeshStandardMaterial({
      map: applyAniso(woodTexture(3), aniso),
      color: new Color(0x6b5442),
      roughness: 0.95,
      metalness: 0,
    }),
  )

  const solidCache = new Map<string, MeshStandardMaterial>()
  const solid = (hex: number, opts: SolidOptions = {}): MeshStandardMaterial => {
    const key = `${hex}|${opts.roughness ?? 0.7}|${opts.metalness ?? 0}|${opts.emissive ?? 0}|${
      opts.emissiveIntensity ?? 0
    }|${opts.doubleSide ? 1 : 0}|${opts.transparent ? 1 : 0}|${opts.opacity ?? 1}`
    const hit = solidCache.get(key)
    if (hit) return hit
    const m = new MeshStandardMaterial({
      color: new Color(hex),
      roughness: opts.roughness ?? 0.7,
      metalness: opts.metalness ?? 0,
      side: opts.doubleSide ? DoubleSide : FrontSide,
      transparent: opts.transparent ?? false,
      opacity: opts.opacity ?? 1,
    })
    if (opts.emissive !== undefined) {
      m.emissive = new Color(opts.emissive)
      m.emissiveIntensity = opts.emissiveIntensity ?? 1
    }
    solidCache.set(key, m)
    owned.push(m)
    return m
  }

  return {
    grass,
    soilDry,
    soilWet,
    wood,
    woodDark,
    stone,
    straw,
    metal,
    water,
    foliage,
    foliageDark,
    bark,
    solid,
    dispose: () => {
      for (const m of owned) m.dispose()
      owned.length = 0
      solidCache.clear()
    },
  }
}
