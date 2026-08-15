# 3A 化改造交接日志

> 分支：`claude/project-3a-game-style-efla9v`
> 状态：**进行中——引擎层与农场 3D 场景已落地，React 接入进行中**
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
| `controls.ts` | 触控轨道相机：单指环绕、双指推拉、惯性、闲置自动漂移 | ✅ 完成 |
| `anchors.ts` | 世界坐标 → 屏幕坐标投影，3D 与 DOM 之间的唯一桥梁 | ✅ 完成 |
| `geometry/terrain.ts` | 地面、远山、树线（InstancedMesh）、池塘 | ✅ 完成 |
| `geometry/crops.ts` | 六种作物 × 生长阶段的程序化建模、摇曳、枯萎表现 | ✅ 完成 |
| `geometry/structures.ts` | 地块苗床、围栏、谷仓、食槽、夜灯、六种院子装饰 | ✅ 完成 |
| `farmScene.ts` | 农场场景装配与状态同步（只读存档，规则一律走 `game/selectors`） | ✅ 完成 |
| `gameView.ts` | 对 React 的门面：挂载、喂存档、注册热区，帧内闭环不触发重渲染 | 🚧 待接入 |

**质量门**：`npx tsc --noEmit` 与 `npx eslint src/three` 均通过。

### 关键设计决策（后续开发请遵循）

1. **零美术素材**：原项目承诺"美术为 Emoji/CSS/SVG 原创素材"，3D 化后继续保持——所有贴图在运行时由 Canvas/DataTexture 程序化生成，不引入任何图片/模型文件。包体不增大，离线可用。
2. **确定性**：贴图用 mulberry32 PRNG，天气由「日期 + 3 小时段」哈希推出。刷新页面画面不闪变，也不需要新增存档字段。
3. **时间取真实本地时钟**：这是个"离线也在长"的挂机农场，画面跟着现实时间走（早晨开是晨光、夜里开是月色）与玩法的时间感一致。
4. **画质自适应**：`detectTier()` 依据 deviceMemory / hardwareConcurrency / 屏幕像素总量给档位，用户可在设置里覆盖。宁可保守——掉帧比画面朴素更伤体验。
5. **尊重 `settings.reducedMotion`**：为 true 时关闭一切自发运动（作物摇曳、云漂移、粒子）。

---

## 3. 待办（按顺序）

**已完成**：#1 引擎核心、#2 昼夜天气、#3 材质与地形、#4 农场场景、#6 后处理与相机。

**剩余**：#5 牧场场景、#7 React 接入与 HUD、#8 特效与画质设置、#9 验证推送。

### #5 牧场场景（未开始）
- `src/three/geometry/animals.ts`：6 种动物（鸡/鸭/兔/牛/羊/鹅）低模，幼崽按比例缩小
- `src/three/geometry/structures.ts`：谷仓、围栏、食槽、水井、稻草人、灯笼（夜间自发光）
- `src/three/ranchScene.ts`：`build()` + `sync(state, now)`
- 待机动画：呼吸起伏 + 随机小幅走动 + 偶尔低头；饥饿/脏污/可收取用图标锚点表现

### #7 React 接入 + HUD 重构（进行中，**风险最高，先读第 4 节约束**）
- ✅ `src/three/anchors.ts`、`src/three/gameView.ts` 已就绪
- ⬜ `src/components/GameCanvas.tsx`：挂载 `GameView`、订阅 store、把热区元素注册进去
- ⬜ 改写 `FarmScreen` / `RanchScreen`：网格按钮变为浮在 3D 上的锚点热区，**保留原有 aria-label**
- ⬜ 无 WebGL 时回退到原 2D 网格（`detectWebGL()` 已提供判定）
- ⬜ `src/styles/globals.css`：HUD 改为暗色玻璃拟态

`GameView` 已经把"每帧直接改 `element.style`、绝不 setState"这条实现掉了，
接入时只要把按钮的 ref 通过 `registerHotspot(id, el)` 交给它即可。
热区 id 约定：地块为 `plot-{index}`，装饰位为 `decor-{index}`。

### #8 特效与设置（未开始）
- `src/three/effects.ts`：收获爆裂、浇水水花、金币飘字、成就解锁光效
- 设置面板新增画质档位选择

### #9 验证与推送（未开始）
- `npm run build` / `lint` / `test` / `e2e` 全绿
- 更新 `README.md`、`PROJECT_SPEC.md` 相关章节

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
npm install          # three 与 @types/three 已在 package.json
npx tsc --noEmit     # 类型检查
npx eslint src/three # 只 lint 新模块
npm run test         # 单测（jsdom，走 2D 降级路径）
npm run dev          # 本地预览
```

下一步建议从 **#3 地形与环境** 接续：先把 `Engine` 类（`src/three/engine.ts`，尚未创建）搭起来，
它负责组装 renderer / scene / camera / `Atmosphere` / `PostPipeline`，跑通"能看见一片有天有地的
草地"这个最小可视化，再往上叠地块和作物。`atmosphere.ts` 和 `postfx.ts` 的接口已经为此设计好：

```ts
const atmosphere = new Atmosphere(scene, quality)
const post = createPostPipeline(renderer, scene, camera, quality)
// 每帧：
atmosphere.update(dt, new Date())
post.update(dt, atmosphere.currentTime.nightAmount)
post.composer.render()
```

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
