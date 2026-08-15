/**
 * 后处理管线。
 *
 * 顺序：场景 → 泛光 → 色调映射/色彩空间输出 → 电影调色（暗角/颗粒/色差/亮度对比）→ SMAA。
 * 调色放在 OutputPass 之后，是因为暗角和颗粒本来就是"显示端"的效果，在线性 HDR
 * 空间里做会因为高光溢出而失真。
 */

import { Vector2, type Scene, type PerspectiveCamera, type WebGLRenderer } from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js'
import type { QualityProfile } from './quality'

/** 电影感调色：暗角 + 胶片颗粒 + 边缘色差 + 轻微的 S 曲线。 */
const CinematicShader = {
  name: 'CinematicShader',
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.55 },
    uGrain: { value: 0.05 },
    uAberration: { value: 0.0016 },
    uContrast: { value: 1.06 },
    uSaturation: { value: 1.02 },
    uLift: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uAberration;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uLift;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    void main() {
      vec2 uv = vUv;
      vec2 center = uv - 0.5;
      float r2 = dot(center, center);

      // 色差：越靠画面边缘，RGB 采样偏移越大（模拟镜头横向色差）
      vec2 offset = center * uAberration * r2 * 4.0;
      vec3 color;
      color.r = texture2D(tDiffuse, uv + offset).r;
      color.g = texture2D(tDiffuse, uv).g;
      color.b = texture2D(tDiffuse, uv - offset).b;

      // 提黑位：让暗部不死黑，接近胶片的密度曲线
      color += uLift;

      // 对比与饱和
      color = (color - 0.5) * uContrast + 0.5;
      float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
      color = mix(vec3(luma), color, uSaturation);

      // 暗角
      float vignette = smoothstep(0.85, 0.15, r2 * uVignette * 2.6);
      color *= mix(1.0, vignette, uVignette);

      // 胶片颗粒：随时间抖动，暗部更明显（和真实胶片一致）
      float grain = hash(uv * 512.0 + fract(uTime) * 91.7) - 0.5;
      color += grain * uGrain * (1.0 - luma * 0.7);

      gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
    }
  `,
}

export interface PostPipeline {
  composer: EffectComposer
  setSize(width: number, height: number, pixelRatio: number): void
  update(dt: number, nightAmount: number): void
  dispose(): void
}

export function createPostPipeline(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: PerspectiveCamera,
  quality: QualityProfile,
): PostPipeline {
  const composer = new EffectComposer(renderer)
  composer.addPass(new RenderPass(scene, camera))

  let bloom: UnrealBloomPass | null = null
  if (quality.bloom) {
    // threshold 定得较高：只让太阳、灯笼、水面高光溢出，避免整个画面发糊
    bloom = new UnrealBloomPass(new Vector2(256, 256), 0.42, 0.75, 0.86)
    composer.addPass(bloom)
  }

  composer.addPass(new OutputPass())

  const cinematic = new ShaderPass(CinematicShader)
  composer.addPass(cinematic)

  // SMAA 比 FXAA 更好地保住栅栏、屋檐这类细长边缘，代价可接受
  const smaa = quality.tier === 'high' ? new SMAAPass() : null
  if (smaa) composer.addPass(smaa)

  let time = 0

  return {
    composer,
    setSize(width, height, pixelRatio) {
      composer.setPixelRatio(pixelRatio)
      composer.setSize(width, height)
      bloom?.resolution.set(width, height)
    },
    update(dt, nightAmount) {
      time += dt
      cinematic.uniforms.uTime.value = time
      // 夜戏加重颗粒与暗角，白天收敛，这是很典型的电影处理
      cinematic.uniforms.uGrain.value = 0.035 + nightAmount * 0.045
      cinematic.uniforms.uVignette.value = 0.45 + nightAmount * 0.28
      cinematic.uniforms.uLift.value = nightAmount * 0.012
      cinematic.uniforms.uSaturation.value = 1.04 - nightAmount * 0.18
      if (bloom) bloom.strength = 0.36 + nightAmount * 0.34
    },
    dispose() {
      composer.dispose()
    },
  }
}
