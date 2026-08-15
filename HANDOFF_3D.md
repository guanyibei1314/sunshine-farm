# 3A 化改造交接日志

> 分支：`claude/project-3a-game-style-efla9v`
> 状态：**进行中（引擎层已落地，尚未接入 React）**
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

**质量门**：`npx tsc --noEmit` 与 `npx eslint src/three` 均通过。

### 关键设计决策（后续开发请遵循）

1. **零美术素材**：原项目承诺"美术为 Emoji/CSS/SVG 原创素材"，3D 化后继续保持——所有贴图在运行时由 Canvas/DataTexture 程序化生成，不引入任何图片/模型文件。包体不增大，离线可用。
2. **确定性**：贴图用 mulberry32 PRNG，天气由「日期 + 3 小时段」哈希推出。刷新页面画面不闪变，也不需要新增存档字段。
3. **时间取真实本地时钟**：这是个"离线也在长"的挂机农场，画面跟着现实时间走（早晨开是晨光、夜里开是月色）与玩法的时间感一致。
4. **画质自适应**：`detectTier()` 依据 deviceMemory / hardwareConcurrency / 屏幕像素总量给档位，用户可在设置里覆盖。宁可保守——掉帧比画面朴素更伤体验。
5. **尊重 `settings.reducedMotion`**：为 true 时关闭一切自发运动（作物摇曳、云漂移、粒子）。

---

## 3. 待办（按顺序）

对应任务清单 #1~#9，当前进度 **#1~#2、#6（后处理部分）已完成核心代码**。

### #3 地形与环境（未开始）
- `src/three/geometry/terrain.ts`：地面、远山、树线剪影、池塘、小路
- 目的是给画面**层次与纵深**：近景地块 / 中景建筑 / 远景山树 / 天空

### #4 农场场景（未开始）
- `src/three/geometry/crops.ts`：6 种作物（白萝卜/玉米/番茄/草莓/南瓜/玫瑰）× 4 阶段（发芽/幼苗/成长/成熟）+ 枯萎态的程序化模型
- `src/three/geometry/plot.ts`：耕地苗床（垄沟、木边框）
- `src/three/farmScene.ts`：`build()` + `sync(state, now)`，把 `PlotState[]` 映射为场景对象
- 视觉状态映射：`wateredAt` → 湿土材质；`weed` → 地块杂草簇；`pest` → 虫害飞虫粒子；`mature` → 地块上方光柱/星光；`wilted` → 枯萎褐色模型

### #5 牧场场景（未开始）
- `src/three/geometry/animals.ts`：6 种动物（鸡/鸭/兔/牛/羊/鹅）低模，幼崽按比例缩小
- `src/three/geometry/structures.ts`：谷仓、围栏、食槽、水井、稻草人、灯笼（夜间自发光）
- `src/three/ranchScene.ts`：`build()` + `sync(state, now)`
- 待机动画：呼吸起伏 + 随机小幅走动 + 偶尔低头；饥饿/脏污/可收取用图标锚点表现

### #6 相机（后处理已完成，相机未开始）
- `src/three/controls.ts`：触控轨道相机——单指拖拽旋转、双指缩放、惯性衰减、俯仰角与距离钳制；闲置数秒后缓慢镜头漂移（电影感的关键）

### #7 锚点热区接入 React + HUD 重构（未开始，**风险最高，先读约束**）
- `src/three/anchors.ts`：世界坐标 → 屏幕坐标投影，输出 `{id, x, y, visible, scale}`
- `src/components/GameCanvas.tsx`：挂载引擎、订阅 store、每帧用 ref 直接改 DOM style（**不要每帧 setState**，会炸性能）
- 改写 `FarmScreen` / `RanchScreen`：网格按钮变为浮在 3D 上的锚点热区
- `src/styles/globals.css`：HUD 改为暗色玻璃拟态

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

## 6. ⚠️ package-lock.json 未同步

本次提交在 `package.json` 中新增了 `three` 与 `@types/three`，但**远端分支上的
`package-lock.json` 仍是旧的**（推送通道不便携带 138 KB 的锁文件全文）。

拉取本分支后请先执行一次：

```bash
npm install     # 重新生成 package-lock.json
```

仓库当前没有 CI workflow，因此不存在 `npm ci` 失败的问题；但在提交后续改动时，
请把重新生成的 `package-lock.json` 一并提交，让锁文件回到同步状态。

已验证的版本：`three@0.185.1`、`@types/three@0.185.x`。
`three/addons/*` 的类型由 `@types/three` 通过 exports 映射提供，`moduleResolution: bundler`
下可直接 `import { Sky } from 'three/addons/objects/Sky.js'`。
