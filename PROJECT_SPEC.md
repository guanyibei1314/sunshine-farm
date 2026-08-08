# QQ 农场 + 牧场移动端复刻
## Claude Code 开发提示词 × 产品 SPEC × 技术 SPEC 一体化文档（v2.0）

> **文档用途**：将本文件放入项目根目录，命名为 `PROJECT_SPEC.md`，交给 Claude Code 读取并执行。
>
> 本文件同时承担以下职责：
> 1. Claude 的项目级执行指令；
> 2. 产品需求规格（Product SPEC）；
> 3. 游戏规则与数值规格（Gameplay SPEC）；
> 4. 技术架构与数据规格（Technical SPEC）；
> 5. 分阶段实施计划、测试门禁和交付标准。
>
> **唯一事实源**：实现过程中，以本文件中带编号的需求为准。未写明的细节，采用“最简单、可测试、可维护”的方案，不擅自扩大范围。

---

## 0. 最短启动指令

将本文件保存到项目根目录后，向 Claude Code 发送：

```text
请完整读取 PROJECT_SPEC.md，并把它作为本项目唯一需求来源。
先检查当前仓库，再输出简洁的技术方案、目录结构、风险和分阶段任务；随后直接实施，不要停留在方案阶段。
按 PROJECT_SPEC.md 的阶段门禁逐项完成，每阶段都运行测试、lint 和 build；未经实际命令验证，不得声称完成。
除非涉及破坏性操作、真实范围变更或缺少只有我能提供的信息，否则不要暂停等待确认。
```

若是空目录，可直接追加：

```text
当前目录可视为空项目，请采用文档中的默认技术栈创建完整项目。
```

---

# 第一部分：Claude 执行契约

## 1. 角色与总体目标

你是一名资深 TypeScript 游戏前端工程师、移动端交互工程师和测试工程师。你的任务是从零实现一个**移动端优先、纯前端、单机可玩、可离线继续成长**的“农场 + 牧场”网页小游戏。

必须实现：

- 农场与牧场处于同一 SPA、同一存档、同一经济与等级系统中；
- 农场为主玩法，牧场为解锁后的联动玩法；
- 玩家能完成播种、照料、收获、出售、升级、养殖、产出、偷菜、抓动物等闭环；
- 页面关闭后，作物和动物仍按真实时间戳推进；
- 在常见手机竖屏下可稳定操作；
- 项目交付后可直接执行 `npm install`、`npm run dev`、`npm run build`。

## 2. 固定技术决策

除非仓库已存在兼容技术栈，否则使用：

- React + Vite；
- TypeScript，开启严格类型检查；
- Zustand 管理游戏状态；
- Tailwind CSS 或普通 CSS Modules。优先选配置更稳定、依赖更少的方案；
- Vitest 测试纯游戏规则；
- React Testing Library 测试关键组件；
- Playwright 用于移动端关键链路冒烟测试；若执行环境无法安装浏览器，必须保留测试文件并在验证报告中如实说明；
- `localStorage` 保存存档；
- Service Worker/PWA 缓存静态资源，使应用在**首次成功加载后**可断网再次打开。

> 注意：`localStorage` 只能保存游戏数据，不能单独保证页面资源离线加载。真正的断网启动需要静态资源缓存。

## 3. 工作原则

### 3.1 必须执行

1. 先读取现有仓库，不覆盖用户已有有效代码。
2. 先形成短方案，再直接实现，不停留在纯文档阶段。
3. 游戏规则集中在纯函数或 domain 层，禁止散落在 React 组件中。
4. 所有成长、冷却、离线收益以持久化时间戳为事实源；定时器只负责刷新 UI。
5. 存档必须有 `schemaVersion`、默认值合并、迁移与损坏兜底。
6. 每个阶段完成后运行对应测试；最终至少运行：
   - `npm run lint`
   - `npm run test`
   - `npm run build`
7. 只报告实际执行过并能指出结果的工作。
8. 所有 P0/P1 按钮必须有真实功能，不允许用静态占位冒充完成。

### 3.2 禁止事项

- 不接入真实账号、支付、广告、后端或在线好友系统；
- 不复制 QQ 农场、QQ 牧场的原始图片、音乐、商标界面或受版权保护资源；
- 不为了“未来扩展”引入复杂微服务、事件总线、数据库 ORM 等当前不需要的架构；
- 不把 `setInterval` 累加值当作游戏进度；
- 不在每次动画帧中写入 `localStorage`；
- 不静默吞掉损坏存档、时间倒退或迁移失败；
- 不用 `any` 绕过核心数据类型；
- 不在未验证构建成功时宣称项目可运行。

## 4. 交付物

最终仓库至少包含：

```text
README.md                  # 运行、测试、构建、部署、离线说明
PROJECT_SPEC.md            # 本规格文档
IMPLEMENTATION_PLAN.md     # 实际采用的架构、阶段和关键取舍
TASKS.md                   # 可追踪任务，完成项打勾
VERIFICATION.md            # 运行过的命令、结果、已知限制
src/                       # 完整源代码
public/                    # PWA 图标与静态资源
```

---

# 第二部分：产品 SPEC

## 5. 产品定义

| 项目 | 规格 |
| --- | --- |
| 暂定名称 | 农场与牧场：口袋庄园 |
| 产品形态 | 移动端 H5 单页游戏 |
| 核心场景 | 碎片时间打开、照料、收获、出售、升级 |
| 平台 | iOS Safari、Android Chrome；桌面浏览器兼容 |
| 屏幕方向 | 以手机竖屏为主 |
| 数据 | 纯本地单机存档 |
| 联机 | 本期不做；邻居均为本地 NPC |
| 美术 | 原创轻卡通风；Emoji、CSS、内联 SVG 或自行生成的简单矢量素材 |
| 首次上手目标 | 3 分钟内完成第一次播种和收获 |

## 6. 产品目标

### 6.1 P0 目标

- 完成农场种植闭环；
- 完成牧场养殖闭环；
- 建立共享金币、经验、等级、仓库和道具体系；
- 支持真实时间推进与离线结算；
- 支持移动端安全区、触控和底部操作抽屉；
- 可构建为静态站点，并在首次加载后断网运行。

### 6.2 P1 目标

- NPC 邻居、偷菜、抓动物；
- 离线被偷与被抓事件；
- 新手引导、操作飘字、轻震动、成熟提醒；
- 开发加速模式，便于几分钟内测试完整流程。

### 6.3 非目标

本期不实现：

- 真实好友、排行榜、聊天、WebSocket；
- 云存档、登录注册、多设备同步；
- 充值、广告、抽卡；
- 复杂任务、成就、装饰摆放、动物繁殖；
- 精确复刻任何商业产品的原始 UI 或资产。

## 7. 核心用户循环

```text
领取初始资源
  → 购买种子
  → 播种并照料
  → 收获作物
  → 在仓库出售或留作饲料
  → 获得金币和经验
  → 升级、解锁新地块和牧场
  → 购买幼崽、喂养、清理
  → 收取蛋/奶/毛和肥料
  → 出售产物或用肥料提升农场收益
  → 访问 NPC 邻居偷菜/抓动物
  → 再投入生产
```

## 8. 用户故事

| ID | 用户故事 | 优先级 |
| --- | --- | --- |
| US-001 | 作为新玩家，我能快速完成第一次播种并看到成熟倒计时 | P0 |
| US-002 | 作为玩家，我关闭页面后再次进入，作物仍按真实时间成长 | P0 |
| US-003 | 作为玩家，我能照料作物并获得更高产量或更快成熟 | P0 |
| US-004 | 作为玩家，我能收获、入库、出售并获得金币和经验 | P0 |
| US-005 | 作为玩家，我升级后能解锁新作物、新地块和牧场 | P0 |
| US-006 | 作为玩家，我能购买幼崽、喂养、清理并收取动物产物 | P0 |
| US-007 | 作为玩家，我能用农场作物喂动物，并用动物肥料反哺农场 | P0 |
| US-008 | 作为玩家，我能访问 NPC 邻居并偷取少量成熟作物 | P1 |
| US-009 | 作为玩家，我有空栏时能从 NPC 邻居抓一只可抓动物 | P1 |
| US-010 | 作为玩家，我能看到离线期间的生产、被偷和被抓摘要 | P1 |
| US-011 | 作为开发者，我能切换快速时间配置验证完整游戏循环 | P1 |

---

# 第三部分：功能需求 SPEC

## 9. 全局导航与页面

### FR-001 底部导航

底部固定四个 Tab：

1. 农场；
2. 牧场；
3. 商店；
4. 邻居。

要求：

- 切换页面不重置游戏状态；
- 当前 Tab 有明确选中态；
- 底部加入 `safe-area-inset-bottom`；
- Tab 点击区域不小于 `44 × 44px`；
- 不依赖 hover。

### FR-002 顶部状态栏

显示：

- 玩家等级；
- 当前经验/升级所需经验；
- 金币；
- 肥料数量；
- 仓库入口；
- 设置入口。

### FR-003 仓库

仓库存放：

- 收获作物；
- 动物产物；
- 种子；
- 饲料；
- 肥料；
- 农药或清理类道具。

支持：

- 按类别查看；
- 单个出售；
- 批量出售；
- 显示保留作物可用于喂养的提示；
- 数量为 0 的条目可隐藏。

## 10. 农场系统

### FR-100 地块

- 初始地块：`3 × 4 = 12` 块；
- 初始解锁：6 块，其余显示解锁等级或金币条件；
- 地块只能容纳一个作物实例；
- 地块状态包括：锁定、空地、生长、成熟、枯萎；
- 点击地块打开底部操作抽屉。

### FR-101 播种

前置条件：

- 地块已解锁且为空；
- 玩家拥有对应种子；
- 作物等级已解锁。

成功后：

- 种子数量减 1；
- 创建作物实例；
- 写入 `plantedAt`、`readyAt`、`witherAt`；
- 生成本轮杂草/虫害计划；
- 保存存档；
- 显示反馈并轻震动。

### FR-102 作物阶段

阶段不单独持久化，必须由时间戳推导：

| 阶段 | 时间比例 |
| --- | ---: |
| 发芽 | `[0%, 20%)` |
| 幼苗 | `[20%, 50%)` |
| 成长 | `[50%, 100%)` |
| 成熟 | `>= 100%` 且未到 `witherAt` |
| 枯萎 | `now >= witherAt` |

公式：

```text
progress = clamp((now - plantedAt) / (readyAt - plantedAt), 0, 1)
```

### FR-103 浇水

- 每轮作物最多有效浇水一次；
- 浇水将当前剩余生长时间缩短 10%；
- 修改 `readyAt` 与 `witherAt`，不修改 `plantedAt`；
- 重复浇水只提示“本轮已浇水”，不重复获益；
- 浇水给予少量经验。

### FR-104 施肥

- 每轮作物最多施肥一次；
- 消耗 1 肥料；
- 最终基础产量增加 25%，向下取整后至少增加 1；
- 无肥料时跳转或提示前往商店/牧场获取；
- 施肥给予少量经验。

### FR-105 杂草与虫害

- 每轮种植最多出现 1 次杂草和 1 次虫害；
- 事件是否出现及出现时间在播种时通过持久化随机种子确定，确保离线与重载后结果一致；
- 杂草未处理：最终产量 `-15%`；
- 虫害未处理：最终产量 `-15%`；
- 两者同时存在时累计，但最终产量至少为 1；
- 除草免费；
- 除虫消耗 1 农药；若无农药可在商店购买；
- 处理后立即移除负面状态并保存。

### FR-106 成熟与枯萎

- 成熟后显示明显呼吸动画和收获标识；
- 枯萎宽限期：`max(作物生长时间 × 50%, 15 分钟)`；
- 枯萎后不能收获，只能铲除；
- 铲除需要二次确认；
- 开发加速模式下，宽限期按同一时间倍率缩放。

### FR-107 收获

前置条件：作物成熟且未枯萎。

结算顺序：

1. 读取作物基础产量；
2. 应用施肥增益；
3. 应用未处理杂草/虫害减益；
4. 应用被偷后的剩余数量；
5. 最终数量至少为 1；
6. 加入仓库；
7. 增加经验；
8. 清空地块；
9. 触发升级检查；
10. 保存并显示飘字。

### FR-108 铲除

- 空地不显示铲除；
- 生长中作物铲除必须二次确认；
- 枯萎作物可确认后清除；
- 铲除不返还种子和金币。

## 11. 牧场系统

### FR-200 解锁

- 玩家达到 3 级后解锁牧场；
- 未解锁时显示明确条件和玩法预告；
- 解锁时赠送 1 只鸡幼崽和少量饲料；
- 初始 6 个栏位，先解锁 2 个。

### FR-201 购买与入栏

前置条件：

- 有空闲且已解锁栏位；
- 动物等级已解锁；
- 金币足够。

成功后：

- 扣除金币；
- 创建动物实例；
- 写入成长、饥饿、产出和脏污相关时间戳；
- 保存并给予反馈。

### FR-202 动物阶段

动物阶段由时间戳推导：

| 阶段 | 条件 |
| --- | --- |
| 幼崽 | 成长进度 `< 50%` |
| 成长 | 成长进度 `50%–<100%` |
| 成年 | 成长进度 `>=100%` |
| 饥饿 | `now >= hungryAt` |
| 严重饥饿 | `now >= escapeRiskAt` |
| 逃走 | 离线或刷新结算时通过确定性规则触发 |

饥饿是叠加状态，不替代年龄阶段。

### FR-203 喂食

支持两类饲料：

- 通用饲料：消耗 1 份；
- 指定农场作物：消耗 1 个，可获得额外 10% 成长加速。

效果：

- 重置 `hungryAt` 与 `escapeRiskAt`；
- 幼崽/成长阶段缩短当前剩余成长时间；
- 成年动物恢复正常产出；
- 已经饱食时不允许浪费饲料。

### FR-204 清理

- 动物每完成若干产出周期后可能变脏；
- 脏污状态下产量减少 25%；
- 清理免费，但有短交互冷却，防止连点；
- 清理后保存并给予经验。

### FR-205 产出

- 只有成年、未逃走的动物能累计产出；
- 严重饥饿期间暂停累计；
- 普通饥饿期间产出速度降低 50%；
- 每个动物最多累积 3 个完整生产周期，避免无限离线膨胀；
- 点击收取时统一结算所有已完成周期；
- 产物加入仓库；
- 每完成 2 个产出周期，额外获得 1 肥料；
- 收取后更新 `lastCollectedAt` 和肥料进度。

### FR-206 逃走

- 动物进入严重饥饿后才有逃走风险；
- 每个动物每次离线结算最多判定一次；
- 使用持久化随机种子生成结果；
- 单次离线最多逃走 1 只，避免过度惩罚；
- 逃走后栏位清空，离线摘要明确说明；
- P0 可将逃走概率设为较低值，默认 15%。

### FR-207 移除动物

- 玩家主动移除动物必须二次确认；
- 移除不返还幼崽成本；
- 有未领取产物时必须额外提示。

## 12. 商店与经济

### FR-300 商店分类

商店分为：

- 种子；
- 道具；
- 幼崽；
- 饲料。

每个商品显示：

- 名称、图标、价格；
- 解锁等级；
- 当前持有数量；
- 简短效果；
- 购买按钮。

### FR-301 购买

- 金币不足时禁用购买并显示缺口；
- 未解锁商品显示等级要求；
- 支持单买与长按/步进数量购买；
- 扣款和入库必须在同一个原子状态更新中完成；
- 购买后立即持久化。

### FR-302 出售

- 作物和动物产物可出售；
- 种子、工具和活体动物不可直接从仓库出售；
- 支持出售 1 个和全部出售；
- 出售前显示预计获得金币；
- 批量出售必须二次确认。

### FR-303 等级与经验

默认升级经验：

```text
requiredExp(level) = 80 + (level - 1) × 60
```

要求：

- 一次结算可能连续升多级；
- 升级后解锁内容立即生效；
- 升级奖励可包含金币、地块或栏位；
- 升级弹层不能阻塞存档；
- 等级上限暂定 20。

## 13. 邻居与 NPC 社交

### FR-400 NPC 邻居

- 首次创建存档时生成 4 个邻居；
- 邻居有固定 ID、名称、头像、等级、农场和牧场；
- 邻居状态同样由时间戳和随机种子推进；
- 不需要模拟完整 AI，只需生成可访问、可结算的稳定状态。

### FR-401 偷菜

前置条件：

- 目标作物成熟且未枯萎；
- 该作物仍有可偷数量；
- 玩家未达到每日上限；
- 偷菜冷却已结束。

默认规则：

- 每次偷取目标剩余产量的 10%–20%，至少 1，最多 3；
- 单块作物最多被偷 30%；
- 玩家每日最多偷 8 次；
- 全局偷菜冷却 5 分钟；
- 偷到的作物直接进入玩家仓库；
- 邻居作物实例必须记录已被偷数量，防止重载重复偷取。

### FR-402 抓动物

前置条件：

- 玩家有已解锁空栏；
- 目标为成年且可抓动物；
- 每日上限和冷却允许；
- 目标邻居仍保留最低保护数量。

默认规则：

- 每次成功抓 1 只；
- 玩家每日最多抓 2 次；
- 全局冷却 30 分钟；
- 同一邻居每天最多被抓 1 只；
- 新抓动物以成年、半饱食、无待收产物状态进入玩家栏位；
- 抓动物属于本地 NPC 玩法，不涉及真实玩家权益。

### FR-403 离线被偷与被抓

离线结算期间：

- 只对成熟作物判定被偷；
- 单次离线最多影响 2 块地；
- 单块最多损失 20%，且至少保留 1；
- 单次离线最多被抓 1 只成年动物；
- 新购买或最近 30 分钟内喂养的动物受保护；
- 所有结果汇总为离线报告；
- 事件必须一次性消费，刷新页面不能重复结算。

## 14. 新手引导与反馈

### FR-500 新手引导

首次进入只做 3 步：

1. 点击空地；
2. 领取或选择白萝卜种子；
3. 完成播种。

要求：

- 可跳过；
- 完成或跳过后不重复强制出现；
- 引导不能遮挡底部安全区；
- 引导状态写入存档。

### FR-501 即时反馈

- 收获、出售、升级、获得肥料时显示飘字或轻量 Toast；
- 成熟作物和可收动物显示角标；
- 支持 `navigator.vibrate` 时使用 10–20ms 轻震；
- 用户关闭震动后不得调用；
- 所有动画尊重 `prefers-reduced-motion`。

---

# 第四部分：游戏数值 SPEC

## 15. 初始资源

```ts
const INITIAL_STATE = {
  gold: 300,
  exp: 0,
  level: 1,
  unlockedPlots: 6,
  unlockedPens: 0,
  seeds: { radish: 6 },
  items: { fertilizer: 1, pesticide: 2, feed: 4 },
};
```

## 16. 作物默认表

> 数值用于形成可玩的 MVP，可集中在配置文件中调整，禁止散落在组件里。

| ID | 名称 | 图标 | 解锁等级 | 种子价 | 单位售价 | 基础产量 | 生长时间 | 收获经验 |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| radish | 白萝卜 | 🥕 | 1 | 10 | 4 | 4 | 5 分钟 | 8 |
| corn | 玉米 | 🌽 | 2 | 20 | 7 | 5 | 10 分钟 | 12 |
| tomato | 番茄 | 🍅 | 3 | 40 | 12 | 5 | 20 分钟 | 18 |
| strawberry | 草莓 | 🍓 | 5 | 75 | 20 | 5 | 35 分钟 | 26 |
| pumpkin | 南瓜 | 🎃 | 7 | 120 | 34 | 5 | 60 分钟 | 40 |
| rose | 玫瑰 | 🌹 | 10 | 200 | 60 | 4 | 90 分钟 | 60 |

## 17. 动物默认表

| ID | 名称 | 图标 | 解锁等级 | 幼崽价 | 产物 | 单位售价 | 单次产量 | 成长时间 | 生产周期 | 收取经验 |
| --- | --- | --- | ---: | ---: | --- | ---: | ---: | ---: | ---: | ---: |
| chicken | 鸡 | 🐔 | 3 | 120 | 鸡蛋🥚 | 6 | 2 | 20 分钟 | 10 分钟 | 10 |
| duck | 鸭 | 🦆 | 4 | 220 | 鸭蛋🥚 | 11 | 2 | 40 分钟 | 15 分钟 | 14 |
| rabbit | 兔 | 🐇 | 6 | 320 | 兔毛🧶 | 28 | 1 | 60 分钟 | 20 分钟 | 18 |
| cow | 牛 | 🐄 | 8 | 700 | 牛奶🥛 | 35 | 2 | 120 分钟 | 30 分钟 | 28 |
| sheep | 羊 | 🐑 | 10 | 900 | 羊毛🧶 | 45 | 2 | 180 分钟 | 45 分钟 | 36 |
| goose | 鹅 | 🪿 | 12 | 1400 | 鹅蛋🥚 | 80 | 2 | 240 分钟 | 60 分钟 | 50 |

## 18. 道具默认表

| ID | 名称 | 价格 | 效果 |
| --- | --- | ---: | --- |
| fertilizer | 肥料 | 25 | 单轮作物产量 +25% |
| pesticide | 农药 | 12 | 清除 1 次虫害 |
| feed | 通用饲料 | 8 | 喂养 1 次 |

## 19. 时间配置

必须提供统一配置：

```ts
interface GameRuntimeConfig {
  mode: 'normal' | 'fast';
  timeScale: number;
  maxOfflineMs: number;
  uiTickMs: number;
}
```

默认：

```ts
const NORMAL_CONFIG = {
  mode: 'normal',
  timeScale: 1,
  maxOfflineMs: 72 * 60 * 60 * 1000,
  uiTickMs: 1000,
};

const FAST_CONFIG = {
  mode: 'fast',
  timeScale: 60,
  maxOfflineMs: 72 * 60 * 60 * 1000,
  uiTickMs: 250,
};
```

实现要求：

- 业务配置中的“游戏时长”统一通过工具函数转换为真实毫秒；
- 快速模式仅用于开发/演示，不改变经济数值；
- 页面 UI 必须明确显示当前处于快速模式；
- 生产构建默认使用正常模式；
- 可通过环境变量开启快速模式，例如 `VITE_GAME_MODE=fast`。

---

# 第五部分：技术 SPEC

## 20. 推荐目录

保持简单，不做过度分层：

```text
src/
├─ app/
│  ├─ App.tsx
│  ├─ routes.ts
│  └─ providers.tsx
├─ components/
│  ├─ BottomNav.tsx
│  ├─ TopStatusBar.tsx
│  ├─ BottomSheet.tsx
│  ├─ ConfirmSheet.tsx
│  ├─ Toast.tsx
│  └─ ProgressBar.tsx
├─ screens/
│  ├─ FarmScreen.tsx
│  ├─ RanchScreen.tsx
│  ├─ ShopScreen.tsx
│  └─ NeighborsScreen.tsx
├─ game/
│  ├─ types.ts
│  ├─ config.ts
│  ├─ catalogs.ts
│  ├─ initialState.ts
│  ├─ farmRules.ts
│  ├─ ranchRules.ts
│  ├─ economyRules.ts
│  ├─ socialRules.ts
│  ├─ progressionRules.ts
│  ├─ offlineEngine.ts
│  ├─ random.ts
│  └─ selectors.ts
├─ store/
│  ├─ gameStore.ts
│  └─ actions.ts
├─ persistence/
│  ├─ storage.ts
│  ├─ migrations.ts
│  └─ validation.ts
├─ styles/
│  └─ globals.css
├─ test/
│  ├─ farmRules.test.ts
│  ├─ ranchRules.test.ts
│  ├─ offlineEngine.test.ts
│  ├─ persistence.test.ts
│  └─ app.smoke.test.tsx
├─ main.tsx
└─ vite-env.d.ts

e2e/
├─ first-harvest.spec.ts
├─ ranch-loop.spec.ts
└─ offline-resume.spec.ts
```

## 21. 架构边界

### 21.1 UI 层

职责：

- 渲染状态；
- 收集用户意图；
- 调用 store action；
- 展示反馈。

不得：

- 直接计算产量、成长、等级或离线收益；
- 直接操作 `localStorage`；
- 在组件内复制配置表。

### 21.2 规则层

所有核心规则写成纯函数，例如：

```ts
getCropStage(crop, now, config)
getCropHarvestResult(crop, template, now)
waterCrop(crop, now)
feedAnimal(animal, feedType, now)
getCollectableProducts(animal, template, now)
calculateOfflineChanges(state, from, to)
applyExperience(state, amount)
```

纯函数要求：

- 相同输入得到相同输出；
- 不读取系统时间，`now` 必须作为参数传入；
- 不直接读写浏览器 API；
- 能用 Vitest 独立测试。

### 21.3 Store 层

- Store 是 UI 唯一状态入口；
- Action 内调用规则层完成原子更新；
- 状态更新后统一触发节流持久化；
- 关键操作可立即持久化；
- 禁止多个组件分别维护同一份业务状态。

### 21.4 持久化层

- 存档 key：`pocket-farm-save`；
- 备份 key：`pocket-farm-save-backup`；
- 保存前写临时值或保留上一版本备份；
- 读取失败时：
  1. 尝试主存档；
  2. 尝试备份；
  3. 保存损坏原文到诊断 key；
  4. 回退到新存档；
  5. 向玩家显示非阻塞提示。

## 22. 数据模型

### 22.1 基础类型

```ts
type UnixMs = number;
type EntityId = string;
type ItemId = string;

type GameMode = 'normal' | 'fast';
```

### 22.2 模板数据

```ts
interface CropTemplate {
  id: EntityId;
  name: string;
  emoji: string;
  seedCost: number;
  sellPrice: number;
  baseYield: number;
  growDurationMs: number;
  harvestExp: number;
  unlockLevel: number;
}

interface AnimalTemplate {
  id: EntityId;
  name: string;
  emoji: string;
  babyCost: number;
  productItemId: ItemId;
  productName: string;
  productEmoji: string;
  productSellPrice: number;
  yieldPerCycle: number;
  growDurationMs: number;
  produceDurationMs: number;
  feedIntervalMs: number;
  collectExp: number;
  unlockLevel: number;
  preferredCropIds: EntityId[];
}
```

### 22.3 农场实例

```ts
interface CropInstance {
  instanceId: EntityId;
  cropId: EntityId;
  plantedAt: UnixMs;
  readyAt: UnixMs;
  witherAt: UnixMs;
  wateredAt: UnixMs | null;
  fertilizedAt: UnixMs | null;
  weedScheduledAt: UnixMs | null;
  weedClearedAt: UnixMs | null;
  pestScheduledAt: UnixMs | null;
  pestClearedAt: UnixMs | null;
  stolenAmount: number;
  rngSeed: number;
}

interface PlotState {
  id: EntityId;
  index: number;
  unlocked: boolean;
  crop: CropInstance | null;
}

interface FarmState {
  plots: PlotState[];
}
```

### 22.4 牧场实例

```ts
interface AnimalInstance {
  instanceId: EntityId;
  animalId: EntityId;
  bornAt: UnixMs;
  adultAt: UnixMs;
  lastFedAt: UnixMs;
  hungryAt: UnixMs;
  escapeRiskAt: UnixMs;
  lastCollectedAt: UnixMs;
  dirtyAt: UnixMs | null;
  cleanedAt: UnixMs | null;
  manureProgress: number;
  rngSeed: number;
}

interface PenState {
  id: EntityId;
  index: number;
  unlocked: boolean;
  animal: AnimalInstance | null;
}

interface RanchState {
  unlocked: boolean;
  pens: PenState[];
}
```

### 22.5 玩家、经济与社交

```ts
interface PlayerProfile {
  name: string;
  level: number;
  exp: number;
  gold: number;
}

interface InventoryState {
  items: Record<ItemId, number>;
}

interface DailyCounters {
  dateKey: string; // 本地日期 YYYY-MM-DD
  steals: number;
  catches: number;
  caughtFromNeighborIds: EntityId[];
}

interface CooldownState {
  stealReadyAt: UnixMs;
  catchReadyAt: UnixMs;
}

interface NeighborState {
  id: EntityId;
  name: string;
  avatar: string;
  level: number;
  farm: FarmState;
  ranch: RanchState;
  rngSeed: number;
}

interface SocialState {
  neighbors: NeighborState[];
  daily: DailyCounters;
  cooldowns: CooldownState;
}
```

### 22.6 完整存档

```ts
interface SaveGame {
  schemaVersion: number;
  createdAt: UnixMs;
  updatedAt: UnixMs;
  lastSeenAt: UnixMs;
  rngSeed: number;
  runtimeMode: GameMode;
  player: PlayerProfile;
  inventory: InventoryState;
  farm: FarmState;
  ranch: RanchState;
  social: SocialState;
  tutorial: {
    completed: boolean;
    skipped: boolean;
    step: number;
  };
  settings: {
    vibration: boolean;
    sound: boolean;
    reducedMotion: boolean;
  };
  stats: {
    cropsHarvested: number;
    productsCollected: number;
    goldEarned: number;
    stealsSucceeded: number;
    catchesSucceeded: number;
  };
  pendingOfflineReport: OfflineReport | null;
}
```

## 23. 存档版本与迁移

- 初始 `schemaVersion = 1`；
- 每次结构变更必须新增迁移函数；
- 迁移函数按版本顺序执行；
- 读取后使用运行时校验或明确的类型守卫；
- 对缺失字段合并默认值；
- 对非法负数、`NaN`、未来异常时间戳做归一化；
- 不允许因新增字段让旧存档直接崩溃。

建议接口：

```ts
function loadSave(raw: string | null): LoadSaveResult;
function migrateSave(input: unknown): SaveGame;
function sanitizeSave(input: SaveGame, now: number): SaveGame;
function persistSave(save: SaveGame): void;
```

## 24. 时间与离线引擎

### 24.1 事实源

- `Date.now()` 仅在边界层读取；
- 规则函数接收 `now`；
- 页面显示定时刷新不改变状态；
- 用户操作、页面恢复、定时检查点和退出前触发结算。

### 24.2 页面生命周期

在以下时机执行 `catchUp(now)`：

- 启动完成；
- `visibilitychange` 从 hidden 变 visible；
- `focus`；
- 用户执行依赖最新状态的操作前；
- 低频自动检查点，例如每 30 秒。

### 24.3 离线时间

```text
rawElapsed = now - lastSeenAt
elapsed = clamp(rawElapsed, 0, maxOfflineMs)
```

规则：

- 默认最多结算 72 小时；
- 若系统时间倒退，离线时长按 0 处理并记录诊断；
- 若系统时间大幅前跳，按 72 小时封顶；
- 结算结果必须是幂等的：同一时间区间不能重复发放收益或重复触发损失。

### 24.4 离线报告

```ts
interface OfflineReport {
  from: UnixMs;
  to: UnixMs;
  maturedCropCount: number;
  collectableProductCount: number;
  animalsBecameHungry: number;
  animalsEscaped: Array<{ animalName: string; penIndex: number }>;
  stolenCrops: Array<{ cropName: string; amount: number }>;
  caughtAnimals: Array<{ animalName: string }>;
  notes: string[];
}
```

要求：

- 报告只展示一次；
- 用户关闭后将 `pendingOfflineReport` 置空并保存；
- 只报告变化，不把尚未收取的产物直接自动加入仓库。

## 25. 随机性

为保证刷新和离线结果稳定，使用可持久化的轻量伪随机数生成器：

```ts
interface RandomResult<T> {
  value: T;
  nextSeed: number;
}
```

适用场景：

- 杂草/虫害是否出现；
- NPC 可偷数量；
- 动物是否逃走；
- 离线被偷/被抓；
- 邻居初始化。

禁止在结算逻辑中直接使用无法复现的 `Math.random()`。

## 26. 每日重置

- 使用用户本地时区日期键 `YYYY-MM-DD`；
- 每次执行社交操作前检查日期键；
- 日期变化时重置偷菜/抓动物计数；
- 不使用“距上次操作 24 小时”代替自然日；
- 系统时间倒退时不重复重置奖励。

---

# 第六部分：移动端 UI/UX SPEC

## 27. 视口与安全区

`index.html` 必须包含：

```html
<meta
  name="viewport"
  content="width=device-width, initial-scale=1, viewport-fit=cover"
/>
```

布局必须使用：

```css
padding-top: env(safe-area-inset-top);
padding-bottom: env(safe-area-inset-bottom);
```

## 28. 页面结构

```text
App Shell
├─ 顶部状态栏（固定或粘性）
├─ 主内容滚动区
│  ├─ 农场网格
│  ├─ 牧场栏位
│  ├─ 商店列表
│  └─ 邻居列表/详情
├─ 全局 Toast/飘字层
├─ 底部操作抽屉
└─ 底部 Tab 导航
```

要求：

- 主内容区不被顶部栏和底部栏遮挡；
- 抽屉最高不超过视口 85%；
- 抽屉内容过长时内部滚动；
- 弹层打开时锁定背景滚动；
- 支持点击遮罩与下滑关闭，但危险确认流程不能误触关闭。

## 29. 尺寸与触控

- 点击目标不小于 `44 × 44px`；
- 主要按钮高度建议 48–52px；
- 地块间距不小于 6px；
- 使用 Pointer Events 或 React 合成事件，不需要单独绑定过时的 touch 事件；
- 不依赖双击；
- 长按购买必须同时提供可见的 `+/-` 方案，保证可发现性；
- 危险操作使用确认抽屉，不使用浏览器原生 `confirm()`。

## 30. 响应式

目标宽度：

- 320px：最低可用；
- 375–430px：主要优化区间；
- 768px 以上：内容居中，最大宽度建议 560px；
- 桌面端不把农场无限拉宽。

建议：

```css
.app-shell {
  width: min(100%, 560px);
  margin-inline: auto;
  min-height: 100dvh;
}
```

## 31. 视觉规范

- 主色：草地绿；
- 辅色：天空蓝、暖黄、木色；
- 土地与栅栏需要有明显层次；
- 作物阶段可使用 Emoji 变化、缩放和色调变化；
- 成熟状态使用轻微呼吸动画；
- 饥饿、脏污、虫害、杂草使用角标，不仅依赖颜色；
- 文本对比度满足基本可读性；
- 不使用未经授权的原作截图或素材。

## 32. 无障碍

- 所有图标按钮有 `aria-label`；
- 状态变化使用适度的 `aria-live`；
- 键盘可切换 Tab、打开地块和执行主要操作；
- 焦点进入抽屉后限制在抽屉内，关闭后返回触发元素；
- 尊重系统减少动态效果设置；
- 不能只靠颜色区分成熟、锁定和异常状态。

---

# 第七部分：SPEC 驱动实施方案

## 33. 规格工件

Claude Code 在实现中维护以下工件：

### `IMPLEMENTATION_PLAN.md`

应包含：

- 当前仓库情况；
- 最终技术栈；
- 模块边界；
- 状态和持久化策略；
- 离线引擎方案；
- 测试策略；
- 已识别风险与处理方式。

### `TASKS.md`

任务按阶段和需求 ID 组织，例如：

```md
- [ ] P1-01 [FR-001][FR-002] 实现 App Shell、顶部状态栏和底部导航
- [ ] P1-02 [FR-100] 初始化 12 块地与解锁状态
- [ ] P1-03 [FR-101][FR-102] 实现播种和阶段推导
```

### `VERIFICATION.md`

必须记录：

- 执行日期；
- 命令；
- 退出码或关键输出；
- 通过/失败；
- 未执行项及原因；
- 已知限制。

## 34. 需求追踪规则

- 每个 P0/P1 任务至少关联一个 `FR-*` 或 `NFR-*` ID；
- 测试名称尽可能包含需求 ID；
- 未实现需求不能在 `TASKS.md` 中打勾；
- 规格发生实质变化时，在 `IMPLEMENTATION_PLAN.md` 增加“规格偏差与理由”；
- 不得在代码中悄悄改变关键规则而不更新文档。

## 35. 实施阶段

### 阶段 0：仓库审查与脚手架

目标：项目可启动、可检查、可测试。

任务：

- 检查已有文件；
- 确定包管理器；
- 建立 Vite + React + TypeScript；
- 建立 lint、test、build 脚本；
- 建立 PWA 静态缓存；
- 创建实施文档和基础目录。

门禁：

- 开发服务器可启动；
- 示例测试通过；
- build 通过。

### 阶段 1：状态、存档与农场 MVP

目标：完成第一次播种到收获出售。

任务：

- 数据模型、配置表、初始状态；
- 存档加载、迁移、备份和恢复；
- App Shell、农场网格、操作抽屉；
- 商店购买种子；
- 播种、阶段、倒计时、浇水、施肥、收获、出售；
- 等级与解锁；
- 规则单元测试。

门禁：

- 新存档可完成第一次播种、成熟、收获、出售；
- 刷新后状态不丢；
- 更改 `now` 的单元测试可验证成长；
- lint、test、build 通过。

### 阶段 2：异常事件与离线引擎

目标：页面关闭后仍能正确推进，且结算不重复。

任务：

- 杂草、虫害、枯萎；
- `catchUp` 和最大离线时长；
- 页面可见性恢复；
- 离线报告；
- 时间倒退处理；
- 幂等测试。

门禁：

- 相同离线区间重复结算不会重复改变状态；
- 72 小时封顶生效；
- 刷新不会重复弹相同离线报告；
- lint、test、build 通过。

### 阶段 3：牧场与农牧联动

目标：完成买崽到产出、出售和肥料回流。

任务：

- 牧场解锁；
- 栏位、购买幼崽、成长；
- 喂食、饥饿、清理、产出、收取；
- 作物喂养与肥料产出；
- 逃走规则；
- 牧场规则和离线测试。

门禁：

- 可完整完成鸡的购买、成长、产蛋、收取和出售；
- 作物能作为饲料；
- 肥料能回到农场生效；
- 离线产出上限正确；
- lint、test、build 通过。

### 阶段 4：NPC 邻居与社交

目标：完成偷菜、抓动物、每日限制和离线受损。

任务：

- 生成稳定 NPC；
- 邻居详情；
- 偷菜与冷却；
- 抓动物与空栏检查；
- 每日重置；
- 离线被偷/被抓；
- 可复现随机测试。

门禁：

- 重载不能重复偷同一份产量；
- 每日上限、冷却和保护规则生效；
- 无空栏时不能抓动物；
- lint、test、build 通过。

### 阶段 5：移动端打磨与交付

目标：达到可部署、可验收状态。

任务：

- 新手引导；
- 动画、Toast、轻震动；
- 安全区和 320px 宽度适配；
- 无障碍；
- PWA 图标和缓存；
- E2E 冒烟测试；
- README 和验证报告。

门禁：

- 关键流程在移动端视口通过；
- 无明显横向溢出；
- 首次在线加载后断网可再次打开；
- 最终 lint、test、build 全部通过。

---

# 第八部分：非功能需求

## 36. 性能

### NFR-001

- 常态 UI 刷新频率不高于每秒 4 次；正常模式默认每秒 1 次；
- 不在每个 tick 重建全部游戏数据；
- 动画优先使用 `transform`、`opacity`；
- 避免大面积 box-shadow 和高成本滤镜；
- 页面隐藏时暂停 UI 定时器，但保留时间戳推进逻辑。

### NFR-002

- `localStorage` 写入节流到 300–1000ms；
- 购买、收获、出售、抓取等关键交易完成后允许立即写入；
- 退出和页面隐藏时尝试执行最终保存。

## 37. 可靠性

### NFR-003

- 任意存档字段缺失不应导致白屏；
- 存档损坏应回退并提示；
- 金币、经验、数量不得出现 `NaN`、Infinity 或负数；
- 同一物品扣减和奖励必须原子更新；
- 时间倒退不发放额外收益。

## 38. 兼容性

### NFR-004

至少验证：

- Chromium 移动视口 390×844；
- 小屏 320×568；
- 桌面 1280×800；
- 支持 `100dvh`，并提供合理回退；
- 不使用仅 hover 可访问的功能。

## 39. 可维护性

### NFR-005

- 核心文件不应成为超大单文件；
- 配置、规则、UI 分离；
- 核心规则有单元测试；
- TypeScript 严格模式通过；
- 不保留无归属 TODO；
- 复杂公式写简短注释，明显代码不写冗余注释。

## 40. 隐私与安全

### NFR-006

- 不收集、上传或追踪用户数据；
- 不请求不必要权限；
- 不将任意 HTML 注入页面；
- 玩家名称等文本必须以普通文本渲染；
- Service Worker 只缓存本站静态资源；
- README 明确存档仅保存在当前浏览器。

---

# 第九部分：测试 SPEC

## 41. 单元测试最低集合

### 农场规则

- `FR-102` 阶段边界：0%、20%、50%、100%、枯萎边界；
- `FR-103` 浇水只生效一次且正确缩短剩余时间；
- `FR-104` 施肥只生效一次且至少增产 1；
- `FR-105` 杂草/虫害减产叠加且产量不少于 1；
- `FR-107` 收获结算顺序正确；
- `FR-108` 铲除不会返还资源。

### 牧场规则

- `FR-202` 年龄阶段与饥饿状态可叠加；
- `FR-203` 喂食重置饥饿并缩短成长；
- `FR-205` 最多累积 3 周期；
- `FR-205` 脏污和饥饿减益正确；
- `FR-205` 每 2 周期获得 1 肥料；
- `FR-206` 单次离线最多逃走 1 只。

### 离线与持久化

- `NFR-003` 损坏 JSON 回退；
- 缺字段旧档迁移成功；
- 离线 72 小时封顶；
- 时间倒退按 0 处理；
- 同一区间重复 `catchUp` 幂等；
- 离线报告消费一次；
- 随机种子在重载后复现相同结果。

### 社交

- 偷菜不能超过单块 30%；
- 偷菜每日最多 8 次；
- 抓动物要求空栏；
- 抓动物每日最多 2 次；
- 日期变化重置计数；
- 同日重复刷新不重置计数。

## 42. E2E 冒烟测试

### E2E-001 第一次收获

```text
新存档 → 购买/领取白萝卜种子 → 播种 → 快速模式推进 → 收获 → 仓库出售
```

断言：

- 种子扣减；
- 作物阶段变化；
- 收获进入仓库；
- 出售增加金币；
- 经验增加。

### E2E-002 牧场闭环

```text
设置达到 3 级 → 解锁牧场 → 领取/购买鸡 → 喂食 → 快速模式成长 → 收蛋 → 出售
```

断言：

- 牧场解锁；
- 鸡进入栏位；
- 成长和产出倒计时正确；
- 鸡蛋入库；
- 肥料进度正确。

### E2E-003 离线恢复

```text
播种/养殖 → 保存 → 模拟未来时间重新加载 → 查看离线报告
```

断言：

- 成熟和可收取状态正确；
- 不自动重复发奖；
- 关闭报告后不再重复显示。

### E2E-004 移动端布局

断言：

- 320px 宽度无横向滚动；
- 底部导航可见；
- Bottom Sheet 不超出视口；
- 主要按钮尺寸满足要求。

## 43. 最终验收清单

### 工程

- [ ] `npm install` 成功；
- [ ] `npm run dev` 可启动；
- [ ] `npm run lint` 通过；
- [ ] `npm run test` 通过；
- [ ] `npm run build` 通过；
- [ ] 无核心功能占位按钮；
- [ ] README 与实际脚本一致。

### 农场

- [ ] 播种、阶段、倒计时、浇水、施肥、除草、除虫、成熟、枯萎、收获、铲除可用；
- [ ] 收获和出售结算正确；
- [ ] 关页后按时间继续成长；
- [ ] 地块解锁和等级生效。

### 牧场

- [ ] 解锁、买崽、喂食、成长、饥饿、清理、产出、收取、逃走可用；
- [ ] 作物可喂动物；
- [ ] 动物产肥料；
- [ ] 肥料可用于农场；
- [ ] 离线产出不超过上限。

### 社交

- [ ] 4 个 NPC 邻居稳定存在；
- [ ] 偷菜有冷却、单块上限和每日上限；
- [ ] 抓动物检查空栏、冷却和每日上限；
- [ ] 离线被偷/被抓只结算一次；
- [ ] 自然日重置正确。

### 移动端

- [ ] 320px 宽度无横向溢出；
- [ ] 375–430px 竖屏体验正常；
- [ ] iOS/Android 安全区不遮挡；
- [ ] 所有主要点击区不小于 44px；
- [ ] 不依赖 hover；
- [ ] 动画尊重减少动态效果；
- [ ] 首次在线加载后断网可再次打开。

---

# 第十部分：完成定义与最终回复格式

## 44. Definition of Done

只有同时满足以下条件，才能声明“完成”：

1. P0 功能全部实现；
2. P1 功能除明确记录的环境限制外全部实现；
3. `TASKS.md` 与代码一致；
4. 单元测试覆盖核心时间、经济、离线和迁移规则；
5. 实际运行 lint、test、build；
6. `VERIFICATION.md` 记录真实结果；
7. README 能让新用户从零启动和部署；
8. 无已知会阻断主循环的缺陷；
9. 未完成项、未验证项、环境限制均明确列出，不以模糊措辞掩盖。

## 45. Claude 最终回复格式

最终只需按以下结构报告：

```md
## 交付结果
- 已实现的核心能力
- 项目入口和关键目录

## 验证结果
- npm run lint：通过/失败
- npm run test：通过/失败，测试数量
- npm run build：通过/失败
- E2E：通过/未执行及原因

## 关键设计
- 时间戳与离线结算
- 存档迁移与恢复
- 农牧经济闭环

## 已知限制
- 仅列真实存在的限制

## 运行方式
- npm install
- npm run dev
- npm run build
```

不得：

- 用“应该可以”“理论上可运行”替代验证；
- 隐瞒失败命令；
- 把未来计划写成已完成工作；
- 重复粘贴大段源码代替交付说明。

---

# 附录 A：首轮实现优先级

## P0：必须完成

- React + Vite + TypeScript 工程；
- 游戏配置、类型、纯规则；
- Zustand 单一状态；
- localStorage 版本化存档；
- 农场完整主循环；
- 商店、仓库、金币、经验、等级；
- 牧场完整主循环；
- 农牧联动；
- 离线推进与报告；
- 移动端布局和安全区；
- lint、test、build；
- README。

## P1：本轮应完成

- 杂草、虫害、枯萎；
- NPC 邻居；
- 偷菜、抓动物；
- 离线被偷、被抓；
- 新手引导；
- PWA 缓存；
- 快速模式；
- 关键 E2E 冒烟测试。

## P2：后续扩展，不得阻塞交付

- 云存档；
- 真实好友；
- 成就与每日任务；
- 装饰系统；
- 动物繁殖；
- 音效和背景音乐；
- 多语言；
- 后台推送提醒。

---

# 附录 B：实现决策默认值

当规格存在细小空白且不影响产品方向时，直接采用以下原则，不暂停询问：

1. 选择更简单的实现；
2. 选择更容易写纯函数测试的实现；
3. 选择不会造成玩家资源大幅永久损失的实现；
4. 选择可通过配置调整而不是硬编码到 UI 的实现；
5. 选择移动端触控更直接的交互；
6. 选择不增加新依赖的实现；
7. 选择与现有仓库风格一致的实现；
8. 将重要取舍记录到 `IMPLEMENTATION_PLAN.md`。

遇到以下情况才需要暂停：

- 操作会删除或覆盖用户现有重要文件；
- 需求之间存在无法同时满足的实质冲突；
- 必须获得密钥、账号、私有资产等只有用户能提供的输入；
- 用户要求的范围发生实质变化。

---

# 附录 C：版权与品牌边界

本项目仅复刻“种植、养殖、邻居互动、离线成长”等通用玩法机制，用于学习、原型或非商业演示。

实施时必须：

- 使用原创项目名称、图标、配色和界面布局；
- 不使用 QQ 农场、QQ 牧场原始 Logo、截图、音频、美术、文案或角色资产；
- README 中标注“非官方、与原产品权利方无关联”；
- 若用于公开发布或商业用途，发布者需自行完成商标、版权和合规审查。
