# 3A 化改造交接日志

> 分支：`claude/project-3a-game-style-efla9v`
> 状态：**已完成——农场与牧场均为 3D，界面已接入，测试全绿**
> 最后更新：2026-08-15

---

## 1. 需求与已确认方向

原项目是移动端优先的 2D Emoji + CSS 农场游戏。本次目标是"更贴近 3A 游戏"。

经与需求方确认，方向锁定为：

| 决策项 | 选择 |
| --- | --- |
| 改造路线 | **真 3D 场景（three.js）** —— 农场/牧场改为程序化 3D 场景，方向光+阴影、天空盒、相机推拉旋转、后处理 |
| 美术调性 | **写实电影感** —— 低饱和、暗调、体积光与雾、金属/玻璃质感 UI |

**明确不改**：游戏规则层（`src/game/*`）、状态层（`src/store/*`）、存档层（`src/persistence/*`）。
3D 只是新的**表现层**，读取现有状态、调用现有 action，不改变任何玩法数值与存档结构。

---

## 2. 已完成（已提交）

### 依赖
- 新增 `three@0.185.1`（运行时依赖）
- 新增 `@types/three@0.185.x`（开发依赖）
- 未引入 React-Three-Fiber：场景需要每帧命令式更新，走原生 three 的单例引擎比走 React 协调器更省开销，也少一层版本耦合。

### 新增模块 `src/three/`

| 文件 | 职责 | 状态 |
| --- | --- | --- |
| `quality.ts` | 画质分级（low/medium/high/auto）、WebGL2 能力检测、`QualityProfile` 数据结构 | ✅ 完成 |
| `textures.ts` | 程序化贴图工厂：值噪声 + fBm 生成草地/泥土/木材/石材/干草/云/粒子贴图，带缓存 | ✅ 完成 |
| `materials.ts` | 共享 PBR 材质库，按写实调性调过色；`solid()` 提供带缓存的纯色材质 | ✅ 完成 |
| `atmosphere.ts` | Preetham 天空盒、太阳/月亮方位随真实时钟变化、昼夜光照、星空、云层、确定性天气与降雨粒子、雾 | ✅ 完成 |
| `postfx.ts` | EffectComposer 管线：Bloom → OutputPass → 自定义电影调色（暗角/胶片颗粒/色差/S 曲线）→ SMAA | ✅ 完成 |
| `engine.ts` | renderer/scene/camera/大气/后处理的装配与帧循环，含上下文丢失恢复、delta 钳制 | ✅ 完成 |
| `rng.ts` | 场景装饰用的流式 PRNG（与 `game/random.ts` 刻意隔离） | ✅ 完成 |
| `controls.ts` | 触控轨道相机：单指环绕、双指推拉、惯性衰减 | ✅ 完成 |
| `anchors.ts` | 世界坐标 → 屏幕坐标投影，3D 与 DOM 之间的唯一桥梁 | ✅ 完成 |
| `geometry/terrain.ts` | 地面、远山、树线（InstancedMesh）、池塘 | ✅ 完成 |
| `geometry/crops.ts` | 六种作物 × 生长阶段的程序化建模、摇曳、枯萎表现 | ✅ 完成 |
| `geometry/structures.ts` | 地块苗床、围栏、谷仓、食槽、夜灯、六种院子装饰 | ✅ 完成 |
| `farmScene.ts` | 农场场景装配与状态同步（只读存档，规则一律走 `game/selectors`） | ✅ 完成 |
| `gameView.ts` | 对 React 的门面：挂载、喂存档、注册热区、切换场景、播放特效 | ✅ 完成 |
| `ranchScene.ts` | 牧场场景：谷仓、围栏、食槽、动物 | ✅ 完成 |
| `geometry/animals.ts` | 六种动物低模、幼崽比例、呼吸/低头/踱步待机动画 | ✅ 完成 |
| `effects.ts` | 固定容量粒子池：收获爆裂、水花、尘土、星光 | ✅ 完成 |
| `components/SceneProvider.tsx` | 3D 的 React 宿主，动态 import three，无 WebGL 时不挂载 | ✅ 完成 |
| `components/sceneContext.ts` | Context 与 useScene hook（单独成文件以保住 Fast Refresh） | ✅ 完成 |

**质量门**：`tsc --noEmit`、`eslint .`、80 项 Vitest 单测、`vite build`、
18 项 Playwright E2E（3 种视口 × 6 条用例）全部通过。

### 关键设计决策（后续开发请遵循）

1. **零美术素材**：原项目承诺"美术为 Emoji/CSS/SVG 原创素材"，3D 化后继续保持——所有贴图在运行时由 Canvas/DataTexture 程序化生成，不引入任何图片/模型文件。包体不增大，离线可用。
2. **确定性**：贴图用 mulberry32 PRNG，天气由「日期 + 3 小时段」哈希推出。刷新页面画面不闪变，也不需要新增存档字段。
3. **时间取真实本地时钟**：这是个"离线也在长"的挂机农场，画面跟着现实时间走（早晨开是晨光、夜里开是月色）与玩法的时间感一致。
4. **画质自适应**：`detectTier()` 依据 deviceMemory / hardwareConcurrency / 屏幕像素总量给档位，用户可在设置里覆盖。宁可保守——掉帧比画面朴素更伤体验。
5. **尊重 `settings.reducedMotion`**：为 true 时关闭一切自发运动（作物摇曳、云漂移、粒子）。
6. **相机不做闲置自动漂移**。一度加过（闲置几秒后极缓慢环绕，画面确实更"活"），但所有热区都锚在场景物体上，镜头一动每个按钮都成了移动靶。在以点击为核心的手游里这是净损失。画面的生气改由不影响点击目标的东西提供：云漂移、作物摇曳、动物走动、光照随时间变化。
7. **热区坐标不做安全区钳制**。也试过——把落在顶栏/底栏下的热区推回可视区，结果它们在边界上互相重叠，点击落到被压在上面的那个热区对应的地块，玩家点 A 却操作了 B。宁可个别热区暂时被 HUD 挡住（转一下镜头即可），也不能让点击作用在错误的对象上。

---

## 3. 后续可选方向

九项任务全部完成。若要继续深化，可考虑的方向（均非必需）：

- 作物成熟时的地块光柱 / 虫害的飞虫粒子（目前用热区徽标表示）
- 邻居农场的 3D 化（目前仍是 2D 列表）
- 场景切换的镜头转场动画（目前是瞬切）
- 环境光遮蔽（SSAO）——移动端开销需要实测权衡

---

## 4. ⚠️ 必须遵守的约束（改 UI 前务必读）

现有测试对 DOM 有强依赖，**3D 化不得破坏可访问性契约**：

### 单元测试 `src/test/app.smoke.test.tsx`
- 农场必须有 **12 个** 按钮，`aria-label` 为 `空地` / `未解锁地块` / `白萝卜地块`，其中 `空地` 恰好 6 个、`未解锁地块` 恰好 6 个
- 顶栏 `Lv.1`、`金币 300`、`role="navigation"` 且 name 为 `主导航`
- 播种流程：点空地 → `role="dialog"` name 为 `空地` → `选择白萝卜种子` → `播种`
- 仓库按钮 `aria-label="仓库"`，出售按钮 `出售1个白萝卜`

### E2E `e2e/*.spec.ts`
- `first-harvest.spec.ts`：依赖 `收获 ×` 按钮、`🪙354` 文本、`.exp-bar` 的 `aria-label` 匹配 `经验 8/`
- `E2E-004`：**无横向滚动**、底部导航可见、抽屉高度 ≤ 视口 85%
- `ranch-loop.spec.ts` / `offline-resume.spec.ts` 同理

### 结论
3D 场景是**视觉层**，交互仍由**真实 DOM 按钮**承担：把按钮绝对定位到 3D 物体的屏幕投影位置（`transform: translate(-50%,-50%)`），保留原有 `aria-label` 与点击流程。这样：
- 测试全部照常通过
- 触控命中的是真实按钮，无障碍与键盘导航不退化
- **jsdom 里 `getContext('webgl2')` 返回 null**，`detectWebGL()` 为 false → 自动回退到原有 2D 网格布局，单测环境零改动

**降级路径是硬要求，不是 nice-to-have。** 老设备、禁用硬件加速、WebGL 上下文丢失都要能退回 2D 继续玩。

---

## 5. 恢复开发指引

```bash
npm install
npm run dev          # 本地预览（3D 默认开启）
npm run lint
npm run test         # Vitest：jsdom 无 WebGL，走 2D 降级路径
npm run build
```

### 跑 E2E

```bash
# 容器/CI 里若没有品牌通道的 Chromium，用环境变量指向现成的可执行文件
PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium npx playwright test
```

E2E **默认跑 2D 降级路径**（`.env.e2e` 里的 `VITE_DISABLE_3D=1`）。两条理由：
E2E 验证的是玩法逻辑与布局而非渲染器；而且无 WebGL 的降级路径是真实用户会遇到的，
让它被持续覆盖比不覆盖好。没有 GPU 的机器上 WebGL 走软件渲染（SwiftShader），
桌面分辨率下带阴影与后处理的场景会把主线程拖慢到断言超时——那是环境产物，不是产品缺陷。

3D 本身由 `e2e/scene-3d.spec.ts` 覆盖，它用 `?force3d=1` 就地绕过上面的开关，
断言 canvas 挂载、热区确实被投影（transform 里出现 `translate3d`）、以及
12 块地的可访问性契约在 3D 模式下同样成立。

### 三条排查经验

1. **改完 UI 一定要在真浏览器里跑一遍**。`.screen-3d` 用了 `position: fixed`，
   而 fixed 会创建层叠上下文，把抽屉的 `z-index:40` 关在里面，于是 `z-index:20` 的
   底部导航反而盖住了抽屉——所有抽屉按钮点不动。类型检查和单测都发现不了。
2. **热区 transform 取整到整像素**。亚像素抖动既让文字发糊，也会让 Playwright
   判定"元素不稳定"而拒绝点击。
3. **画质/reducedMotion 变化会整个重建 GameView**。渲染器、阴影贴图、后处理管线
   都是按 profile 一次性配置的，不支持热改。

---

## 6. 依赖说明

`package.json` 与 `package-lock.json` 均已随第一阶段提交同步，拉取后直接
`npm install` 即可。

已验证的版本：`three@0.185.1`、`@types/three@0.185.4`。

`three` 自身不带类型声明，`three/addons/*` 的类型由 `@types/three` 通过 exports
映射提供。在 `moduleResolution: bundler` 下可直接：

```ts
import { Sky } from 'three/addons/objects/Sky.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
```

注意 `tsconfig.json` 里的 `"types": ["vite/client"]` 只限制**全局**类型的自动引入，
不影响这些按路径 import 的模块解析。
