# 农场与牧场：口袋庄园

移动端优先、纯前端、单机可玩的「农场 + 牧场」网页小游戏（React + Vite + TypeScript + Zustand + three.js）。

农场与牧场为**真 3D 场景**：程序化生成的地块、作物、动物与建筑，方向光实时阴影，
天空与光照跟随你的真实时钟变化（早上开是晨光，夜里开是月色，还会下雨）。

> ⚠️ 非官方项目，与 QQ 农场/QQ 牧场权利方无任何关联；仅复刻"种植、养殖、邻居互动、离线成长"等通用玩法机制，用于学习与原型演示。美术为 Emoji/CSS/SVG 与**运行时程序化生成的 3D 几何体与贴图**，无任何外部图片或模型素材。公开发布或商业用途请自行完成合规审查。

## 玩法

- 🌾 **农场**：播种 → 浇水/施肥/除草/除虫 → 成熟收获 → 出售，攒金币与经验升级，解锁新作物与地块；院子里还能摆放装饰（栅栏/果树/稻草人…）。
- 🐄 **牧场**：3 级解锁（赠鸡幼崽+饲料）→ 购买幼崽 → 喂食/清理 → 收取蛋奶毛 → 出售；动物产出肥料反哺农场；两只成年同种动物可繁殖出幼崽。
- 🏘️ **邻居**：4 个本地 NPC，可偷成熟作物、抓成年动物（每日上限与冷却）。
- 🏆 **成就与每日任务**：10 个里程碑成就自动发奖；每天 3 个随机任务，完成后领取金币。
- 🔔 **音效与 BGM**：Web Audio 合成（零素材），设置里可关闭。
- 🎬 **3D 场景**：拖拽旋转、双指缩放；昼夜与天气随真实时间变化；收获、浇水、施肥都有粒子反馈。画质可在设置里调（自动/流畅/均衡/精细），也可开「减弱动效」。
- 🌙 **离线成长**：关掉页面作物照常成熟、动物照常产出；回来查看离线报告（含被偷/逃走事件）。
- ⚡ **快速模式**：设置或 `VITE_GAME_MODE=fast` 开启 60 倍速，几分钟验证完整循环。

## 运行

```bash
npm install
npm run dev        # 开发服务器
npm run build      # 类型检查 + 生产构建
npm run preview    # 预览构建产物
```

测试与质量：

```bash
npm run lint       # ESLint
npm run test       # Vitest 单元测试 + RTL 组件冒烟
npm run e2e        # Playwright 冒烟（需先 npx playwright install chromium）
```

E2E 默认跑 2D 降级路径（`.env.e2e` 的 `VITE_DISABLE_3D=1`），3D 由
`e2e/scene-3d.spec.ts` 用 `?force3d=1` 单独覆盖。没有品牌通道 Chromium 的环境
（容器 / CI）可以用 `PLAYWRIGHT_CHROMIUM_PATH=/path/to/chromium npm run e2e`。

生产构建（`npm run build` 后 `npm run preview`）会注册 Service Worker：首次成功加载后断网可再次打开。

## 部署

静态站点，构建产物在 `dist/`，可部署到任意静态托管（GitHub Pages / Netlify / Vercel / Nginx 等）。建议开启 HTTPS 以支持 Service Worker。

## 存档与隐私

- 存档仅保存在**当前浏览器的 localStorage**（key：`pocket-farm-save`，含自动备份），清除浏览器数据将丢失进度。
- 本应用**不收集、不上传、不追踪**任何用户数据，不请求任何权限；Service Worker 只缓存本站静态资源。

## 目录结构

```text
src/
├─ app/            # App Shell
├─ components/     # 通用 UI（底部抽屉、确认弹层、Toast、导航、状态栏）
├─ screens/        # 农场 / 牧场 / 商店 / 邻居 / 仓库 / 设置 / 离线报告 / 引导
├─ three/          # 3D 表现层：引擎、天空与昼夜、材质与程序化贴图、农场/牧场场景、
│                  #   相机、后处理、粒子特效、屏幕锚点投影
├─ game/           # 纯函数规则层：类型、配置表、农场/牧场/经济/社交规则、离线引擎、PRNG
├─ store/          # Zustand 单一状态与动作（交易原子更新、即时持久化）
├─ persistence/    # 存档读写、迁移、净化
└─ test/           # Vitest 单元测试与 RTL 冒烟测试
e2e/               # Playwright 移动端冒烟
```

详细规格见 `PROJECT_SPEC.md`，架构取舍见 `IMPLEMENTATION_PLAN.md`，任务状态见 `TASKS.md`，验证结果见 `VERIFICATION.md`。

## 无 WebGL 怎么办

3D 是**渐进增强**：检测不到 WebGL2（老设备、禁用硬件加速、无 GPU 的环境）时不会
加载 three.js，界面自动退回原来的 2D 网格，玩法完全一致。three.js 走动态 import
打成独立 chunk，所以这些设备连下载都省了。
