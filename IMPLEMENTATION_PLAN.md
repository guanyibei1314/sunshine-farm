# 实施计划（IMPLEMENTATION_PLAN）

> 依据 PROJECT_SPEC.md 实施，本文件记录实际采用的架构、阶段与关键取舍。

## 1. 仓库情况

- 实施前目录为空项目，按文档默认技术栈从零创建。
- 项目根：`pocket-farm/`，移动端优先的纯前端单页游戏。

## 2. 技术栈

| 项 | 选择 | 理由 |
| --- | --- | --- |
| 框架 | React 19 + Vite 8 | 文档固定决策 |
| 语言 | TypeScript 6（strict） | 文档固定决策 |
| 状态 | Zustand 5 单一 store | 文档固定决策 |
| 样式 | 原生 CSS（globals.css） | 文档建议"依赖更少"；零配置 |
| 测试 | Vitest + jsdom + React Testing Library | 文档固定决策 |
| E2E | Playwright（3 个视口项目） | 文档固定决策 |
| PWA | 手写 Service Worker（约 60 行） | 避免 vite-plugin-pwa 依赖；缓存全部同源静态资源，满足"首次加载后可断网打开" |
| 存档 | localStorage + 备份 key + 诊断 key | 文档指定 key 名 |

## 3. 模块边界

- `src/game/`：纯函数规则层。所有函数接收 `now` 参数，不读系统时间、不碰浏览器 API。
- `src/store/`：Zustand store 与动作。动作先 `catchUp()` 再原子更新；交易后立即持久化。
- `src/persistence/`：读写、迁移（按 schemaVersion 顺序）、净化（NaN/负数/未来时间戳）。
- `src/components/`、`src/screens/`：UI 层只读状态与调用动作，不直接计算规则。

## 4. 状态与持久化策略

- 唯一事实源是持久化时间戳（plantedAt/readyAt/witherAt/bornAt/hungryAt 等），阶段全部推导。
- `localStorage` key：`pocket-farm-save` / `pocket-farm-save-backup` / `pocket-farm-save-diagnostic`。
- 保存：交易（购买/收获/出售/偷/抓）后立即写；其余通过 App 层 500ms 节流订阅写；页面隐藏/退出时最终保存。
- 存档含 `now`/`toasts` 等 UI 字段时通过 `toSaveGame()` 剥离后再落盘。

## 5. 离线引擎

- `calculateOfflineChanges(save, from, to, config, seed)` 为纯函数：elapsed = clamp(to-from, 0, 72h)。
- 结算结果一次性消费：store 应用后更新 `lastSeenAt`，同区间无法重放；随机事件消耗 `rngSeed` 并回写。
- 事件门限 `MIN_OFFLINE_SOCIAL_MS = 60s`：在线期间的 30 秒检查点只推进 lastSeenAt，不产生报告和损失事件。
- 时间倒退：elapsed 按 0 处理，store 层 console.warn 记录诊断。

## 6. 测试策略

- 单元测试覆盖农场、牧场、离线、持久化、社交规则（58 个用例）。
- RTL 冒烟测试覆盖外壳、Tab 切换、播种闭环、仓库出售、新手引导。
- Playwright E2E：first-harvest / ranch-loop / offline-resume / 移动端布局，以 `--mode e2e`（VITE_GAME_MODE=fast）启动。

## 7. 规格偏差与理由（附录 B 默认值）

| 项 | 决策 | 理由 |
| --- | --- | --- |
| 枯萎宽限期 | 快速模式下按 timeScale 缩放（与生长时间同比例） | FR-106 明示 |
| 杂草/虫害出现概率 | 40% / 35%，出现时间在生长 35%~80% 随机 | 规格未给概率，取可玩值，集中在 config |
| 杂草/虫害减产 | 仅在事件已出现（now >= scheduledAt）且未处理时生效 | 更符合"事件发生后"语义 |
| 动物喂养间隔 | 3 个生产周期；严重饥饿 = 饿 1 个间隔后 | 规格未给具体数值，集中于 catalog 可调 |
| 动物脏污 | 单次收取 ≥2 周期后变脏 | 可测试、可玩、符合"若干周期后" |
| 饲料成长加速 | 通用 -10% 剩余，偏爱作物 -20%（+10% 额外） | FR-203 "额外 10%" 的落地 |
| 邻居补位 | 被抓动物的栏位由新的随机成年动物补位 | FR-400 要求邻居"稳定状态"，避免几天后无动物可抓 |
| 离线报告门限 | 离线 ≥60 秒才生成报告 | 避免在线短间隔弹出噪音报告 |
| 仓库卖出 | 出售后数量为 0 的条目保留但默认隐藏 | FR-003"可隐藏"以默认隐藏落地 |
| 音效 | 仅保留设置开关，不实现音频 | 非目标（P2） |
| 震动 | 仅 `navigator.vibrate` 可用且设置开启时调用 | FR-501 |

## 8. 已识别风险与处理

- Playwright 浏览器下载依赖网络：若安装失败，E2E 文件保留，VERIFICATION.md 如实记录。
- iOS 安全区：`env(safe-area-inset-*)` 已用于顶栏/底栏/抽屉。
- 100dvh：提供 `min-height: 100vh` 回退。
- 时间倒退：不发放额外收益；诊断记录在 console。
