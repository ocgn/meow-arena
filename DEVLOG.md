# 《喵星竞技场（Meow Arena）》开发迭代日志（DEVLOG）

> 记录按北京时间倒序排列。

## 2027-01-03 02:55（北京时间）· v0.55.0 无尽守护「巡礼周目词缀 / 高波次双 Boss 同屏试炼」开关与并排双 Boss 血条

- **本次目标**：推进阶段十五第三项——上线仅在常规无尽守护生效、默认关闭且独立持久化的 **「巡礼周目词缀 / 高波次双 Boss 同屏试炼」开关**，配套 **W10+ 对角主题双 Boss 对称入场与「孤王怒吼!」清弹反打窗**、**顶栏并排紧凑双 Boss 血条** 以及暂停/结算试炼标签摘要，全端版本号对齐 **`v0.55`** / **`v0.55.0`**。
- **纯逻辑单源模块（[`src/game/endless-trial.ts`](src/game/endless-trial.ts)）**：
  - 零 DOM / Canvas 依赖，定义独立持久化键 `ENDLESS_TRIAL_STORAGE_KEY = 'meow-arena-endless-trial-v1'`（`tourLoopAffix` / `dualBossTrial` 双开关默认关闭，严禁影响既有 `computeEnemyWaveStats` 基线曲线与回归测试）；
  - **巡礼周目词缀（`tourLoopAffix`）**：开启后 W1 起激活周目 `I`，每完成 1 轮 6 主题（30 波）晋升至最高 `V` 周目；每 5 波换景轮换四大特色词缀——**疾潮**（移速上升/刷怪微快，积分 `+15%` · 协同 `+12%`）、**铁甲**（血量提升，精英/Boss `+4` 罐 · 清波 `+12` 能）、**沸腾**（敌伤略升，连击维持 `+0.6s` · 积分 `+20%` · 协同 `+15%`）、**鎏金**（敌弹速 `+8%`，掉落率 `+10%` · 双倍事件概率 `+18%` · 积分 `+15%`）；
  - **高波次双 Boss 同屏试炼（`dualBossTrial`）**：自 `W10` 起每 5 波 Boss 战自动插入 **对角主题异种搭档 Boss**（`MK-V↔O-IV` / `G-IX↔E-X` / `K-9↔T-VI`），各自 **`72%` 血量 / `88%` 伤害**，同屏上限 `+2`，整波享 **`×1.35` 积分**。
- **模拟层接入与隔离保护（[`src/game/simulation.ts`](src/game/simulation.ts)、[`src/game/types.ts`](src/game/types.ts)、[`src/game/events.ts`](src/game/events.ts)）**：
  - `GameState` 新增 `endlessTrial`，`startNewGame` 仅在 `endless` 模式锁定当局限快照（局内切换偏好不污染当前对局）；`sprint10`/`boss_rush`/`daily`/招式道场/自定义房/微挑战严格保持静默隔离；
  - `spawnEnemy` 支持双 Boss 对称错位入场（`x = 152` / `328`），先击破其中一只后触发剩余孤王 **`孤王怒吼!`**（移速 `×1.08`、红金冲击环与清弹反打窗），清波自动累计 `dualBossWavesCleared` 并按周目词缀回复能量；
  - `rollDoubleEventPair` 支持可选 `extraChance` 参数接入 `gilded_echo` 双倍事件概率加成（封顶 `0.90`）。
- **渲染、标题 UI 与持久化（[`src/render/renderer.ts`](src/render/renderer.ts)、[`src/ui/overlay.ts`](src/ui/overlay.ts)、[`src/styles.css`](src/styles.css)、[`src/main.ts`](src/main.ts)）**：
  - 单/双人 HUD 升级 **并排双紧凑 Boss 血条**（`≥2` 只存活 Boss 时切换 `x=92 / x=242`、各宽 `146px`、含 `16×16` 专属徽章、短代号、血量与 `50%` 刻度；单 Boss 100% 保留原有 `256px` 大血条），并新增 **`drawEndlessTrialStrip`**（无 Boss 时居于中右空地避开 12 张强化栏与连击徽记，有 Boss 时紧贴血条下沿零遮挡）；
  - 标题页仅在选中 `endless` 模式时展现单行紧凑 **`.endless-trial-bar`**（`巡礼周目` / `双Boss试炼` 开关 + 实时收益短注），暂停弹窗与结算战报自动显示对应试炼摘要。
- **测试覆盖与校验**：新增 [`tests/endless-trial.test.ts`](tests/endless-trial.test.ts)（5 项测试，覆盖中性守卫/周目晋升/词缀轮换/坏数据防御、W10+ 异种双 Boss 与对称错位、开局快照锁定与 W6 词缀切换、72% 血/88% 伤与「孤王怒吼!」清弹及非无尽/道场/自定义房隔离）；全套 **43 文件 / 238 项用例**、`npm run typecheck` 与 `npm run build`（`meow-arena-precache-v0.55.0-c10b1d99f9`，预缓存 **50** 项约 **966 KB**）全部通过。
- **隐私与资产检查**：仓库与 `docs/` 内零 `.jpg/.jpeg/.heic/.heif/.bmp/.webp` 原始照片文件（`PHOTO_COUNT=0`），`public/assets/sprites/` 精确维持 **`40`** 项、`public/assets/icons/` 精确维持 **`5`** 项。
- **下一轮建议**：推进阶段十五第四项（收官项）——新增双猫胜利结算「本局精彩瞬间」复古像素胶片高光摘要卡片与历史最佳无尽巡礼纪录面板，并规划阶段十六路线图。

## 2027-01-03 02:05（北京时间）· v0.54.0 双猫局内「天气共鸣」彩蛋小互动（细雨霜晶 / 金辉折射 / 踏雪留印 / 暖风顺毛）

- **本次目标**：推进阶段十五第二项——上线仅在常规无尽守护生效的 **双猫局内「天气共鸣（Weather Resonance）」彩蛋小互动**（4 种非晴朗天气对应专属双猫互动、高锐度整数像素特效、HUD 共鸣星点脉冲与水晶泛音音效），并顺手修复 `index.html` 启动加载层遗留的旧版本徽标（`v0.50` → **`v0.54`**），全端版本号对齐 **`v0.54`** / **`v0.54.0`**。
- **天气共鸣纯逻辑单源模块（[`src/game/weather.ts`](src/game/weather.ts)）**：
  - 新增 `WeatherResonanceId`（`drizzle_frost` / `golden_roar` / `snow_pawprints` / `breeze_fluff`）、`WEATHER_RESONANCE_DEFS` 与平衡常量 `WEATHER_RESONANCE_MODS`（保持零 DOM / Canvas 依赖与温和正向数值上限）；
  - `WeatherState` 新增纯运行态字段 `resonanceHintsShown`（每局每个共鸣仅弹一次提示防刷屏）、`resonancePulseTimer` 与 `resonanceTriggers`；新增 `getActiveWeatherResonance`、`markWeatherResonanceTriggered` 与 `computeDrizzleFrostParams`（Boss 冰霜保持半效并独立封顶 `0.32`）。
- **双猫特色互动与模拟层接入（[`src/game/simulation.ts`](src/game/simulation.ts)、[`src/game/types.ts`](src/game/types.ts)）**：
  - **细雨 × 银霜寒爪（`drizzle_frost`）**：细雨中寒爪结霜时长 **`×1.35`**、减速 **`+0.08`**（常规封顶 `0.58` / Boss `0.32`），初次结霜或重击碎冰溅出 **`frost_prism`** 十字霜晶并追加 **`6 × totalDmgMult`** 霜晶碎伤（同步计入分猫伤害与 DPS）；即使未携带 `frost_paw`，**Haru** 重踢/蓄力/震地重拍也会沾染 `1.1s` 微寒湿霜（`0.16` 减速，Boss 半效 `0.08`）；合体「银霜彗星破甲阵」同样联动霜晶迸发；
  - **金辉暮霞 × 狮吼波（`golden_roar`）**：金辉下 **Chuyi** 大招狮吼波升级为 `goldenRefract` 暖金虹彩主波（伤害 **`×1.16`** / 速度 **`×1.12`** / 寿命 **`×1.18`**），并在每拍外缘 `±0.44 rad` 额外折射 **2 道副波**（`62%` 伤害、穿透 `4`），配 **`sun_prism`** 琥珀暖桃棱镜扩散环；「金鬃万象狮吼潮」终结浪潮同步触发折射加成；
  - **轻雪纷飞 × 踩奶脚印留痕（`snow_pawprints`）**：移动/闪避及 AI 伙伴跑动按 `13px` 步距交替在地板层留下 **`paw_print`** 肉垫印（严格上限 `56` 枚自动淘汰旧印、`4.8s` 静置柔和淡出），致敬双猫真身外观——**Haru 留下标志性深炭黑厚实梅花爪垫印，Chuyi 留下奶油米白蓬松绒毛宽边粉棕大肉垫印**；胜利撒娇踩奶（`anim === 'victory'`）期间更会按 `0.46s` 节奏在身前交替盖出双爪踩奶小印；
  - **暖风拂叶 × 顺毛疾影（`breeze_fluff`）**：奔跑按 `32px` 步距飘散嫩绿/暖杏小叶与银/金蓬毛，起手闪避额外回复 **`+1.5`** 大招能量。
- **像素粒子、渲染层次与芯片风音效（[`src/render/particles.ts`](src/render/particles.ts)、[`src/render/renderer.ts`](src/render/renderer.ts)、[`src/audio/sfx.ts`](src/audio/sfx.ts)）**：
  - `drawParticle` 新增整数像素 **`paw_print`**（Haru/Chuyi 差异化爪垫）、**`frost_prism`**（深海青描边十字六角雪晶）与 **`sun_prism`**（双色棱镜环与四向虹彩菱点），`drawProjectile` 支持 `roarwave.goldenRefract` 暖桃虹彩月牙与闪烁棱点；
  - 渲染层级将 `paw_print` 置于 **预警线与角色阴影之下（2.8 层）**、`sun_prism` 置于地面环层、`frost_prism` 置于上层，绝不遮挡任何战斗预警或主体；
  - `drawEndlessWeatherStrip` 在激活共鸣天气时于图标右上角点亮 `1px` 共鸣微星（触发脉冲时升级 `2×2` 白星与对应主题色边框脉冲，兼容 `reduceFlash`）；
  - 新增芯片风离散音效 **`weather_resonance`**（柔和双音水晶泛音铃）。
- **测试覆盖与校验**：扩展 [`tests/weather-and-double-event.test.ts`](tests/weather-and-double-event.test.ts)（新增 5 项测试，覆盖纯逻辑与 Boss 封顶、细雨寒爪与无寒爪微寒湿霜、金辉 5 道折射波与棱镜环、轻雪双猫差异化爪印/静止不漂移/踩奶盖印/晴朗不留印、暖风闪避回能与道场零污染隔离）；全套 **42 文件 / 233 项用例**、`npm run typecheck` 与 `npm run build`（`meow-arena-precache-v0.54.0-540414b885`，预缓存 **50** 项约 **951 KB**）全部通过。
- **隐私与资产检查**：仓库与 `docs/` 内零 `.jpg/.jpeg/.heic/.heif/.bmp/.webp` 原始照片文件，`public/assets/sprites/` 精确维持 **`40`** 项、`public/assets/icons/` 精确维持 **`5`** 项。
- **下一轮建议**：推进阶段十五第三项——新增无尽守护「巡礼周目词缀 / 高波次双 Boss 同屏试炼」开关，供满级构筑玩家挑战极限连击与评级。

## 2027-01-02 21:52（北京时间）· v0.53.0 「六主题全巡礼」与「双倍事件彩蛋」成就、14 件玩具箱与拍立得巡礼边框/贴纸（阶段十五启动）

- **本次目标**：正式开启阶段十五第一项——上线 **「六界巡礼猫」与「双倍欧皇喵」两枚金色成就徽章（24 → 26 枚）**、**「六界巡礼罗盘」与「双倍幸运扭蛋」两件金色玩具箱纪念品（12 → 14 件）** 以及 **双猫巡礼拍立得相纸边框（`classic` / `tour_six` / `double_egg` / `tour_deluxe`）与六主题/双倍彩蛋像素贴纸系统**，全面接入 `800×960` 拍立得合照 PNG 导出与喵星玩具箱，全端版本号对齐 **`v0.53`** / **`v0.53.0`**。
- **精细像素资产扩容与两轮透明底放大目检（[`scripts/generate_sprites.py`](scripts/generate_sprites.py)）**：
  - `achievements_sheet.png`：`384×16` → **`416×16`**（**`5461`** 字节，26 枚 `16×16`）：新增 **`24` 六界巡礼猫**（深午夜圆徽 + 古铜金边 + 六色主题宝石环 + 耀金四芒星罗盘）与 **`25` 双倍欧皇喵**（深曜紫晶圆徽 + 粉金双边 + 左金罐/薄荷叶 + 右锐利耀金 `×2`）；
  - `toybox_sheet.png`：`384×32` → **`448×32`**（**`7892`** 字节，14 件 `32×32`）；`toybox_mini_sheet.png`：`192×16` → **`224×16`**（**`2733`** 字节，14 件 `16×16`）：新增 **`12` `tour_compass`（六界巡礼罗盘）** 与 **`13` `double_egg_capsule`（双倍幸运扭蛋）**；
  - 经两轮 `12×`/`8×` 透明棋盘底目检精雕：内收 `double_event_lucky` 右侧 `2` 留足深紫呼吸边、将 `tour_compass` 六枚主题琉璃珠与红银指针完整收于珐琅表盘内并改十字微星、圆润化 `double_egg_capsule` 顶部玻璃穹顶与内部金鱼剪影；`public/assets/sprites/` 精确维持 **`40`** 项、`public/assets/icons/` 精确维持 **`5`** 项。
- **数据层、里程碑与沙盒零污染联动**：
  - [`src/game/types.ts`](src/game/types.ts)、[`src/game/meta.ts`](src/game/meta.ts)、[`src/game/toybox.ts`](src/game/toybox.ts) 与 [`src/game/milestone-toast.ts`](src/game/milestone-toast.ts)：`LifetimeStats` 新增 `totalTourCompletes`、`totalDoubleEventsTriggered`、`totalDoubleEventsCompleted` 并安全归一化兼容老档；`MetaProgressData` 新增 `polaroidFrame`（默认 `classic`）与 `polaroidStickers`（默认 `true`）；`ACHIEVEMENT_MILESTONES` 升至 **`[5, 10, 15, 20, 26]`**（`26` 达成「喵星大满贯」）；`tour_six_realms`（`+60` 罐）/ `double_event_lucky`（`+50` 罐）与两件新玩具均受 `isSandboxRun` 严格隔离保护；
  - [`src/game/simulation.ts`](src/game/simulation.ts) 新增 `setPolaroidFrame` 与 `togglePolaroidStickers`，在无尽守护全巡礼达成与双倍彩蛋双双圆满完成时自动累计统计并触发成就/玩具解锁（传 `showBanner=false` 保护顶部庆典横幅不被覆盖）。
- **拍立得巡礼边框/贴纸渲染与档案网格满版升级**：
  - [`src/game/polaroid.ts`](src/game/polaroid.ts) & [`src/game/modes.ts`](src/game/modes.ts)：新增 `POLAROID_FRAME_ORDER`、`POLAROID_FRAME_DEFS`、`isPolaroidFrameUnlocked`、`normalizePolaroidFrame`，在 `PolaroidSnapshot` 与 `BattleHistoryEntry` 完整持久化并兼容旧档；
  - [`src/render/polaroid-card.ts`](src/render/polaroid-card.ts)：实现 `tour_six`（古铜冰青双边 + 六色主题宝石边 + 顶部 `6/6★ TOUR EDITION` 和纸胶带 + 六枚 `7×7` 迷你主题贴纸 + `6/6★ TOUR / 巡礼纪念` 双侧铭牌）、`double_egg`（紫晶鎏金波点双边 + `×2 LUCKY EDITION` 胶带 + `×2 LUCKY / 双倍彩蛋` 双侧铭牌）与 `tour_deluxe`（典藏星芒混搭），并顺手修复 Boss 连战凯旋标题 `'四冠制霸'` → **`'六冠制霸 · 凯旋合影!'`**；
  - [`src/ui/overlay.ts`](src/ui/overlay.ts)、[`src/styles.css`](src/styles.css) 与 [`src/main.ts`](src/main.ts)：成就页升级 **`5×6` 满版 30 格对称布局**（26 成就卡 + 双宽「每日守护档案」+ 双宽「巡礼与彩蛋档案」6 颗主题色点，`.ach-sprite` `832px 32px`）；玩具箱升级 **`7×2` 满版 14 格胡桃木展示柜**（`.toybox-sprite` `896px 64px`、`.toybox-mini-preview` `448px 32px`），新增 **「拍立得边框」选择栏 + 「贴纸 开/关」按钮 + 一键「拍立得合照」导出入口**。
- **实机无头浏览器目检与两轮精雕（`1280×720`）**：
  - Headless Chrome CDP 验证全解锁态：**成就页**（`579 === 579`，28 卡 6 行满版，9 页签单行，0 报错）、**玩具箱**（`625 === 625`，14 卡等宽 `132px` 两行满版，无滚动条，0 报错）及导出的 **`800×960` 三套拍立得合照 PNG（典藏/巡礼/双倍）**；首轮目检发现旧版角落 `×2 LUCKY` 贴纸压住照片黑边且玩具箱轻微纵向滚动，已重排为标题丝带两侧对称铭牌与纯白边 `14×14` 主题贴纸并微调 `.toybox-cubby` 至 `66px`，二次复测全部零重叠零滚动。
- **测试覆盖与校验**：扩展 [`tests/achievements-and-history.test.ts`](tests/achievements-and-history.test.ts)、[`tests/meta.test.ts`](tests/meta.test.ts)、[`tests/preload-and-milestone.test.ts`](tests/preload-and-milestone.test.ts)、[`tests/toybox.test.ts`](tests/toybox.test.ts)、[`tests/polaroid.test.ts`](tests/polaroid.test.ts) 与 [`tests/weather-and-double-event.test.ts`](tests/weather-and-double-event.test.ts)；全套 **42 文件 / 228 项用例**、`npm run typecheck` 与 `npm run build`（`meow-arena-precache-v0.53.0-19ee790273`，预缓存 **50** 项约 **942 KB**）全部通过。
- **隐私检查**：仓库与 `docs/` 内零 `.jpg/.jpeg/.heic/.heif/.bmp/.webp` 原始照片文件，`public/assets/sprites/` 精确维持 **`40`** 项、`public/assets/icons/` 精确维持 **`5`** 项。
- **下一轮建议**：推进阶段十五第二项——新增双猫局内「天气共鸣」彩蛋小互动（如细雨中银霜寒爪霜晶强化、金辉暮霞中狮吼波折射暖光、轻雪中踩奶脚印留痕）。

## 2027-01-02 20:51（北京时间）· v0.52.0 无尽守护「六主题全巡礼」动态天气切换与双倍事件彩蛋（阶段十四收官）

- **本次目标**：完成阶段十四第四项（收官项）——上线 **无尽守护「六主题全巡礼」动态天气切换（5 种像素天气 + 正向温和微增益 + 单局 6 主题巡礼庆典彩蛋）** 与 **波次节点「随机双倍事件彩蛋」（互斥双事件并发、副槽自动提升、`×2` 双胶囊叠排与圆满奖金）**，并规划 **阶段十五** 路线图，全端版本号对齐 **`v0.52`** / **`v0.52.0`**。
- **动态天气与「六主题全巡礼」（[`src/game/weather.ts`](src/game/weather.ts)）**：
  - 严格保持零 DOM/Canvas 依赖，仅在常规 `endless` 无尽守护（非每日/速通/连战/道场/自定义房/微挑战）启用：
    - **5 种高辨识度像素天气**：`晴朗`（均衡）、`暖风`（移速 **`+5%`**）、`细雨`（回能 **`+12%`**）、`轻雪`（闪避冷却 **`-6%`**）、`金辉`（击杀/清波分 **`+12%`**、协同 **`+10%`**），非启用/晴朗态严格保持中性倍率；
    - **主题专属天气池与换景代表天气**：每套主题拥有独立天气池，换景首波优先切至代表天气，平日每 2 波轮换一次且避免连重；
    - **「六主题全巡礼」一次性彩蛋大奖**：单局无尽守护集齐全部 6 套主题（客厅/阳台/书房/温室/咖啡/温泉）即刻触发 **`六主题全巡礼达成!`** 盛大庆典（`+1500` 分 / `+30` 罐 / `+25` 血 / `+40` 能量 / `+50` 协同、`tour_complete` 凯旋琶音与心星雨）。
- **波次节点「随机双倍事件彩蛋」（[`src/game/events.ts`](src/game/events.ts) & [`src/game/simulation.ts`](src/game/simulation.ts)）**：
  - 扩展 `ArenaEventState` 副槽（`secondaryActiveId` / `secondaryTimer` / `secondaryDuration` / `isDoubleEvent` / `doubleEventCount` / `doubleBonusPending` / `doubleBonusEligible`），100% 向后兼容既有单事件逻辑；
  - 仅在无尽守护换景首波与每十波节点（`W6/10/11/16/20/21/26/30…`）概率触发 3 组互斥双倍组合（**Boss 节点波严格限定纯支援型 `空投雨 × 薄荷狂欢`**，绝不刷巡逻队干扰 Boss）；
  - 抽取共用 `applyArenaEventStart` 与 `tickArenaEventSlot`：两槽独立并发推进、主槽先结束时自动提升副槽至主槽、`isGoldenCatnipActive` 同时兼容主/副槽；双方圆满达成额外奖励 **`+300` 分 / `+10` 罐 / `+18` 协同**（巡逻队超时仅取消额外双倍奖，不阻断另一事件结算）。
- **像素天气渲染、HUD 巡礼条与芯片风音效（[`src/render/renderer.ts`](src/render/renderer.ts) & [`src/audio/sfx.ts`](src/audio/sfx.ts)）**：
  - 新增 `drawDynamicWeatherOverlay`（暖风斜丝落叶、冷青细雨与地面瞬现涟漪、轻雪斜粒、金辉斜射光束与暖金尘，全面兼容 `reduceFlash`）与 `7×7` 纯像素天气点阵图标 `drawWeatherGlyph`；
  - 单人/双人无尽 HUD 波次框正下方挂载 `drawEndlessWeatherStrip`（显示天气图标 + 锐利亮色天气短名 + **6 颗主题代表色巡礼点**）；右下角 `drawArenaEventPill` 升级双胶囊叠排（副胶囊 `y=207` 附鎏金 `×2` 徽标），`drawLiveDpsWidget` 按胶囊数自动抬升（`212 / 188 / 164`）实现零重叠；
  - 新增 3 组芯片风离散音效：**`weather_shift`**、**`double_event`** 与 **`tour_complete`**；横幅边框同步支持紫晶（双倍事件）与鎏金（六主题全巡礼）。
- **实机无头浏览器目检与排版精雕（`1280×720`）**：
  - 经 Headless Chrome CDP 核验标题页（`v0.52`，`panelH: 533 === 533` 零溢出）与无尽守护实战 HUD；首轮目检发现天气巡礼条 `5.5px` 四向厚描边导致「晴朗」字形略显拥挤，已调整为 `74×12` 无厚描边锐利 `7px` 亮色字模并均匀拉开 6 颗 `3×3` 巡礼点间距（`pipStep = 6`），二次截图复测清晰锐利零重叠。
- **测试覆盖与校验**：新增 [`tests/weather-and-double-event.test.ts`](tests/weather-and-double-event.test.ts)（6 项测试，覆盖五种天气倍率与中性守卫、换景代表天气与 6 主题唯一触发、无尽/非无尽隔离、W26 全巡礼庆典奖励、双倍节点与 Boss 纯支援约束、双倍并发/主槽提升/圆满大奖/超时失格与道场零污染）；全套 **42 文件 / 227 项用例**、`npm run typecheck` 与 `npm run build`（`meow-arena-precache-v0.52.0-74ef971a8d`，预缓存 **50** 项约 **928 KB**）全部通过。
- **隐私检查**：仓库与 `docs/` 内零 `.jpg/.jpeg/.heic/.heif/.bmp/.webp` 原始照片文件，`public/assets/sprites/` 精确维持 **`40`** 项、`public/assets/icons/` 精确维持 **`5`** 项。
- **下一轮建议**：开启阶段十五第一项——新增「六主题全巡礼」与「双倍事件彩蛋」专属成就徽章及双猫巡礼合影边框/相纸贴纸（接入 `800×960` 拍立得合照与喵星玩具箱）。

## 2027-01-02 19:51（北京时间）· v0.51.0 局内「连击评级联动挑战」、24 枚成就徽章与 12 件玩具箱（阶段十四第三项）

- **本次目标**：推进阶段十四第三项——上线 **局内「连击评级联动挑战」（S / SS / 喵星传说一次性突破赏金）**、扩展成就荣誉墙至 **24 枚（`5×5` 满版对称 + `5/10/15/20/24` 里程碑阶梯）**、扩展「喵星玩具箱」至 **12 件（`6×2` 满版对称胡桃木展示柜）**，并顺手对齐称号墙「六冠制霸者 / 全 11 种敌人」文案与标题页单行场景栏，全端版本号对齐 **`v0.51`** / **`v0.51.0`**。
- **精细像素资产扩容与两轮放大目检（[`scripts/generate_sprites.py`](scripts/generate_sprites.py)）**：
  - `achievements_sheet.png`：`304×16` → **`384×16`**（**`4922`** 字节，24 枚 `16×16`）：新增 `19` 锋芒毕露（深琥珀金边盾 + 耀金 `S`）、`20` 双猫无双（深绯圆盾 + 冰银×琥珀对称双 `S`）、`21` 喵星传说（粉金×电青分色圆环 + 尖顶鎏金王冠）、`22` 取消拍大师（深青曜石底 + 暖金半月节拍环 + 冰银猫爪粉肉垫）、`23` 晴雪温泉巡礼（松青古铜圆徽 + 覆雪远山 + 碧青波纹汤池与圆润金柚）；
  - `toybox_sheet.png`：`320×32` → **`384×32`**（**`6537`** 字节，12 件 `32×32`）；`toybox_mini_sheet.png`：`160×16` → **`192×16`**（**`2292`** 字节，12 件 `16×16`）：新增 `10` **`yuzu_onsen_bucket`（金柚温泉木桶）** 与 `11` **`legend_paw_bell`（传说节拍金铃）**；
  - 经两轮 `12×`/`8×` 透明棋盘底目检精雕：修复 `yuzu_onsen_bucket` 上层古铜箍带位置与折叠粉条纹手巾暗褐折缝、镜像重构 `legend_paw_bell` 皇家靛蓝蝴蝶结与优雅收腰钟形迷你版，并锐化 `combo_rank_s`/`ss` 字形留白与 `dash_cancel_master` 连贯猫爪；精灵总数维持精确 **`40`** 项、`icons` 维持精确 **`5`** 项。
- **连击评级联动挑战、生涯统计与 UI 满版升级**：
  - [`src/game/combo-style.ts`](src/game/combo-style.ts) 与 [`src/game/simulation.ts`](src/game/simulation.ts)：新增 `COMBO_CHALLENGE_MILESTONE_ORDER`、`COMBO_CHALLENGE_REWARDS`、`claimComboMilestonesForRank` 及 `ComboStyleState.claimedMilestones`（每局各档仅领一次防断连刷奖）：**`S`**（`+250` 分 / `+12` 能 / `+10` 协同 / `+4` 罐）、**`SS`**（`+500` 分 / `+8` 血 / `+18` 能 / `+16` 协同 / `+8` 罐）、**`喵星传说`**（`+1000` 分 / `+14` 血 / `+30` 能 / `+24` 协同 / `+15` 罐 + 礼花音效与顶部横幅），严格遵循 `isSandboxRun` 沙盒零存档/零发罐隔离；
  - [`src/game/types.ts`](src/game/types.ts)、[`src/game/meta.ts`](src/game/meta.ts)、[`src/game/toybox.ts`](src/game/toybox.ts) 与 [`src/game/milestone-toast.ts`](src/game/milestone-toast.ts)：`LifetimeStats` 新增 `totalDashCancels` / `totalComboSRanks` / `totalComboSSRanks` / `totalComboLegendRanks` 并兼容老存档归一化；`ACHIEVEMENT_MILESTONES` 升至 **`[5, 10, 15, 20, 24]`**（新增 `20` 星辉里程碑）；玩具箱扩至 12 件并保留 `five_crown_cup` ID 兼容老档（展示名升级为 **「六冠喵星杯」**），新增 **`combo`** 分类；
  - [`src/render/renderer.ts`](src/render/renderer.ts)：`drawComboStyleBadge` 中行左嵌 **`S / SS / 传`** 三颗 `3×3` 实时挑战点阵，突破后即刻点亮；
  - [`src/ui/overlay.ts`](src/ui/overlay.ts) 与 [`src/styles.css`](src/styles.css)：成就页升级 **`5×5` 满版 25 格**（`background-size: 768px 32px`，`.stats-strip` 新增 `取消拍`），玩具箱升级 **`6×2` 满版 12 格**（`384px 32px` / `768px 64px`）；顺手修复 **`triple_crown`「六冠制霸者」**、**`meow_emperor`「全 11 种敌人图鉴集齐」**、`simulation.ts` **「六冠制霸! 准备凯旋!」** 与 `overlay.ts` Boss 连战提示动态分母 `BOSS_RUSH_ORDER.length`；紧凑收紧 `.theme-select-bar` 让 **6 场景胶囊 + 罐头 + 档案图鉴 + 小窝换装单行齐平**；
  - [`src/render/assets.ts`](src/render/assets.ts) 同步三张图集精确字节数，全端版本号对齐 **`v0.51`** / **`v0.51.0`**（`docs/sw.js` 自动刷新为 **`meow-arena-precache-v0.51.0-9b938ba493`**，预缓存 **50** 项约 **915 KB**）。
- **实机无头浏览器目检（`1280×720`）**：
  - Headless Chrome CDP 全面核验并截图确认：**标题页**（`v0.51`，`panelH: 533 === 533`，**`themeRows: 1`、`pillRows: 1` 零换行**）、**成就页 `5×5` 满版全解锁态**（`24/24` + 每日守护档案卡、9 页签单行、`5/10/15/20/24` 里程碑条零溢出）、**玩具箱 `6×2` 满版全解锁态**（`12/12`、`金柚温泉木桶 / 传说节拍金铃 / 六冠喵星杯` 陈列及实景木垫同步呈现）与 **配饰称号页**（`六冠制霸者 / 全 11 种敌人图鉴集齐`），控制台 **0 报错**。
- **测试覆盖与校验**：扩展 [`tests/combo-style.test.ts`](tests/combo-style.test.ts)、[`tests/meta.test.ts`](tests/meta.test.ts)、[`tests/achievements-and-history.test.ts`](tests/achievements-and-history.test.ts)、[`tests/preload-and-milestone.test.ts`](tests/preload-and-milestone.test.ts) 与 [`tests/toybox.test.ts`](tests/toybox.test.ts)；全套 **41 文件 / 221 项用例**、`npm run typecheck` 与 `npm run build` 全部通过。
- **隐私检查**：仓库与 `docs/` 内零 `.jpg/.jpeg/.heic/.heif/.bmp/.webp` 原始照片文件，`public/assets/sprites/` 精确维持 **`40`** 项、`public/assets/icons/` 精确维持 **`5`** 项。
- **下一轮建议**：推进阶段十四第四项（收官项）——新增无尽守护「六主题全巡礼」动态天气切换与波次节点随机双倍事件彩蛋，并规划阶段十五路线图。

## 2027-01-02 18:56（北京时间）· v0.50.0 「桧木暖汤窝」与双猫「柚子头饰 / 温泉浴衣领」限定配饰

- **本次目标**：推进阶段十四第二项——扩展「晴雪温泉」专属小窝装扮 **「桧木暖汤窝（`onsen_nook`）」** 与两款温泉限定像素配饰 **「柚子头饰（`yuzu_hat`）」** / **「温泉浴衣领（`onsen_yukata`）」**，全链路同步战斗精灵、64×64 头像叠层、`800×960` 拍立得合照及 `6×1` / `6×2` 满版档案网格，全端版本号对齐 **`v0.50`** / **`v0.50.0`**。
- **精细像素资产与两轮透明底放大目检（[`scripts/generate_sprites.py`](scripts/generate_sprites.py)）**：
  - `nest_decor_sheet.png`：`240×40` → **`288×40`**（`4029` 字节，6 套）：新增第 5 帧 `onsen_nook`——青海波竹席圆垫、古铜金锁边与四角软雪枕、暖桧木竖板软窝与连续平滑古铜箍带/铆钉、浴巾内垫三缕粉红汤徽+浅青波弧、迷你粉条纹折叠手巾、左上碧青金柚汤碟与竹勺、右上雪见石灯笼及轮廓外柔雾白汽；
  - `accessories_sheet.png`：`160×16` → **`192×16`**（`2207` 字节，12 款）；`accessories_portrait_sheet.png`：`640×64` → **`768×64`**（`5474` 字节，12 款）；
  - 经两轮 `12×`/`4×` 透明棋盘底目检精雕：优化 `onsen_nook` 连续古铜桶箍与中心汤徽、`yuzu_hat` 紧贴果蒂的嫩绿双叶与圆角粉边白手巾、`onsen_yukata` 对称 V 形白中衣内领与传统右衽靛青青海波交领及去除底部突兀像素改用优雅短垂带，严格保留 Haru 黑爪垫与 Chuyi 黑色猞猁耳尖毛簇。
- **数据层、实景特效、拍立得与界面升级**：
  - [`src/game/types.ts`](src/game/types.ts) 与 [`src/game/meta.ts`](src/game/meta.ts)：`NEST_DECOR_ORDER` 扩至 **6** 套（新增 `onsen_nook`，`70` 罐，`温泉限定`）、`ACCESSORY_ORDER` 扩至 **12** 款（新增 `yuzu_hat` `36` 罐 / `head` / `iconIndex 10` 与 `onsen_yukata` `42` 罐 / `neck` / `iconIndex 11`，均标 `温泉限定`）；
  - [`src/render/accessory-anchors.ts`](src/render/accessory-anchors.ts)：`yuzu_hat` 对齐额顶 `hx - 7, hy - 18`，`onsen_yukata` 对齐颈胸并接入 **Chuyi 狮吼帧 `roarDy = +4` 自动避嘴下移**；
  - [`src/render/renderer.ts`](src/render/renderer.ts) 与 [`src/render/polaroid-card.ts`](src/render/polaroid-card.ts)：为 `onsen_nook` 接入雪见石灯笼暖琥珀光晕、金柚汤碟碧青微光及战斗内动态升腾整数像素蒸汽（兼容 `reduceFlash`），拍立得合照同步展示桧木暖汤窝与双猫温泉装扮；
  - [`src/styles.css`](src/styles.css) 与 [`src/ui/overlay.ts`](src/ui/overlay.ts)：`.nest-grid` 升级 **`6×1` 单行等宽（`154px`）**、`.acc-grid` 升级 **`6×2` 满版对称 12 格**（`background-size` 同步扩至 `432px`/`384px`），并精简配饰文案为 `含 6 款限定配饰` 与单行零省略号描述；
  - [`src/render/assets.ts`](src/render/assets.ts) 精确同步三张图集字节数，`package.json`、`index.html`、`overlay.ts`、`renderer.ts`、`compare-chart.ts`、`polaroid-card.ts`、`share-card.ts`、`README.md` 统一对齐至 **`v0.50`** / **`v0.50.0`**（`docs/sw.js` 刷新为 **`meow-arena-precache-v0.50.0-d3009d7cd8`**，预缓存 **50** 项约 **907 KB**）。
- **实机无头浏览器目检（`1280×720`）**：
  - Headless Chrome CDP 全面核验标题页（`v0.50`，`570 === 570`）、**小窝皮肤页签**（`tabRows: 1`、`nestRows: 1`、`cardWidths: [154×6]`、`498 === 498` 零溢出）、**配饰称号页签**（`accRows: 2`、`12` 格等高 `112px`、**12 张描述 `sw === cw && sh === ch` 零省略号**、`627 === 627` 零溢出）、**`800×960` 晴雪温泉拍立得合照 PNG** 与 **晴雪温泉实战画面**，控制台 **0 报错**。
  - 首轮目检发现 3 条新/冬季配饰描述尾部出现 `…` 省略号，已即刻精简字数并二次复测归零；另记录既有遗留小细节供下轮顺手清理：胜场称号墙 `triple_crown` / `meow_emperor` 文案仍写「五冠制霸者 / 全 10 种敌人」，标题页「小窝换装」按钮在 6 场景胶囊后换至第二行。
- **测试覆盖与校验**：扩展 [`tests/meta.test.ts`](tests/meta.test.ts)、[`tests/wardrobe-and-titles.test.ts`](tests/wardrobe-and-titles.test.ts) 与 [`tests/polaroid.test.ts`](tests/polaroid.test.ts)；全套 **41 文件 / 219 项用例**、`npm run typecheck` 与 `npm run build` 全部通过。
- **隐私检查**：仓库与 `docs/` 内零 `.jpg/.jpeg/.heic/.heif/.bmp/.webp` 原始照片文件，`public/assets/sprites/` 精确维持 **`40`** 项、`public/assets/icons/` 精确维持 **`5`** 项。
- **下一轮建议**：推进阶段十四第三项——新增局内「连击评级联动挑战」与高阶成就徽章（S/SS/喵星传说达成里程碑、冲刺取消拍大师、晴雪温泉巡礼者），扩展玩具箱至 12 件，并顺手对齐称号墙「六冠制霸者 / 全 11 种敌人」文案。

## 2027-01-02 18:04（北京时间）· v0.49.0 第 6 位高阶多阶段 Boss「晴雪温泉机械狸猫 T-VI」与「六冠至尊」奖励体系（阶段十四启动）

- **本次目标**：正式开启阶段十四第一项——上线 **第 6 位高阶多阶段 Boss「晴雪温泉机械狸猫 T-VI（`boss_onsen_tanuki`）」**（对应第 6 套主题 `onsen` 晴雪露台温泉角，W30/60… 第六轮压轴）、`384×64` 六帧精灵表与 `20×20` 严格对称徽章、三段招牌招式（**柚子爆弹阵 / 竹筒水炮齐射 / 温泉雾隐冲阵二阶段**）及全链路 **「六冠至尊」** 奖励体系，全端版本号对齐 **`v0.49`** / **`v0.49.0`**。
- **精细像素 Boss 精灵与徽章资产（[`scripts/generate_sprites.py`](scripts/generate_sprites.py)）**：
  - 新增 **`boss_onsen_tanuki_sheet.png`（`384×64`，`5005` 字节）** 与 **`boss_onsen_icon.png`（`20×20`，`508` 字节）**，精灵清单精确由 `38` 项扩至 **`40`** 项（`docs/sw.js` 自动预缓存 **`50`** 项约 **`903 KB`**）；
  - 经两轮透明棋盘底 `4×`/`12×` 放大目检精雕：圆润桶形暖栗桧木铁甲与古铜双箍、双脚桧木雪屐错落迈步、**青翠双肩竹筒水炮**（蓄力态加粗高扬聚水）、**青海波青花瓷肚炉与漂浮金柚核**、经典深炭狸猫眼罩、高扬条纹机关大尾与头顶粉条纹白手巾卷+变身竹叶；二阶段 **`温泉雾隐态!`** 在黑描边外侧错落飘出柔和冰青岚云与雪星，保留腰带铆钉清晰度并让肚炉呈现赤金沸浪镶冰青波弧；`20×20` 徽章严格按 `9.5` 中心镜像对称留边不平切。
- **三段招牌 AI、特效音效与「六冠至尊」全链路升级**：
  - [`src/game/types.ts`](src/game/types.ts)、[`src/game/arena.ts`](src/game/arena.ts) 与 [`src/game/simulation.ts`](src/game/simulation.ts)：`ENEMY_TEMPLATES` 接入 `boss_onsen_tanuki`（W30 首战 `2232 HP` / 温和封顶伤害 `26`），`buildWaveQueue` 升级 6 Boss × 6 主题 1:1 轮换；实现 **`yuzu_bomb`**（金柚靶圈轰炸损箱伤人+水雾环弹，蓄力重击可打断）、**`bamboo_cannon`**（`154px` 青碧高压扇形预警与高速连射，蓄力重击可打断）、**`onsen_mist`**（半透明岚雾瞬闪滑行位移，二阶段显形释放双环螺旋青/金水雾弹）；顺手修复 `simulation.ts` 中 `boss_rush` 旧版硬编码 `1/3` / `O-IV` 横幅为 `BOSS_RUSH_ORDER` 单源派生；
  - [`src/audio/sfx.ts`](src/audio/sfx.ts) 新增 **`boss_yuzu`**、**`boss_water`** 与 **`boss_mist`** 三组芯片风 Boss 音效；[`src/render/renderer.ts`](src/render/renderer.ts) 接入全部预警图形、雾隐 `0.56` 半透明滑行渲染与单/双人顶栏 T-VI 血条横幅（并顺手补齐单人血条 `E-X` 分支颜色）；
  - [`src/game/codex.ts`](src/game/codex.ts) 与 [`src/game/meta.ts`](src/game/meta.ts)：Boss 图鉴扩至 **`6`** 位、全敌图鉴扩至 **`11`** 种，新增 T-VI 永久奖励 **「柚子暖汤徽章」（开局双猫闪避冷却额外 `-8%`，已接入实战冷却公式）** 与全制霸 **「六冠至尊徽章」**；
  - [`src/game/modes.ts`](src/game/modes.ts)、[`src/game/daily.ts`](src/game/daily.ts)、[`src/game/micro-challenges.ts`](src/game/micro-challenges.ts)、[`src/game/toybox.ts`](src/game/toybox.ts) 与 [`src/game/move-encyclopedia.ts`](src/game/move-encyclopedia.ts) 全量接入 `T-VI`（Boss 连战升级为 **6 场六冠决战 `+75` 罐**、微挑战三星总上限升至 **`18★`**）；
  - [`src/game/skit.ts`](src/game/skit.ts) 与 [`src/game/skit-codex.ts`](src/game/skit-codex.ts) 新增第 **21** 段小剧场 **`boss_ko_onsen`（「湿哒哒的柚子皮」）**，总台词升至 **`42` 句**；
  - [`src/game/custom-room.ts`](src/game/custom-room.ts) 升级协议至 **`MC3-XXXXXX-XXXXXX-XXXXXX`**（支持 `0–6` 位有序 Boss 与尾位补零防篡改校验，**严格保留 `MC2-` / `MC1-` 只读无损向后兼容**），预设升级「六王极难（W30 晴雪温泉）」。
- **实机无头浏览器目检与两轮排版精雕（`1280×720`）**：
  - 经 Headless Chrome CDP 全面核验并修复首轮目检发现的 2 处细节：将 `.moves-boss-grid` 由 `3×2`（内层滚动截断第二行）升级为 **`6` 列单行**（`.archive-panel` 微扩至 `988px`），将 `.cr-code-input` 由 `196px` 加宽至 **`222px`** 完整容纳 24 字符 `MC3-` 短码零裁切；
  - 同步优化 Boss 图鉴为 **`2×3`** 对称满版、剧情图鉴 21 部为 **`7×3`** 满版无空格、自定义房 Boss 栏为 **`6` 列单行**，全界面 **控制台 0 报错**。
- **测试覆盖与校验**：新增 [`tests/boss-onsen.test.ts`](tests/boss-onsen.test.ts)（4 项测试，覆盖 W30/W60 轮换、竹筒水炮轻重击打断、柚子爆弹与二阶段雾隐冲阵、半血转阶段、`-8%` 闪避冷却实战验证与六冠至尊），同步更新 15 组既有测试预期；全套 **41 文件 / 218 项用例**、`npm run typecheck` 与 `npm run build` 全部通过。
- **隐私检查**：仓库与 `docs/` 内零 `.jpg/.jpeg/.heic/.heif/.bmp/.webp` 原始照片文件（`0`），`public/assets/sprites/` 精确为 **`40`** 项、`public/assets/icons/` 精确维持 **`5`** 项。
- **下一轮建议**：推进阶段十四第二项——扩展「晴雪温泉」专属小窝装扮「桧木暖汤窝」与双猫温泉浴衣/柚子头饰限定配饰（同步接入拍立得合照与头像叠层）。

## 2027-01-02 16:52（北京时间）· v0.48.0 第 6 套竞技场主题「晴雪露台温泉角」、桧木柚子汤桶、`雪霁暖汤曲` BGM 与第 20 段小剧场（阶段十三收官）

- **本次目标**：完成阶段十三第四项（收官项）——上线 **第 6 套精细像素竞技场主题「晴雪露台温泉角（`onsen`）」**、专属冬季可互动像素道具 **`onsenTub`（桧木柚子汤桶）**、原创芯片风 BGM **《雪霁暖汤曲》** 及第 20 段双猫开场小剧场 **`intro_onsen`**（剧情图鉴升级 **`5×4` 满版对称 20 格**），规划 **阶段十四** 路线图，全端版本号对齐 **`v0.48`** / **`v0.48.0`**。
- **精细像素场景与道具资产亮点**：
  - [`scripts/generate_sprites.py`](scripts/generate_sprites.py) 将 `props_sheet.png` 由 `416×48` 扩展至 **`480×48`**（`5735` 字节），新增 **`onsenTub` 完整态（`416,16,32,32`）与裂纹泄泉破损态（`448,16,32,32`）**；经三轮 `12×` 棋盘底放大目检精雕：4 层暖桧木竖板接缝、双古铜桶箍、前沿木包边 3D 盛水凹陷、漂浮金柚与水面涟漪白弧、粉条纹折叠温泉手巾、底部薄雪衬底及描边外柔雾蒸汽；破损态挖空左侧豁口并分离飞散木屑避免黑边粘连；
  - [`src/render/arena-cache.ts`](src/render/arena-cache.ts) 新增 **`drawOnsenBackground`**（4×4 Bayer 冬日晴空、雪冠主峰与常青雪松雪帽、金棕编织竹垣软雪枕、倒角鹅卵石与碧青露天石砌汤槽、竹制引泉筒、雪见灯笼与清晰「ゆ」靛蓝双片暖帘、温润中暗桧木露台地板、四角手工柔雪枕、藏青青海波纹温泉地毯与斜射冬日光柱）；
  - [`src/render/renderer.ts`](src/render/renderer.ts) 新增 **`drawOnsenTerraceAndLights`** 与 **`drawOnsenSnowAndSteam`**（晴空浮云、汤池波光与双颗摇曳金柚、竹筒滴水、升腾白雾、灯笼暖光晕与斜飘雪花/钻石星尘微光，完整兼容 `reduceFlash`）。
- **互动机制、原创 BGM 与剧情图鉴联动**：
  - 扩展 [`src/game/types.ts`](src/game/types.ts)、[`src/game/arena.ts`](src/game/arena.ts)、[`src/game/simulation.ts`](src/game/simulation.ts) 与 [`src/game/meta.ts`](src/game/meta.ts)：`ARENA_THEME_ORDER` 升至 6 套（无尽/每日每 5 波循环 `W26–W30` 切入晴雪温泉，老档 `bestWave >= 26` 自动补录访问记录）；`onsenTub`（`28 HP`）轻蹭晃动飘出热雾与水花，击破触发 **`onsen_splash`** 音效与独特 **「暖汤驱寒」** 双效温补（未满血回复 **`+4 HP`**、同时回复 **`+12` 能量** 与 **`1.2s` 暖身节奏**，掉落偏向 `40%` 鱼干 / `35%` 罐头 / `25%` 猫薄荷）；
  - [`src/audio/bgm-patterns.ts`](src/audio/bgm-patterns.ts) 与 [`src/audio/sfx.ts`](src/audio/sfx.ts) 新增第 8 首原创芯片风乐曲 **《雪霁暖汤曲》**（G 大调五声 `108 BPM`，钟琴三角波主旋律 + 正弦八音盒雪花琶音 + `5200Hz` 柔和通透滤波）及 **`onsen_splash`** 音效；
  - [`src/game/skit.ts`](src/game/skit.ts) 与 [`src/game/skit-codex.ts`](src/game/skit-codex.ts) 新增第 20 段开场小剧场 **`intro_onsen`（「柚子暖汤与湿肉垫」）**，总台词达 **`40` 句**；[`src/ui/overlay.ts`](src/ui/overlay.ts) 与 [`src/styles.css`](src/styles.css) 将剧情图鉴重构为 **`5×4` 满版对称 20 格** 并将句数统计整合至顶栏副标。
- **实机无头浏览器目检与两轮精雕**：通过 Headless Chrome CDP 在 `1280×720` 下核验 **标题页**（`v0.48`，**6 枚场景胶囊单行齐平 `pillRows: 1`**，`panelH: 536 === 536`）、**剧情图鉴**（**9 枚页签单行 `tabRows: 1`**，`剧情 (0/20)` `panelH: 654 === 654` 零滚动）与 **晴雪温泉实战**，并据此完成四角柔雪枕、鹅卵石倒角与「ゆ」暖帘字形精雕复测，控制台 **0 报错**。
- **全端版本同步与 SW 预缓存**：`package.json`、`index.html`、`src/ui/overlay.ts`、`src/render/renderer.ts`、`src/render/compare-chart.ts`、`src/render/polaroid-card.ts`（同步补充 `onsen` 相纸衬底色板）、`src/render/share-card.ts` 与 `README.md` 统一对齐至 **`v0.48`** / **`v0.48.0`**（`docs/sw.js` 刷新为 **`meow-arena-precache-v0.48.0-7f7af7dbfb`**，预缓存 **48** 项约 **886 KB**）。
- **测试覆盖与校验**：扩展 [`tests/themes.test.ts`](tests/themes.test.ts)、[`tests/arena-interactions.test.ts`](tests/arena-interactions.test.ts)、[`tests/audio.test.ts`](tests/audio.test.ts)、[`tests/skit.test.ts`](tests/skit.test.ts) 与 [`tests/skit-codex.test.ts`](tests/skit-codex.test.ts)；全套 **40 文件 / 214 项用例**、`npm run typecheck` 与 `npm run build` 全部通过。
- **隐私检查**：仓库与 `docs/` 内零 `.jpg/.jpeg/.heic/.heif/.bmp/.webp` 原始照片文件，`public/assets/sprites/` 维持精确 **38** 项、`public/assets/icons/` 维持精确 **5** 项。
- **下一轮建议**：开启阶段十四第一项——新增第 6 位高阶多阶段 Boss「晴雪温泉机械狸猫 T-VI」（对应 `onsen` 主题，含柚子爆弹、竹筒水炮与温泉雾隐二阶段）及「六冠至尊」奖励体系。

## 2027-01-02 16:07（北京时间）· v0.47.0 进阶连招「冲刺取消拍」与局内连击评级（C→B→A→S→SS→喵星传说）实时浮动徽记

- **本次目标**：推进阶段十三第三项——上线 **进阶连招机制「冲刺取消拍（含 Haru 凌空取消 / Chuyi 疾影取消）」** 与 **局内连击评级（`C → B → A → S → SS → 喵星传说`）实时浮动像素徽记**，配合专属像素粒子、芯片风节拍音效及结算战报摘要，全端版本号对齐 **`v0.47`** / **`v0.47.0`**。
- **核心纯逻辑模块（[`src/game/combo-style.ts`](src/game/combo-style.ts)）**：
  - 零 DOM / Canvas 依赖，集中定义六档评级阶梯与单源常量：`COMBO_EXPIRE_TIME = 3.2s`、`C(3) → B(8) → A(15) → S(25) → SS(40) → 喵星传说(60)`（击杀分数倍率温和递增 `×1.00`→`×1.45`、双猫协同获取递增 `×1.00`→`×1.30`）；
  - 定义冲刺取消拍核心参数：`DASH_CANCEL_WINDOW = 0.62s`、`DASH_CANCEL_FOLLOW_WINDOW = 0.78s`、常规取消返还 **`25%`** / 凌空取消返还 **`32%`** 闪避冷却、节拍追击 **`+22%` 伤害 / `+35%` 切入突进 / `+1` 额外连击**（`0.9×` 攻速微提）；
  - 提供 `resolveComboRank`、`getComboRankProgress`、`updateComboStyleRank`、`clearActiveComboRank`（保留 `peakRank`）、`tickComboStyleTimers`、`getDashCancelLabel` 与 `formatComboRankBanner`。
- **模拟层与双人/道场隔离（[`src/game/types.ts`](src/game/types.ts)、[`src/game/simulation.ts`](src/game/simulation.ts)）**：
  - 为 `PlayerState` 新增独立 `dashCancelTimer` / `attackCancelBoost` / `dashCancelChain`（双人同屏合作模式 P1/P2 互不干扰），为 `GameState` 新增 `comboStyle`，并在开新局、训练道场与重置、自定义房、微挑战与返回标题处完整初始化/清理；
  - 命中后摇期间按下闪避触发 **「冲刺取消拍」**（Haru 三段双黑后爪蹬踢或蓄力重击触发 **`凌空取消!`** / Chuyi 触发 **`疾影取消!`** / **`星跃取消!`**），保留并延长连招段位接续（`1→闪→2→闪→3` 无缝衔接），返还冷却并赠送少量能量 `+4` / 协同 `+3`；
  - 取消拍窗口内再次出招即消耗窗口打出 **「节拍连击!」** 强化追击（Haru/Chuyi 均享受伤害、突进与额外连击/能量收益）；连击跨阶触发递增音量升阶音色，达到 `S / SS / 喵星传说` 迸发四角像素菱星庆祝与跳字，受击或衰减过期后保留 `peakRank` 供结算回顾。
- **像素特效、音效与街机 HUD（[`src/audio/sfx.ts`](src/audio/sfx.ts)、[`src/render/particles.ts`](src/render/particles.ts)、[`src/render/renderer.ts`](src/render/renderer.ts)）**：
  - 新增芯片风音效 **`dash_cancel`**（干脆上挑切音）与 **`combo_rank_up`**（三连上行泛音）；新增 **`dash_cancel_ring`**（倾斜双层扩散环 + 4 枚旋绕菱星）与 **`combo_beat_star`**（四角像素菱星）特效；
  - 在 `drawHud` 与 `drawCoopHud` 上线 **`drawComboStyleBadge`**：右侧整数坐标对齐复古斜角徽记（展示评级色块、`N HIT`、中文短称号、顶部升阶细条与底部衰减倒计时条），`喵星传说` 专属迷你像素皇冠与角落微星，自动避让 Boss 血条与词缀徽章（有 Boss 词缀时平滑下移），兼容 `reduceFlash`；取消拍窗口期间在徽记下方与猫咪脚下同步呈现实景节拍提示条与椭圆环。
- **界面与全端版本同步**：
  - 更新 [`src/ui/overlay.ts`](src/ui/overlay.ts)：结算战报「最高连击」旁显示本局 `peakRank` 彩色徽标，指标条增加 `取消拍` 次数统计；「招式百科」顶部速览条补充 **`后摇闪避=取消拍`** 提示；
  - `package.json`、`index.html`、`src/ui/overlay.ts`、`src/render/renderer.ts`、`src/render/compare-chart.ts`、`src/render/polaroid-card.ts`、`src/render/share-card.ts` 与 `README.md` 统一对齐至 **`v0.47`** / **`v0.47.0`**（`docs/sw.js` 自动刷新为 **`meow-arena-precache-v0.47.0-f65657b8e1`**，预缓存 **48** 项约 **875 KB**）。
- **测试覆盖与校验**：新增 [`tests/combo-style.test.ts`](tests/combo-style.test.ts)（4 项测试，覆盖六档阈值/单调倍率/进度与峰值保留、命中后摇取消与 `+22%` 追击额外连击、Haru 三段蹬踢 `凌空取消!` 与 `32%` 冷却返还、跨过 60 阶升至 `喵星传说` 及断连保留、道场重置与双人 P2 独立取消窗）；全套 **40 文件 / 212 项用例**、`npm run typecheck`、`npm run build` 全部通过（注：本次测试编写中通过先等待 `hitstopTimer` 结束并保持远处靶怪避免自动清波暂停衰减计时，精准确认了模拟层时间轴行为）。
- **隐私检查**：仓库与 `docs/` 内零 `.jpg/.jpeg/.heic/.heif/.bmp/.webp` 原始照片文件（`PHOTO_COUNT=0`），`public/assets/sprites/` 精确维持 38 项、`public/assets/icons/` 精确维持 5 项。
- **下一轮建议**：推进阶段十三第四项——新增第 6 套竞技场主题「晴雪露台温泉角」与对应冬季限定可互动像素道具与芯片风 BGM。

## 2027-01-02 15:01（北京时间）· v0.46.0 「双猫羁绊剧情图鉴」页签（19 段全收录 + 实时剧场重温与连播）

- **本次目标**：推进阶段十三第二项——在「喵星档案」新增第 9 枚单行页签 **「剧情 (X/19)」**，完整收录全部 **19 部** 双猫对话气泡小剧场（**开场 9 / Boss 击败 5 / 凯旋 5**），提供带打字机与芯片风语音滴答音的「双猫羁绊剧场舞台」、分类筛选、未收录悬念保护与「连播已收录」体验，全端版本号对齐 **`v0.46`**。
- **核心纯逻辑模块与独立存储（[`src/game/skit-codex.ts`](src/game/skit-codex.ts)）**：
  - 零 DOM / Canvas 依赖，与 `SKIT_SCRIPTS` 严格 1:1 键集合对齐，集中管理 19 部剧目的中文短标题、触发分类、标签、强调色与解锁提示；
  - 采用独立持久化键 `meow-arena-skit-codex-v1`（不改动/不污染 `meow-arena-meta-v1`），提供 `normalizeSkitCodex`、`recordSkitSeen`（幂等）、`countSeenSkits`、`filterSkitCodexIds`、`buildSkitPlaylist`、`formatSkitCodexSummary`、`getSkitDialogueStats`、`getSkitCodexSignature` 及单源情绪角标 helper `getSkitMoodBadge`；
  - 新增 `syncSkitCodexFromProgress` 老存档静默补发机制，启动时仅根据既有主题、Boss 击破与挑战模式/无伤/均衡胜利纪录补录对应条目，绝不虚发猫罐头或剧透未体验剧目。
- **模拟层、音频与沙盒隔离**：
  - 扩展 [`src/game/types.ts`](src/game/types.ts)（新增 `SkitCodexData` 与 `GameState.skitCodex`）与 [`src/game/simulation.ts`](src/game/simulation.ts)（新增 `setSkitCodex` / `syncGameSkitCodex`，在非沙盒开局、`boss_ko` 与凯旋三处自动收录——即使设置关闭气泡弹窗也静默收录；`startCustomRoom`、`startTrainingDojo` 与 `startMicroChallenge` 严格保持零污染隔离）；
  - 扩展 [`src/audio/sfx.ts`](src/audio/sfx.ts) 新增 `playSkitBlip(speaker)` 独立试播入口，在 [`src/main.ts`](src/main.ts) 接入按签名脏检查持久化至 `localStorage` 与 `onPlaySkitBlip` 回调。
- **像素剧场 UI 与两轮实机目检精雕**：
  - 在 [`src/ui/overlay.ts`](src/ui/overlay.ts) 与 [`src/styles.css`](src/styles.css) 新增第 9 枚单行页签 **`剧情 (X/19)`**（`.archive-panel` 微扩至 `946px` 并紧凑排布，保持 **9 枚页签严格单行齐平**），上部构建实时换肤/配饰同步的 **「双猫羁绊剧场舞台」**（轻量 `40ms` 定时器仅增量刷新舞台节点零整页闪烁，支持上句/补全/下句/重播/换段/`♪ 滴答` 试音开关与 `连播已收录`），下部呈 **`5×4` 对称 20 格矩阵**（第 20 格嵌入 `羁绊档案` / `★ 默契满格 100%` 统计卡：`Haru 19句 · Chuyi 19句`），并统一局内 `syncSkitDom` 复用 `getSkitMoodBadge`；
  - 经 Headless Chrome CDP 在 `1280×720` 下实机核验并完成精雕（将原生 emoji 喇叭替换为复古字符 `♪ 滴答` / `× 静音`，为空舞台头像对齐 `56×56` 尺寸，为 19/19 进度条新增满格鎏金渐变）：**标题页** `v0.46`（`536 === 536`）、**剧情图鉴 9 页签** `tabRows: 1`、**`panelH: 590 === 590`**、**`bodyH: 433 === 433` 零滚动溢出**，并核验 Haru 冰蓝气泡态与 Chuyi 暖琥珀金 `吼!` 狮吼发言态，控制台 **0 报错**。
- **全端版本同步**：`package.json`、`index.html`、`src/ui/overlay.ts`、`src/render/renderer.ts`、`src/render/compare-chart.ts`、`src/render/polaroid-card.ts`、`src/render/share-card.ts` 与 `README.md` 统一对齐至 **`v0.46`** / **`v0.46.0`**（`docs/sw.js` 自动刷新为 **`meow-arena-precache-v0.46.0-f0843f572b`**，预缓存 **48** 项约 **865 KB**）。
- **测试覆盖与校验**：新增 [`tests/skit-codex.test.ts`](tests/skit-codex.test.ts)（4 项测试，覆盖 19 部单源对齐与统计/情绪标签、规范化清洗与连播列表、老存档静默补发无剧透、模拟层自动收录与沙盒零污染隔离）；全套 **39 文件 / 208 项用例**、`npm run typecheck`、`npm run build` 全部通过。
- **隐私检查**：仓库与 `docs/` 内零 `.jpg/.jpeg/.heic/.heif/.bmp/.webp` 原始照片文件，零新增外部图片资产，`public/assets/sprites/` 精确维持 38 项、`public/assets/icons/` 精确维持 5 项。
- **下一轮建议**：推进阶段十三第三项——新增进阶连招机制「空中/冲刺取消拍」与局内连击评级（C→B→A→S→SS→喵星传说）实时浮动徽记。

## 2027-01-02 13:49（北京时间）· v0.45.0 PWA 离线清单（`manifest.webmanifest`）与 Service Worker 静态资源缓存（阶段十三启动）

- **本次目标**：正式开启阶段十三第一项——为《喵星竞技场》上线完整 **Progressive Web App（PWA）离线直玩与桌面快捷安装能力**：生成 5 枚原生整数像素应用图标，配置 `public/manifest.webmanifest` 与构建期自动生成的哈希化 `docs/sw.js`，提供零打扰的新版本更新提示与「⚙ 设置」离线状态管理栏，全端版本号对齐 **`v0.45`**。
- **精细像素 PWA 应用图标与隐私红线（[`scripts/generate_pwa_icons.py`](scripts/generate_pwa_icons.py)）**：
  - 严格仅基于仓库内已像素化的 `haru_portrait.png` 与 `chuyi_portrait.png`（裁掉外缘 2px 边框保留 `60×60` 无损主体与完整耳尖毛簇）生成，存放在独立目录 `public/assets/icons/`，保持 `public/assets/sprites/` 精确 **38** 项清单不受影响，绝不接触 `D:/other/cat` 任何原始照片；
  - `icon-512.png`（`512×512`，`any`）：`128×128` 复古暖木抖动母版精确 **`4×`** 整数放大，镶嵌 1:1 无损双猫头像、鎏金双层像素外框、共鸣星辉与居中爱心底座；
  - `icon-192.png`（`192×192`，`any`）：同母版最近邻清晰缩放输出；
  - `icon-maskable-512.png`（`512×512`，`maskable`）与 `apple-touch-icon.png`（`180×180`）：`170×170` 满铺暖木母版按 **`3×`** 精确放大（补 1px 深底成 `512×512`），双猫四角距中心 `201.2px < 204.8px`，严格落在 Android 80% 圆形安全区内零裁切零失真；
  - `favicon-32.png`（`32×32`）：手工对称绘制 `12×12` 双猫迷你像素头像，修复首版缩略眼部不对称细节。
- **Manifest、自动 Service Worker 管线与纯逻辑模块**：
  - 新增 [`public/manifest.webmanifest`](public/manifest.webmanifest)（`id`/`start_url`/`scope` 严格指向 `/meow-arena/`，`display: "standalone"`，深咖 `#1b130f` 主题色），并在 [`index.html`](index.html) 挂载 `%BASE_URL%` 清单、`apple-touch-icon`、`favicon-32` 与 `theme-color` 元信息；
  - 新增 [`scripts/generate-sw.mjs`](scripts/generate-sw.mjs) 并挂载至 `package.json` `postbuild`：构建期强制校验 `manifest.webmanifest` 路径、图标文件存在性与 PNG 二进制头尺寸，拦截任何禁止照片后缀（隐私红线），计算 SHA-256 确定性哈希生成自包含 `docs/sw.js`（当前缓存键 **`meow-arena-precache-v0.45.0-df99dd7e7e`**，预缓存 **48** 项静态资源约 **841 KB**）；
  - 缓存策略：页面导航 `Network-First`（在线即拿新版、断网无缝回退缓存 `index.html`），带哈希 JS/CSS、38 张精灵表、5 枚图标与清单 `Cache-First`（对精灵与图标启用 `ignoreSearch` 兼容 `?retry=1`）；仅在首次无控制器安装时自动 `skipWaiting()`，后续更新静默等待用户点击刷新以免中断对局，激活时自动清理过期 `meow-arena-precache-*` 缓存；
  - 新增零 DOM 依赖纯逻辑模块 [`src/game/pwa.ts`](src/game/pwa.ts) 与浏览器控制器 [`src/ui/pwa-controller.ts`](src/ui/pwa-controller.ts)（仅在生产构建且安全上下文注册 SW，支持 `beforeinstallprompt`/`appinstalled`/`online`/`offline` 监听与 `MessageChannel` 读取缓存项数元数据）。
- **UI 集成、实机目检与排版精雕**：
  - 在 [`src/ui/overlay.ts`](src/ui/overlay.ts) 与 [`src/styles.css`](src/styles.css) 为「⚙ 设置」弹窗底部新增 `.pwa-settings-bar`（实时展示 **`离线已就绪` / `离线直玩中` / `有新版本` / `桌面已安装`** 徽章、缓存版本与资源数、`检查更新`/`立即更新` 与 `安装到桌面` 按钮），并在右下角音频栏预留默认隐藏的 **`↻ 新版就绪`** 快捷更新按钮；
  - 经 Headless Chrome CDP 在 `1280×720` 下实机核验：`swState: "activated"`、`cachedCount: 48`、`manifestOk: true`、标题页 `v0.45`（`536 === 536`）、设置弹窗 **`离线已就绪 · v0.45.0 · 48项`** 且捕获到 **`安装到桌面`** 按钮，控制台 **0 报错**；依据首轮截图将设置弹窗从 `641/669`（28px 纵向溢出）紧凑收至 **`608 === 608` 零滚动条**。
- **全端版本同步**：`package.json`、`index.html`、`src/ui/overlay.ts`、`src/render/renderer.ts`、`src/render/compare-chart.ts`、`src/render/polaroid-card.ts`、`src/render/share-card.ts` 与 `README.md` 统一对齐至 **`v0.45`** / **`v0.45.0`**。
- **测试覆盖与校验**：新增 [`tests/pwa.test.ts`](tests/pwa.test.ts)（5 项纯逻辑测试，覆盖缓存键命名与旧键清理、路径规整与注册守卫、请求策略路由、全部状态徽章优先级及独立运行态；修复 `formatPwaStatusBadge` 中 `updateAvailable` 优先于离线直玩态的细节问题）；全套 **38 文件 / 204 项用例**、`npm run typecheck`、`npm run build`（含 `postbuild` manifest/PNG 校验与 SW 生成）全部通过。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.heif/.bmp/.webp` 原始照片文件（`PHOTO_COUNT=0`），`public/assets/sprites/` 精确维持 38 项、`public/assets/icons/` 新增 5 枚程序化像素图标。
- **下一轮建议**：推进阶段十三第二项——新增「双猫羁绊剧情图鉴」页签（收录全部开场/Boss 击败/凯旋双猫小剧场与一键重温）。

## 2027-01-02 12:47（北京时间）· v0.44.0 游戏内「成就里程碑弹窗」与离线静态资源预加载进度动画（阶段十二收官）

- **本次目标**：完成阶段十二第四项（收官项）——上线 **游戏内右上角「成就里程碑弹窗」队列与 5/10/15/19 里程碑进度阶梯**，以及 **零外部依赖首屏秒开的离线静态资源预加载进度动画**，并规划阶段十三路线图，全端版本号对齐 **`v0.44`**。
- **离线静态资源预加载进度动画亮点**：
  - 新增零 DOM / Canvas 依赖的纯逻辑模块 [`src/game/preload.ts`](src/game/preload.ts)：按「完成数量 `35%` + 估算字节 `65%`」双权重平滑计算单调不回退进度（未全量就绪前封顶 `99%`），提供阶段双猫幽默文案（唤醒竞技场 → Haru 磨黑爪垫 → Chuyi 蓬松狮鬃 → 摆纸箱小鱼干 → 校准音轨 HUD → 双猫就绪）、可读字节格式化与完成摘要；
  - 重构 [`src/render/assets.ts`](src/render/assets.ts)：建立单源真理清单 `SPRITE_ASSET_MANIFEST`（精确收录全部 **38 项** 静态 PNG 与字节参考体积，并经脚本校验与磁盘文件 100% 1:1 匹配），扩展 `loadSpriteAssets(options)` 支持实时 `onProgress` 上报、单资源自动短延迟重试（默认最多 1 次）与 `img.decode()` 异步解码兜底，保持无参调用完全向后兼容；
  - 升级 [`index.html`](index.html)、[`src/main.ts`](src/main.ts) 与 [`src/styles.css`](src/styles.css)：内置零外部图片依赖的内联关键样式与纯像素 SVG 双猫（Haru 银霜/黑爪垫 & Chuyi 狮鬃/耳尖毛簇）跃动加载卡片、斜纹双色条纹进度条、小鱼干游标、字节/项数读数及加载异常友好「重试加载」态；极速本地缓存下保留短促满格确认后再平滑淡出移除，并完整兼容 `reduceFlash` 与 `prefers-reduced-motion`。
- **游戏内「成就里程碑弹窗」核心机制与交互亮点**：
  - 新增零 DOM / Canvas 依赖的纯逻辑模块 [`src/game/milestone-toast.ts`](src/game/milestone-toast.ts)：定义 **`5` 铜爪里程碑 / `10` 银霜里程碑 / `15` 金鬃里程碑 / `19` 喵星大满贯** 四档关键节点，提供批次反推基数精准匹配里程碑、单会话 `seenIds` 去重、队列积压（`≥2` 待播）自动压缩停留加速轮播、滑入→停留→滑出时间轴、手动点击立即收起切换及零存档污染的 **「试播弹窗」** 预览入口；
  - 扩展 [`src/game/types.ts`](src/game/types.ts)（新增 `GameState.milestoneToasts`）与 [`src/game/simulation.ts`](src/game/simulation.ts)：在 `checkAndUnlockAchievements`（严格位于 `isSandboxRun` 隔离守卫之后）自动入队新解锁成就；在 [`src/main.ts`](src/main.ts) 渲染循环以真实 `elapsed` 推进 `advanceMilestoneToasts`，确保暂停/选卡/结算期间仍流畅自动消散；
  - 扩展 [`src/ui/overlay.ts`](src/ui/overlay.ts) 与 [`src/styles.css`](src/styles.css)：挂载独立 `milestone-toast-slot`（避开顶栏 HUD、居中 Boss 血条、底部对话气泡与右下混音坞/事件胶囊/DPS 浮窗），复用 `achievements_sheet.png` 原生 `2×` 整数放大图标与罐头图标，停留期间仅就地更新底部倒计时条宽度零抖动；并在 `喵星档案 → 成就` 页签增加紧凑 **`5/10/15/19` 里程碑进度阶梯条** 与 **`试播弹窗`** 按钮。
- **全端版本同步**：`package.json`、`index.html`、`src/ui/overlay.ts`、`src/render/renderer.ts`、`src/render/compare-chart.ts`、`src/render/polaroid-card.ts`、`src/render/share-card.ts` 与 `README.md` 统一对齐至 **`v0.44`** / **`v0.44.0`**。
- **测试覆盖与校验**：新增 [`tests/preload-and-milestone.test.ts`](tests/preload-and-milestone.test.ts)（7 项测试，覆盖双权重单调进度/失败封顶/摘要文案、38 项清单完整性、5/10/15/19 反推匹配与去重、完整时间轴/积压加速/点击关闭、试播零污染、模拟层真实击杀触发/暂停消散/自定义房零触发隔离）；全套 **37 文件 / 199 项用例**、`npm run typecheck`、`npm run build` 全部通过，且磁盘精灵清单核对 **`MANIFEST_EXACT_MATCH=38`**。
- **版本与路线图**：`package.json` 升至 `0.44.0`，同步更新 [`docs/ART_BIBLE.md`](docs/ART_BIBLE.md)、[`README.md`](README.md) 与 [`ROADMAP.md`](ROADMAP.md)（**阶段十二全部完成**，规划 **阶段十三：跨主题探索、猫爪连招深度与长期可玩性**）。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp/.bmp` 原始照片文件（`PHOTO_COUNT=0`），严格未接触/未复制 `D:/other/cat` 内任何素材。
- **下一轮建议**：开启阶段十三第一项——新增 PWA 离线清单（`manifest.webmanifest`）与 Service Worker 静态资源缓存，实现真正的断网直玩体验。

## 2027-01-02 11:50（北京时间）· v0.43.0 双猫第 4 款限定配色皮肤、雨夜咖啡窝与冬日红白围巾

- **本次目标**：推进阶段十二第三项——新增 **Haru「拿铁奶霜（`latte_cream`）」** 与 **Chuyi「冬雪可可（`winter_cocoa`）」** 第 4 款限定配色皮肤、第 5 套主题限定小窝装扮 **「雨夜咖啡窝（`cafe_nook`）」** 与第 10 款季节限定像素颈饰 **「冬日红白围巾（`winter_scarf`）」**，同步升级「小窝皮肤」与「配饰称号」满版对称网格并全端版本对齐 **`v0.43`**。
- **像素美术与精灵资产亮点**：
  - 在 [`scripts/generate_sprites.py`](scripts/generate_sprites.py) 扩展三张资产表并经两轮放大棋盘底目检精雕：
    - `nest_decor_sheet.png`（`192×40` → **`240×40`**，5 套 `48×40`）：帧 4 **`cafe_nook`（雨夜咖啡窝）** 收紧底层圆垫半径修复底部轮廓平切，提亮肉桂烘边与深烘格子桌布形成层次分离，中央点缀两层实心拉花爱心，左配迷你奶油陶瓷热拿铁杯（柔雾白热气独立绘于黑轮廓外侧），右配黄铜小台灯；
    - `accessories_sheet.png`（`144×16` → **`160×16`**，10 枚 `16×16`）与 `accessories_portrait_sheet.png`（`576×64` → **`640×64`**，10 枚 `64×64`）：索引 9 **`winter_scarf`（冬日红白围巾）** 采用经典红白斜条粗针织纹理、双束奶油白流苏与深莓棕轮廓线，移除左侧多余 2px 杂点，并接入 Chuyi 大哈欠狮吼帧自动下移避嘴锚点；
  - 在 [`src/render/skin-palette.ts`](src/render/skin-palette.ts) 新增精准色板 LUT 重映射：Haru **`latte_cream`**（燕麦奶霜 + 烘烤摩卡毛尖 + 晴空冰蓝眼，严格保留深炭黑后爪垫）与 Chuyi **`winter_cocoa`**（醇厚热可可虎斑 + 雪白棉花糖狮鬃 + 暖灯金蜜眼，严格保留黑色猞猁耳尖毛簇）。
- **核心数据、渲染与界面精雕**：
  - 扩展 [`src/game/types.ts`](src/game/types.ts)、[`src/game/meta.ts`](src/game/meta.ts) 与 [`src/render/accessory-anchors.ts`](src/render/accessory-anchors.ts)：为 `CatSkinDef` / `NestDecorDef` 增加可选 `seasonLabel` / `seasonAccent` 角标字段，配置 **拿铁奶霜（`70` 罐 / 咖啡限定）**、**冬雪可可（`70` 罐 / 冬季限定）**、**雨夜咖啡窝（`65` 罐 / 咖啡限定）** 与 **冬日红白围巾（`34` 罐 / 冬季限定）**；
  - 在 [`src/render/renderer.ts`](src/render/renderer.ts) 与 [`src/render/polaroid-card.ts`](src/render/polaroid-card.ts) 为 `cafe_nook` 接入黄铜台灯暖琥珀光池（兼容 `reduceFlash` 稳态常亮）与杯口缓慢上浮的整数像素热气粒子，并全端同步 **`v0.43`** 版本号（含 `share-card.ts`、`compare-chart.ts`、`polaroid-card.ts`、`overlay.ts`、`package.json`）；
  - 在 [`src/ui/overlay.ts`](src/ui/overlay.ts) 与 [`src/styles.css`](src/styles.css) 将皮肤栏升为 **`4` 列 × 2 组**、小窝装扮升为 **`5×1` 单行**（`background-size: 360px 60px`）、配饰区升级为 **`5×2` 对称网格**（`background-size: 320px 32px`），并将限定角标居中置于增加呼吸间距的卡片顶部避免遮挡猫耳与缩略框。
- **实机校验与目检**：通过 Headless Chrome CDP 对 `1280×720` 下标题页（`v0.43`，`536 === 536`）、小窝皮肤页签（`8` 页签严格单行，`499 === 499`，`5` 张小窝卡单行齐平，`8` 张皮肤卡等宽 `104×115`）、配饰称号页签（`628 === 628`，`5×2` 十卡对称）及「雨夜咖啡」实战画面逐帧截图目检，控制台 **0 报错**。
- **测试覆盖与校验**：扩展 [`tests/meta.test.ts`](tests/meta.test.ts) 与 [`tests/wardrobe-and-titles.test.ts`](tests/wardrobe-and-titles.test.ts) 覆盖新皮肤/新小窝/新围巾的清单长度、限定角标、购买/装备/规范化与狮吼帧避嘴锚点；全套 **36 文件 / 192 项用例**、`npm run typecheck` 与 `npm run build` 全部通过。
- **版本与路线图**：`package.json` 升至 `0.43.0`，同步更新 [`docs/ART_BIBLE.md`](docs/ART_BIBLE.md)、[`README.md`](README.md) 与 [`ROADMAP.md`](ROADMAP.md)（勾选阶段十二第三项完成）。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp/.bmp` 原始照片文件，严格未接触/未复制 `D:/other/cat` 内任何素材。
- **下一轮建议**：推进阶段十二第四项（收官项）——新增游戏内「成就里程碑弹窗」与离线静态资源预加载进度动画体验优化，并规划阶段十三。

## 2027-01-02 10:53（北京时间）· v0.42.0 「Boss 残影速通 / 每日精英悬赏」限时微挑战与战绩曲线图多模式筛选

- **本次目标**：推进阶段十二第二项——上线两套 60–90 秒紧凑刺激的 **限时微挑战（`boss_echo` 残影速通 & `daily_bounty` 每日精英悬赏）**，以及 **`喵星档案 → 战绩` 六档多模式筛选与过滤版 `960×540` 战绩对比曲线 PNG 导出**，全端版本号对齐 **`v0.42`**。
- **像素美术与精灵资产亮点**：
  - 在 [`scripts/generate_sprites.py`](scripts/generate_sprites.py) 新增 `build_micro_icons_sheet()` 并输出 `public/assets/sprites/micro_icons_sheet.png`（`32×16`，2 枚 `16×16` 图标）；
  - 经三轮 `12×` 棋盘底放大目检精雕：帧 0 **`boss_echo`（残影沙漏）** 收敛上腔空腔与下积电青/银霜星沙、黄铜帽托与左右对称疾速残影光带；帧 1 **`daily_bounty`（悬赏星靶）** 修正圆环缺口与斜向高光杂点，打磨出严格四向对称的完整绯红圆环 + 金色准星尖标 + 炙白金靶心。
- **核心纯逻辑、独立存储与严格隔离**：
  - 新增零 DOM / Canvas 依赖的纯逻辑模块 [`src/game/micro-challenges.ts`](src/game/micro-challenges.ts)：管理 `BOSS_ECHO_TIME_LIMIT_SEC = 90`（`★≤90s / ★★≤55s / ★★★≤35s`）、`DAILY_BOUNTY_TIME_LIMIT_SEC = 60`（`★≤60s / ★★≤42s / ★★★≤28s`）、六大每日悬赏模板（`MB-YYMMDD-XXXX` 确定性种子）、防刷罐阶梯奖励、独立连签幂等算法、独立键 `meow-arena-micro-v1` 及 `formatMicroCountdown`；
  - 扩展 [`src/game/types.ts`](src/game/types.ts)、[`src/game/modes.ts`](src/game/modes.ts) 与 [`src/game/simulation.ts`](src/game/simulation.ts)：
    - `isSandboxRun` 纳入 `state.micro.active`，严格隔离主线 `highScore`、`modeRecords`、`dailyRecord`、`bossCodex`、`achievements`、`toybox`、`titles` 与 `meta.stats`（含修复罐头拾取计数 `totalCansPicked` 守卫）；
    - `startMicroChallenge`、`finishMicroTimeout`、`setMicroRecords` 实现残影直入满能+2层磨爪、悬赏双波无缝切换（不弹强化卡）、倒计时归零安全结算与 `clear` 尾声防误判超时；
    - 新增 `HistoryFilterMode`（`all | endless | sprint10 | boss_rush | daily | micro`）、`matchesHistoryFilter`、`filterBattleHistory`、`countHistoryByFilter` 与向后兼容的 `formatComparisonChartFilename` / `getBattleHistorySignature`（将 `microKind` 追加于签名末尾，兼容全部历史单测断言）。
- **渲染、HUD、UI 精雕与实机校验**：
  - 在 [`src/render/assets.ts`](src/render/assets.ts)、[`src/render/renderer.ts`](src/render/renderer.ts)、[`src/render/compare-chart.ts`](src/render/compare-chart.ts)、[`src/render/polaroid-card.ts`](src/render/polaroid-card.ts)、[`src/render/share-card.ts`](src/render/share-card.ts)、[`src/ui/overlay.ts`](src/ui/overlay.ts)、[`src/main.ts`](src/main.ts) 与 [`src/styles.css`](src/styles.css) 完成全链路接入：
    - 标题页 `.title-badge-row` 新增常驻像素胶囊（未领暖橙提示 / 已领电青显示 `★X/15`），维持 `536 === 536` 零滚动溢出与单行 5 枚模式胶囊；
    - 新增独立双栏 `microSlot` 选单弹窗（`794×548 === 548`），左列 5 张 Boss 残影卡（含 `今日推荐` 金标与评星），右列虚线绯金每日悬赏令票券（双波阵容/赠予词条/独立连签），支持 `ESC` 关闭与结算直达重开；
    - 单人与 2P 顶部 HUD 接入实时倒计时（≤15s 切换 0.1s 小数与警示绯红闪烁，兼容 `reduceFlash`）；
    - 「喵星档案 → 战绩」重构为单行 `25px` 六档筛选胶囊 + 动态导出按钮，导出 `960×540` 曲线图同步绘制筛选色带徽章与模式后缀文件名。
  - 经 Headless Chrome CDP 对 `1280×720` 下默认标题页（`v0.42`）、未解锁及带星级/连签态微挑战弹窗、`K-9` 残影速通实战 HUD 及混合战报「全部 / 微挑战」筛选页逐帧截图目检，控制台 **0 报错**。
- **测试覆盖与校验**：新增 [`tests/micro-challenges.test.ts`](tests/micro-challenges.test.ts)（7 项测试，覆盖评星门槛与倒计时格式、每日确定性生成与轮换、坏数据归一化与跨天刷新、防刷罐经济与连签幂等、残影初始化与零主线污染、悬赏无缝第 2 波与超时结算、多模式筛选与曲线文件名兼容）；修复 `getBattleHistorySignature` 末尾追加兼容后，全套 **36 文件 / 192 项用例**、`npm run typecheck` 与 `npm run build` 全部通过。
- **版本与路线图**：`package.json` 升至 `0.42.0`，同步更新 [`docs/ART_BIBLE.md`](docs/ART_BIBLE.md)、[`README.md`](README.md) 与 [`ROADMAP.md`](ROADMAP.md)（勾选阶段十二第二项完成）。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp/.bmp` 原始照片文件，严格未接触/未复制 `D:/other/cat` 内任何素材。
- **下一轮建议**：推进阶段十二第三项——新增双猫第 4 款限定配色皮肤与季节限定小窝装扮（雨夜咖啡角主题猫窝与双猫冬季围巾）。

## 2027-01-02 09:45（北京时间）· v0.41.0 扩展「喵星玩具箱」至 10 件（蒸汽拉花小铜壶 & 五冠喵星杯）与 5×2 展示柜

- **本次目标**：正式开启阶段十二第一项——将 **「喵星玩具箱」扩展至 10 件**，新增 E-X 专属纪念品 **「蒸汽拉花小铜壶（`steam_pitcher`）」** 与五冠全破荣耀 **「五冠喵星杯（`five_crown_cup`）」**，同步升级为 **5×2 暖胡桃木展示柜** 并保持 `1280×720` 下零纵向滚动溢出与全端版本号对齐 `v0.41`。
- **像素美术与精灵资产亮点**：
  - 在 [`scripts/generate_sprites.py`](scripts/generate_sprites.py) 扩展 `build_toybox_sheet()`（`256×32` → **`320×32`**，10 枚 `32×32`）与 `build_toybox_mini_sheet()`（`128×16` → **`160×16`**，10 枚 `16×16`），输出至 `public/assets/sprites/`；
  - 经 `10×` / `11×` 棋盘底放大两轮精雕：
    - **帧 8 `steam_pitcher`（蒸汽拉花小铜壶）**：左扬尖嘴与乳白拿铁奶泡、6 层黄铜明暗高光条、镂空 C 形深铜耳柄、略右移浓缩咖啡豆浮雕（避开高光带），以及绘制在 `#26130C` 轮廓线外的三缕干净柔雾奶蒸汽（移除孤立散点）；
    - **帧 9 `five_crown_cup`（五冠喵星杯）**：悬浮五尖金冠镶嵌五位 Boss 主题微宝石（MK-V 烈橙 / G-IX 靛青 / E-X 琥珀 / K-9 绯红 / O-IV 星青），深琥珀凹边樱粉猫爪印浮雕、对称双曲金耳柄、黑曜胡桃木阶梯底座黄铜铭牌与轮廓外白金/星青对称微星芒。
- **核心纯逻辑与存档兼容**：
  - 扩展 [`src/game/toybox.ts`](src/game/toybox.ts)：复用 [`codex.ts`](src/game/codex.ts) 的 `BOSS_CODEX_ORDER` 单源真理判定五位 Boss 全破解锁 `five_crown_cup`（无循环依赖），单独击破 E-X 仅解锁 `steam_pitcher`；升级 `pickAutoDisplayToybox` 赋予 `five_crown_cup` 置顶优先级（`rank: 4`）；老存档通过 `syncToyboxFromProgress` 自动静默补发且不触发 `newToyboxUnlocks`，自定义挑战房与道场维持严格零污染隔离；顺手精简 `yarn_wand` 故事文案消除 5 列窄卡末字省略号。
- **渲染、样式与实机目检**：
  - 在 [`src/styles.css`](src/styles.css)、[`src/ui/overlay.ts`](src/ui/overlay.ts)、[`src/render/assets.ts`](src/render/assets.ts)、[`src/render/renderer.ts`](src/render/renderer.ts)、[`src/render/compare-chart.ts`](src/render/compare-chart.ts)、[`src/render/polaroid-card.ts`](src/render/polaroid-card.ts) 与 [`src/render/share-card.ts`](src/render/share-card.ts) 升级 `5×2` 网格、`background-size: 640px 64px / 320px 32px`、`five_crown_cup` 鎏金聚焦底光及全端 **`v0.41`** 标签；
  - 经 Headless Chrome CDP 对 `1280×720` 实机目检：**标题页** `v0.41`（`534 === 534`），**玩具箱全解锁态**（`panelH: 619 === 619`，**8 页签严格单行**，`玩具箱 (10/10)`，`5×2` 十卡等宽 `168px` 零溢出），**部分解锁与旧档静默补发态**，以及 **雨夜咖啡角实战猫窝旁 `16×16` 胡桃木陈列垫**（五冠杯 / 小铜壶 / 星辉羽毛锐利零糊边），控制台 **0 报错**。
- **测试覆盖与校验**：扩展 [`tests/toybox.test.ts`](tests/toybox.test.ts)（新增 E-X 单破/五王全破解锁、五冠自动置顶与老存档静默补发断言，更新 10 件定义完整性校验）；全套 **35 文件 / 185 项用例**、`npm run typecheck` 与 `npm run build` 全部通过。
- **版本与路线图**：`package.json` 升至 `0.41.0`，同步更新 [`docs/ART_BIBLE.md`](docs/ART_BIBLE.md)、[`README.md`](README.md) 与 [`ROADMAP.md`](ROADMAP.md)（勾选阶段十二第一项完成）。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp/.bmp` 原始照片文件，严格未接触/未复制 `D:/other/cat` 内任何素材。
- **下一轮建议**：推进阶段十二第二项——新增「Boss 残影速通 / 每日精英悬赏」限时微挑战与战绩曲线图多模式筛选。

## 2027-01-02 08:52（北京时间）· v0.40.0 第 5 位高阶多阶段 Boss「蒸汽浓缩咖啡泰坦 E-X」、全 10 种敌人图鉴与五冠至尊奖励体系（阶段十一收官）

- **本次目标**：完成阶段十一第四项（收官项）——上线第 5 位高阶多阶段 Boss **「蒸汽浓缩咖啡泰坦 E-X（`boss_espresso_titan`）」**，实现五位 Boss 与五套竞技场主题一一对应轮换（W5 客厅 MK-V → W10 阳台 G-IX → W15 书房 K-9 → W20 温室 O-IV → **W25 咖啡 E-X**），补齐 **全 10 种敌人图鉴**（`2×5` 满版对称矩阵）、**五冠至尊奖励体系**、**五冠 Boss 连战** 与 **`MC2-` 短码（兼容 `MC1-`）**，并规划阶段十二。
- **像素美术与精灵资产亮点**：
  - 在 [`scripts/generate_sprites.py`](scripts/generate_sprites.py) 新增 `build_boss_espresso_titan_sheet()`（`384×64`，6 帧 `64×64`）与 `build_boss_espresso_icon()`（`20×20` 对称徽章），输出至 `public/assets/sprites/`；
  - 经两轮放大棋盘底目检精雕：修复二阶段蒸汽红斑似樱桃、将悬浮火星与柔雾蒸汽云移至 `apply_outline` 外侧避免粗黑边压糊、抬高蓄力帧双冲煮手柄重拳至肩顶外侧拉开剪影差异、微调烟囱高度避免 `y=0` 平切；
  - 同步在 `custom_badges_sheet.png` 第 3 枚王者冠（**五王制霸**）嵌入第 5 颗浓缩琥珀金微宝石（`#E8A85C`），集齐五色 Boss 宝石。
- **核心机制、五冠至尊奖励与短码扩容**：
  - 扩展 [`src/game/types.ts`](src/game/types.ts)、[`src/game/codex.ts`](src/game/codex.ts)、[`src/game/arena.ts`](src/game/arena.ts)、[`src/game/modes.ts`](src/game/modes.ts)、[`src/game/meta.ts`](src/game/meta.ts)、[`src/game/daily.ts`](src/game/daily.ts)、[`src/game/skit.ts`](src/game/skit.ts)、[`src/game/move-encyclopedia.ts`](src/game/move-encyclopedia.ts) 与 [`src/game/simulation.ts`](src/game/simulation.ts)：
    - E-X 三段招式 AI（`updateEspressoTitanBoss`）：**高压蒸汽柱**（`148px` 宽扇预警 + `steam_puff` + `plasma_orb`，轻击不打断、重击可打断）、**浓缩沸泉阵**（`30px` 冒泡红圈 + 热雾涌爆损箱伤人，二阶段 5 圈）、**意式旋压**（一阶段双束 / 二阶段三束 `144px` 琥珀白炽蒸汽光束，旋转撒豆弹且支持闪避穿越触发完美闪避子弹时间），半血切换 **「高压萃沸态!」**；
    - 永久解锁奖励体系：**浓缩鎏金徽章**（击败 E-X，每局双猫基础攻击伤害额外 `+8%`）与 **五冠至尊徽章**（击败全部五位 Boss，开局能量额外 `+15` 且暴击率 `+5%`），均已在 `damageEnemy` 真实接入实战数值；
    - **Boss 连战升级五连五冠**（W5 切换至雨夜咖啡角迎战 E-X，通关额外 `+65` 罐，联动 `boss_rush_clear`「五冠连战制霸者」与 `triple_crown`「五冠制霸者」称号）；新增 `boss_ko_espresso` 双猫冷幽默剧本与 `boss_steam`/`boss_geyser` 芯片风音效；
    - **自定义挑战房短码升级**：[`src/game/custom-room.ts`](src/game/custom-room.ts) 升级编码为 **`MC2-XXXX-XXXX-XXXX-XXXX`**（5 个 3-bit Boss 槽位，支持未来平滑扩容至 8 位 Boss）并完整保留历史 **`MC1-`** 短码只读无损解码兼容，「四王极难」预设升级为 W25 **「五王极难」**。
- **渲染、UI 精雕与实机校验**：
  - 在 [`src/render/assets.ts`](src/render/assets.ts)、[`src/render/renderer.ts`](src/render/renderer.ts)、[`src/ui/overlay.ts`](src/ui/overlay.ts) 与 [`src/styles.css`](src/styles.css) 接入 E-X 精灵/徽章/单双人黄铜浓缩棕 Boss 血条与三段招式预警；全端版本标签统一对齐至 **`v0.40`**；
  - 经 Headless Chrome CDP 对 `1280×720` 下标题页（`v0.40`，`534 === 534`）、Boss 图鉴（5 卡紧凑排版，`tabCount: 8, tabRows: 1`）、招式百科（**5 张弱点卡严格一行齐平**）、自定义挑战房（「五王极难」`MC2-5H7T-19RJ-4004-28F8`，`609 === 609`，5 张 Boss 卡全高 `39px` 单行无折行）及 W25 雨夜咖啡 E-X 实战逐帧目检，控制台 **0 报错**；依据首轮目检修复了 `.cr-boss-card` 5 列代号折行与 `.codex-card` 过高两个排版细节。
- **测试覆盖与校验**：新增 [`tests/boss-espresso.test.ts`](tests/boss-espresso.test.ts)（4 项测试，验证时顺手捕获并修复了 `steam_surge` 蓄力打断白名单遗漏的真实 Bug），同步更新 10 个回归测试文件并新增历史 `MC1-` 真实短码兼容解码断言；全套 **35 文件 / 184 项用例**、`npm run typecheck` 与 `npm run build` 全部通过。
- **版本与路线图**：`package.json` 升至 `0.40.0`，同步更新 [`docs/ART_BIBLE.md`](docs/ART_BIBLE.md)、[`README.md`](README.md) 与 [`ROADMAP.md`](ROADMAP.md)（**阶段十一全部完成**，规划 **阶段十二：收藏扩展、新挑战模式与手感精雕**）。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp/.bmp` 原始照片文件，严格未接触/未复制 `D:/other/cat` 内任何素材。
- **下一轮建议**：正式开启阶段十二第一项——扩展「喵星玩具箱」至 10 件（新增 E-X 专属纪念品「蒸汽拉花小铜壶」与五冠荣耀「五冠喵星杯」并升级 `5×2` 展示柜）。

## 2027-01-02 07:47（北京时间）· v0.39.0 「喵星图鉴 · 招式百科」分页（双猫实时帧预览 + 四大 Boss 弱点速查）

- **本次目标**：推进阶段十一第三项——在「喵星档案」新增第 8 枚单行页签 **「招式百科」**，提供 **Haru & Chuyi 各 6 招实时像素动作帧剧场**（轻重二连、三段终结、两段蓄力、完美闪避反击子弹时间、专属大招、主导合体技双猫同屏变体）与 **四大 Boss 弱点与克制速查四列卡片**，并打通 Boss 图鉴直达跳转。
- **核心纯逻辑模块与单源真理**：
  - 新增零 DOM / Canvas 依赖的纯逻辑模块 [`src/game/move-encyclopedia.ts`](src/game/move-encyclopedia.ts)：全部伤害、射程、时长、无敌帧、蓄力门槛、完美闪避子弹时间与合体技数值直接引用 [`characters.ts`](src/game/characters.ts)、[`duo-ult.ts`](src/game/duo-ult.ts) 与 [`codex.ts`](src/game/codex.ts) 常量，杜绝文案与实战漂移；
  - 导出 `MOVE_ENTRY_ORDER`、`CAT_MOVE_ENCYCLOPEDIA`（双猫各 6 招，覆盖主/副猫帧索引与 `fx` 特效提示）、`BOSS_WEAKNESS_DEFS`（严格对应四大 Boss 真实招式长度 `138px`/`134px`/`152px`/`186px`、推荐主控猫 / 合体变体 / AI 战术、破绽窗口与 `50%` 二阶段预警）、`getCatMoves`、`getMoveById`、`getMoveTotalDurationMs`、`resolveMoveFrameAtTime`（循环回绕与负数容错）及 `formatCatQuickStats`。
- **像素渲染剧场与界面精雕亮点**：
  - 在 [`src/render/renderer.ts`](src/render/renderer.ts) 新增零副作用方法 `renderMovePreview`：原生绘制 `112×64` 复古拼花木道场舞台（CSS 严格 `2×` 整数放大至 `224×128` 零模糊），实时同步双猫当前装备皮肤与三槽叠戴配饰（Chuyi 狮吼帧自动下移避嘴），并按动作叠绘闪避着色残影、聚气像素环、冲击十字星芒、弧形声浪及合体双猫分立阵法（冰蓝双层八角破甲阵 / 三层琥珀金海啸声浪）；
  - 在 [`src/ui/overlay.ts`](src/ui/overlay.ts)、[`src/main.ts`](src/main.ts) 与 [`src/styles.css`](src/styles.css) 接入第 8 页签 **`招式百科`** 与轻量 `60ms` 帧定时器（仅在打开招式百科时激活，切换页签/关闭/开战自动清理；增量刷新画布与帧胶片条不重建整页 DOM），支持播放/暂停、逐帧 `◀`/`▶` 步进、底部 4 格胶片帧点击跳转，并在 Boss 图鉴底部增加 **`招式与弱点 →`** 快捷跳转按钮；
  - 全端版本标签（`package.json`、`overlay.ts`、`renderer.ts`、`compare-chart.ts`、`polaroid-card.ts`、`share-card.ts`）统一对齐至 **`v0.39`**。
- **实机校验与二轮精雕**：通过 Headless Chrome CDP 对 `1280×720` 下默认标题页（`v0.39`，`534 === 534`）、招式百科未解锁 Boss 态与全解锁+蓝霜皇冠/蝴蝶结铃铛配饰态、Haru 三段「双黑后爪蹬踢」帧 #3、Haru 合体「银霜彗星破甲阵」帧 #3、Chuyi 大招「狮鬃咆哮波」帧 #2（大哈欠避嘴）及 Chuyi 合体「金鬃万象狮吼潮」帧 #3 逐帧截图目检，控制台 **0 报错**；依据首轮目检完成 3 项精雕：① 紧凑微调内边距与卡片高度，将 `bodyH === bodyScrollH` 从 `475/492` 收至 **`452 === 452`（未解锁）与 `465 === 465`（已解锁）双双零纵向滚动条**，**8 枚页签严格单行齐平（`tabRows: 1`）**；② 拉开合体双猫间距至 `x=31`/`81` 并将共鸣光带置于角色后方，完整舒展皇冠、蝴蝶结、铃铛与黑爪垫轮廓；③ 微提说明小字至整数 `10px` 增强汉字清晰度。
- **测试覆盖与校验**：新增 [`tests/move-encyclopedia.test.ts`](tests/move-encyclopedia.test.ts)（6 项测试，覆盖双猫 6 招完整性、全帧及副猫帧合法行列边界、单源真理数值校验、帧解析循环/边界/负数回绕、四大 Boss 弱点一一对应与推荐字段合法性、速览面板）；全套 **34 文件 / 180 项用例**、`npm run typecheck` 与 `npm run build` 全部通过。
- **版本与路线图**：`package.json` 升至 `0.39.0`，同步更新 [`docs/ART_BIBLE.md`](docs/ART_BIBLE.md)、[`README.md`](README.md) 与 [`ROADMAP.md`](ROADMAP.md)（勾选阶段十一第三项完成）。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp/.bmp` 原始照片文件，严格未接触/未复制 `D:/other/cat` 内任何素材。
- **下一轮建议**：推进阶段十一第四项（收官项）——新增第 5 位高阶多阶段 Boss 与对应全 10 种敌人图鉴及「五冠至尊」奖励体系，并规划阶段十二。

## 2027-01-02 06:48（北京时间）· v0.38.0 自定义挑战房专属紫晶纪念角标与「好友短码收藏夹」

- **本次目标**：推进阶段十一第二项——上线 **自定义挑战房专属 4 枚紫晶外观纪念角标**（纯外观展示，0 猫罐头、不计入常规成就/榜单）与 **「好友短码收藏夹」**（最多本地保存 6 条常用沙盒短码，支持自定义备注名、一键载入、一键复战、内联重命名与删除）。
- **像素美术与精灵资产亮点**：
  - 在 [`scripts/generate_sprites.py`](scripts/generate_sprites.py) 新增 `build_custom_badges_sheet()` 并输出 `public/assets/sprites/custom_badges_sheet.png`（`64×16`，4 枚 `16×16` 图标），经三轮 `12×` 放大拼图目检精雕（拉开悬浮内衬呼吸边、压暗紫金边框提升金冠对比、收束交叉双刃与中心紫晶菱核避免孤立悬浮像素）：
    - `0` `sandbox_visitor`（**沙盒初探**）：深曜紫底 + 悬浮发光紫晶八角棱星；
    - `1` `sandbox_clear`（**自定破局**）：深靛紫框 + 幻彩双翼破晓锐剑；
    - `2` `sandbox_four_kings`（**四王制霸**）：深绛紫框 + 鎏金四尖王者冠（嵌 MK-V 烈橙 / G-IX 靛紫 / K-9 绯红 / O-IV 星青四大 Boss 微宝石）；
    - `3` `sandbox_affix_master`（**三咒沙盒**）：暗绯紫框 + 烈橙×星青交叉双刃与紫金共鸣星核。
  - 在 [`src/render/assets.ts`](src/render/assets.ts) 接入 `customBadgesSheet` 并发加载与 `getCustomBadgesSheetUrl()` 切片地址。
- **核心纯逻辑、独立存储与零存档污染隔离**：
  - 扩展 [`src/game/custom-room.ts`](src/game/custom-room.ts)（零 DOM/Canvas 依赖）：新增独立持久化键 `CUSTOM_ROOM_BOOKMARKS_STORAGE_KEY`（`meow-arena-custom-room-bookmarks-v1`）与 `CUSTOM_ROOM_BADGES_STORAGE_KEY`（`meow-arena-custom-room-badges-v1`）；
  - 好友短码收藏夹提供 `sanitizeBookmarkName`（去控制字符截断 16 字）、`buildDefaultBookmarkName`、`normalizeCustomRoomBookmarks`（校验短码/去重/限 6 条）、`saveCustomRoomBookmark`（重码原位更新置顶、满 6 条拒收提示）、`renameCustomRoomBookmark`、`removeCustomRoomBookmark` 与 `formatBookmarkMeta`；
  - 外观纪念角标提供 `evaluateCustomRoomBadges`（幂等解锁）、`countUnlockedCustomRoomBadges`、`getHighestCustomRoomBadge`（`四王 > 三咒 > 破局 > 初探`）与 `getCustomRoomBadgesSignature`；
  - 扩展 [`src/game/simulation.ts`](src/game/simulation.ts)（新增 `setCustomRoomBadges` 与内部 `awardCustomRoomBadgesOnEnd`，跨模式/回标题保留已获角标），严格确保自定义挑战房结算 **绝不修改 `state.meta`、`highScore`、`modeRecords`、`battleHistory`、`dailyRecord`、`bossCodex`、`newAchievements`、`newToyboxUnlocks` 与 `runCansEarned`**。
- **界面、交互与全端版本对齐**：
  - 在 [`src/main.ts`](src/main.ts)、[`src/ui/overlay.ts`](src/ui/overlay.ts) 与 [`src/styles.css`](src/styles.css) 完成全链路接入（对好友备注名执行 `escapeHtml` 防注入转义）：
    - 标题页「自定义房」模式胶囊右上贴附最高优先级已解锁 `14×14` 紫晶纪念角标；
    - 自定义挑战房弹窗头部新增 4 枚 `16×16` 外观纪念角标迷你条与 `X/4` 计数；短码栏同行新增备注名输入框与 **`收藏短码`** 按钮；下方新增紧凑 **3 列 × 2 行「好友短码收藏夹」**（支持一键 **`载`** / 复 **`战`** / 内联改 **`名`**[`Enter` 保存 / `Esc` 取消，无原生弹窗阻塞] / 删 **`×`** 与虚线空槽）；
    - 自定义房结算页新增 **`★ 新获沙盒纪念角标`** 紫晶横幅与 **`收藏短码`** 快捷按钮；
    - 「喵星档案 → 成就」页签底部追加独立单行 **`沙盒纪念角标（纯外观 · 不计罐头/成就）`** 展示条（原生 `16×16` 零重采样渲染，配 **`挑战房`** 直达按钮）；
  - 全端版本标签（`package.json`、`overlay.ts`、`renderer.ts`、`compare-chart.ts`、`polaroid-card.ts`、`share-card.ts`）统一对齐至 **`v0.38`**。
- **实机校验与细节微调**：通过 Headless Chrome CDP 对 `1280×720` 下标题页（`v0.38`，`534 === 534`，`modePillCount: 5, modePillRows: 1` 单行齐平，已展示 `四王制霸` 金冠角标）、自定义房弹窗（`826×600 === 600` 零纵向滚动条）、内联重命名态及成就页（`tabCount: 7, tabRows: 1`，`bodyH: 357 === 357` 零滚动溢出）逐帧截图目检，控制台 **0 报错**；依据首轮截图将成就页角标改为原生 `16×16` 整数渲染并微提未解锁剪影亮度（`brightness(0.65)`），轮廓清晰度更和谐。
- **测试覆盖与校验**：扩展 [`tests/custom-room.test.ts`](tests/custom-room.test.ts) 至 8 项测试（新增收藏夹上限 6 条/重码更新置顶/重命名/删除/脏数据清洗/命名截断、4 枚纪念角标幂等解锁/优先级选择/签名以及跨模式保留与全字段零常规存档污染验证）；全套 **33 文件 / 174 项用例**、`npm run typecheck` 与 `npm run build` 全部通过。
- **版本与路线图**：`package.json` 升至 `0.38.0`，同步更新 [`docs/ART_BIBLE.md`](docs/ART_BIBLE.md)、[`README.md`](README.md) 与 [`ROADMAP.md`](ROADMAP.md)（勾选阶段十一第二项完成）。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp/.bmp` 原始照片文件，严格未接触/未复制 `D:/other/cat` 内任何素材。
- **下一轮建议**：推进阶段十一第三项——新增「喵星图鉴 · 招式百科」分页（展示双猫三段连招/蓄力/闪避反击/合体技帧预览与各 Boss 弱点提示）。

## 2027-01-02 05:48（北京时间）· v0.37.0 「双猫合体连携技」双变体（银霜彗星破甲阵 / 金鬃万象狮吼潮）

- **本次目标**：正式开启阶段十一第一项——上线 **「双猫合体连携技」按主导猫区分的两套终结变体**：Haru 主导 **「银霜彗星破甲阵」**（冰霜减速 + 4.5s **+25% 破甲易伤** + 3 道高空彗星 + 双层八角符文阵），Chuyi 主导 **「金鬃万象狮吼潮」**（聚怪起拍 + 3 层声波海啸 + 正面 3 枚巨型穿透狮吼波 + 3.0s 琥珀灼烧 + 156px 大范围清弹 + 疾风猫薄荷提神），并配齐专属整数像素波纹、芯片风音效与双人合拍归属机制。
- **核心模块与战斗机制亮点**：
  - 新增零 DOM / Canvas 依赖的纯逻辑模块 [`src/game/duo-ult.ts`](src/game/duo-ult.ts)：单源真理集中管理 `DUO_ULT_TIMING`（保持经典 `1.22s` 三拍节奏）、`HARU_COMET_MODS`、`CHUYI_ROAR_MODS`、`DUO_ULT_VARIANTS`、`resolveDuoUltVariant`、`getDuoUltVariantDef`、`formatDuoUltBanner` 与 `computeCometDropTargets`（阵内优先锁敌、不足 3 名以等边三角阵位补齐）；
  - 扩展 [`src/game/types.ts`](src/game/types.ts)（新增 `DuoUltVariant`、`DuoUltState.leadCat`/`variant`、`Enemy.armorBreakTimer`/`armorBreakRatio`、粒子 `'frost_matrix' | 'comet_drop' | 'roar_tide'` 与音效 `'duo_comet_matrix' | 'duo_roar_tide'`）及 [`src/game/simulation.ts`](src/game/simulation.ts)：
    - 单人 / AI 协战由出战猫主导，**本地双人同屏合作模式由收尾合拍方主导**（P1 收尾触发 `双人共鸣 · 银霜彗星破甲阵!`，P2 收尾触发 `双人共鸣 · 金鬃万象狮吼潮!`）；
    - `damageEnemy` 接入 `+25%` 破甲易伤乘数，`updateEnemies` 自动递减并归零 `armorBreakTimer`；
    - 两套变体均完整保留基础三拍兼容语义（`duo_start`、`slam_haru`、`roar_chuyi`、`duo_finale`、`duo_ring`、8 向 `duo_wave` 与双猫各 `+10 HP`、`+120` 分），同时差异化各自战术定位（打 Boss 硬骨头 vs 群怪割草清弹）。
- **像素特效、音效与 UI 精雕亮点**：
  - 在 [`src/render/particles.ts`](src/render/particles.ts) 新增 3 种纯整数锐利像素粒子：`frost_matrix`（旋转双层八角形冰霜破甲符文阵 + 八向冰晶尖柱）、`comet_drop`（斜向坠落银霜彗星 + 冰银拖尾 + 落地十字碎甲星芒）与 `roar_tide`（锐利三层琥珀金/奶油白声波海啸扩散环 + 飞扬金羽）；
  - 在 [`src/render/renderer.ts`](src/render/renderer.ts) 接入地面阵法分层渲染、变体能量光带 `drawDuoTether`、敌人破甲状态冰蓝碎盾像素标记，并将顶部中央偏右协同槽改为按当前出战猫实时显示冰蓝 **`[F] 破甲阵!`** 或暖金 **`[F] 狮吼潮!`**；
  - 在 [`src/audio/sfx.ts`](src/audio/sfx.ts) 新增 `duo_comet_matrix`（八角冰晶阵泛音 + 彗星破甲重击）与 `duo_roar_tide`（恢弘狮吼轰鸣 + 三连金色声浪扫频）；
  - 在 [`src/ui/overlay.ts`](src/ui/overlay.ts) 选角卡「大招」行同排精炼追加 `· 合体：破甲阵` / `· 合体：狮吼潮`（高度零增加）；全端版本标签统一对齐至 **`v0.37`**。
- **实机校验与二轮精雕**：通过 Headless Chrome CDP 对 `1280×720` 下默认标题页（`v0.37`，`534 === 534`，全部 6 行说明 `13px` 单行无溢出）、道场满协同 HUD、Haru「银霜彗星破甲阵」第 3 拍与 Chuyi「金鬃万象狮吼潮」第 3 拍逐帧截图目检，控制台 **0 报错**；依据首轮目检修复 3 处细节：修正 `comet_drop` 彗尾方向沿运动反方向向左上拖曳并加速落点节奏、精瘦 `roar_tide` 描边并拉开三层半径（`90/128/166`）消除粗黑堆叠感、精简并错开道场 `破甲` / `狮吼` 跳字垂直高度防止与伤害数字重叠。
- **测试覆盖与校验**：扩展 [`tests/duo-ult.test.ts`](tests/duo-ult.test.ts) 至 7 项测试（新增纯逻辑映射/落点算法、破甲阵弹幕范围清除与 `+25%` 增伤实证、狮吼潮三层声浪/额外狮吼波/灼烧/156px 清弹/不缩短已有猫薄荷增益、以及双人合作收尾方决定变体）；全套 **33 文件 / 172 项用例**、`npm run typecheck` 与 `npm run build` 全部通过。
- **版本与路线图**：`package.json` 升至 `0.37.0`，同步更新 [`docs/ART_BIBLE.md`](docs/ART_BIBLE.md)、[`README.md`](README.md) 与 [`ROADMAP.md`](ROADMAP.md)（勾选阶段十一第一项完成）。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp/.bmp` 原始照片文件，严格未接触/未复制 `D:/other/cat` 内任何素材。
- **下一轮建议**：推进阶段十一第二项——新增自定义挑战房专属成就徽章外观纪念角标与「好友短码收藏夹」（最多本地保存 6 条常用沙盒短码，一键命名与复战）。

## 2027-01-02 04:49（北京时间）· v0.36.0 「自定义挑战房」沙盒与短码分享（阶段十收官）

- **本次目标**：完成阶段十第四项（收官项）——上线 **「自定义挑战房」沙盒**，支持自由勾选 **起始波次（`W1–W30`）、固定场景主题、有序 Boss 组合（`0–4` 场）、3 大挑战词缀、12 张开局强化词条与满能开关**，内置 **`MC1-XXXXX-XXXXX-XXXXX` 校验短码编解码分享**（兼容 `?room=` 链接直达）、**3 套精选预设** 与 **严格零存档污染隔离**，并规划阶段十一路线图。
- **核心模块与算法亮点**：
  - 新增零 DOM / Canvas 依赖的纯逻辑模块 [`src/game/custom-room.ts`](src/game/custom-room.ts)：提供 `CustomRoomConfig`/`CustomRoomState`/`CUSTOM_ROOM_PRESETS`（`均衡试炼`、`四王极难`、`清波割草`）、`normalizeCustomRoomConfig`、`toggleCustomRoomBoss`（去重保序）、`toggleCustomRoomAffix`、`cycleCustomRoomUpgrade`、`buildCustomBossQueue` 与 `formatCustomRoomSummary`；
  - 设计确定性位打包 **71-bit 安全 Base32 + 8 位校验码** 编解码器（`encodeCustomRoomCode` / `decodeCustomRoomCode`）：无损编码协议版本、起始波次、主题、满能开关、词缀掩码、有序 0–4 Boss 序列及 12 张词条叠层，自动忽略空白/横杠/大小写并精确拦截篡改/错版本/非法字符；
  - 扩展 [`src/game/types.ts`](src/game/types.ts)（新增 `GameState.customRoom`）与 [`src/game/simulation.ts`](src/game/simulation.ts)（新增 `isSandboxRun` 统一守卫与 `startCustomRoom`）：完整隔离最高分、模式纪录、每日连签、猫罐头、成就徽章、Boss/敌人图鉴、玩具箱、生涯统计、小剧场及战报历史；`0` Boss 沙盒在 W5/W10 自动剔除标准 Boss 兑现纯波次混战，Boss 组合支持局间选卡强化与全破凯旋；完全兼容单人 / AI 协战 / 2P 同屏合作。
- **界面、HUD 与实机精雕亮点**：
  - 在 [`src/ui/overlay.ts`](src/ui/overlay.ts)、[`src/main.ts`](src/main.ts) 与 [`src/styles.css`](src/styles.css) 新增独立 `customRoomSlot` 紫晶沙盒弹窗与标题页「模式」栏第 5 枚胶囊 **`自定义房`**（支持草稿 `localStorage` 持久化键 `meow-arena-custom-room-v1`、URL `?room=MC1-...` 自动载入、`Escape` 关闭、`Enter` 开战与输入框防误触），并在暂停页与结算页集成短码展示/一键复制/调整配置与原配置复战；
  - 在 [`src/render/renderer.ts`](src/render/renderer.ts) 接入单人/双人紫晶 `自定 i/N` / `Wxx · 剩n` HUD 框，全端版本标签（`package.json`、`overlay.ts`、`renderer.ts`、`compare-chart.ts`、`polaroid-card.ts`、`share-card.ts`）统一对齐至 **`v0.36`**；
  - 通过 Headless Chrome CDP 对 `1280×720` 下默认标题页（`v0.36`，`540/534`，`modePillCount: 5, modePillRows: 1` 单行齐平）、自定义房默认态与「四王极难」预设态（`832×499/493` 零溢出，短码 `MC1-377R6-T8G00-G90PG`）、雨夜咖啡四王实战 HUD 及暂停弹窗逐帧目检，控制台 **0 报错**；依据首轮截图精雕了 3 项细节：修复 `.modal-close-btn` 深紫主题配色、展示 12 张词条完整中文名称消除截断、垂直居中主题与词缀行。
- **测试覆盖与校验**：新增 [`tests/custom-room.test.ts`](tests/custom-room.test.ts)（6 项测试，覆盖配置边界清洗、多组短码往返与损坏拦截、预设/不可变切换、模拟引擎初始化与切回复位、`0` Boss 剔除语义、多 Boss 连战推进凯旋与全字段零存档污染验证）；全套 **33 文件 / 169 项用例**、`npm run typecheck` 与 `npm run build` 全部通过。
- **版本与路线图**：`package.json` 升至 `0.36.0`，同步更新 [`docs/ART_BIBLE.md`](docs/ART_BIBLE.md)、[`README.md`](README.md) 与 [`ROADMAP.md`](ROADMAP.md)（**阶段十全部完成**，规划 **阶段十一：深度战斗变体、局外图鉴成就扩容与演出打磨**）。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp` 原始照片文件，严格未接触/未复制 `D:/other/cat` 内任何素材。
- **下一轮建议**：正式开启阶段十一第一项——新增「双猫合体连携技」第二变体（Haru 主导「银霜彗星破甲阵」/ Chuyi 主导「金鬃万象狮吼潮」）。

## 2027-01-02 03:48（北京时间）· v0.35.0 第 5 套竞技场主题「雨夜窗台咖啡角」、可碎陶瓷马克杯与 Lo-fi BGM《雨夜拿铁》

- **本次目标**：推进阶段十第三项——上线竞技场第 5 套精细像素主题 **「雨夜窗台咖啡角（`cafe`）」**，包含斜掠玻璃雨丝与滑落水珠、暖黄吊灯呼吸光池、可碎陶瓷马克杯（轻蹭冒热气、碎裂回能提神）、配套舒缓芯片风 **96 BPM Lo-fi BGM《雨夜拿铁》**、专属 `intro_cafe` 双猫开场小剧场与全端版本标签对齐 `v0.35`。
- **像素美术与精灵资产亮点**：
  - 在 [`scripts/generate_sprites.py`](scripts/generate_sprites.py) 扩展 `build_props_sheet()` 至 **`416×48`**，新增 `cafeMugIntact`（`352, 16, 32, 32`）与 `cafeMugDamaged`（`384, 16, 32, 32`）；经两轮 `8×` 放大目检精雕，修复了首版黑边描边包裹蒸汽、杯腰微小心形似 `Y` 字及 `fill_rect` 透明度零值未挖空豁口三处细节，最终呈现带镂空 C 形厚耳柄、咖啡豆徽腰带、爱心拿铁拉花、无黑边柔雾升腾热气及大幅左上豁口+裂痕+独立碎瓷片的高精细马克杯精灵。
  - 在 [`src/render/arena-cache.ts`](src/render/arena-cache.ts) 新增 `drawCafeBackground`：深墨绿条纹咖啡馆壁纸、三扇 4×4 Bayer 雨夜靛蓝玻璃大窗（远景城市霓虹/暖黄散景剪影）、窗间黑板菜单与咖啡豆圆徽、窗台手冲铜壶/咖啡豆罐/蛋糕罩碟/热杯、三盏黄铜锥形吊灯、温润中暗胡桃拼花木地板及冷灰蓝×焦糖金拿铁徽记地毯（确保银猫 Haru 与金猫 Chuyi 双双高对比突出）。
  - 在 [`src/render/renderer.ts`](src/render/renderer.ts) 新增 `drawCafeWindowsAndLights` 与 `drawCafeAmbience`：双层斜掠雨丝、慢速滑落凝结水珠与拖尾水痕、远景散景轻微呼吸、窗台双杯袅袅白雾、三盏吊灯暖琥珀光池（含投落北侧地板的柔和光晕与微弱雨夜玻璃水纹折射，兼容 `reduceFlash` 稳态常亮）；同步在 [`src/render/particles.ts`](src/render/particles.ts) 新增无重描边轻盈上浮 `steam_puff` 热气团粒子，并在 [`src/render/polaroid-card.ts`](src/render/polaroid-card.ts) 新增 `cafe` 深烘焙咖啡馆格子桌布配色。
- **核心机制、Lo-fi BGM 与小剧场亮点**：
  - 扩展 [`src/game/types.ts`](src/game/types.ts)、[`src/game/arena.ts`](src/game/arena.ts)、[`src/game/meta.ts`](src/game/meta.ts)、[`src/game/daily.ts`](src/game/daily.ts) 与 [`src/game/simulation.ts`](src/game/simulation.ts)：`ARENA_THEME_ORDER` 扩至 5 套（第 21–25 波进入「雨夜咖啡」并第 26 波循环回客厅，旧档 `bestWave >= 21` 自动标记访问）；下排两槽替换为 **`cafeMug`（26 HP）**，跑动轻蹭轻晃冒 `steam_puff` 不损耐久，闪避/攻击击碎触发 **`mug_shatter`** 音效、回复出战猫 **`+20` 大招能量** 并轻续 **`2.0s` 提神节奏**（与温室花露回血差异鲜明），同时享高罐头/猫薄荷掉落率（35%/35%/30%）。
  - 扩展 [`src/audio/bgm-patterns.ts`](src/audio/bgm-patterns.ts) 与 [`src/audio/sfx.ts`](src/audio/sfx.ts)：新增第 7 首曲目 **《雨夜拿铁》（`cafe`，96 BPM，F maj7→Em7→Dm7→Cmaj7）**，主旋律/琶音/低音采用 `triangle`/`sine` 柔润音色，鼓组使用 `0.62` 轻爵士刷鼓力度并默认施加 **`3400Hz` Lo-fi 磁带暖音低通滤波**；新增 `mug_shatter` 脆亮瓷鸣与温暖上扬双音音效。
  - 在 [`src/game/skit.ts`](src/game/skit.ts) 新增 `intro_cafe` 双猫反差幽默开场剧本（Haru 严肃提醒别撞翻热可可、Chuyi 保证奶泡只沾一点点围脖），同步在 [`src/styles.css`](src/styles.css) 与 [`src/ui/overlay.ts`](src/ui/overlay.ts) 微收场景栏横向内边距并新增焦糖琥珀高亮 `.theme-pill.theme-cafe.selected`；全端版本标签统一对齐至 **`v0.35`**。
- **实机校验与微调**：通过 Headless Chrome CDP 对 `1280×720` 下默认标题页（`v0.35`，`panelH: 534 === panelScrollH: 534`，`pillCount: 5`，`pillUniqueRows: 1` 全部 5 枚场景胶囊单行齐平）、`雨夜咖啡` 标题实时预览、`intro_cafe` 开场气泡及实战雨夜咖啡画面逐帧截图目检，控制台 **0 报错**；依据首轮实机截图增强了三盏吊灯投落北侧地板的暖琥珀光池并叠绘微弱雨夜玻璃水纹折射光斑，进一步强化冷暖交织氛围。
- **测试覆盖与校验**：更新 [`tests/themes.test.ts`](tests/themes.test.ts)（5 主题循环与 W21→`cafe`）、[`tests/arena-interactions.test.ts`](tests/arena-interactions.test.ts)（马克杯轻蹭冒热气与碎裂回能提神）、[`tests/audio.test.ts`](tests/audio.test.ts)（7 曲目校验与 `cafe` Lo-fi 低通 `3400Hz`）、[`tests/skit.test.ts`](tests/skit.test.ts)（`intro_cafe` 选择）与 [`tests/daily-and-share.test.ts`](tests/daily-and-share.test.ts)（相邻五天五套场景不重复）；全套 **32 文件 / 163 项用例**、`npm run typecheck` 与 `npm run build` 全部通过。
- **版本与路线图**：`package.json` 升至 `0.35.0`，同步更新 [`docs/ART_BIBLE.md`](docs/ART_BIBLE.md)、[`README.md`](README.md) 与 [`ROADMAP.md`](ROADMAP.md)（勾选阶段十第三项完成）。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp` 原始照片文件，严格未接触/未复制 `D:/other/cat` 内任何素材。
- **下一轮建议**：推进阶段十第四项（收官项）——新增「自定义挑战房」沙盒（自由勾选起始波次、Boss 组合、词缀与强化词条开局并支持分享短码），并规划阶段十一。

## 2027-01-02 02:51（北京时间）· v0.34.0 可收集「喵星玩具箱」像素纪念品与实景/拍立得双端陈列

- **本次目标**：推进阶段十第二项——上线 **「喵星玩具箱」8 件可收集精细像素纪念品与木质展示柜**，打通 **随机事件 / 四位 Boss 击破 / 每日挑战** 解锁闭环，支持最多 **3 件** 同时陈列至 **竞技场猫窝旁胡桃木陈列垫** 与 **`800×960` 拍立得合照悬浮木架**，并兼容老玩家存档静默补发。
- **像素美术与资产亮点**：
  - 在 [`scripts/generate_sprites.py`](scripts/generate_sprites.py) 新增 `build_toybox_sheet()` 与 `build_toybox_mini_sheet()`，输出 `public/assets/sprites/toybox_sheet.png`（`256×32`，8 枚 `32×32` 透明底精细模型）与 `public/assets/sprites/toybox_mini_sheet.png`（`128×16`，8 枚 `16×16` 原生迷你模型）：涵盖 **毛线逗猫棒、发条小鱼、暴走防撞轮、雷霆电弧铃、犬王指挥哨、星辉羽毛、黄金猫薄荷罐、破晓八音盒**。
  - 经放大目检完成两轮精雕：修复发条小鱼双耳镂空钥匙深棕内孔、重构暴走防撞轮十字机械轮辐、精修雷霆电弧铃清晰 Z 字白青分叉闪电、将存在歧义的骨哨重绘为辨识度极高的 **犬王指挥哨（圆腔精钢哨 + 赤金犬牌）**、分离黄金猫薄荷罐双叶与破晓八音盒顶部独立 `♪` 金音符，并修正迷你八音盒弯月避免类似机器人双眼。
  - 在 [`src/render/renderer.ts`](src/render/renderer.ts) 新增猫窝旁胡桃木酒红绒布陈列垫（原生 `16×16` 零缩放糊边，金色稀有品偶发 1px 星芒且兼容 `reduceFlash`）；在 [`src/render/polaroid-card.ts`](src/render/polaroid-card.ts) 新增双猫之间墙面胡桃木黄铜角码悬浮架（`32×32` 精确 `2×` → `64×64`），仅在非空陈列时绘制并自动抬高爱心贴纸避让。
- **核心逻辑、存档兼容与 UI 亮点**：
  - 新增零依赖、无循环引用的纯逻辑模块 [`src/game/toybox.ts`](src/game/toybox.ts)：提供 `TOYBOX_ORDER`/`TOYBOX_DEFS`/`MAX_DISPLAYED_TOYBOX`、`normalizeToyboxList`/`normalizeDisplayedToybox`、`meetsToyboxCondition`/`evaluateToyboxUnlocks`、`toggleToyboxDisplayList`（满 3 件时平滑顶替最早放置件）、`pickAutoDisplayToybox`（金 > 稀 > 普排序）与 `formatToyboxSummary`。
  - 扩展 [`src/game/types.ts`](src/game/types.ts)（新增 `LifetimeStats` 事件三项统计、`MetaProgressData.unlockedToybox`/`displayedToybox`、`BattleHistoryEntry.displayedToybox`、`GameState.newToyboxUnlocks`）、[`src/game/meta.ts`](src/game/meta.ts)（归一化与 `getMetaSignature` 持久化）、[`src/game/modes.ts`](src/game/modes.ts)（历史战报快照与旧档回退）、[`src/game/polaroid.ts`](src/game/polaroid.ts)（拍立得合照快照往返）及 [`src/game/simulation.ts`](src/game/simulation.ts) / [`src/main.ts`](src/main.ts)（接入 Boss 击破、空投/黄金薄荷/巡逻截击事件结算、道场严格隔离、`syncToyboxFromProgress` 老存档启动静默补发与三项陈列操作）。
  - 在 [`src/ui/overlay.ts`](src/ui/overlay.ts) 与 [`src/styles.css`](src/styles.css) 扩展 **「喵星档案 → 玩具箱」第 7 标签页**（精简标签字样与微调面板宽至 `868px`，实测全部 **7 枚页签严格单行齐平**），含顶部 3 槽实景陈列台、`自动陈列`/`清空` 按钮、4×2 暖胡桃木凹格展示柜（`64×64` 精确 `2×` 像素精灵、黄铜铭牌、柔暖灰褐锁定剪影）与结算页新收藏横幅；全端版本标签统一对齐至 **`v0.34`**。
- **实机校验与两轮微调**：通过 Headless Chrome CDP 对 `1280×720` 下标题页（`v0.34`，`534 === 534`）、玩具箱标签页（`tabCount: 7`, `allTabsOneRow: true`, `633 === 633`, `467 === 467`, `backgroundSize: 512px 64px`）、导出 `800×960` 拍立得合照 PNG（悬浮木架三件纪念品无重叠）与实战客厅画面（猫窝旁陈列垫）逐帧截图目检，控制台 **0 报错**；依据首轮目检将竞技场陈列垫左移 `-6px`（夹紧 `>= 24`）留足与上排纸箱的清晰间距，并提亮未解锁纪念品剪影以柔和提示轮廓。
- **测试覆盖与校验**：新增 [`tests/toybox.test.ts`](tests/toybox.test.ts)（5 项测试，覆盖 8 件定义与旧档归一化、3 槽切换/顶替/自动按稀有度陈列、幂等解锁与签名、随机事件/巡逻截击解锁与道场隔离、老存档静默补发及战报/拍立得 `displayedToybox` 往返）；修复模块循环依赖后，全套 **32 文件 / 161 项用例**、`npm run typecheck` 与 `npm run build` 全部通过。
- **版本与路线图**：`package.json` 升至 `0.34.0`，同步更新 [`docs/ART_BIBLE.md`](docs/ART_BIBLE.md)、[`README.md`](README.md) 与 [`ROADMAP.md`](ROADMAP.md)（勾选阶段十第二项完成）。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp` 原始照片文件，严格未接触/未复制 `D:/other/cat` 内任何素材。
- **下一轮建议**：推进阶段十第三项——新增竞技场第 5 套主题（雨夜窗台咖啡角，含雨滴斜掠玻璃、暖黄咖啡灯晕、可碎陶瓷马克杯与配套舒缓芯片风 Lo-fi BGM）。

## 2027-01-02 01:52（北京时间）· v0.33.0 开场 / Boss 击败 / 凯旋像素双猫对话气泡小剧场（阶段十开启）

- **本次目标**：正式开启阶段十第一项——上线 **「开场 / Boss 击败 / 凯旋像素双猫对话气泡小剧场」**（非阻塞演出、支持点击推进与 `[X]` 一键跳过、默认开启且可在设置中切换），生动呈现 **Haru（银渐层英短 · 严肃冷幽默）** 与 **Chuyi（金棕虎斑长毛 · 蓬松元气狮吼）** 的反差人设。
- **像素美术与演出亮点**：
  - 在 [`src/render/renderer.ts`](src/render/renderer.ts) 新增原生 `480×270` 像素漫画气泡剧院 `drawSkitOverlay`（固定于底部安全带 `y=198..244`，零遮挡顶栏 HUD、Boss 条与底栏按键提示，播出期间自动隐让右下角事件胶囊与 DPS 浮窗防止重叠）：
    - 左右两侧同步渲染 Haru / Chuyi 实时换肤 + 三槽叠戴配饰合成头像（`64×64 → 32×32`），发言者上浮 `2px` 高亮、听众柔和暗化；
    - 中央气泡配像素阶梯指向尾巴（随发言者左右翻转）、高对比无糊边名牌胶囊（`HARU · 银霜` / `CHUYI · 金鬃`）、6 种纯像素表情徽章（`calm`/`smug`/`shock`/`happy`/`roar`/`sleepy`）与 `9px` 清晰打字机中文对白；
    - 场上发言猫头顶同步弹出迷你像素情绪气泡（自动避让 `AI` / `P1` / `P2` 徽标与 Chuyi 黑色耳尖毛簇）。
  - 在 [`src/ui/overlay.ts`](src/ui/overlay.ts) 与 [`src/styles.css`](src/styles.css) 为 **升级选卡面板**（Boss 击败衔接）与 **凯旋结算面板** 嵌入同风格 HTML 像素对话气泡条（通过 `syncSkitDom` 增量刷新避免打字机重绘弹窗，凯旋页收起后提供「重看凯旋双猫小剧场」按钮）。
- **核心逻辑、剧本库与音效亮点**：
  - 新增零 DOM / Canvas 依赖纯逻辑模块 [`src/game/skit.ts`](src/game/skit.ts)：内置 **17 组双猫反差幽默剧本**（开场 8 组覆盖四套场景主题 + Boss 连战 + 每日挑战 + 双人合作、Boss 击败 4 组精准对应 MK-V / G-IX / K-9 / O-IV、凯旋 5 组覆盖无伤 / 四冠 / 每日 / 双猫平分秋色 / 十波通关），每句严格 `≤ 18` 字保证单行锐利排版；共享 `SKIT_BOX_RECT` / `SKIT_SKIP_RECT` 单源命中区坐标，不消耗 `rngState` 确保每日种子确定性。
  - 扩展 [`src/game/types.ts`](src/game/types.ts)（新增 `SkitMood`/`SkitTrigger`/`SkitLine`/`SkitScript`/`SkitState`、`GameState.skit` 及 `skit_blip_haru`/`skit_blip_chuyi`）、[`src/game/settings.ts`](src/game/settings.ts)（新增默认 `true` 的 `showSkits` 兼容旧档归一化并纳入配置签名）、[`src/audio/sfx.ts`](src/audio/sfx.ts)（新增 Haru 低中频沉稳气泡音与 Chuyi 明快轻跃气泡音，按每 3 个有效字节流播放）及 [`src/game/simulation.ts`](src/game/simulation.ts) / [`src/main.ts`](src/main.ts)（接入开局、Boss 击破、凯旋、升级/结算持续推进、画布热区点击与 `[X]` 快捷跳过，招式道场保持静默）。
  - 全端版本标签（`package.json`、`overlay.ts`、`renderer.ts`、`share-card.ts`、`compare-chart.ts`、`polaroid-card.ts`）统一对齐至 **`v0.33`**。
- **实机校验与两轮精雕**：通过 Headless Chrome CDP 对 `1280×720` 下标题页（`v0.33`，`534 === 534`）、无障碍设置弹窗（将底部改为 `实时 DPS 小浮窗` + `双猫剧情小剧场` 两列并排并微收卡片间距至 `615 === 615` 彻底消除 `12px` 纵向滚动条）、开局 Haru 第一句（头顶 `..` 气泡与左下指向）、点击推进 Chuyi 第二句（右下狮吼声波徽章与右下指向）以及按 `[X]` 跳过全流程逐帧截图目检，控制台 **0 报错**；依据首轮截图将名牌/提示/跳过 pill 改为高对比无粗描边字效并将对白调至 `9px` 常规笔画，汉字锐利度大幅提升。
- **测试覆盖与校验**：新增 [`tests/skit.test.ts`](tests/skit.test.ts)（5 项测试，覆盖 17 组剧本字数与选择矩阵、打字机/语音回调/推进/跳过/热区、`showSkits` 旧档兼容与签名、模拟层不阻塞开场且与关闭态 `rngState` 逐位一致及 Boss 击破/双人/道场隔离、四冠凯旋 `victory` 剧本与重播）；全套 **31 文件 / 156 项用例**、`npm run typecheck` 与 `npm run build` 全部通过。
- **版本与路线图**：`package.json` 升至 `0.33.0`，同步更新 [`docs/ART_BIBLE.md`](docs/ART_BIBLE.md)、[`README.md`](README.md) 与 [`ROADMAP.md`](ROADMAP.md)（勾选阶段十第一项完成）。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp` 原始照片文件，严格未接触/未复制 `D:/other/cat` 内任何素材。
- **下一轮建议**：推进阶段十第二项——新增可收集「喵星玩具箱」像素纪念品（击破 Boss / 随机事件 / 每日挑战解锁毛线逗猫棒、发条小鱼、星辉羽毛等陈列装饰）。

## 2027-01-02 00:47（北京时间）· v0.32.0 双猫凯旋像素拍立得合照 PNG 导出（阶段九收官）

- **本次目标**：完成阶段九第四项（收官项）——上线 **`800×960` 竖版复古双猫凯旋像素拍立得合照 PNG 导出**，同步渲染当前主题场景、实时皮肤、三槽叠戴配饰、双猫小窝装扮与胜场称号，接入结算页、战绩回顾与衣橱三大导出入口，并规划阶段十路线图。
- **像素美术与构图亮点**：
  - 新增零平滑像素拍立得绘制器 [`src/render/polaroid-card.ts`](src/render/polaroid-card.ts)（严格 `imageSmoothingEnabled = false`）：
    - 外衬随场景主题切换的复古像素格纹桌布与顶部斜纹和纸胶带，象牙白正立拍立得相纸零锯齿配双层投影；
    - 取景窗 `640×480` 取自竞技场背景核心舞台（`sx=80, sy=4, 320×240`）精确 **2×** 最近邻放大，中央摆放装备的双猫小窝装扮（`48×40` 精确 **3×** → `144×120`，带贴地椭圆投影与主题光晕）；
    - 两侧由 `composeCatFrame48` 在 `48×48` 局部坐标系上完成实时换肤与 `neck → face → head` 三槽整数像素配饰叠层后精确 **4×** 放大至 `192×192`（凯旋与衣橱合照展示 Row 5 col 3/4 踩奶撒娇pose，歇业留念展示乖巧待机pose）；
    - 点缀滚球毛线球、金枪鱼罐头、小鱼干、猫薄荷、像素爱心/音符/闪光星、胶片橙红日期戳（`'YY MM DD`）及双线复古印章（`VICTORY / S+`、`MEMO / A`、`STUDIO / PHOTO`）；
    - 底部宽白相纸区呈现胜场称号丝带铭牌、双猫穿搭并排卡（`64×64` 换肤+配饰合成头像、皮肤名与完整三槽配饰摘要）、小窝装扮缩略徽章、战绩或累计胜场纪念及在线试玩水印。
- **核心逻辑与三大入口亮点**：
  - 新增零 DOM / Canvas 依赖的纯逻辑模块 [`src/game/polaroid.ts`](src/game/polaroid.ts)：提供 `POLAROID_WIDTH`/`POLAROID_HEIGHT`、`buildPolaroidFromState`、`buildPolaroidFromHistory`、`formatFilmDateStamp`、`formatPolaroidDate`、`formatAccessorySummary`、`getPolaroidStamp`、`formatPolaroidFilename`。
  - 扩展 [`src/game/types.ts`](src/game/types.ts) 与 [`src/game/modes.ts`](src/game/modes.ts)：`BattleHistoryEntry` 兼容新增可选字段 `nestDecor?: NestDecorId`（旧档缺失时安全回退当前装备小窝与默认称号）。
  - 在 [`src/render/renderer.ts`](src/render/renderer.ts)、[`src/main.ts`](src/main.ts)、[`src/ui/overlay.ts`](src/ui/overlay.ts) 与 [`src/styles.css`](src/styles.css) 接入三处导出入口（结算页 `凯旋拍立得` / `拍立得合照`、历史战报卡 `合照`、配饰称号页 `拍立得合照`），顺手修复结算页双猫头像未传入三槽配饰的一致性问题，并在切换档案标签时自动清空上一页导出提示条；全端版本标签统一对齐至 **`v0.32`**。
- **实机校验与两轮精雕**：通过 Headless Chrome CDP 抓取 `1280×720` 下标题页（`v0.32`，`534 === 534`）、配饰称号页（`614 === 614`、`448 === 448`、`headH: 19` 单行）、战绩回顾页（`369 === 369`、`203 === 203`）及 3 张真实导出的 `800×960` 拍立得 PNG（衣橱暖阳温室+蓝霜/赤狮+黄金鱼干宝座、Boss 连战午后客厅凯旋 S++星月小夜灯、极速十波暮光阳台留念），控制台 **0 报错**；依据首轮目检完成 5 项精雕：将配饰摘要改为 `/` 分隔并调 `11px` 消除三槽截断、拉开双猫站位至 `168`/`472` 并令小窝贴地（`floorBaseY - 94`）彻底避开星月台灯与鱼干旗杆、微缩右上印章至 `94×48`、增强四角闪光星晶体层次、切换档案页签自动清理 `exportNotice`。
- **测试覆盖与校验**：新增 [`tests/polaroid.test.ts`](tests/polaroid.test.ts)（3 项测试，覆盖尺寸/日期戳/配饰摘要、衣橱实时快照与文件命名、战报 `nestDecor` 持久化及旧档安全回退）；全套 **30 文件 / 151 项用例**、`npm run typecheck` 与 `npm run build` 全部通过。
- **版本与路线图**：`package.json` 升至 `0.32.0`，同步更新 [`docs/ART_BIBLE.md`](docs/ART_BIBLE.md)、[`README.md`](README.md) 与 [`ROADMAP.md`](ROADMAP.md)（**阶段九全部完成**，新增 **阶段十：双猫剧情小剧场、收集图鉴拓展与长线玩法** 规划）。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp` 原始照片文件，严格未接触/未复制 `D:/other/cat` 内任何素材。
- **下一轮建议**：正式开启阶段十第一项——新增开场/Boss 击败/凯旋像素双猫对话气泡小剧场（可跳过，展现 Haru 严肃冷幽默与 Chuyi 蓬松元气狮吼反差人设）。

## 2027-01-01 23:49（北京时间）· v0.31.0 季节限定像素配饰与可选实时 DPS 小浮窗

- **本次目标**：推进阶段九第三项——上线 **3 款季节限定像素配饰（圣诞小鹿角 / 端午粽子铃铛 / 新春红灯笼挂饰）** 与 **默认关闭的可选实时 DPS 小浮窗**，扩展双猫三槽衣橱为整齐 `3×3` 九格矩阵，并补齐局内零重叠秒伤/双猫分项/峰值实时监控。
- **像素美术与精灵资产亮点**：
  - 在 [`scripts/generate_sprites.py`](scripts/generate_sprites.py) 扩展 `build_accessories_sheet()` 至 **`144×16`**（9 枚 `16×16`）并扩展 `build_accessories_portrait_sheet()` 至 **`576×64`**（9 枚 `64×64`），经两轮放大拼图与 Haru/Chuyi 头像及全动作合成目检精雕：
    - `6` `reindeer_antlers`（圣诞小鹿角 · `head` · 圣诞限定）：酒红丝绒发箍 + 对称分叉暖棕鹿角 + 翠绿冬青双叶与鲜红浆果，贴合额顶且零遮挡双耳及 Chuyi 黑色猞猁耳尖毛簇；
    - `7` `zongzi_bell`（端午粽子铃铛 · `neck` · 端午限定）：五彩长命缕颈绳 + 修正加宽的饱满三角箬叶粽（微露莹白糯米与十字麻绳）+ 迷你金铃铛，Chuyi 大哈欠狮吼帧自动下移 `+4px` 避嘴；
    - `8` `lantern_charm`（新春红灯笼 · `face` · 新春限定）：左耳根外侧垂落圆鼓朱红金骨宫灯（外移 `2px` 避免贴眉）+ 暖黄透光灯芯 + 鎏金顶底与红金短流苏。
  - 在 [`src/render/accessory-anchors.ts`](src/render/accessory-anchors.ts) 接入 3 款限定配饰的帧级整数像素锚点，并同步更新 [`src/styles.css`](src/styles.css) `.acc-sprite` `background-size: 288px 32px` 与季节角标 `.acc-season-tag`。
- **核心逻辑、配置与 HUD 亮点**：
  - 新增零 DOM / Canvas 依赖的纯逻辑模块 [`src/game/dps.ts`](src/game/dps.ts)：实现 `3.0s` 滚动窗口实时 DPS 追踪器（最小有效跨度 `0.85s` 防止首击虚飙）、Haru / Chuyi 分项与合体技 50/50 均分统计、峰值单击/峰值秒伤留存及停手 3 秒自然衰减归零；在 [`src/game/simulation.ts`](src/game/simulation.ts) 接入实战击中、道场打桩及开局/重置/回标题清零全链路。
  - 扩展 [`src/game/meta.ts`](src/game/meta.ts)（`AccessoryDef` 新增可选 `seasonLabel`/`seasonAccent`，`ACCESSORY_ORDER` 扩至 9 款，旧档零破坏兼容）、[`src/game/types.ts`](src/game/types.ts)（新增 `LiveDpsSample`/`LiveDpsState`/`GameState.liveDps`）、[`src/game/settings.ts`](src/game/settings.ts)（新增默认 `false` 的 `showDpsOverlay` 并纳入旧档归一化与配置签名）。
  - 在 [`src/render/renderer.ts`](src/render/renderer.ts) 新增 `drawLiveDpsWidget`（单人/双人共享，固定 `108×38` 位于右下角，随机事件胶囊激活时自动抬高避让至 `y=188`）；同时在 [`src/ui/overlay.ts`](src/ui/overlay.ts) 与 [`src/main.ts`](src/main.ts) 接入设置弹窗通栏开关卡，并将标题徽章、`share-card.ts`、`compare-chart.ts` 与 `renderer.ts` 中的版本标签统一对齐至 **`v0.31`**。
- **实机校验与微调**：通过 Headless Chrome CDP 对 `1280×720` 下标题页（`v0.31`，`534 === 534`）、`配饰称号` 标签页（9 卡 `3×3` 整齐排布、`圣诞限定`/`端午限定`/`新春限定` 角标清晰、`backgroundSize: 288px 32px` 零溢出）、无障碍设置弹窗（`632 === 632` 通栏 DPS 开关卡）及招式道场实机 `H:35 C:62` 双猫 DPS 浮窗逐帧截图目检，控制台零报错；顺手将 DPS 浮窗底色不透明度从 `0.88` 提升至 `0.94` 以对齐顶栏街机 HUD 并彻底遮挡底部滚动毛线球残影。
- **测试覆盖与校验**：新增 [`tests/dps-overlay.test.ts`](tests/dps-overlay.test.ts)（3 项测试，覆盖开关默认关闭/旧档归一化/签名、3 秒滚动窗口/合体技均分/峰值留存/归零衰减以及模拟层实战/道场/重置链路），更新 [`tests/wardrobe-and-titles.test.ts`](tests/wardrobe-and-titles.test.ts)（覆盖 9 款配饰与季节限定购买/叠戴/全动作锚点/Chuyi 狮吼避嘴）；全套 **29 文件 / 148 项用例**、`npm run typecheck` 与 `npm run build` 全部通过。
- **版本与路线图**：`package.json` 升至 `0.31.0`，同步更新 [`docs/ART_BIBLE.md`](docs/ART_BIBLE.md)、[`README.md`](README.md) 与 [`ROADMAP.md`](ROADMAP.md)（勾选阶段九第三项完成）。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp` 原始照片文件，严格未接触/未复制 `D:/other/cat` 内任何素材。
- **下一轮建议**：推进阶段九第四项（收官项）——新增双猫凯旋像素拍立得合照 PNG 导出（同步渲染当前皮肤、三槽配饰、小窝装扮与胜场称号）。

## 2027-01-01 22:48（北京时间）· v0.30.0 第四位大体型多阶段 Boss「星辉夜鹰无人机 O-IV」与四冠连战

- **本次目标**：推进阶段九第二项——上线第四位大体型多阶段 Boss **「星辉夜鹰无人机 O-IV（Nighthawk Drone O-IV）」**，补齐独立 `384×64` 六帧像素精灵表与 `20×20` 徽章、三段高机动空战招式、二阶段「星陨俯冲态!」、Boss 图鉴第四枚永久奖励（星辉翎羽徽章 +8% 移速）、**Boss 连战升级为四场四冠决战（客厅→阳台→书房→暖阳温室）** 及全 9 种敌人图鉴。
- **像素美术与精灵资产亮点**：
  - 在 [`scripts/generate_sprites.py`](scripts/generate_sprites.py) 新增 `build_boss_nighthawk_sheet()` 与 `build_boss_nighthawk_icon()`，输出 `public/assets/sprites/boss_nighthawk_sheet.png`（`384×64`）与 `public/assets/sprites/boss_nighthawk_icon.png`（`20×20`），经三轮放大目检精雕：
    - 帧 `0-1`（星轨巡弋悬停态）：倒三角流线午夜靛蓝 Bayer 2×2 抖动装甲躯干、三段刀锋分叉金属羽翼（修正首二版飞羽断开与身形偏圆问题，牢固焊接留清晰暗槽）、鎏金 V 领护条、深槽菱形青辉星核、双撇侦察耳羽、锐利 V 型电子护目镜及分叉尾舵与双联窄锐反重力尾焰；
    - 帧 `2-3`（星羽充能蓄力态）：双翼大幅后掠张开、翼尖十字星芒闪烁、星核暴胀高亮；
    - 帧 `4-5`（二阶段「星陨俯冲态!」）：翼甲绽开洋红过载裂纹（`#FF5CA8`）、护目镜转为炽金洋红怒光、喷口喷出长青紫尾焰与飘散星火星尘；
    - `20×20` 徽章严格以 `(9.5, 9.5)` 为对称中心，收拢耳羽于星金盾缘内，锐利 V 眼与菱形星核高对比辨识。
  - 在 [`src/render/renderer.ts`](src/render/renderer.ts) 接入 `feather_fan`（三/五道扇形星轨预警线）、`star_dive`（青金俯冲轨迹与末端十字准星）、`meteor_sweep`（青金/洋红星靶落点圈），悬停视觉起伏 `hoverLift`、专属双色呼吸脚环以及单人/双人顶部 Boss 血条与 `boss_nighthawk_icon.png` 徽章。
- **核心逻辑、图鉴、模式与音效亮点**：
  - 扩展 [`src/game/types.ts`](src/game/types.ts)（新增 `boss_nighthawk_drone`、`feather_fan`/`star_dive`/`meteor_sweep`、`boss_wing`/`boss_meteor`）、[`src/game/arena.ts`](src/game/arena.ts)（`hp: 640 / speed: 38 / damage: 17 / score: 2400`，W5/10/15/20 四位 Boss 轮换压轴）、[`src/game/daily.ts`](src/game/daily.ts)（加入每日 Boss 池 4 选 2，`O-IV` 短标）。
  - 扩展 [`src/game/codex.ts`](src/game/codex.ts) 与 [`src/game/meta.ts`](src/game/meta.ts)：新增「星辉翎羽徽章」（首破解锁每局双猫基础移速 `+8%`），全 4 位 Boss 制霸升级为 **「四冠霸主徽章」**；敌人图鉴扩充至 **9 种**（保持既有 `boss_rush_clear`/`triple_crown`/`enemy_scholar` ID 零破坏兼容旧档）。
  - 升级 [`src/game/modes.ts`](src/game/modes.ts) 与 [`src/game/simulation.ts`](src/game/simulation.ts)：**Boss 连战升级为 4 场四冠决战**（客厅 MK-V → 阳台 G-IX → 书房 K-9 → **暖阳温室 O-IV**，W20 阶梯 `1446 HP`，通关额外 `+50` 罐）；实现 `updateNighthawkBoss` 三段循环（轻击不打断/重击可打断 `feather_fan` 与 `star_dive`，俯冲撞碎掩体反弹 4 向 `plasma_orb`、二阶段双连折返俯冲、穹顶流星阵 `lightning_bolt` + `boss_ring` + 震裂掩体与 6–8 向环弹），并在 [`src/game/companion-ai.ts`](src/game/companion-ai.ts) 接入 `star_dive` 与 `meteor_sweep` AI 自动闪避预警。
  - 升级 [`src/audio/sfx.ts`](src/audio/sfx.ts)：新增 `boss_wing`（金属羽翼振风与清冽星鸣）与 `boss_meteor`（流星陨落轰鸣与晶体碎响）。
- **测试覆盖与校验**：
  - 新增 [`tests/boss-nighthawk.test.ts`](tests/boss-nighthawk.test.ts)（4 项测试，覆盖四 Boss 轮换与 W20 `1446 HP`、星羽扇射轻/重击打断与星陨俯冲撞箱反弹 4 向弹幕、穹顶流星阵伤害与震裂纸箱、二阶段「星陨俯冲态!」8 向 `static_orb` + 双连俯冲及首破解锁 `+8%` 移速奖励）；
  - 同步更新 `boss.test.ts`、`boss-hound.test.ts`、`boss-golem-and-codex.test.ts`、`balance.test.ts`、`daily-and-share.test.ts`、`meta.test.ts`、`modes-and-report.test.ts`、`wardrobe-and-titles.test.ts` 对 4 Boss / 9 敌人 / 4 场连战的断言；全套 **28 文件 / 145 项用例**、`npm run typecheck` 与 `npm run build` 全部一次通过。
- **版本与路线图**：`package.json` 升至 `0.30.0`，标题徽章、分享战报卡与战绩对比图默认版本对齐至 `v0.30`；同步更新 [`docs/ART_BIBLE.md`](docs/ART_BIBLE.md)、[`README.md`](README.md) 与 [`ROADMAP.md`](ROADMAP.md)（勾选阶段九第二项完成）。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp` 原始照片文件，严格未接触/未复制 `D:/other/cat` 内任何素材。
- **下一轮建议**：推进阶段九第三项——新增季节限定像素配饰（圣诞小鹿角、端午粽子铃铛、新春红灯笼挂饰）与可选实时 DPS 小浮窗。

## 2027-01-01 21:48（北京时间）· v0.29.0 竞技场随机小事件（罐头空投雨 / 黄金猫薄荷狂欢 / 突袭发条巡逻队）

- **本次目标**：正式开启阶段九第一项——上线 **三大竞技场随机小事件（罐头空投雨 / 黄金猫薄荷狂欢 / 突袭发条巡逻队）**，补齐局内波次变化惊喜感、专属降落伞空投像素资产、芯片风音效与右下角零重叠事件倒计时胶囊，并严格维持 W1 / 道场 / Boss 连战静默与每日种子确定性。
- **像素美术与精灵资产亮点**：
  - 在 [`scripts/generate_sprites.py`](scripts/generate_sprites.py) 新增 `build_events_sheet()` 并输出 `public/assets/sprites/events_sheet.png`（`64×16`，4 枚 `16×16`），经两轮 `12×` 放大拼图目检精雕：
    - `0` `can_airdrop`（罐头空投雨）：深蔚蓝圆角底框 + 拱形红白条纹降落伞 + 对称白伞绳 + 海蓝罐身粉红鱼肉金枪鱼小罐头；
    - `1` `golden_catnip`（黄金猫薄荷狂欢）：深翡翠圆角底框 + 翠金修长双瓣猫薄荷叶（留足呼吸留白与黄金叶脉）+ 分离嫩芽与微星；
    - `2` `clockwork_patrol`（突袭发条巡逻队）：深绯紫警示底框 + 闪烁赤橙警灯罩 + 精钢银窄座 + 镂空黄铜双耳发条钥匙（消除首版“眉毛脸”既视感）；
    - `3` `airdrop_chute`（实景空投降落伞顶罩）：透明底对称五瓣红白条纹伞罩、四条连贯米白伞绳与黄铜小挂扣，实景无缝悬吊 `items_sheet.png` 真实道具。
  - 在 [`src/render/renderer.ts`](src/render/renderer.ts) 新增 `drawAirdropTargetRing`（随高度收紧的椭圆十字靶心，兼容 `highContrastTelegraph`）、`drawAirdrop`（轻摆飘落降落伞）、`golden_catnip` 翠金双层脚环、`drawPatrolMarker`（红黄交替闪烁 `7×7` 像素 `!` 警报菱标，抬高至 `y-29` / 精英 `y-46` 避开发条柄）以及右下角零重叠 **`134×20` 像素倒计时胶囊 `drawArenaEventPill`**（`x=336..470, y=230..250`，兼容单人/双人/Boss 12 词条满格）。
- **核心逻辑、音效与平衡性亮点**：
  - 新增零 DOM / Canvas 依赖的纯逻辑模块 [`src/game/events.ts`](src/game/events.ts)：提供 `ARENA_EVENT_ORDER` / `ARENA_EVENT_DEFS`、`createInitialArenaEventState`、`resetArenaEventForWave`、`canRollArenaEvent`、`rollArenaEventId`（常规 W2+ 基础 `55%` / 保底 `100%` 且尽量不连重，Boss 波 `45%` 仅抽支援型事件）、`pickSafeAirdropPosition`（`minY = top + 42` 避开顶栏遮挡与障碍框）、`buildAirdropKinds`、`buildPatrolSpawnList` 与增益倍率函数。
  - 接入 [`src/game/types.ts`](src/game/types.ts)（新增 `ArenaEventId`、`EventAirdrop`、`ArenaEventState`、`GameState.arenaEvent` 及 4 个音效事件）与 [`src/game/simulation.ts`](src/game/simulation.ts)（导出 `triggerArenaEvent`，实现 `updateArenaEvent` 空投平稳落地、狂欢期间全猫狂暴加速 `+18%` / 得分 `+25%` / 星尘飘升、巡逻队左右双侧进场与限时全歼截击大奖 `+260` 分/`+8` 罐/必掉罐头/`+16` 协同槽，全流程走 `nextRand(state)` 确保每日种子一致，道场严禁触发）。
  - 在 [`src/audio/sfx.ts`](src/audio/sfx.ts) 新增 4 个 16-bit 芯片风音效：`event_airdrop`、`event_catnip`、`event_patrol` 与 `event_clear`。
- **实机校验与微调**：通过 Headless Chrome CDP 对 `1280×720` 下默认标题页（`v0.29`，`534 === 534` 零溢出）与三大随机事件实景截图（罐头空投雨、黄金猫薄荷狂欢、突袭发条巡逻队 `1/4 · 12s`）逐帧目检，控制台 **0 报错**；依据首轮截图完成 3 项精雕：将空投起始高度自 `140px` 收紧至 `96px`（下落速度 `74px/s`）并抬高安全 `minY` 至 `top + 42` 避免顶栏遮挡、将右下角胶囊升至 `134×20` 实现 `16×16` 徽章上下 `2px` 严格居中、将巡逻队 `!` 菱标上移避开发条钥匙柄。
- **测试覆盖**：新增 [`tests/arena-events.test.ts`](tests/arena-events.test.ts)（6 项测试，覆盖波次/道场/Boss 连战护栏、保底与防连重、空投安全坐标、W1 静默、空投落地至少 2 罐、黄金薄荷 `+25%` 得分倍率与加速、巡逻队限时截击大奖以及每日种子确定性一致）；全套 **27 文件 / 141 项用例** 与 `typecheck` / `build` 全部通过。
- **版本与路线图**：`package.json` 升至 `0.29.0`，标题徽章、分享战报卡与战绩对比图默认版本统一对齐至 `v0.29`；同步更新 [`docs/ART_BIBLE.md`](docs/ART_BIBLE.md)、[`README.md`](README.md) 与 [`ROADMAP.md`](ROADMAP.md)（勾选阶段九第一项完成）。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp` 原始照片文件，严格未接触/未复制 `D:/other/cat` 内任何素材。
- **下一轮建议**：推进阶段九第二项——新增第四位大体型多阶段 Boss「星辉夜鹰无人机 O-IV」与独立 `384×64` 像素精灵表/图鉴徽章奖励。

## 2027-01-01 20:51（北京时间）· v0.28.0 进阶 Boss 挑战词缀（狂暴加速 / 弹幕风暴 / 双倍精英）与战绩对比曲线图导出

- **本次目标**：完成阶段八收官项——上线 **三大可自由叠选的进阶 Boss 挑战词缀（狂暴加速 / 弹幕风暴 / 双倍精英）** 与 **`960×540` 精细像素战绩对比曲线图 PNG 导出**，并同步规划阶段九路线图。
- **像素美术与精灵资产亮点**：
  - 在 [`scripts/generate_sprites.py`](scripts/generate_sprites.py) 新增 `build_affixes_sheet()` 并输出 `public/assets/sprites/affixes_sheet.png`（`48×16`，3 枚 `16×16` 像素徽章），经两轮 `12×` 放大目检精雕：
    - `frenzy`（狂暴加速）：深绯圆盾衬底 + 炽橙明黄斜冲火焰箭矢与分离速度残影线；
    - `bullet_storm`（弹幕风暴）：深靛底框 + 紧凑暖金炮核与分离旋绕的青白/绯红弹珠（杜绝雪花粘连感）；
    - `double_elite`（双倍精英）：深紫金底框 + 暗槽分明的错落红宝石/天蓝碎钻双鎏金小皇冠。
  - 新增纯像素走势图导出器 [`src/render/compare-chart.ts`](src/render/compare-chart.ts)（`960×540`，严格关闭双线性平滑）：左主图渲染综合得分折线（梯度面积 + 均分虚线 + 胜利星标 + 原生 `16×16` 词缀徽章），右副图渲染 Haru 冰蓝 vs Chuyi 琥珀金双猫输出折线与完美闪避率青绿副柱，顶部附进步幅度印章、底部附 5 格汇总条与在线试玩水印；依据首轮实机图精调了 `computeNiceMax`（新增 `2.5/4/6/8` 阶梯使 `4820` 映射至 `6000` 纵轴）并将底部词缀图标升至原生整数 `16×16`。
- **核心逻辑、持久化与 UI 亮点**：
  - 新增零 DOM / Canvas 依赖的纯逻辑模块 [`src/game/affixes.ts`](src/game/affixes.ts)（持久化键 `meow-arena-affixes-v1`，默认全关零漂移）：提供 `normalizeBossAffixes`、`toggleBossAffix`、`getBossAffixSignature`、`computeBossAffixMods`、`scaleBossWindup`、`applyDoubleEliteToQueue`、`formatBossAffixTags`。
  - 接入 [`src/game/types.ts`](src/game/types.ts)、[`src/game/simulation.ts`](src/game/simulation.ts) 与 [`src/game/modes.ts`](src/game/modes.ts)：
    - 新增 `selectedAffixes` / `activeAffixes` 开局快照隔离（局内切换不污染战报，道场演练自动清空）；
    - 完整驱动 MK-V / G-IX / K-9 三位 Boss：狂暴加速提升移速 `1.22×`、激光角速度 `1.18×`、缩短冷却/收招 `0.76×` 与前摇 `0.85×`（保底 `0.34s`）；弹幕风暴增加全部环/扇/螺旋与转阶段弹幕 `+2` 颗（弹速 `1.12×`）及 G-IX 落雷阵 `+1` 道；双倍精英在 Boss 波追加 `2` 名精英护卫并令常规 W3+ 精英翻倍；
    - 词缀风险收益：积分倍率最高 `+70%`（Boss 击杀/过波/通关），每击破 Boss 额外奖励 `+8~+28` 罐、挑战通关额外奖励 `+10~+30` 罐；
    - `BattleReport` 与 `BattleHistoryEntry` 兼容新增可选 `affixes` 快照，新增 `buildHistoryComparisonStats` 与 `formatComparisonChartFilename` 聚合正序成长轨迹。
  - 接入 [`src/render/renderer.ts`](src/render/renderer.ts)、[`src/render/share-card.ts`](src/render/share-card.ts)、[`src/ui/overlay.ts`](src/ui/overlay.ts)、[`src/styles.css`](src/styles.css) 与 [`src/main.ts`](src/main.ts)：标题页新增单行紧凑 `.affix-select-bar`、Boss 血条右侧绘制词缀小徽章与横幅后缀、战绩回顾顶栏新增 `导出对比曲线 PNG` 按钮并展示词缀徽章芯片。
- **实机校验与微调**：通过 Headless Chrome CDP 对 `1280×720` 下默认标题页（`v0.28`，`534 === 534`、`affixH: 29`）、每日挑战+三词缀全开最矮冗余态（`570 === 570`，`top: 72 / bottom: 648` 零溢出）、战绩回顾页（`462 === 462`、`296 === 296` 零滚动溢出）、实际导出的 `960×540` 对比曲线 PNG 以及 `Boss 连战` 三词缀实机 HUD（Boss 血条右侧 3 枚徽章清晰对齐）逐帧截图目检，零控制台报错；经目检优化了 `compare-chart.ts` 纵轴阶梯比例与 `16×16` 整数像素图标清晰度。
- **测试覆盖**：新增 [`tests/affixes-and-chart.test.ts`](tests/affixes-and-chart.test.ts)（5 项测试，覆盖词缀清洗/切换/倍率/下限保护、W1–W5 与 Boss 连战双倍精英队列、局内快照隔离/狂暴移速/弹幕加量/Boss 击破额外观测及道场隔离、以及对比曲线空列表/单局基线/多局正序反转与文件名生成）；全套 **26 文件 / 135 项用例** 与 `typecheck` / `build` 全部通过。
- **版本与路线图**：`package.json` 升至 `0.28.0`、标题徽章与分享卡/对比图默认版本对齐至 `v0.28`；同步更新 [`docs/ART_BIBLE.md`](docs/ART_BIBLE.md)、[`README.md`](README.md) 与 [`ROADMAP.md`](ROADMAP.md)（阶段八全部收官并规划阶段九）。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp` 原始照片文件，严格未接触/未复制 `D:/other/cat` 内任何素材。
- **下一轮建议**：正式开启阶段九第一项——新增竞技场随机小事件（罐头空投雨 / 黄金猫薄荷狂欢 / 突袭发条巡逻队）。

## 2027-01-01 19:50（北京时间）· v0.27.0 双猫三槽叠戴像素配饰与胜场称号墙

- **本次目标**：推进阶段八第三项——上线 **双猫像素外观配饰槽（头饰 / 颈饰 / 眼颊三槽可叠戴）** 与 **8 枚胜场称号展示墙**，打通战斗精灵、64×64 头像、街机 HUD、选角界面、历史战报与 `960×540` PNG 分享战报卡全链路外观同步。
- **像素美术与精灵资产亮点**：
  - 在 [`scripts/generate_sprites.py`](scripts/generate_sprites.py) 新增两套精细像素配饰表，经两轮放大拼图与 Haru/Chuyi 全动作实机合成目检精雕（收腰蝴蝶结双翼、雕刻五瓣樱花花瓣缺口、圆润星月围巾弯月与流苏、清透黄铜圆框镜、简化清脆铃铛开口）：
    - `public/assets/sprites/accessories_sheet.png`（`96×16`，6 枚 `16×16`）：绯红蝴蝶结（初始赠礼）、迷你金皇冠、金铃铛领巾、星月小围巾、学霸圆框镜（镜片中心距严格 `6px`，1:1 对齐 `48×48` 精灵双眼）、樱花腮边贴；
    - `public/assets/sprites/accessories_portrait_sheet.png`（`384×64`，6 枚 `64×64` 透明叠层）：精准贴合 Haru & Chuyi 正脸双耳、额顶、双眼与颈胸，左耳角樱花避让蝴蝶结翼环。
  - 新增纯坐标锚点模块 [`src/render/accessory-anchors.ts`](src/render/accessory-anchors.ts)，逐帧镜像 `draw_haru_frame`/`draw_chuyi_frame` 的 `(head_ox, head_oy)` 位移，严格按 `neck → face → head` 渲染层级叠戴并在 **Chuyi 大哈欠狮吼帧（Row 4 col 1..3）自动将颈饰下移 `+4px`** 避开张嘴与白尖牙，残影与闪白帧自动跳过原色配饰。
- **核心逻辑、档案兼容与 UI 亮点**：
  - 扩展 [`src/game/types.ts`](src/game/types.ts)、[`src/game/meta.ts`](src/game/meta.ts) 与 [`src/game/modes.ts`](src/game/modes.ts)：新增 `AccessorySlot`/`AccessoryId`/`EquippedAccessories`/`TitleId`、`ACCESSORY_DEFS`（6 款）、`TITLE_DEFS`（8 枚：见习铲屎官 / 客厅守护者 / 极速十波王 / 三冠制霸者 / 破晓守望猫 / 双猫合鸣大师 / 无伤传说 / 喵星至高皇）；旧档归一化自动补齐初始赠礼 `red_bow` 并安全过滤未解锁或错槽脏数据；`BattleHistoryEntry` 兼容留存 `equippedTitle` 与双猫配饰快照。
  - 扩展 [`src/game/simulation.ts`](src/game/simulation.ts)：新增 `purchaseAccessory`、`toggleCatAccessory`、`clearCatAccessories`、`equipTitle`、`buildTitleSnapshot`、`getTotalWins` 与 `state.newTitles` 结算解锁提示；`getMetaSignature` 纳入配饰与称号自动落盘持久化。
  - 扩展 [`src/render/skin-palette.ts`](src/render/skin-palette.ts)、[`src/render/renderer.ts`](src/render/renderer.ts)、[`src/render/share-card.ts`](src/render/share-card.ts)、[`src/ui/touch-controls.ts`](src/ui/touch-controls.ts) 与 [`src/ui/overlay.ts`](src/ui/overlay.ts)：新增 `getComposedPortraitCanvas`/`getComposedPortraitUrl` 缓存合成换肤+配饰 `64×64` 头像；标题页顶部新增可点击称号徽章直达 **`喵星档案 → 配饰称号`** 第 6 标签页（双猫实时预览、3×2 配饰叠戴格、一键清空与 4×2 胜场称号墙），结算与分享战报 PNG 同步展示称号与穿戴外观。
- **实机校验与微调**：通过 Headless Chrome CDP 对 `1280×720` 下默认标题页（`v0.27`，`493 === 493`、`badgeRowH: 19` 单行）、`配饰称号` 标签页（6 标签单行 `allTabsOneRow: true`、`panelH: 554 === panelScrollH: 554`、`bodyClientH: 388 === bodyScrollH: 388` 零滚动溢出、扣罐精确 `200 - 145 = 55`）、穿戴后标题页与 2P 招式道场双猫左右朝向实景叠戴逐帧截图目检，零应用报错（仅本地静态服无 `favicon.ico`）；根据实机截图精简 4 条配饰简介文案，消除卡片单行 `...` 截断。
- **测试覆盖**：新增 [`tests/wardrobe-and-titles.test.ts`](tests/wardrobe-and-titles.test.ts)（5 项测试，覆盖默认赠礼与旧档安全清洗、购买防重/双猫独立三槽叠戴/同槽替换/摘下/清空、8 枚胜场称号动态解锁与佩戴及战报历史快照、Boss 连战通关触发 `newTitles` 与重开清空、以及全 7 行动作帧整数锚点与 Chuyi 狮吼下移避嘴）；全套 **25 文件 / 130 项用例** 与 `typecheck` / `build` 全部通过。
- **版本与路线图**：`package.json` 升至 `0.27.0`、标题徽章与分享卡默认版本对齐至 `v0.27`；同步更新 [`docs/ART_BIBLE.md`](docs/ART_BIBLE.md)、[`README.md`](README.md) 与 [`ROADMAP.md`](ROADMAP.md)（勾选阶段八第三项完成）。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp` 原始照片文件，严格未复制/未嵌入 `D:/other/cat` 内任何素材。
- **下一轮建议**：推进阶段八第四项（收官项）——新增进阶 Boss 挑战词缀（狂暴加速 / 弹幕风暴 / 双倍精英）与战绩对比曲线图导出。

## 2027-01-01 18:54（北京时间）· v0.26.0 本地双人同屏合作模式（P1 Haru / P2 Chuyi、双血条 HUD 与合体共鸣双按判定）

- **本次目标**：推进阶段八第二项——上线 **「本地双人同屏合作模式（Local 2P Co-op）」**，实现 **P1 Haru（WASD）与 P2 Chuyi（方向键）** 同键盘零冲突独立操作、对称双血条街机 HUD、**合体共鸣双按判定（`F` + `/`）** 与倒地队友贴身拉起救援。
- **核心架构与双人机制亮点**：
  - 新增零 DOM / Canvas 依赖的纯逻辑模块 [`src/game/coop.ts`](src/game/coop.ts)（持久化键 `meow-arena-coop-v1`，默认 `false`，与 AI 伙伴开关严格互斥）：
    - **双人独立按键映射零冲突**：P1 Haru 固定 `WASD` 移动 + `J`/左键连招 + `L`/`C`/中键蓄力 + `Space`/`LShift`/右键闪避 + `Q` 大招 + `F` 合体；P2 Chuyi 固定 `↑↓←→` 移动 + `,`/`Numpad1` 连招 + `.`/`Numpad2` 蓄力 + `RShift`/`Numpad3`/`NumpadEnter` 闪避 + `;`/`Numpad4`/`Enter` 大招 + `/`/`Numpad0`/`Quote` 合体（开启自瞄便于纯键盘畅玩，双人模式下 `P1` 移动禁用方向键回退避免串键）。
    - **共享 `roster` 单源真理与模拟层参数化**：在 [`src/game/types.ts`](src/game/types.ts) 与 [`src/game/simulation.ts`](src/game/simulation.ts) 新增 `CoopState`、`state.p2`、`setCoopEnabled` / `toggleCoopMode`、`getActiveFighters` / `getNearestLivingFighter` / `isTandemSynergyActive`；复用全部三段连招、两段蓄力、完美闪避子弹时间、反击重击、大招、静电护盾与障碍碰撞逻辑至双人实体（可选第 4 参数 `tickGame(state, input, rawDt, p2Input)` 保持单人及全部历史测试签名零破坏）。
    - **全链路敌我互动与平衡**：所有敌人、电球、Boss 落雷/旋风吸尘/旋转激光/锁链扑咬/重扑与拾取道具均按最近存活猫或全员检测；非道场双人局敌人血量轻量协同缩放 `1.28×`；双方交替命中敌人或训练木桩同样触发 **「默契连携」** 与 3 层 **「心意相通」**。
    - **合体共鸣双按判定 & 救援容错**：协同槽满 100% 且双猫均存活时，一方先按开启 **`0.65s` 双按窗口**（`P1✓` / `P2✓`、青金虚线连线与顶栏倒数提示），另一方窗内跟按触发 **`1.18×` 伤害强化版「双人共鸣·银霜狮吼交响!」**；单方力竭不触发战败，支持 **贴身 `1.5s` 读条拉起（40% HP）**、**存活方单按「羁绊唤醒」** 或 **过波自动归队（45% HP）**。
- **像素美术与 UI 亮点**：
  - 在 [`src/render/renderer.ts`](src/render/renderer.ts) 新增手工 `13×9` 点阵像素 `P1`/`P2` 徽标（`drawPixelPlayerBadge`）与对称四分区双血条街机 HUD（`drawCoopHud`：左卡 P1 Haru `6..138`、中左波次/分数/DPS `142..238`、中右双按共鸣槽与 3 颗默契点 `242..338`、右卡 P2 Chuyi `342..474`，Boss 条下移至 `y=48..70` 零遮挡），并绘制冰蓝/琥珀金脚环、共鸣等待连线、倒地 `ZZZ` 与翠绿拉起进度条。
  - 在 [`src/ui/overlay.ts`](src/ui/overlay.ts)、[`src/styles.css`](src/styles.css) 与 [`src/main.ts`](src/main.ts) 接入标题页 `2P 关 / 2P合作 开` 按钮（等高 `44px` 暖金珊瑚渐变）、设置弹窗 `双猫协同模式`（`2P:开/关` 与 `AI:开/关` 清晰标注互斥）与暂停菜单快捷开关，双人道场同样支持自由合练且严格零污染存档。
- **实机校验与微调**：通过 Headless Chrome CDP 对 `1280×720` 下标题默认态（`v0.26`，`494 === 494`）、2P 开启态、设置弹窗（`585 === 585`、`barH: 49 === 49`）、双人招式道场实机同屏、按 `F` 进入双按共鸣等待态及暂停菜单逐帧截图目检，控制台 **0 报错**；依据首轮截图完成 3 项精修：压缩 2P 标题提示行至单行（`494px` 消除孤行）、将共鸣待命短标改为 `P1✓` / `P2✓` 下移至脚边避免与 `P1` 徽标及横幅叠字、将设置弹窗互斥双开关明确标注为 `2P:开/关` 与 `AI:开/关`。
- **测试覆盖**：新增 [`tests/coop.test.ts`](tests/coop.test.ts)（5 项综合测试，覆盖默认关闭零漂移/按键零重叠/AI 互斥、双人固定 P1 Haru 与 P2 Chuyi 独立移动攻击及 `1.28×` 协同血量、双按共鸣窗口超时复位与触发 `coopResonance`、单方力竭贴身 1.5s 拉起/单按羁绊唤醒/过波自动归队、以及双人「默契连携」与道场零污染存档）；全套 **24 文件 / 125 项用例** 与 `typecheck` / `build` 全部通过。
- **版本与路线图**：`package.json` 升至 `0.26.0`、标题徽章与分享卡默认版本对齐至 `v0.26`；同步更新 [`docs/ART_BIBLE.md`](docs/ART_BIBLE.md)、[`README.md`](README.md) 与 [`ROADMAP.md`](ROADMAP.md)（勾选阶段八第二项完成）。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp` 原始照片文件，严格未复制/未嵌入 `D:/other/cat` 内任何素材。
- **下一轮建议**：推进阶段八第三项——新增双猫像素外观配饰槽（蝴蝶结、铃铛领巾、迷你皇冠等可叠戴小饰品）与胜场称号展示。

## 2027-01-01 17:55（北京时间）· v0.25.0 AI 伙伴三档战术指令切换与双猫「默契连携」协同加成

- **本次目标**：正式开启阶段八第一项——上线 **AI 伙伴三档战术指令切换（护主 / 突袭 / 风筝）** 与 **双猫交替命中「默契连携」协同加成**，并配套全新 `companion_tactics_sheet.png` 精细像素徽章与可自定义快捷键 `G`（兼容 `4`）。
- **像素美术与精灵资产亮点**：
  - 在 [`scripts/generate_sprites.py`](scripts/generate_sprites.py) 新增 `build_companion_tactics_sheet()` 并输出 `public/assets/sprites/companion_tactics_sheet.png`（`48×16`，3 枚 `16×16` 像素战术徽章），经三轮 `12×` 放大目检精雕：
    - `guard`（护主阵势）：冰蓝银霜镶金盾牌 + 分离粉白猫肉球印；
    - `assault`（突袭猛攻）：赤橙鎏金对称交叉双剑（尖锋/横格护手/握柄锐利对称）；
    - `kite`（风筝游击）：翠绿薄荷斜飞轻羽 + 象牙羽轴 + 青白风弧（填补内空洞零碎点）。
  - 在 [`src/render/particles.ts`](src/render/particles.ts) 新增 `tandem_burst` 粒子（冰蓝×暖金双半环 + 交叉十字像素星芒）。
  - 在 [`src/render/renderer.ts`](src/render/renderer.ts) 接入战术语义色脚环（护主冰蓝 / 突袭炽橙 / 风筝翠绿虚线）、护主 `88px` 内主猫冰蓝护卫微环、满层「心意相通」银金虚线羁绊链（兼容 `reduceFlash`）、切令瞬间 `AI` 徽标上方弹出原生 `16×16` 像素徽章与 `y-78` 无遮挡短跳字，以及协同槽正下方 `x=259..350, y=31..42` 零重叠 `[G] 战术` + 3 颗 `4×3` 默契点 HUD 小牌。
- **核心玩法、音频与交互亮点**：
  - 升级 [`src/game/companion-ai.ts`](src/game/companion-ai.ts) 与 [`src/game/types.ts`](src/game/types.ts)：新增 `CompanionCommand`、`COMPANION_COMMAND_DEFS`（护主 12% 主猫减伤光环 + `8.2s` 援护冷却；突袭全屏追猎 Boss/精英 +20% 伤/+12% 移速/加速攻击；风筝 `1.22×` 预警灵敏 + 缩短闪避冷却 + 每次命中 `+2.0` 协同槽）、`COMPANION_CMD_STORAGE_KEY`（持久化偏好）、`computeCompanionSyncMods` 与 `getCompanionGuardPlayerReduction`。
  - 升级 [`src/game/simulation.ts`](src/game/simulation.ts)：新增 `setCompanionCommand` / `cycleCompanionCommand`（含防抖与未开启 AI 提示）及双猫交替命中 `2.2s` 内触发的 **「默契连携」**（`+22%` / 保底 `+6` 追击伤害、`+4.5` 协同槽、`+3` 能量，叠加 0..3 层默契值满层进入「心意相通」，并完整兼容道场木桩演练且零污染存档）；跨局、开道场、回标题均保留战术偏好。
  - 升级 [`src/game/settings.ts`](src/game/settings.ts) 与 [`src/main.ts`](src/main.ts)：新增第 14 项可重绑战斗动作槽 `companionCmd`（默认 `KeyG`，辅助 `Digit4`），全链路动态同步键帽与设置弹窗冲突互换；标题页 `AI协战` 按钮开启时直接呈现战术简称与语义色，设置弹窗与暂停菜单提供完整三枚像素图标单选芯片。
  - 升级 [`src/audio/sfx.ts`](src/audio/sfx.ts)：新增芯片风指挥哨 `command_switch` 与银金双音和弦 `tandem_strike`。
- **实机校验与微调**：通过 Headless Chrome CDP 对 `1280×720` 下标题页（`v0.25`，`494 === 494` 零溢出）、设置弹窗（`585 === 585`、`barH: 49 === 49` 零滚动溢出）、招式道场实机按 `G` 切令弹出 `16×16` 翡翠羽翼徽章与 `[G] 风筝` HUD 小牌、以及暂停菜单等宽三战术芯片逐帧截图目检，零应用报错；依据实机截图修正了 HUD 战术小牌高度与色点比例、暂停战术芯片 `flex: 1` 对称布局，并将切令短跳字上移至 `y-78` 避开 `AI` 徽标与血条。
- **测试覆盖**：扩充 [`tests/companion-ai.test.ts`](tests/companion-ai.test.ts) 至 8 项测试（新增战术指令归一化/防抖/跨局保留、突袭追 Boss/护主减伤/风筝预警差异化、以及双猫交替命中「默契连携」叠满 3 层加成与衰减校验）；全套 **23 文件 / 120 项用例** 与 `typecheck` / `build` 全部通过。
- **版本与路线图**：`package.json` 升至 `0.25.0`、标题徽章与分享卡默认版本对齐至 `v0.25`；同步更新 [`docs/ART_BIBLE.md`](docs/ART_BIBLE.md)、[`README.md`](README.md) 与 [`ROADMAP.md`](ROADMAP.md)（勾选阶段八第一项完成）。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp` 原始照片文件，严格未复制/未嵌入 `D:/other/cat` 内任何素材。
- **下一轮建议**：推进阶段八第二项——新增本地双人同屏合作模式（P1 Haru WASD / P2 Chuyi 方向键独立操作、双血条 HUD 与合体共鸣双按判定）。

## 2027-01-01 16:47（北京时间）· v0.24.0 智能猫咪 AI 援护跟随伙伴（实验开关）与阶段七收官

- **本次目标**：完成阶段七收官项——上线 **「智能猫咪 AI 援护跟随伙伴（实验开关）」**，在保留默认单猫体验零漂移的前提下，支持玩家一键召唤另一只猫咪（Haru / Chuyi）由智能 AI 实时托管同屏并肩作战，并同步规划阶段八路线图。
- **核心架构与 AI 机制亮点**：
  - 新增零 DOM / Canvas 依赖的纯逻辑模块 [`src/game/companion-ai.ts`](src/game/companion-ai.ts)（持久化键 `meow-arena-companion-v1`，默认 `false`）：
    - **双猫差异化战术**：Haru AI（银霜重爪护卫）优先拦截靠近主猫 `120px` 内的威胁目标，贴身三段银爪连击（含标志性黑爪垫重踢）并周期释放 **「银霜护卫拍」** 击退护主；Chuyi AI（金鬃迅影法战）智能维持 `62–108px` 理想风筝射距游走，连射星火/穿透星弹并周期释放双发 **「金鬃微吼波」**；
    - **危险预警自动闪避**：实时探测迎面电球/尘球、扫地机与强化发条鼠冲刺轨、Boss 红圈重砸/飞扑、落雷阵及旋转激光束，冷却就绪时触发带着色残影的无敌闪避；
    - **平衡与协同**：AI 伤害按 `0.55×` 缩放并享受全套肉鸽词条加成，精确计入战报 `damageByCat` 输出占比并每次命中贡献 `+1.5` 协同槽，轻量音效与无震屏/无重顿帧避免干扰主控手感；拾取小鱼干同步轻疗伙伴 `35%` 奶量，伙伴也可轻踢客厅毛线球并在强化选卡/凯旋画面陪主猫一起踩奶撒娇。
  - 升级 [`src/game/types.ts`](src/game/types.ts) 与 [`src/game/simulation.ts`](src/game/simulation.ts)：新增 `CompanionTactic` / `CompanionState` / `Projectile.fromCompanion` 与 `setCompanionAiEnabled` / `toggleCompanionAi`；按 `E`/`Tab` 切换时**原地互换双猫站位与朝向**；伙伴受击减伤 `0.72×` 且力竭后原地 `ZZZ` 休整**绝不触发战败**，可由 `[F]` 羁绊唤醒或过波自动复活；招式道场内同样支持并肩练桩（严格零污染存档）。
- **像素美术与 UI 亮点**：
  - 在 [`src/render/renderer.ts`](src/render/renderer.ts) 将在场 AI 伙伴接入 Y-sort 实景绘制（完全复用当前换肤色板与动作帧），绘制冰蓝/琥珀金脚底光环、头顶迷你 `22×3` 血条与手工绘制的 **`13×9` 点阵像素 `AI` 徽标**（`drawPixelAiBadge`，杜绝小字号 Canvas 字体发糊，且抬高至 `y - 42` 完整避开 Chuyi 黑色耳尖毛簇），并在左上角伙伴头像框同步点亮 `AI` 角标。
  - 在 [`src/ui/overlay.ts`](src/ui/overlay.ts)、[`src/styles.css`](src/styles.css) 与 [`src/main.ts`](src/main.ts) 接入标题页 `AI协战 关/开` 切换按钮（与 `招式道场`、`开始战斗` 等高 `44px` 齐平）、设置弹窗 `.companion-settings-bar` 实验开关条与暂停菜单快捷开关，均自动持久化至 `localStorage`。
- **实机校验与微调**：通过 Headless Chrome CDP 对 `1280×720` 下标题页默认关闭/开启态（`v0.24`，`panelH === panelScrollH === 494` 零溢出）、设置弹窗（`clientH === scrollH === 548` 零溢出）、客厅双猫实机并肩战斗（Haru + AI Chuyi 发射星火击中发条鼠）与暂停菜单逐帧截图目检，控制台 **0 报错**；根据首轮截图将 `AI` 标签升级为 `13×9` 锐利点阵像素字模、抬高避让 Chuyi 耳尖毛簇，并统一标题页三按钮高度至 `44px`。
- **测试覆盖**：新增 [`tests/companion-ai.test.ts`](tests/companion-ai.test.ts)（5 项测试，覆盖默认关闭零漂移与归一化、实时召唤/退场与跨局偏好保留、Chuyi 风筝射击与 Haru 护主挥爪/护卫拍及精确伤害归属、电球/Boss 重砸预警自动闪避、原地无缝换猫、非致命力竭/`[F]` 唤醒/过波自动复活与道场零污染）；全套 **23 文件 / 117 项用例** 与 `typecheck` / `build` 全部通过。
- **版本与路线图**：`package.json` 升至 `0.24.0`、标题徽章与分享卡默认版本标签统一对齐至 `v0.24`；同步更新 [`docs/ART_BIBLE.md`](docs/ART_BIBLE.md)、[`README.md`](README.md) 与 [`ROADMAP.md`](ROADMAP.md)（阶段七全部收官，并规划阶段八 4 项进阶目标）。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp` 原始照片文件，严格未复制/未嵌入 `D:/other/cat` 内任何素材。
- **下一轮建议**：正式开启阶段八第一项——新增 AI 伙伴战术指令切换（护主 / 突袭 / 风筝三档快捷键实时切换）与默契连携协同加成。

## 2027-01-01 15:48（北京时间）· v0.23.0 第 4 套竞技场主题「暖阳温室」与配套芯片风 BGM《晨露圆舞曲》

- **本次目标**：推进阶段七第三项——上线第 4 套高精细像素风竞技场主题 **「暖阳温室（`greenhouse`）」**（维多利亚三拱玻璃天窗、垂吊蕨篮、全局飘落花瓣与可碎青釉山茶花盆栽），并配套原创 16-bit 芯片风 BGM **《晨露圆舞曲》** 与瓷裂风铃音效 `pot_shatter`。
- **像素美术与精灵资产亮点**：
  - 在 [`scripts/generate_sprites.py`](scripts/generate_sprites.py) 扩展 `public/assets/sprites/props_sheet.png` 至 `352×48`（完全保留既有 9 帧坐标零破坏），新增并经两轮 8× 放大目检精雕 2 帧 `32×32` 场景道具：
    - `greenhousePotIntact`（`288, 16`）：冰青鼓腹青花瓷盆（四层釉色明暗 + 钴蓝细波浪腰纹 + 弧形陶瓷高光）、三簇翠绿枝叶与两粉一奶油三朵盛开重瓣山茶花；
    - `greenhousePotDamaged`（`320, 16`）：右侧缺口、深色锯齿裂纹、翻出盆土、垂落粉花与错落分开防粘连的散落花瓣及青釉瓷片。
  - 在 [`src/render/arena-cache.ts`](src/render/arena-cache.ts) 新增 `drawGreenhouseBackground`：三扇维多利亚墨绿铁艺拱形天窗（4×4 Bayer 抖动晨曦薄荷蓝天 `#6FC4DC`→`#A6E3EA`→`#DAF7EB`）、石灰石半墙裙、窗台幼苗与复古铜制浇水壶、低饱和青苔石灰石棋盘方砖（确保银猫 Haru、金猫 Chuyi 与红黄预警均高对比跳脱）、鼠尾草绿鎏金四叶草地毯（`motif: 'botanic'`）与裁剪至可走区域内不溢框的天窗斜射光柱。
  - 在 [`src/render/renderer.ts`](src/render/renderer.ts) 新增 `drawGreenhouseSkylight`（缓动晨云、中央天窗小粉蝶掠影、细密窗棂、随微风轻摆的两盆赤陶吊篮蕨类）与 `drawGreenhousePetals`（16 片确定性斜飘樱粉/奶油/嫩叶花瓣与晶莹晨露微光，兼容 `reduceFlash`）。
  - 在 [`src/styles.css`](src/styles.css) 新增 `.theme-pill.theme-greenhouse.selected` 薄荷翡翠选中态，标题页 4 枚场景按钮单行齐整等宽（`w: 78`，`wrapH: 26`）。
- **核心玩法、音频与架构亮点**：
  - 在 [`src/game/types.ts`](src/game/types.ts) 与 [`src/game/arena.ts`](src/game/arena.ts) 接入 `greenhouse`（`ARENA_THEME_ORDER` 扩至 4 主题，每 5 波按客厅→阳台→书房→温室→客厅自动循环；每日挑战自动扩展至相邻四天互不重复轮换；[`src/game/meta.ts`](src/game/meta.ts) 旧档 `bestWave >= 16` 自动补齐 `visitedThemes`）。
  - 在 [`src/game/simulation.ts`](src/game/simulation.ts) 实现 **青釉山茶花盆栽（`26 HP`）** 互动：跑动轻蹭仅摇晃并抖落 2 片粉白花瓣（不误毁掩体）；闪避撞击或攻击击碎触发 `pot_shatter` 音效、16 片花瓣与青白瓷片爆散、柔和花露微疗（出战猫未满血回 `+6 HP`），按 `40% 猫薄荷 / 35% 小鱼干 / 25% 罐头` 掉落并计入拆箱成就统计（道场内严格无分提示不污染存档）。
  - 在 [`src/audio/bgm-patterns.ts`](src/audio/bgm-patterns.ts) 作曲新增第 6 首原创四声部 16-bit 乐曲 **《晨露圆舞曲》**（D 大调 124 BPM，补充 `Cs3`/`Fs3` 低音音高，清脆木笛三角波主旋律 + 晶莹八音盒分解和弦 + 弹性贝斯 + 轻快木鱼边击与开镲）；在 [`src/audio/sfx.ts`](src/audio/sfx.ts) 新增 `pot_shatter` 青瓷碎裂风铃音效。
- **实机校验与微调**：通过 Headless Chrome CDP 对 `1280×720` 下暖阳温室标题页（`v0.23`，`panelH === panelScrollH === 494`、4 枚主题胶囊单行 `wrapH: 26`）、Haru 与 Chuyi 温室战斗实机逐帧截图目检，控制台 **0 报错**；根据实机截图修正了最右侧天窗斜射光束略微溢出右侧深色框边的问题（增加可活动石砖矩形裁剪）。
- **测试覆盖**：更新 [`tests/themes.test.ts`](tests/themes.test.ts)（四主题 20 波循环与 W15→W16 自动切入温室）、[`tests/audio.test.ts`](tests/audio.test.ts)（6 首曲库校验与温室动态路由）、[`tests/arena-interactions.test.ts`](tests/arena-interactions.test.ts)（温室槽位、轻蹭摇晃飘瓣、闪避击碎 `pot_shatter`、花露回血与掉落）与 [`tests/daily-and-share.test.ts`](tests/daily-and-share.test.ts)（相邻四天场景不重复）；全套 **22 文件 / 112 项用例** 与 `typecheck` / `build` 全部通过。
- **版本与路线图**：`package.json` 升至 `0.23.0`、[`src/ui/overlay.ts`](src/ui/overlay.ts) 标题徽章与 [`src/render/renderer.ts`](src/render/renderer.ts) 分享卡版本对齐至 `v0.23`；同步更新 [`docs/ART_BIBLE.md`](docs/ART_BIBLE.md)、[`README.md`](README.md) 与 [`ROADMAP.md`](ROADMAP.md)（勾选阶段七第三项完成）。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp` 原始照片文件，严格未复制/未嵌入 `D:/other/cat` 内任何素材。
- **下一轮建议**：推进阶段七第四项（收官项）——新增本地双人同屏合作模式（P1 Haru WASD / P2 Chuyi 方向键）或智能猫咪 AI 援护跟随伙伴实验开关。

## 2027-01-01 14:52（北京时间）· v0.22.0 双猫招式训练木桩房（Training Dojo）

- **本次目标**：推进阶段七第二项——上线独立零污染的 **「双猫招式训练木桩房（Training Dojo）」**，支持自由演练三段连招、二阶蓄力重击、完美闪避子弹时间、双猫切换援护与双猫合体连携，并实时追踪 DPS / 最高单击 / 五招掌握进度。
- **像素美术与精灵资产亮点**：
  - 在 [`scripts/generate_sprites.py`](scripts/generate_sprites.py) 新增 `build_training_dummy_sheet()` 并输出 `public/assets/sprites/training_dummy_sheet.png`（`192×40`，4 帧 `48×40` 精灵），经 6× 放大目检两轮精雕（分离左侧镂空黄铜发条钥匙与拳套防粘连、柔和羽化额头 Bayer 抖动高光、增加顶头俏皮稻草呆毛与对称耳廓）：
    - **帧 0/1 稻草猫耳训练桩**：木十字底座、麻绳缠柱、稻草圆腹与经典红白靶心、猫耳布头套叉叉眼；受击歪斜倾倒、飞溅稻草屑并变旋涡红晕眼；
    - **帧 2/3 发条演武木桩**：深靛钢甲头箍、镂空黄铜发条钥匙、蓝白演武靶环炮口与顶冠警灯；蓄力预警点亮炽黄警灯与亮青能量核。
  - 在 [`src/render/renderer.ts`](src/render/renderer.ts) 接入木桩摇晃/闪白绘制、演武软球轨迹预警线与 `DODGE!` 标识、顶部墙面 `y=47..60` 零遮挡 **5 项招式检核清单条**（动态同步自定义键位），并在道场中隐藏底部桌面键位提示条，为左下角快捷栏留出对称空间。
  - 同步将 [`docs/ART_BIBLE.md`](docs/ART_BIBLE.md) 登记 `training_dummy_sheet.png`，并将分享战报卡渲染器版本标签对齐至 `v0.22`。
- **核心模拟与 UI 架构亮点**：
  - 新增纯逻辑模块 [`src/game/training.ts`](src/game/training.ts)（零 DOM/Canvas 依赖），沉淀 `TRAINING_DRILL_ORDER`、`TRAINING_DRILL_DEFS`、3 秒滚动窗口 DPS 算法 `recordTrainingDamage`/`recomputeTrainingDps`、`createTrainingDummies`、`markTrainingDrill` 与 `getTrainingSignature`。
  - 在 [`src/game/types.ts`](src/game/types.ts) 扩展 `TrainingDummy` / `TrainingState` / `TrainingDrillId`，保持 `GAME_MODE_ORDER`（4 赛制）与 `ENEMY_CODEX_ORDER`（8 敌人）零破坏。
  - 在 [`src/game/simulation.ts`](src/game/simulation.ts) 新增 `startTrainingDojo`、`resetTrainingDojo`、`toggleTrainingSparring`、`toggleTrainingAutoRefill` 与通用命中函数 `damageTrainingDummy` / `hitTrainingDummiesInArc` / `hitTrainingDummiesInRadius`，全面覆盖近战挥爪、蓄力重击、Haru 大招重拍、切猫援护重砸、双猫合体共鸣、所有投射物及书房书堆倒塌书浪；**严格隔离所有主线数据**（道场内禁止发罐头、解成就、计分、计入生涯/图鉴/最高分/模式纪录/每日连签/战绩历史），受击最低保留 `1 HP` 并自动缓缓回血，破箱/推书/碎盆跳字同步改为无分提示（`碎啦!` / `哗啦!`）。
  - 在 [`src/game/touch.ts`](src/game/touch.ts) 将 `findAutoAimTarget` 泛型化以兼容移动端触控自动瞄准训练木桩；在 [`src/audio/bgm-patterns.ts`](src/audio/bgm-patterns.ts) 为道场接入当前主题舒缓 BGM（`0.96×` 倍率，子弹时间同样享受 `0.76×` 低通慢放）。
  - 在 [`src/ui/overlay.ts`](src/ui/overlay.ts)、[`src/styles.css`](src/styles.css) 与 [`src/main.ts`](src/main.ts) 接入标题页 `招式道场` 入口按钮、左下角对称 `.dojo-bar`（`演武弹球` / `满能` / `重置` / `退出`）与道场专属暂停菜单。
- **实机校验与微调**：通过 Headless Chrome CDP 对 `1280×720` 下标题页（`v0.22`，`panelH === scrollH === 494` 零溢出）、道场初入、连招打击与 `DODGE!` 预警、双猫合体连携演出及道场暂停菜单（`464 === 464` 零溢出）逐帧截图目检，控制台 **0 报错**；根据实机截图修正了道场破箱误显 `+50` 跳字与地毯上演武桩红字对比度（提升至 `#FFF176` / `#9CEBFF` / `#FFF6D6`）。
- **测试覆盖**：新增 [`tests/training-dojo.test.ts`](tests/training-dojo.test.ts)（3 项综合测试，覆盖全存档零污染隔离、Haru 三连/Chuyi 二阶蓄力/切换援护/合体连携五招精通、演武软球完美闪避子弹时间、受击最低 1 HP 自动回血不判负、滚动 DPS 衰减归零、开关偏好保留与重置）；全套 **22 文件 / 110 项用例** 与 `typecheck` / `build` 全部通过。
- **版本与路线图**：`package.json` 升至 `0.22.0`、[`src/ui/overlay.ts`](src/ui/overlay.ts) 标题徽章升至 `v0.22`；同步更新 [`docs/ART_BIBLE.md`](docs/ART_BIBLE.md)、[`README.md`](README.md) 与 [`ROADMAP.md`](ROADMAP.md)（勾选阶段七第二项完成）。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp` 原始照片文件，严格未复制/未嵌入 `D:/other/cat` 内任何素材。
- **下一轮建议**：推进阶段七第三项——新增第 4 套竞技场主题（暖阳花园庭院 / 温室花房，配玻璃天窗、飘落花瓣与可碎盆栽）及配套原创 16-bit 芯片风 BGM。

## 2027-01-01 13:46（北京时间）· v0.21.0 每日挑战专属成就徽章（19 枚）与累计连签统计展示

- **本次目标**：正式开启阶段七第一项——新增 **3 枚每日挑战专属成就徽章**（每日破晓者、连续三日守护、种子猎人，成就池扩充至 **19 枚**），并在标题页每日情报条、成就页签 **4×5 满版荣誉墙第 20 格** 及结算战报中落地 **累计连签与偏置收集进度展示**。
- **像素美术与 UI 亮点**：
  - 在 [`scripts/generate_sprites.py`](scripts/generate_sprites.py) 扩展 `public/assets/sprites/achievements_sheet.png` 至 `304×16`（19 枚 `16×16` 像素徽章），新增并经两轮 12× 放大目检精雕 3 枚新徽章，同步修正 `make_preview` 缩排防重叠：
    - **16 `daily_dawn`（每日破晓者）**：对称晚霞紫粉桃渐变圆徽、皎白双星、破晓光芒、洁净饱满半轮金橙旭日与蔚蓝海面金色倒影（首版修正了 `y=9` 横杠与光芒折角造成的“小鸟脸”既视感）；
    - **17 `daily_streak_3`（连续三日守护）**：对称三簇炽烈圣火与古铜火盆底座，嵌入红/金/青三颗连续日宝石；
    - **18 `daily_seed_hunter`（种子猎人）**：翡翠鎏金四向指针罗盘内嵌上下对称锐利发光青金菱晶种子。
  - 在 [`src/styles.css`](src/styles.css) 将 `.ach-sprite` `background-size` 同步升至 **`608px 32px`**，新增 `.ach-streak-card` 与 `.daily-streak-pill` 样式。
  - 在 [`src/ui/overlay.ts`](src/ui/overlay.ts) 升级三处高感知入口：
    - **标题页每日情报条**：实时显示有效连签天数、昨日已通待续签提醒（`待续签`）或偏置收集 `Z/6`；
    - **喵星档案 → 成就徽章页签**：顶部 `.stats-strip` 新增 `每日通关` / `最高连签`，并在 4×5 网格第 20 格嵌入等高对齐的 **「每日守护档案」连签与偏置进度卡**（20 格满版零空缺）；
    - **结算战报面板**：`daily-seed-banner` 追加 `连签 X 天（最高 Y）· 偏置 Z/6`；历史空态文案补齐 `每日挑战`。
- **核心逻辑与存档兼容性亮点**：
  - 在 [`src/game/types.ts`](src/game/types.ts) 扩展 `DailyRecord`（`lastClearedDate` / `currentStreak` / `bestStreak` / `clearedBiases`）与 `AchievementId`（新增 `daily_dawn` / `daily_streak_3` / `daily_seed_hunter`）。
  - 在 [`src/game/daily.ts`](src/game/daily.ts) 新增纯函数 `getEffectiveDailyStreak`、`isDailyStreakExpiring` 与 `applyDailyClearStreak`（同日重复通关保持连签幂等不虚增，昨日已通今日待续签，断签超 1 天自动归零 `currentStreak` 并保留 `bestStreak` / `clearedBiases`），并将上述字段并入 `getDailyRecordSignature` 确保变更触发持久化；**修复 v0.20 旧档跨天升级边界**：在 `normalizeDailyRecord` 中直接依据旧档 `raw.todayCleared` 与 `raw.todayDateKey` 补齐 `lastClearedDate` 与首日连签，避免跨天升级丢失昨日通关状态。
  - 在 [`src/game/meta.ts`](src/game/meta.ts) 与 [`src/game/simulation.ts`](src/game/simulation.ts) 新增 3 枚成就：`daily_dawn`（`+30` 罐）、`daily_streak_3`（`+55` 罐）、`daily_seed_hunter`（通关 3 种不同词条偏置种子，`+65` 罐），并在每日通关时写入连签与偏置、统一传入 `evaluateAchievements`。
- **实机校验**：通过 Headless Chrome CDP 对 `1280×720` 下每日挑战标题页（`v0.21`，`panelH === scrollH === 530`、情报条单行 `22px` 零换行）与成就徽章 4×5 满版荣誉墙（`tabsH: 34`，`bodyClientH === bodyScrollH === 305` 零滚动溢出，`gridItems: 20`，`spriteBgSize: 608px 32px`，解锁态 3 枚新彩色徽章与第 20 格连签卡清晰锐利）逐帧截图目检，控制台 **0 报错**。
- **测试覆盖**：在 [`tests/daily-and-share.test.ts`](tests/daily-and-share.test.ts) 新增连签幂等累加/昨日待续签/断签归零/v0.20 旧档跨天兼容/三枚每日专属成就齐解锁测试；同步更新 [`tests/meta.test.ts`](tests/meta.test.ts) 与 [`tests/achievements-and-history.test.ts`](tests/achievements-and-history.test.ts) 至 19 枚成就断言。全套 **21 文件 / 107 项用例** 与 `typecheck` / `build` 全部通过。
- **版本与路线图**：`package.json` 升至 `0.21.0`、[`src/ui/overlay.ts`](src/ui/overlay.ts) 标题徽章升至 `v0.21`；同步更新 [`docs/ART_BIBLE.md`](docs/ART_BIBLE.md)、[`README.md`](README.md) 与 [`ROADMAP.md`](ROADMAP.md)（勾选阶段七第一项完成）。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp` 原始照片文件，严格未复制/未嵌入 `D:/other/cat` 内任何素材。
- **下一轮建议**：推进阶段七第二项——新增双猫招式训练木桩房（自由练习三段连招、蓄力重击、完美闪避子弹时间与双猫合体连携）。

## 2027-01-01 12:48（北京时间）· v0.20.0 每日随机种子挑战与 960×540 像素分享战报卡片 PNG 导出

- **本次目标**：完成阶段六收官闭环——上线 **「每日随机种子挑战」**（北京时间 UTC+8 零点同步轮换固定种子、预设场景、W5/W10 双 Boss 组合与 3× 词条偏置）与 **「960×540 精细像素分享战报卡片 PNG 导出」**，并规划阶段七路线图。
- **像素美术与精灵资产亮点**：
  - 在 [`scripts/generate_sprites.py`](scripts/generate_sprites.py) 扩展 `public/assets/sprites/mode_icons_sheet.png` 至 `64×16`（4 枚 `16×16` 像素徽章），新增并经 10× 放大两轮目检精修第 4 枚 **`daily` 每日挑战徽章**（对称复古撕页日历 + 双金属装订环 + 珊瑚红抬头 + 暖金星芒青核种子宝石）；同步更新 [`docs/ART_BIBLE.md`](docs/ART_BIBLE.md) 与 [`src/styles.css`](src/styles.css)（`background-size: 64px 16px`）。
  - 新增像素分享战报渲染器 [`src/render/share-card.ts`](src/render/share-card.ts)：输出 **`960×540`（`480×270` 精确 2× 整数倍）** 全链路 `imageSmoothingEnabled = false` 像素战报卡 PNG，融合所属主题预烘焙像素背景、实时换肤的 Haru/Chuyi `128×128` 头像与 `MVP` 徽章、`duo_emblem` 双猫合体徽章、四格 KPI 条、双猫输出占比条、完美闪避率/暴击/最高单击/护盾/承伤数据、最优 4 项强化词条像素芯片与已激活羁绊、每日种子与偏置标签、本局获罐及在线试玩水印。
- **核心玩法、架构与 UI 亮点**：
  - 新增纯逻辑模块 [`src/game/daily.ts`](src/game/daily.ts)（零 DOM/Canvas 依赖）：
    - 按北京时间（`UTC+8`）日期键 `YYYY-MM-DD` 使用 FNV-1a 32 位哈希 + 雪崩混合确定性生成正整数种子与可读短码 `MA-YYMMDD-XXXX`；
    - 预设场景按整数天序号轮换，保证相邻三天分别覆盖午后客厅、暮光阳台、深夜书房；
    - 内置 **6 大词条偏置主题**（冰火盛宴 / 疾电跑酷 / 金罐狂欢 / 重爪狂潮 / 双猫共鸣 / 烈焰暴击），在 [`src/game/upgrades.ts`](src/game/upgrades.ts) 中对当日偏置词条施加 **3× 无放回加权抽样**；
    - `buildDailyWaveQueue` 在第 5 / 10 波替换两位互不相同的当日 Boss，独立持久化 `DAILY_STORAGE_KEY = 'meow-arena-daily-v1'`（跨天自动重置今日榜，保留历史累计通关与最高分，向下兼容旧版 `ModeRecords`）。
  - 在 [`src/game/modes.ts`](src/game/modes.ts) 与 [`src/game/simulation.ts`](src/game/simulation.ts) 接入第 4 模式 `daily`（10 波紧凑竞速，通关额外 **`+35` 罐头**），新增 `setDailyChallenge` 支持标题页跨天零点自动刷新种子，清理 `startNewGame` 重复调用 `createInitialObstacles` 的冗余行，在 `BattleReport` 与 `BattleHistoryEntry` 透传 `dailyDateKey` / `dailySeedCode` / `dailyBiasName` 并提供 `formatShareCardFilename` 安全文件名生成。
  - 在 [`src/ui/overlay.ts`](src/ui/overlay.ts) 与 [`src/main.ts`](src/main.ts) 升级标题模式栏（4 枚徽章单行齐整）、新增 `.daily-info-strip` 每日情报条、在结算简报新增 `导出战报 PNG` 三键操作栏、在「喵星档案 → 战绩回顾」每张历史卡片新增 `导出PNG` 按钮及非阻塞导出状态提示。
- **实机校验**：通过 Headless Chrome CDP 对 `1280×720` 下每日挑战标题页（`v0.20`，`scrollH === clientH === 530` 零溢出）、战绩回顾导出反馈、每日挑战战斗 HUD（`每日 · 1/10`）以及真实导出的 `960×540` PNG 战报卡（`129,935` 字节）逐帧目检，控制台 **0 报错**，像素锐利清晰。
- **测试覆盖**：新增 [`tests/daily-and-share.test.ts`](tests/daily-and-share.test.ts)（4 项测试，覆盖 UTC+8 精准切日与三日场景轮换、确定性种子与 300 次加权偏置统计、每日双 Boss 队列/W10 通关奖励/元数据记录、跨天榜重置与 PNG 文件名格式化）；同步更新 [`tests/modes-and-report.test.ts`](tests/modes-and-report.test.ts) 断言 `GAME_MODE_ORDER` 为 4 模式。全套 **21 文件 / 106 项用例** 与 `typecheck` / `build` 全部通过。
- **版本与路线图**：`package.json` 升至 `0.20.0`、[`src/ui/overlay.ts`](src/ui/overlay.ts) 标题徽章升至 `v0.20`；同步更新 [`docs/ART_BIBLE.md`](docs/ART_BIBLE.md)、[`README.md`](README.md) 与 [`ROADMAP.md`](ROADMAP.md)（阶段六收官并规划阶段七）。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp` 原始照片文件，严格未复制/未嵌入 `D:/other/cat` 内任何素材。
- **下一轮建议**：正式开启阶段七——优先新增每日挑战专属成就徽章（每日破晓者、连续三日守护、种子猎人）与累计连签统计展示。

## 2027-01-01 11:48（北京时间）· v0.19.0 三套竞技场动态环境生态与可推倒小书堆/可碎陶花盆

- **本次目标**：推进阶段六第三项——为三套竞技场（午后客厅、暮光阳台、深夜书房）注入细腻的动态像素环境叙事与主题专属可破坏互动道具，让每一幕场景既有温度又有独特战斗交互。
- **像素美术与精灵资产亮点**：
  - 在 [`scripts/generate_sprites.py`](scripts/generate_sprites.py) 扩展 `public/assets/sprites/props_sheet.png` 至 `288×48`（完全保留既有 5 枚切片坐标零破坏），新增并经两轮 8× 放大目检精雕 4 帧 `32×32` 场景道具：
    - `bookStackIntact` / `bookStackDamaged`（深夜书房精装小书堆）：宝蓝/墨绿/绯红/琥珀四层厚硬皮精装书 + 烫金书脊双纹 + 亮白书页 + 绯红丝带书签；破损态呈现顶层错位倾斜、翘起折角散页与斜甩红书签；
    - `planterIntact` / `planterDamaged`（暮光阳台暖赤陶花盆）：四阶赤陶明暗 + 湿润深褐花土 + 饱满四阶翠绿叶簇 + 十字花瓣粉/奶油小花；破损态呈现盆口缺口、锯齿裂纹、垂落粉花与洒落碎土陶片。
  - 在 [`src/render/arena-cache.ts`](src/render/arena-cache.ts) 为午后客厅增加木质窗帘顶杆（移出静态窗帘改由渲染层动态驱动），为深夜书房窗台增设黄铜小烛台与象牙蜡身。
  - 在 [`src/render/particles.ts`](src/render/particles.ts) 新增 `paper_leaf`（带深边折角与翻转感的飘飞书页纸片）与 `petal`（绿叶及粉/奶油碎盆花瓣）两类飘摆像素粒子。
  - 在 [`src/render/renderer.ts`](src/render/renderer.ts) 完成全部三套主题动态环境细节（均兼容 `reduceFlash` 减少闪烁模式）：
    - **午后客厅**：`drawLivingCurtains` 分 9 段 4px 条带正弦微风起伏摆动，配米白束腰绑带与暖阳反光褶皱；
    - **暮光阳台**：升级为 4 只三拍展翅像素海鸥掠影（深暮紫剪影 + `#F7B88A` 落日暖橙逆光翼尖），两侧赤陶花盆叠绘微风轻晃嫩叶尖；
    - **深夜书房**：窗台黄铜蜡烛三层跳动烛火与柔和暖金光晕，右上壁灯与烛火旁新增 3 只扑翼盘旋像素飞蛾（仅限上部墙面不遮挡战斗区）；
    - `drawObstacle` 接入 `bookStack` / `planter` 整数像素左右摇晃偏移（`wobbleTimer` + `toppleDirX`）。
- **核心玩法、音效与架构亮点**：
  - 在 [`src/game/types.ts`](src/game/types.ts) 扩展 `ObstacleKind`（`'bookStack' | 'planter'`）、`Obstacle` 可选摇晃/推倒字段、`ParticleKind`（`'paper_leaf' | 'petal'`）与 `AudioEventType`（`'book_topple' | 'planter_break'`）。
  - 在 [`src/game/arena.ts`](src/game/arena.ts) 新增纯函数 `getSlotObstacleKind`、`createDestructibleObstacle` 与 `syncThemeObstacles`（上排 2 槽保留经典纸箱兼容所有既有测试，下排 2 槽按主题分别为客厅纸箱 / 阳台陶花盆 / 书房小书堆），并在标题切换主题/模式、返回标题、每 5 波切场与补充空槽时全链路实时同步。
  - 在 [`src/game/simulation.ts`](src/game/simulation.ts) 实现专属交互反馈：
    - **书房小书堆（`28 HP`）**：跑动蹭碰轻晃散落书页（不误毁掩体）；闪避撞击或攻击推倒时触发 `book_topple` 哗啦音效、14 片飞舞书页、`slam_ring` 书浪冲击波，对 `58px` 内敌人造成 `14` 基础伤害与击退并掉落均衡补给；
    - **阳台陶花盆（`24 HP`）**：闪避撞击裂纹飞瓣（18 伤），击碎时触发 `planter_break` 清脆碎陶音、飞散陶片与 12 片粉/奶油花瓣绿叶，**45% 高概率掉落猫薄荷**；
    - 纸箱/书堆/花盆统一计入 `stats.totalBoxesBroken`（兼容拆箱成就）并享受「双倍小鱼干」与「罐头幸运星」羁绊加成。
  - 在 [`src/audio/sfx.ts`](src/audio/sfx.ts) 新增芯片风音效 `book_topple`（木闷响 + 三连清脆书页音）与 `planter_break`（高频双瓷裂 + 闷土坠地音）。
- **实机校验**：通过 Headless Chrome CDP 对 `1280×720` 下三套主题标题页（`v0.19`）与战斗实机逐帧截图目检，客厅微风纱帘、阳台落日海鸥与陶花盆、书房跳动烛火/壁灯飞蛾与精装小书堆全部清晰锐利、零重叠零溢出。
- **测试覆盖**：新增 [`tests/arena-interactions.test.ts`](tests/arena-interactions.test.ts)（6 项测试，覆盖三主题槽位映射、标题与模式切换实时同步、第 5/10 波切场替换与补槽、书房小书堆闪避推倒书浪伤害与 `book_topple`、跑动轻蹭仅摇晃不毁掩体、阳台花盆碎裂 `planter_break`/花瓣/掉落校验）。全套 20 文件 / 102 项用例与 `typecheck` / `build` 全部通过。
- **版本与路线图**：`package.json` 升至 `0.19.0`、[`src/ui/overlay.ts`](src/ui/overlay.ts) 标题徽章升至 `v0.19`；同步更新 [`docs/ART_BIBLE.md`](docs/ART_BIBLE.md)、[`README.md`](README.md) 与 [`ROADMAP.md`](ROADMAP.md)（勾选阶段六第三项完成）。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp` 原始照片文件，严格未复制/未嵌入 `D:/other/cat` 内任何素材。
- **下一轮建议**：推进阶段六收官项——新增每日随机种子挑战（固定种子/词条偏置/预设场景轮换）与分享战报卡片 PNG 导出功能。

## 2027-01-01 10:47（北京时间）· v0.18.0 无障碍与操作手感设置（屏震强度 / 减少闪烁 / 高对比预警 / 自定义键位）

- **本次目标**：推进阶段六第二项——打造完整的 **无障碍与操作手感设置系统**，涵盖屏震强度滑块（`0%–100%` + 试震）、减少闪烁模式、高对比度预警描边以及 13 动作槽可自定义键位映射，并全链路实时同步渲染与 HUD 键帽提示。
- **核心模块与交互亮点**：
  - 新增纯逻辑模块 [`src/game/settings.ts`](src/game/settings.ts)（零 DOM/Canvas 依赖，持久化键 `meow-arena-accessibility-v1`）：
    - 涵盖 `shakeIntensity`（`0..1` 按 5% 步长对齐）、`reduceFlash`、`highContrastTelegraph` 与 13 项可重绑主键 `keyBindings`（移动 4 / 战斗 6 / 系统 3）；
    - 内置 `bindActionKey`（拦截 `Escape`/`F1–F12`/`Meta` 等系统保留键，目标键已被另一动作占为主键时**自动互换零死锁**）；
    - 内置 `getEffectiveKeyCodes` 智能辅助键让位（默认 `方向键`/`C`/`Shift`/`K`/`Tab` 兼容生效；一旦某辅助键被玩家设为其他动作主键，即自动退出原辅助键池避免双触发）；
    - 提供 `computeShakeOffset`、`formatHudControlsLine` 与 `formatTitleControlsHint` 单源纯函数。
  - 升级 [`src/ui/overlay.ts`](src/ui/overlay.ts) 与 [`src/styles.css`](src/styles.css)：
    - 在右下角持久栏新增 `⚙ 设置` 按钮（任何阶段一键开启，**战斗中开启自动暂停**避免调整时挨打），暂停菜单同步新增入口；
    - 独立持久模态弹窗 `.settings-modal-wrap` 一屏完整陈列 2×2 视觉/手感卡片（含 `试震` 按钮、减少闪烁、高对比预警描边、触控手柄开关）、状态提示条、三栏 13 枚复古键帽按钮及「恢复默认设置」/「完成并关闭 [ESC]」；
    - `body[data-reduce-flash="true"]` 同步禁用触控就绪按钮与键位监听态的脉冲闪烁动画；标题页操作提示动态跟随自定义键位更新。
  - 升级 [`src/main.ts`](src/main.ts)：全部键鼠移动、攻击、蓄力、闪避、大招、切换、合体、暂停、BGM 开关与静音逻辑统一走 `codeMatchesAction` / `isAnyActionKeyHeld`；设置弹窗开启或监听重绑时优先消费 `keydown` 杜绝误触。
- **渲染与视觉舒适度亮点**：
  - 升级 [`src/render/renderer.ts`](src/render/renderer.ts) 与 [`src/render/particles.ts`](src/render/particles.ts)：
    - **屏震强度**：统一经 `computeShakeOffset` 计算，`0%` 时完全静止零抖动；
    - **减少闪烁**：受击纯白爆闪改为柔淡米灰 `#D6C8B8`；无敌帧改为稳定半透明 `alpha = 0.62` 常显；掉落物消失前改为稳定半透明；预警、蓄力满阶、大招/合体槽就绪、子弹时间边框及 Boss 光环全部禁用高频交替爆闪；场景切场幕布峰值从 `0.56` 降至 `0.22`；
    - **高对比度预警描边**：抽离 `strokeTelegraphLine`、`strokeTelegraphEllipse` 与 `drawTelegraphLabel`，全量覆盖扫地机/精英/三位 Boss 全部招式预警（叠加深黑 `#09060C` 外描边 + 明黄 `#FFF176` 主描边与黄底黑字徽标），并为敌方 `static_orb` / `plasma_orb` 弹幕包裹明黄像素方框；
    - **动态 HUD 键帽**：左上大招 `[键]`、伙伴 `[键]`、合体 `[键]` 与底部紧凑键位提示条全部实时同步自定义键位。
- **实机校验与微调**：通过 Headless Chrome CDP 对 `1280×720` 下标题页（`v0.18`）、设置弹窗默认态（`clientH: 501, scrollH: 501` 零滚动溢出）、切换减少闪烁/高对比/40% 屏震与 `连招[Q]↔大招[J]` 冲突互换态、`localStorage` 落盘、战斗 HUD 底部键位条零重叠（右下三按钮仅占逻辑 X `421..475`）及战斗中自动暂停逐帧截图目检，控制台 **0 报错**；微调底部键位条宽度下限使底框紧贴文本更精致。
- **测试覆盖**：新增 [`tests/settings.test.ts`](tests/settings.test.ts)（6 项测试，覆盖默认隔离与屏震边界钳制、脏数据/保留键/重复主键归一化、重绑冲突互换与系统键拦截、辅助键自动让位防双触发、屏震归零与倍率缩放、动态键帽格式化与签名变更）。全套 19 文件 / 96 项用例与 `typecheck` / `build` 全部通过。
- **版本与路线图**：`package.json` 升至 `0.18.0`、[`src/ui/overlay.ts`](src/ui/overlay.ts) 标题徽章升至 `v0.18`；同步更新 [`docs/ART_BIBLE.md`](docs/ART_BIBLE.md)、[`README.md`](README.md) 与 [`ROADMAP.md`](ROADMAP.md)（勾选阶段六第二项完成）。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp` 原始照片文件，严格未复制/未嵌入 `D:/other/cat` 内任何素材。
- **下一轮建议**：推进阶段六第三项——细化三套竞技场可破坏与动态环境互动（如客厅窗帘微风摆动、阳台落日海鸥掠影、书房蜡烛/壁灯暖光飞蛾与可推倒的小书堆）。

## 2027-01-01 09:46（北京时间）· v0.17.0 模式专属成就徽章（16 枚）与「最近 5 局战绩回顾」页签

- **本次目标**：正式开启阶段六——扩充 4 枚模式/协同专属成就徽章至 **16 枚**（4×4 一屏陈列荣誉墙），并在「喵星档案」新增独立持久化的 **「战绩回顾（最近 5 局）」** 页签。
- **像素美术与 UI 亮点**：
  - 在 [`scripts/generate_sprites.py`](scripts/generate_sprites.py) 扩展 `public/assets/sprites/achievements_sheet.png` 至 `256×16`（16 枚 `16×16` 徽章，经 4 轮 10× 放大目检精雕对称性与尖峰轮廓），并同步修复 `build_upgrades_sheet` 保持 `192×16` 尺寸纯净；同步更新 [`docs/ART_BIBLE.md`](docs/ART_BIBLE.md) 与 `make_preview` 排布：
    - **12 `sprint10_clear`（极速十波通关者）**：青蓝飞翼竞速秒表奖牌；
    - **13 `boss_rush_clear`（三冠连战制霸者）**：对称绯红金边战盾 + 连通三尖黄金王冠配 MK-V/G-IX/K-9 三色宝石；
    - **14 `balanced_duo_mvp`（双猫平分秋色）**：严格对称银蓝（Haru）× 琥珀金（Chuyi）双猫均衡天平徽；
    - **15 `flawless_clear`（无伤通关大师）**：冰白翡翠无瑕切面菱形神盾与四角星芒。
  - 在 [`src/styles.css`](src/styles.css) 将 `.ach-sprite` `background-size` 升至 `512px 32px`、`.archive-panel` 适度拓宽至 `850px` 并升级 `.ach-grid` 为桌面 **4×4 一屏无滚动陈列**；五枚档案标签单行排布零换行。
  - 在 [`src/ui/overlay.ts`](src/ui/overlay.ts) 新增 `renderHistoryTab` 与空态引导：每张历史战报卡片完整呈现 `S+`–`C` 评级、序号与时间、模式像素图标、胜负标签、分/时/连/击/罐头 KPI、实时换肤双猫迷你头像与等宽对齐输出占比条（含 `MVP` 徽章）、闪避率/暴击/承伤/最高单击、最优词条像素芯片与协同羁绊标签。
- **玩法、成就与存档亮点**：
  - 在 [`src/game/types.ts`](src/game/types.ts) 与 [`src/game/meta.ts`](src/game/meta.ts) 新增 4 枚成就：`sprint10_clear`（`+35` 罐）、`boss_rush_clear`（`+50` 罐）、`balanced_duo_mvp`（总输出 ≥ 300 且双猫各自占比 40%–60%，`+25` 罐）、`flawless_clear`（挑战模式零 HP 承伤通关，允许护盾挡伤，`+60` 罐），生涯统计新增 `totalBalancedDuoRuns` / `totalFlawlessClears` 并兼容旧版存档。
  - 在 [`src/game/modes.ts`](src/game/modes.ts) 新增纯函数历史模块（`HISTORY_STORAGE_KEY = 'meow-arena-history-v1'`、`MAX_BATTLE_HISTORY = 5`、`createBattleHistoryEntry`、`appendBattleHistory`、`normalizeBattleHistory`、`formatHistoryTime`、`getBattleHistorySignature`）。
  - 在 [`src/game/simulation.ts`](src/game/simulation.ts) 抽离 `finalizeRunEnd(state, cleared)` 统一处理凯旋与战败结算：评估新成就并奖赏罐头后生成历史战报快照置顶入队（纯模拟层置 `endedAt = 0` 保持确定性）。
  - 在 [`src/main.ts`](src/main.ts) 独立加载/持久化最近 5 局战报并在新条目首次落盘前补齐实时时间戳。
- **实机校验与微调**：通过 Headless Chrome CDP 对 `1280×720` 下标题页（`v0.17`）、4×4 成就荣誉墙（`tabsWrap: 34`，`bodyH === bodyScrollH` 零滚动溢出）与战绩回顾页签逐帧截图目检，零控制台报错；根据截图对齐微调了 `.history-cat-pct` 与 `.history-substats` 固定宽度，确保不同 `MVP` 位置下所有卡片的输出条与统计列垂直严丝合缝。
- **测试覆盖**：新增 [`tests/achievements-and-history.test.ts`](tests/achievements-and-history.test.ts)（4 项测试，覆盖新增 4 枚成就元数据与旧档解锁、`balanced_duo_mvp` 总伤/占比边界与战败判定、`flawless_clear` 护盾挡伤 vs 真实承伤隔离、战绩上限 5 局倒序裁剪/时间戳/签名/脏数据清洗）；同步更新 [`tests/meta.test.ts`](tests/meta.test.ts) 与 [`tests/modes-and-report.test.ts`](tests/modes-and-report.test.ts)。全套 18 文件 / 90 项用例与 `typecheck` / `build` 全部通过。
- **版本与路线图**：`package.json` 升至 `0.17.0`、[`src/ui/overlay.ts`](src/ui/overlay.ts) 标题徽章升至 `v0.17`；[`ROADMAP.md`](ROADMAP.md) 勾选阶段六第一项完成。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp` 原始照片文件，严格未复制/未嵌入 `D:/other/cat` 内任何素材。
- **下一轮建议**：推进阶段六第二项——新增无障碍与手感微调选项（屏震强度滑块、减少闪烁模式、高对比度预警描边开关及可自定义键位映射）。

## 2027-01-01 08:47（北京时间）· v0.16.0 三大挑战模式（极速十波 / Boss 连战）与局内战斗简报

- **本次目标**：完成阶段五收官闭环——新增 **「极速十波」** 与 **「Boss 连战」** 两大挑战模式、独立 `localStorage` 通关时间/得分纪录及 **「局内战斗简报」**（双猫输出占比、MVP、完美闪避率、最优词条摘要与综合评级），并规划阶段六路线图。
- **像素美术与 UI 亮点**：
  - 在 [`scripts/generate_sprites.py`](scripts/generate_sprites.py) 新增并经两轮 10× 放大目检精排 `public/assets/sprites/mode_icons_sheet.png`（`48×16`，3 枚 `16×16` 像素徽章）：银蓝×暖金对称双环无限 `∞`（无尽守护）、琥珀金闪电复古秒表（极速十波）、深绯红战盾鎏金三尖王冠（Boss 连战）；同步补充至 [`docs/ART_BIBLE.md`](docs/ART_BIBLE.md) 与 [`src/render/assets.ts`](src/render/assets.ts)。
  - 升级标题页新增紧凑 **模式选择栏**（含挑战纪录摘要与 Boss 连战锁定场景提示），确保 `1280×720` 下整面板高 `~500px` 零遮挡零溢出。
  - 升级 [`src/render/renderer.ts`](src/render/renderer.ts) 顶部中央波次 HUD，挑战模式自动显示 `十波 · X/10` / `连战 · X/3` 与纯战斗竞速秒表 `剩N · MM:SS`。
  - 重构 [`src/ui/overlay.ts`](src/ui/overlay.ts) 结算/凯旋界面为 **「战斗简报」面板**：含 `S+`–`C` 综合评级框、核心四格（得分/进度/用时/连击）、**Haru vs Chuyi 输出占比条**（配实时换肤头像与金色 `MVP` 徽章）、击退/完美闪避率/暴击/最高单击/护盾挡伤/承伤统计条、最优 4 项强化词条像素芯片与已激活羁绊徽章。
  - 音频层 [`src/audio/bgm-patterns.ts`](src/audio/bgm-patterns.ts) 与 [`src/audio/sfx.ts`](src/audio/sfx.ts) 新增通关凯旋五连大三和弦音效 `run_victory` 及明亮上扬版凯旋 BGM 路由（`playbackRate: 1.06`）。
- **玩法与系统亮点**：
  - 新增纯逻辑模块 [`src/game/modes.ts`](src/game/modes.ts)（零 DOM/Canvas 依赖），沉淀 `GAME_MODE_DEFS`、`normalizeModeRecords`、`buildBossRushQueue`、`getBossRushEffectiveWave` 与 `buildBattleReport`（双猫输出百分比之和严格 100%）。
  - 在 [`src/game/simulation.ts`](src/game/simulation.ts) 落地三大模式与全链路伤害归属追踪：
    - **极速十波（`sprint10`）**：节奏紧凑的 10 波通关竞速（W5 MK-V、W10 G-IX），通关额外奖励 **`+30` 罐头**并刷新最佳时间；
    - **Boss 连战（`boss_rush`）**：连续决战 **客厅 MK-V（W5 阶梯）→ 阳台 G-IX（W10 阶梯）→ 书房 K-9（W15 阶梯）**，开局即享充足能量与 `60%` 协同槽，每胜一场自动整备双猫/唤醒倒下伙伴并触发 **双连强化三选一**（`pendingUpgradePicks = 2`），三冠制霸额外奖励 **`+40` 罐头**；
    - **精确伤害归属**：记录 `damageByCat`、`dodgeAttempts`、`damageTaken`、`shieldBlocks`、`crits`、`maxSingleHit` 等；灼烧 DoT / 融爆归来源猫（`enemy.lastHitBy`），双猫合体终结八向共鸣波按 `50%/50%` 均分归属；`runDuration` 严格仅在活跃战斗帧累加（排除暂停/选卡/结算）；胜利时主角持续播放 Row 5 踩奶撒娇循环动画并轻飘爱心与音符。
  - [`src/main.ts`](src/main.ts) 新增独立 `localStorage` 键 `meow-arena-modes-v1` 持久化挑战纪录，完全向下兼容旧版 `highScore` / `bossCodex` / `meta` 存档。
- **实机校验**：通过 Headless Chrome CDP 对 `1280×720` 下无尽/Boss 连战标题页、Boss 连战实机战斗 HUD（`连战 · 1/3`、`剩3 · 00:02`）及凯旋战斗简报面板逐帧截图目检，零控制台报错与零溢出错位。
- **测试覆盖**：新增 [`tests/modes-and-report.test.ts`](tests/modes-and-report.test.ts)（4 项测试，覆盖模式元数据/秒表/纪录归一化、极速十波通关与纯战斗计时/凯旋 BGM/罐头与成就叠加、Boss 连战三位 Boss 阶梯与双连选卡/伙伴唤醒/通关、双猫输出占比与合体均分/完美闪避率/评级校验）。
- **版本与路线图**：`package.json` 升至 `0.16.0`、[`src/ui/overlay.ts`](src/ui/overlay.ts) 标题徽章升至 `v0.16`；[`ROADMAP.md`](ROADMAP.md) 收官阶段五并规划阶段六（模式专属成就与历史战绩、无障碍选项、场景微互动与每日种子挑战）。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp` 原始照片文件，严格未复制/未嵌入 `D:/other/cat` 内任何素材。
- **下一轮建议**：正式开启阶段六——优先新增模式专属成就徽章（极速十波通关者、三冠连战制霸者等）与「最近 5 局战斗简报历史」回顾页签，随后推进无障碍设置（屏震强度/减少闪烁/高对比预警）。

## 2027-01-01 07:45（北京时间）· v0.15.0 肉鸽强化词条池扩至 12 张与三大协同羁绊系统

- **本次目标**：完成阶段五第三项闭环迭代——将肉鸽三选一强化词条池由 9 张扩充至 **12 张**，并落地 **「冰火双爪」「静电连环」「罐头幸运星」** 三大词条协同羁绊及专属像素视觉/芯片风音效反馈。
- **像素美术与特效亮点**：
  - 在 [`scripts/generate_sprites.py`](scripts/generate_sprites.py) 扩展 `public/assets/sprites/upgrades_sheet.png` 至 `192×16`（12 枚 `16×16` 图标，经 10× 放大目检精雕两轮）：
    - **9 `frost_paw`（银霜寒爪）**：深冰蓝六角菱晶背衬 + 手工精排对称纯白银霜分趾猫爪肉垫（修复首版高光融合问题，确保 `16×16` 清晰可读）；
    - **10 `ember_spark`（琥珀火尾）**：饱满双舌上扬炽焰 + 暖金焰心 + 炽白内核与跳跃火星；
    - **11 `lucky_can`（罐头幸运星）**：蓝金标签迷你金鱼浮雕罐头 + 右上四角闪耀幸运金星。
  - 同步将 [`src/styles.css`](src/styles.css) `.upgrade-icon-sprite` 的 `background-size` 精确升级为 `576px 48px`。
  - 在 [`src/render/particles.ts`](src/render/particles.ts) 新增 3 种专属像素特效：`chain_lightning`（三层锯齿青蓝/亮黄/白链式闪电）、`steam_burst`（冰蓝×炽橙对半融爆冲击环与交替蒸汽像素块）、`lucky_star`（飘升闪耀四角幸运金星）。
  - 在 [`src/render/renderer.ts`](src/render/renderer.ts) 新增敌人 `drawEnemyElementalOverlay`（霜冻冰晶脚环与环绕菱晶、上升灼烧火星）、升级 HUD 迷你词条栏完整容纳全部 12 张并追加发光**羁绊徽章条**（Boss 战自动避让至左下角 `y=216`），强化选卡页高亮「★ 激活羁绊」提示卡片与底部三羁绊进度条，结算页同步展示本局达成的羁绊徽章。
  - 音频引擎 [`src/audio/sfx.ts`](src/audio/sfx.ts) 新增 `synergy_unlock`、`synergy_melt`、`synergy_zap`、`synergy_lucky` 四组芯片风音效。
- **玩法与系统亮点**：
  - 在 [`src/game/upgrades.ts`](src/game/upgrades.ts) 新增 3 张词条（`frost_paw` 霜冻减速 Boss 减半、`ember_spark` 3s 持续灼烧跳伤、`lucky_can` 鱼干升罐 + 拾取收益 + 局外额外罐头），并沉淀纯函数 `SYNERGY_LIST` / `getActiveSynergies` / `getCandidateSynergyTriggers` 及超叠上下界保护。
  - 在 [`src/game/simulation.ts`](src/game/simulation.ts) 实装三大协同羁绊：
    1. **「冰火双爪」（`frost_paw + ember_spark`）**：命中冰火双状态目标触发 **「融爆!」** 额外 `34` 伤害（吃 `damageMult`）、`steam_burst` 双色爆雾与轻微顿帧震屏（单目标冷却 `1.8s`）；
    2. **「静电连环」（`static_fluff + zoomies_dash`）**：破盾、跑酷闪避擦身电击及暴击（`1.2s` 内部冷却）释放锯齿链式闪电弹射 `98px` 内最多 2 名敌人各 `16` 伤（1v1 强敌兜底 `+8` 强化电弧）；
    3. **「罐头幸运星」（`double_fish + lucky_can`）**：拾取非 bonus 补给触发 **「幸运星雨!」**（离场伙伴 `+12 HP`、`+100` 分、`+8` 协同并 `35%` 概率蹦出 `isBonus` 防递归额外小鱼干），破箱与击破精英额外 `+1` 局外猫罐头。
  - 抽离 `handleEnemyDefeated` 单源结算函数，统一普通击杀、融爆斩杀、链式闪电斩杀与灼烧 DoT 斩杀的积分/图鉴/Boss 解锁/掉落逻辑。
- **测试覆盖**：新增 [`tests/synergies.test.ts`](tests/synergies.test.ts)（6 项测试，覆盖 12 词条图标完整性与超叠保护、银霜寒爪常规/Boss 减速与褪去、琥珀火尾跳伤与收尾斩杀、冰火双爪激活横幅/融爆/冷却、静电连环破盾/擦身弹射与单挑兜底、罐头幸运星升罐/幸运星雨/防递归校验）；同步扩展 [`tests/balance.test.ts`](tests/balance.test.ts) 至 12 词条超叠护栏。
- **版本与路线图**：`package.json` 升至 `0.15.0`、[`src/ui/overlay.ts`](src/ui/overlay.ts) 标题徽章升至 `v0.15`、[`docs/ART_BIBLE.md`](docs/ART_BIBLE.md) 与 [`ROADMAP.md`](ROADMAP.md) 已同步更新。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp` 原始照片文件，严格未复制/未嵌入 `D:/other/cat` 内任何素材。
- **下一轮建议**：推进阶段五第四项收官目标——新增「Boss Rush / 极速十波挑战」模式与局内战斗简报（各猫造成伤害占比、完美闪避率、最优词条与羁绊摘要）。

## 2027-01-01 06:46（北京时间）· v0.14.0 第三位多阶段 Boss「机械狗王 K-9」与三冠霸主图鉴奖励

- **本次目标**：推进阶段五第二项——新增第三位大体型多阶段 Boss「机械狗王 K-9」（第 15/30…波轮换压轴），同步完成独立 `384×64` 精细像素精灵表、专属锁链/声波招式与音效、Boss 图鉴 3 席 & 敌人图鉴 8 席及永久开局奖励升级。
- **像素美术与特效亮点**：
  - 在 [`scripts/generate_sprites.py`](scripts/generate_sprites.py) 新增并经三轮 3×/4× 放大目检精雕两套像素资产：
    - `public/assets/sprites/boss_mecha_hound_sheet.png`（`384×64`，6 列 × 1 行，每帧 `64×64`）：深绯红/赤铜重装机械猎犬王正面蹲踞剪影，含高耸尖折机械耳、赤金尖刺项圈、2×2 Bayer 抖动厚甲与动力炉核、四足宽掌锐银三爪与外甩锯齿钢尾（修复首版尾巴遮挡耳朵及后爪与前爪银刃黏连问题）；0–1 帧巡猎踏步、2–3 帧大张铁颚露出白獠牙与炽亮声波核并肩甲喷气、4–5 帧二阶段「狂吠猎杀态!」熔岩裂纹与烈焰尾尖。
    - `public/assets/sprites/boss_hound_icon.png`（`20×20` 深炭绯红赤金盾底头像徽章）。
  - 在 [`src/render/particles.ts`](src/render/particles.ts) 新增 `sonic_cone`（三层锯齿赤金/炽白/绯红扩散声波弧）。
  - 在 [`src/render/renderer.ts`](src/render/renderer.ts) 新增 `drawMechaHoundChain`（绷紧的钢金交替锁链环与金属抓钩锚点）、扑咬锁链直轨预警、扇形声波预警锥、赤铜齿环飞扑靶心、K-9 专属绯红赤金警示光环及顶部 Boss 血条横幅；同步更新 [`docs/ART_BIBLE.md`](docs/ART_BIBLE.md)。
  - 音频引擎 [`src/audio/sfx.ts`](src/audio/sfx.ts) 新增 `boss_chain`（精钢锁链金属连响）与 `boss_bark`（低沉双连机械咆哮吠吼）。
- **玩法与系统亮点**：
  - 升级 [`src/game/arena.ts`](src/game/arena.ts) 波次轮换为三位 Boss 轮转：**W5/20… MK-V → W10/25… G-IX → W15/30… 机械狗王 K-9**（`hp: 650`、`speed: 35`、`damage: 18`、`score: 2100`，W15 实算 `1196 HP`，W5–W30 全部 Boss 波血量严格单调递增且 TTK 锚定健康节奏区间）。
  - 在 [`src/game/simulation.ts`](src/game/simulation.ts) 实现 **K-9 三段攻击循环**与半血 **「狂吠猎杀态!」**：
    1. **扑咬锁链（`chain_lunge`）**：蓄力锁轨（仅重击可打断），甩出精钢锁链高速直扑，二阶段升级为**双连扑转向**；闪避穿越锁链可触发完美闪避子弹时间，撞碎纸箱/撞墙反弹迸出 4/6 向 `plasma_orb`。
    2. **声波咆哮（`bark_wave`）**：扇形预警（仅重击可打断），连发 2 波（二阶段 3 波）5/7 枚扇形 `plasma_orb` 与 `sonic_cone` 扩散声波弧。
    3. **猎犬飞跃重扑（`hound_leap`）**：追踪落点定死后跃砸震碎纸箱，释放 `boss_ring` 与 6/8 向环形炽橙弹幕。
  - 升级 [`src/game/codex.ts`](src/game/codex.ts) 与 [`src/game/meta.ts`](src/game/meta.ts)：Boss 图鉴扩至 3 席，首次击破 K-9 解锁永久奖励 **「铁骨护心牌」**（每局双猫生命上限额外 `+16`），全制霸升级为 **「三冠霸主徽章」**（开局双猫能量额外 `+15`）；敌人图鉴扩至 8 种，「全敌档案员」成就自动同步为 8/8 判定。
- **测试覆盖**：新增 [`tests/boss-hound.test.ts`](tests/boss-hound.test.ts)（4 项测试，覆盖三位 Boss 轮换、K-9 扑咬锁链撞箱/完美闪避穿越锁链/轻重击打断、声波咆哮 `sonic_cone` 与飞跃重扑、半血「狂吠猎杀态!」8 向弹幕与二阶段双连扑、首次击破解锁「铁骨护心牌」双猫 HP +16），并同步更新 `tests/boss.test.ts`、`tests/boss-golem-and-codex.test.ts`、`tests/balance.test.ts`、`tests/meta.test.ts`。
- **版本与路线图**：`package.json` 升至 `0.14.0`、[`src/ui/overlay.ts`](src/ui/overlay.ts) 标题徽章升至 `v0.14`、[`ROADMAP.md`](ROADMAP.md) 勾选阶段五第二项完成。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp` 原始照片文件，严格未复制/未嵌入 `D:/other/cat` 内任何素材。
- **下一轮建议**：推进阶段五第三项——扩展肉鸽强化词条池至 12 张并加入词条协同羁绊（如「冰火双爪」「静电连环」「罐头幸运星」触发额外像素反馈），随后实现「Boss Rush / 极速十波挑战」模式。

## 2027-01-01 05:45（北京时间）· v0.13.0 双猫胜利踩奶撒娇、受击飞毛表情精雕与着色残影拖尾

- **本次目标**：正式开启阶段五——精雕 Haru 与 Chuyi 的受击/胜利像素演出帧（充分利用 Row 5 全部 6 列，保持 `288×336` 尺寸零破坏），补齐战斗情绪像素符号与高密度着色剪影残影拖尾。
- **像素美术与动画精雕亮点**：
  - 在 [`scripts/generate_sprites.py`](scripts/generate_sprites.py) 重绘并经 4× 放大两轮目检调优 `haru_sheet.png` 与 `chuyi_sheet.png` 的 **Row 5（扩展为受击 3 帧 + 胜利踩奶撒娇 3 帧）**：
    - **受击 3 帧（col 0–2）**：Frame 0 击中挤压飞机耳 + 惊慌“> <”眼 + 小“O”嘴粉舌 + 亮黄冲击星与飞毛（修复首帧尾巴贴左缘）；Frame 1 腾空后仰炸毛（Haru 显露标志性深炭黑后爪垫反差萌）+ 高对比天蓝像素汗珠；Frame 2 落地委屈微红腮与小汗滴。
    - **胜利踩奶撒娇 3 帧循环（col 3–5）**：圆润坐姿、整数对齐弯弯眯笑眼 `^ ^`、独立情绪色软糯粉腮（不干扰皮肤换色）、清爽 `w` 微笑嘴、左/右前爪交替抬起踩奶微露粉肉垫、尾尖轻摇并伴随头顶上飘爱心与暖金音符 `♪`。
  - 在 [`src/render/particles.ts`](src/render/particles.ts) 新增 4 种整数像素情绪符号：`heart`（7×6 粉红小爱心）、`note`（复古 8-bit 暖金音符 `♪`）、`sweat`（天蓝水滴高光汗珠）、`anger`（亮黄十字冲击星 `※`）。
  - 在 [`src/render/renderer.ts`](src/render/renderer.ts) 升级 `drawFlashedFrame` / `drawCatSprite` 支持任意 `tintColor` 单色剪影残影，`victory` 切换为三帧流畅踩奶循环，并在二阶满蓄力聚气期叠加呼吸偏移双色光晕影；同步更新 [`docs/ART_BIBLE.md`](docs/ART_BIBLE.md)。
- **模拟与演出交互亮点**：
  - 在 [`src/game/simulation.ts`](src/game/simulation.ts) `damagePlayer` 真实受击分支补齐双猫专属飞毛（Haru `fur_silver` / Chuyi `fur_gold`）、`anger` 冲击星与 `sweat` 汗珠，`hurtTimer` 延至 `0.30s` 并立即将 `anim` 切至 `'hurt'` 且归零 `animTime`；修复 `updatePlayer` 与 `upgrade` 阶段切换动作时未归零 `animTime` 导致受击/踩奶跳帧的问题。
  - 在波次清场、强化选卡、拾取金枪鱼罐头及双猫合体终结拍周期性轻飘 `heart` / `note` 情绪像素符号。
  - 将闪避与蓄力重击释放拖尾重构为均匀时间步确定性生成：闪避呈专属着色剪影（Haru 冰蓝 `#AEEBFF` / Chuyi 暖金 `#FFE082`）；蓄力聚气向内吸入银霜/金芒粒子；蓄力释放冲刺高密度喷吐残影（完美闪避反击重击呈**青金双色交替流光残影**），大招高潮段补出少量着色残影。
- **测试覆盖**：新增 [`tests/expressions-and-trails.test.ts`](tests/expressions-and-trails.test.ts)（5 项测试，覆盖双猫受击飞毛/冲击星/汗珠与首帧 `animTime=0` 准确性、护盾挡伤隔离、清场/选卡/罐头/合体终结拍爱心与音符、闪避专属着色残影、蓄力聚气粒子与反击重击青金交替残影）；全套 `typecheck`、`test`（14 文件 72 项用例）与 `build` 全部通过。
- **版本与路线图**：`package.json` 升至 `0.13.0`、[`src/ui/overlay.ts`](src/ui/overlay.ts) 标题徽章升至 `v0.13`、[`ROADMAP.md`](ROADMAP.md) 勾选阶段五第一项完成。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp` 原始照片文件，严格未复制/未嵌入 `D:/other/cat` 内任何素材。
- **下一轮建议**：推进阶段五第二项——新增第三位大体型多阶段 Boss「机械狗王 K-9」（第 15/30…波轮换压轴，配独立 `384×64` 像素精灵表、扑咬锁链与声波咆哮招式）并同步接入 Boss/敌人图鉴与永久开局奖励。

## 2027-01-01 04:44（北京时间）· v0.12.0 波次伤害曲线回归测试与平衡性调优

- **本次目标**：完成阶段四收官闭环——以实测数据分析第 1–25 波敌方血量/伤害、刷怪曲线、双猫技能 DPS 与词条叠加成长，修复隐藏失衡点并建立长期回归测试护栏；同时规划阶段五路线图。
- **平衡性与架构重构亮点**：
  - 在 [`src/game/arena.ts`](src/game/arena.ts) 抽离单源真理纯函数 `computeEnemyWaveStats(kind, wave)` 与 `computeWavePacing(wave)`，统一输出 `maxHp`、`speed`、`damage`、`orbDamage`、`scoreValue`、`hpScale`、`damageScale` 以及同屏上限/刷怪间隔，消除模拟层分散魔数。
  - **修复 Boss 波倒挂与 W10 偏软**：改为按 Boss 登场阶数（`W5=1, W10=2, W15=3…`）统一缩放 `hpScale = 1 + (tier - 1) × 0.42`，W10 雷霆吸尘器魔像 G-IX 从 `620 HP` 提升至 **`880 HP`**，W5–W25 估算有效 Boss TTK 稳定锚定在 **`8.6s–9.3s`**（含走位实战约 `14–22s`）；W20+ 起新增 `elite_mouse + elite_yarn` 双精英护卫（各类上限 ≤ 1）。
  - **温和封顶伤害与积分成长**：修复旧版敌人/弹幕伤害全程不随波次缩放的问题——普通/精英伤害倍率温和增长并封顶 **`1.60×`**，Boss 伤害倍率封顶 **`1.42×`**（弹幕封顶 `≤ 16`、二阶段 `≤ 17`），确保即使第 25 波未选生命词条的 Chuyi（`96 HP`）也可承受 ≥ 3 次重砸；积分 `scoreValue` 同步随波次成长。
  - **平滑常规波数量坡度**：优化 `buildWaveQueue` 缓解 W4→W6 跳崖（W4: `13→11`、W6: `20→17`、上限: `25→23`），保持 W1–W3 教学节奏与精英首发波次不变。
  - **双猫技能定位互补调优**：在 [`src/game/characters.ts`](src/game/characters.ts) 导出 `CHARGE_BASE_DAMAGE` 与 `ULT_BASE_DAMAGE` 单源常量并接入 [`src/game/simulation.ts`](src/game/simulation.ts)：
    - **Haru** 大招「银霜震地重拍」伤害 **`70 → 96`**，蓄力一阶 **`46 → 50`**、二阶 **`72 → 84`**（高于自身三段连招总和 `78`），凸显近战重爪战士爆发价值；
    - **Chuyi** 大招「狮鬃咆哮波」单发声波 **`26 → 22`**（远距三波 `66`、中距两束 `132`、贴脸 Boss `198`），兼顾范围清场爽感与双猫平衡。
  - **版本与路线图**：`package.json` 升至 `0.12.0`、[`src/ui/overlay.ts`](src/ui/overlay.ts) 标题徽章升至 `v0.12`；[`ROADMAP.md`](ROADMAP.md) 正式收官阶段四并规划阶段五（像素演出帧精雕、第三位 Boss「机械狗王 K-9」、词条池扩展与 Boss Rush 模式）。
- **测试覆盖**：新增 [`tests/balance.test.ts`](tests/balance.test.ts)（6 项回归测试，覆盖 W1–W30 普通/精英单调性与伤害封顶、W5–W25 Boss 阶梯与 TTK 区间、W4→W6 队列平滑与刷怪节奏有界性、双猫连招/蓄力/大招互补比、肉鸽 9 词条满叠与极端超叠保护、模拟层 `spawnEnemy` 与 W15 二阶段弹幕及 Haru 二阶满蓄力实机一致性）；全套 `typecheck`、`test`（13 文件 67 项用例）与 `build` 全部通过。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp` 原始照片文件，严格未复制/未嵌入 `D:/other/cat` 内任何素材。
- **下一轮建议**：正式开启阶段五——优先推进 Haru 与 Chuyi 胜利踩奶/受击飞毛像素演出帧精雕，或实装第三位大体型多阶段 Boss「机械狗王 K-9」。

## 2027-01-01 03:47（北京时间）· v0.11.0 移动端触控虚拟摇杆与像素风技能按钮适配

- **本次目标**：完成阶段四第三项闭环迭代——打造原生级移动端触控体验，涵盖横/竖屏自适应像素风虚拟摇杆与技能按钮、多指独立追踪防粘键、单摇杆智能自瞄及桌面/触控手动切换偏好。
- **美术与视觉亮点**：
  - 在 [`scripts/generate_sprites.py`](scripts/generate_sprites.py) 新增并经 8× 放大目检调优 `public/assets/sprites/touch_icons_sheet.png`（`80×16`，5 枚 `16×16` 整数倍缩放像素图标：三道弧形挥爪普攻、对称聚能蓄力日核、青银弯月疾风闪避、八向爆发星芒大招、复古米金暂停双条）；同步补充至 [`docs/ART_BIBLE.md`](docs/ART_BIBLE.md)。
  - 换猫按钮实时复用离屏换色后的伙伴 64×64 像素头像，合体按钮复用 `duo_emblem.png`；攻击键随当前出战猫咪切换银灰/金棕主题边色，并在完美闪避反击窗口亮青光提示「反击!」。
  - 双形态响应式布局：横屏（含 `844×390` 矮横屏）摇杆与动作弧区贴边悬浮且底部混音坞平滑移至居中空位；竖屏（如 `390×844`）画布置顶、触控面板完整落于下方暗木空区实现 **0% 战斗视野遮挡**，并配底部居中提示分隔线。
- **玩法与交互亮点**：
  - 新增纯逻辑模块 [`src/game/touch.ts`](src/game/touch.ts)（零 DOM/Canvas 依赖），实现 `computeVirtualStickVector` 死区过滤与线性重映射、设备探测与 `auto/on/off` 模式归一化、`findAutoAimTarget` 与分角色探测半径。
  - 在 [`src/game/types.ts`](src/game/types.ts) 与 [`src/game/simulation.ts`](src/game/simulation.ts) 新增可选 `autoAim` 字段，触控出招/蓄力/释放大招与合体技时智能锁定射程内最近存活敌人（兼顾 Chuyi 后退风筝射击与 Haru 原地反击），键盘与鼠标原有朝向逻辑完全不变。
  - 新增 [`src/ui/touch-controls.ts`](src/ui/touch-controls.ts) 独立触控控制器（挂载于 `#app`），基于独立 `pointerId` 支持多指并发（左拇指移动 + 右拇指蓄力/闪避/换猫），自动响应 `pointercancel` / `lostpointercapture` / `blur` / `visibilitychange` 与阶段切换释放防粘键；渲染层 [`src/render/renderer.ts`](src/render/renderer.ts) 在触控激活时自动隐藏底部桌面键位条与鼠标准星。
  - [`index.html`](index.html) 增加 `viewport-fit=cover` 与安全区适配；[`src/ui/overlay.ts`](src/ui/overlay.ts) 标题徽章升至 `v0.11`，并在混音浮窗与暂停菜单新增 `触控手柄：自动 / 强制开 / 已关闭` 切换（`localStorage` 持久化键 `meow-arena-touch-v1`）。
- **实机校验与微调**：经 Headless Chrome CDP 对桌面 `1280×720`（混音浮窗展开）、横屏手机 `844×390` 与竖屏手机 `390×844` 逐帧截图目检（零控制台错误），收紧矮横屏攻击键图标为精确整数 2×（`32×32`）避免贴近文案、将竖屏旋转提示调整为底部整行居中分隔排版。
- **测试覆盖**：新增 [`tests/touch.test.ts`](tests/touch.test.ts)（5 项测试，覆盖触控模式规范化与循环切换、设备识别与阶段门控、摇杆死区/重映射/限幅归一化、自动瞄准过滤阵亡与双猫射程差异、模拟层风筝自瞄与键盘朝向隔离）；全套 `typecheck`、`test`（12 文件 61 项用例）与 `build` 全部通过。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp` 原始照片文件，严格未复制/未嵌入 `D:/other/cat` 内任何素材。
- **下一轮建议**：推进阶段四收官项——扩充波次伤害曲线回归测试与平衡性调优（覆盖第 1–20 波敌人血量/伤害、双猫 DPS、词条叠加与 Boss 击破节奏），并在收官后规划阶段五路线图。

## 2027-01-01 02:49（北京时间）· v0.10.0 喵星档案：成就徽章、全敌人图鉴、局外猫罐头与双猫小窝/皮肤

- **本次目标**：完成阶段四第二项闭环迭代——构建基于 `localStorage` 持久化的局外猫罐头经济、全 7 种敌人图鉴、12 枚成就徽章、双猫精准色板换色皮肤（各 3 款）与实时可见的 4 套双猫小窝装扮。
- **美术与视觉亮点**：
  - 在 [`scripts/generate_sprites.py`](scripts/generate_sprites.py) 新增并放大目检调优两张精细像素精灵表：
    - `public/assets/sprites/achievements_sheet.png`（`192×16`，12 枚 `16×16` 成就像素徽章，修复圆徽 1px 尖突、圆润化猫爪肉垫与双层罐头塔轮廓）；
    - `public/assets/sprites/nest_decor_sheet.png`（`192×40`，4 套 `48×40` 双猫小窝装扮：素雅棉窝、绯红蝴蝶结与金铃铛、星月圆毯与梯形暖黄小夜灯、皇家紫金黄金鱼干宝座配冠军小鱼旗）。
  - 新增 [`src/render/skin-palette.ts`](src/render/skin-palette.ts) 离屏精准色板重映射器与缓存，100% 保留 4 层明暗、Bayer 抖动、粉鼻头、**Haru 深炭黑后爪垫**与**Chuyi 黑色猞猁耳尖毛簇**：
    - Haru：`classic` 原版银渐层、`blue_frost` 星夜蓝霜、`sakura_snow` 樱雪奶灰；
    - Chuyi：`classic` 原版金棕虎斑、`crimson_lion` 夕阳赤狮、`moon_lynx` 月影金猞；
    - 战斗精灵、闪避残影、双猫合体演出、左上角/伙伴 HUD 头像与标题选角 64×64 像素头像全链路实时同步换色；星月小夜灯与黄金鱼干宝座在客厅左上角额外带柔和呼吸光晕。
- **玩法与系统亮点**：
  - 新增纯逻辑模块 [`src/game/meta.ts`](src/game/meta.ts)（零 DOM/Canvas 依赖），实现向下兼容旧版 `bossCodex` / `highScore` 的存档归一化、`CAN_REWARDS` 局外猫罐头收益（拾取罐头 `+3`、击破精英 `+4`、波次通关 `+5`、击败 Boss `+25` 与成就一次性发放）及 12 枚成就判定防重复领奖逻辑。
  - 在 [`src/game/simulation.ts`](src/game/simulation.ts) 接入全部生涯统计钩子（游布局数、总击杀、精英/Boss 击破、破箱数、拾取罐头、完美闪避、合体技、蓄力重击与已抵达场景），并导出 `purchaseCatSkin` / `equipCatSkin` / `purchaseNestDecor` / `equipNestDecor` 商店/换装函数。
  - 音频引擎 [`src/audio/sfx.ts`](src/audio/sfx.ts) 新增 `achievement_unlock`、`shop_buy`、`skin_equip` 三组芯片风音效。
  - 升级 [`src/ui/overlay.ts`](src/ui/overlay.ts) 标题栏为紧凑猫罐头像素徽章（复用 `items_sheet.png` 切片替代 emoji）+「档案图鉴」+「小窝换装」双入口，新增四标签「喵星档案」弹窗（Boss 图鉴 / 敌人图鉴 7 种 / 成就徽章 12 枚 / 小窝与皮肤），结算页面同步展示本局猫罐头收益与新达成成就。
- **实机校验与微调**：经无头 Chrome 实际截图逐页目检（标题、敌人图鉴、成就徽章、小窝商店、换装后标题与实战画面，零控制台报错），将「小窝与皮肤」页卡片与缩略框适当收紧至 `82×66` / `48×48`，实现整页一屏完整展示无按钮裁切。
- **测试覆盖**：新增 [`tests/meta.test.ts`](tests/meta.test.ts)（4 项测试，覆盖存档归一化与旧版 Boss 图鉴兼容、全 7 种敌人图鉴与 12 枚成就防重复发奖、局内罐头/成就统计联动、皮肤与小窝购买/余额校验/换装与持久化签名）；全套 `typecheck`、`test`（11 文件 56 项用例）与 `build` 全部通过。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp` 原始照片文件，严格未复制/未嵌入 `D:/other/cat` 内任何素材。
- **下一轮建议**：推进阶段四第三项——增加移动端触控虚拟摇杆与技能按钮适配，并扩充波次伤害曲线回归测试与平衡性调优。

## 2027-01-01 01:46（北京时间）· v0.9.0 16-bit 芯片风循环 BGM 与独立音效/音乐音量控制

- **本次目标**：正式开启阶段四——为零外部依赖的 Web Audio 音频引擎新增 5 首原创 16-bit 芯片风循环 BGM、动态切曲/滤波氛围与右下角复古像素风独立音量控制浮窗。
- **音频与曲库亮点**：
  - 新增纯数据层 [`src/audio/bgm-patterns.ts`](src/audio/bgm-patterns.ts)（无 DOM 依赖，统一 64 步 / 4 小节四声部编排：主旋律 `lead`、伴奏琶音 `arp`、低音贝斯 `bass` 与鼓组 `drum`）：
    - 标题选角 **《喵星序曲》**（C 大调 116 BPM）
    - 午后客厅 **《阳光猫爪舞》**（F 大调 128 BPM）
    - 暮光阳台 **《晚霞小步曲》**（G 大调 122 BPM）
    - 深夜书房 **《星夜跑酷》**（A 小调 134 BPM）
    - 强敌 Boss 战 **《吸尘警报!》**（D 小调 150 BPM）
  - 新增动态路由 `resolveBgmTrack`：随场景主题与 Boss 登场无缝换曲，**Boss 二阶段实时提速 `1.09×`**，**完美闪避子弹时间**降至 `0.78×` 并触发 `1350Hz` 复古低通闷音滤波，暂停/三选一强化/结算界面自动柔和压低音量让位。
  - 重构 [`src/audio/sfx.ts`](src/audio/sfx.ts) 引入 `masterGain` / `sfxGain` / `bgmGain` + `bgmFilter` 独立总线架构、确定性白噪声鼓组缓冲区（底鼓俯冲 + 带通军鼓 + 高通闭/开镲 + 三角边击）及 `0.14s` 前瞻调度器（防止帧率波动拖拍与后台堆积爆音）。
- **交互与 UI 亮点**：
  - 新增 [`src/audio/preferences.ts`](src/audio/preferences.ts)，支持 `meow-arena-audio-v1` 持久化与旧版 `meow-arena-muted` 自动迁移兼容。
  - 在 [`src/ui/overlay.ts`](src/ui/overlay.ts) 中拆分持久音频混音坞 `.audio-dock`，避免阶段重绘导致滑块失焦：右下角紧凑双按钮（`♫ 音轨` + `🔊`/`🔇`）可随时展开复古木金边框混音浮窗，显示当前曲目名、独立 **BGM/SFX 开关与 0%–100% 像素滑块**（松开 SFX 滑块即时播放清脆试听音），并新增 `B` 键快速开关 BGM。
  - 根据无头 Chrome 实机截图校验，同步调整 [`src/render/renderer.ts`](src/render/renderer.ts) 底部键位条宽度为 `386px`（补充 `B关乐`）并收紧按钮尺寸，实现标题/战斗展开态与收起态全场景零重叠、零控制台报错。
- **测试覆盖**：新增 `tests/audio.test.ts`（4 项测试，覆盖偏好归一化与旧静音兼容、总静音与独立开关/让位增益计算、MIDI 换算与 5 首曲库完整性检查、全场景/Boss 一二阶段/子弹时间/暂停/升级/结算路由）；全套 `typecheck`、`test`（10 文件 52 项用例）与 `build` 全部通过。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp` 原始照片文件，严格未复制/未嵌入 `D:/other/cat` 内任何素材。
- **下一轮建议**：推进阶段四第二项——新增 `localStorage` 成就徽章、敌人图鉴、累计局外猫罐头与双猫小窝装扮/配色皮肤，随后适配移动端触控虚拟摇杆。

## 2027-01-01 00:46（北京时间）· v0.8.0 第二位多阶段 Boss「雷霆吸尘器魔像 G-IX」与 Boss 图鉴解锁奖励

- **本次目标**：正式完成阶段三收官闭环——新增第二位大体型精细像素 Boss「雷霆吸尘器魔像 G-IX」、每 5 波双 Boss 轮换机制与 `localStorage` Boss 图鉴永久开局奖励系统。
- **美术亮点**：
  - 在 `scripts/generate_sprites.py` 新增程序化精细像素精灵 `boss_vacuum_golem_sheet.png`（`384×64`，6 列 × 1 行，单帧 `64×64`）与 `boss_golem_icon.png`（`20×20` 靛紫古铜底盾徽章），经放大目检并微调左右吸嘴对称喇叭翻边：直立靛紫 2×2 Bayer 抖动重甲躯干、透明旋风尘罐胸腔（青紫→金白双态涡流）、手风琴波纹吸尘软管臂与宽口发光负压吸嘴、头顶双紫铜特斯拉避雷角与跳动电弧，与低矮圆盘 MK-V 形成鲜明剪影对比。
  - 在 `src/render/particles.ts` 新增 `lightning_bolt`（垂直锯齿三层高光青金像素落雷柱 + 地面爆闪椭圆）；在 `src/render/renderer.ts` 新增旋风吸尘向内收拢涡流场、落雷阵多靶心收缩预警圈、电弧弹径向虚线预告、G-IX 专属青紫渐变 Boss 血条横幅，并升级中央瞬时横幅宽度为动态自适应避免长文案裁切。
  - 音频层新增 `boss_suction`（负压旋风低沉嗡鸣）与 `boss_thunder`（高频爆裂惊雷）两组芯片风音效。
- **玩法与图鉴亮点**：
  - 调整 `buildWaveQueue` 在每 5 波交替派驻两位 Boss：第 5/15…波为 **MK-V**，第 10/20…波为 **G-IX**。
  - **G-IX 三段差异化攻击循环**：
    1. **强力旋风吸尘（`suction`）**：负压涡流温和牵引玩家与客厅小绿毛线球靠近中心（可跑动抗衡或闪避脱离并触发完美闪避），收尾迸发近距静电爆震脉冲。
    2. **雷霆落雷阵（`lightning_strikes`）**：一阶段锁定 3 处、二阶段锁定 5 处目标圆环（首枚锁住玩家当前落点），齐劈垂直青金雷柱并震裂落点纸箱，支持闪避规避与完美闪避。
    3. **电弧弹幕螺旋（`arc_burst`）**：特斯拉双角蓄能发射旋转 `static_orb` 电球（一阶段四向 / 二阶段六向交替螺旋），仅重击可打断蓄力。
  - **半血「雷暴超频态!」二阶段**：HP ≤ 50% 自动提速 `1.22×`、清空硬直并爆出八向 `static_orb` 环。
  - **Boss 图鉴与永久奖励（`src/game/codex.ts` + `localStorage` 持久化）**：标题页新增 `Boss 图鉴 X/2` 弹窗，展示锁定剪影/解锁彩色像素徽章、击破次数、首次波次、招式与永久奖励状态；首次击破 **MK-V** 永久解锁「扫地机克星」（开局合体协同 +15%），首次击破 **G-IX** 永久解锁「绝缘蓬毛徽章」（每局开局自带 +1 层静电蓬毛护盾），**双 Boss 制霸**额外解锁「双冠霸主徽章」（开局双猫能量 +15）；同时修复击破 Boss 清波时 `WAVE CLEAR` 横幅覆盖「图鉴解锁」提示的问题。
- **测试覆盖**：新增 `tests/boss-golem-and-codex.test.ts`（4 项测试，覆盖双 Boss 轮换、G-IX 三段招式与轻重击打断、半血超频态八向电球与五连落雷、Boss 图鉴首次解锁与永久奖励开局生效/双冠叠加），同步更新 `tests/boss.test.ts` 波次断言；全套 `typecheck`、`test`（9 文件 48 项用例）与 `build` 全部通过。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp` 原始照片文件，严格未复制/未嵌入 `D:/other/cat` 内任何素材。
- **下一轮建议**：阶段三已全部收官，下一轮正式开启阶段四——加入轻快 16-bit 芯片风循环 BGM 与独立音效/音乐音量控制，随后推进成就/敌人图鉴/猫罐头养成与移动端触控虚拟摇杆适配。

## 2026-12-31 23:48（北京时间）· v0.7.0 多主题精细像素场景切换（午后客厅 → 暮光阳台 → 深夜书房）

- **本次目标**：完成阶段三场景主题切换闭环——新增「暮光阳台」与「深夜书房」两套高精细像素风竞技场，支持标题界面实时预览自选开局场景与战斗中每 5 波自动循环切换。
- **美术亮点**：
  - 在 `src/render/arena-cache.ts` 新增 4×4 Bayer 有序抖动天空渐变工具并预烘焙全部三套 `480×270` 离屏场景缓存（零切场卡顿）：
    - **午后客厅（`living`）**：保留奶杏竖条纹壁纸、晴空蓝窗、猫爪挂画、实时走针挂钟、暖橡木地板与红陶编织地毯。
    - **暮光阳台（`balcony`）**：开放式紫粉琥珀晚霞渐变天空与双层落日圆盘、远处屋顶灯火剪影、深青铁艺护栏与两侧石柱陶土绿植、悬挂串灯电线、地中海赤陶方砖（含栏杆北缘暖橙串灯光晕）与冷青灰海浪户外垫，突出银猫 Haru 与金猫 Chuyi 的高对比轮廓。
    - **深夜书房（`study`）**：深海蓝护墙板、胡桃木月夜格窗与窗台书堆、满排金箔书脊红木书架、星图挂画、深胡桃木地板与宝蓝鎏金星纹地毯，配左侧冷银月光斜照与右侧黄铜壁灯暖金光晕的冷暖对比。
  - 在 `src/render/renderer.ts` 为三套场景配齐专属动态像素氛围：客厅飘浮阳光尘埃与飞鸟白云；阳台晚霞云带、归巢飞鸟、错相呼吸暖黄串灯与萤火落瓣；书房眨眼繁星、浅金弯月、周期斜划流星与月光银尘/暖灯微粒。
  - 优化顶部 HUD 面板不透明度至 `0.94`，并在波次框显示主题短标签与主题强调边框色（`客厅 · W1` / `阳台 · W6` / `书房 · W11`）。
- **玩法与交互亮点**：
  - 在 `src/game/arena.ts` 与 `src/game/types.ts` 新增 `ArenaThemeId`、`ARENA_THEMES`、`THEME_TRANSITION_DURATION` 与 `getThemeForWave(wave, startTheme)`，每 5 波（第 6/11/16…波）自动切换场景并触发柔和幕布过渡、专属横幅与 `scene_shift` 四连芯片琶音音效。
  - 在标题界面新增三枚精致「开局场景」切换胶囊（`午后客厅` / `暮光阳台` / `深夜书房`），点击后实时切换底层画布背景预览；结算界面同步显示抵达的场景名称。
  - 经无头 Chrome 实际截图目检并调优阳台灯火/砖缘光晕、书房壁灯地面暖池及 HUD 面板对比度，控制台零业务报错。
- **测试覆盖**：新增 `tests/themes.test.ts`（5 项测试，覆盖主题元数据完整性、5 波周期循环规则、标题自选与开局/返回保留、第 5→6 波切换暮光阳台与幕布衰减、第 10→11 波切换深夜书房）；全套 `typecheck`、`test`（8 文件 44 项用例）与 `build` 全部通过。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp` 原始照片文件，严格未复制/未嵌入 `D:/other/cat` 内任何素材。
- **下一轮建议**：推进阶段三另一项核心内容——新增第二位 Boss 变种「雷霆吸尘器魔像」及 Boss 图鉴解锁奖励，随后进入阶段四（16-bit 循环 BGM 与图鉴/猫罐头存档）。

## 2026-12-31 22:45（北京时间）· v0.6.0 每 5 波多阶段 Boss 战「巨型暴走扫地机 MK-V」

- **本次目标**：正式开启阶段三——实装每 5 波登场的大体型精细像素 Boss「巨型暴走扫地机 MK-V」、独立精灵表与头像徽章、顶部 Boss 血条横幅、三段可预判攻击模式及半血过载二阶段机制。
- **美术亮点**：
  - 在 `scripts/generate_sprites.py` 新增 `boss_robovac_sheet.png`（`384×64`，6 列 × 1 行，单帧 `64×64`）与 `boss_icon.png`（`20×20` 铜框双角徽章），经 4× 放大目检调优后明确突出双侧三叶旋转银白扫刷、45° 警示黄黑斜纹防撞护杠、升降式激光雷达炮塔与二阶段排气管烈焰暴走态。
  - 将离屏闪白缓冲画布 `tintCanvas` 从 `48×48` 扩展为 `64×64`，保证大体型 Boss 受击闪白零裁切。
  - 新增 `plasma_orb`（猩红/炽橙过载尘球）、`boss_ring`（猩红鎏金双层透视爆裂震波环）与三种贴地高可读预警（双线黄红冲刺轨道、收拢靶心地面大红圈、一阶段单束/二阶段双束对称三层高光旋转吸尘激光束）。
  - 新增顶部居中 Boss 血条横幅（嵌入 `20×20` Boss 徽章、50% 半血转阶段刻度线与二阶段红闪「过载暴走!」标签），并自动将已习得强化词条栏避让至左下角 `y=231`，实现 HUD 全场景零重叠。
- **玩法亮点**：
  - `buildWaveQueue` 在每 5 波（第 5/10/15…波）派驻 `boss_robovac` 压轴并保留少量随从烘托，不破坏前 4 波曲线与精英数量上限。
  - **三段攻击循环**：
    1. **重装直线冲刺（`charge`）**：蓄力后段锁向便于横闪，冲刺撞碎纸箱或撞墙时反弹迸发 4/6 向 `plasma_orb` 尘球，且仅重击可打断蓄力。
    2. **地面红圈重砸（`slam`）**：锁定玩家地面坐标落砸震碎周边纸箱并迸发 6/8 向过载尘球，支持闪避规避与完美闪避。
    3. **旋转吸尘激光（`spin_laser`）**：基于 `pointToSegmentDist` 精确线段判定，一阶段单束、二阶段双束对称 180° 扫射，玩家精准闪避穿光束可触发完美闪避子弹时间。
  - **半血二阶段转阶段**：HP ≤ 50% 自动切换「过载暴走态!」（提速 1.24×、解除异常硬直、爆发震退震波与六向尘球）。
  - **丰厚击破回报**：清空场上残余敌方弹幕，保底掉落金枪鱼罐头×1、猫薄荷×1、小鱼干×2（叠加「双倍小鱼干」再 +1），并奖励 +35 合体协同值。
  - 音频层新增 `boss_spawn`、`boss_phase2`、`boss_slam`、`boss_laser`、`boss_ko` 五组震撼芯片风音效。
- **测试覆盖**：新增 `tests/boss.test.ts`（5 项测试，覆盖 `pointToSegmentDist` 几何精度、每 5 波 Boss 队列、半血暴走与打断规则、冲刺撞箱/红圈重砸/激光完美闪避、击破清弹幕与保底掉落）；全套 `typecheck`、`test`（7 文件 39 项用例）与 `build` 全部通过。
- **隐私检查**：仓库内零 `.jpg/.jpeg/.heic/.webp` 原始照片文件，严格未复制/未嵌入 `D:/other/cat` 内任何素材。
- **下一轮建议**：推进阶段三第二项——为竞技场增加场景主题切换（午后客厅 → 暮光阳台 → 深夜书房），或新增第二位 Boss 变种「雷霆吸尘器魔像」。

## 2026-12-31 21:46（北京时间）· v0.5.0 双猫独立蓄力重击动作与完美闪避子弹时间

- **本次目标**：完成阶段二收官特性——为 Haru 与 Chuyi 打造独立像素蓄力重击动作（ spritesheet 扩展至 7 行）与「完美闪避子弹时间 + 瞬发反击重击」闭环，显著提升战斗动作深度与操作爽感。
- **美术亮点**：
  - 在 `scripts/generate_sprites.py` 将 `haru_sheet.png` 与 `chuyi_sheet.png` 扩展为 `288×336`（6 列 × 7 行），新增 `Row 6 charge`（4 帧）并完成 3× 放大目检：
    - **Haru**：0-1 帧蹲伏压低重心、眯眼蓄势、脚底冰蓝银霜寒气与头顶星芒汇聚；2-3 帧腾空踢出双深炭黑后爪垫并炸出冰蓝银白双色锯齿冲击弧。
    - **Chuyi**：0-1 帧蓬松狮鬃与大扫把尾炸开卷起、前方凝聚炽热金色小彗星核；2-3 帧狮鬃全力张扬、小白袜前爪伸出轰出金白彗星光爆。
  - 新增 `time_ring`（冷青金双层扩张时间波纹）、`charge_ring`（蓄力就绪/爆发双色透视星环）与 `comet`（长星屑火焰尾迹的超大旋转金色彗星毛球炮）。
  - 渲染层新增脚下缩拢聚气光环、头顶两段像素蓄力条、子弹时间冷青靛氛围滤镜与四角闪烁时间刻度边框、顶部「子弹时间!」倒计时条及反击窗口脚下金银脉冲圈 + `反击!` 提示。
- **玩法亮点**：
  - **独立蓄力重击**（按住 `L` / `C` / `鼠标中键`，松开释放；不足一阶平滑回退普通第一段轻击，蓄满超时 `2.4s` 自动释放，闪避/大招/合体/受击可取消）：
    - Haru 释放前冲扇形破甲双黑爪踢（一阶 `46` / 二阶 `72` 伤害、强击飞、打断敌人蓄力、震裂纸箱、命中回能与协同值）。
    - Chuyi 略微后坐轰出穿透纸箱与敌群的金色彗星毛球炮（一阶单发 `42` 彗星 / 二阶 `60` 主彗星 + 左右双 `26` 伴星）。
  - **完美闪避子弹时间**：在闪避起步 `0.16s`（随「深夜跑酷闪避」词条放宽）内掠过敌人、冲刺怪、静电脉冲环或敌方电球时触发，敌人与电球进入 `0.28×` 超慢动作（持续 `1.6s`），玩家保持全速且闪避期间可丝滑掠过敌人不卡身位；同时奖励 `+18` 能量、`+12` 合体协同、`+80` 分、缩短 `0.25s` 闪避冷却并计入结算「完美闪避」次数。
  - **瞬发反击重击**：完美闪避后开启 `1.6s` 反击窗口，即使仍在闪避滑步中按下 `左键`/`J`/`L`/`C` 也能零延迟取消后摇，瞬发 `1.15×` 强化的二阶满蓄力反击重击！
  - 音频层新增 `charge_ready`、`charge_full`、`charge_release_haru`、`charge_release_chuyi`、`perfect_dodge` 五组芯片风音效。
- **测试覆盖**：新增 `tests/charge-and-dodge.test.ts`（6 项测试，覆盖 Haru/Chuyi 一二阶蓄力与纸箱穿透、提前松开回退/闪避受击取消/超时自动释放、完美闪避慢动作与单次触发守卫、电球完美闪避零延迟瞬发反击重击、窗口外不触发）；全套 `typecheck`、`test`（6 文件 34 项用例）与 `build` 全部通过。
- **隐私检查**：严格未触碰/未复制 `D:/other/cat` 内任何原始照片，仓库仅含程序化像素 PNG 与脱敏文档。
- **下一轮建议**：阶段二已全部收官，下一轮正式开启阶段三——制作第 5 波大体型精细像素 Boss（巨型暴走扫地机器人）独立精灵表、顶部 Boss 血条横幅与多阶段攻击预警机制。

## 2026-12-31 20:46（北京时间）· v0.4.0 精英怪变种与像素精英冠徽提示

- **本次目标**：新增 2 种差异化精英怪变种（强化发条鼠、静电毛线球）与 `16×16` 像素精英皇冠徽章，提升中后波次战斗张力、视觉辨识度与击杀正反馈。
- **美术亮点**：
  - 在 `scripts/generate_sprites.py` 新增 3 项程序化精细像素资产并完成放大目检调优：`public/assets/sprites/elite_mouse_sheet.png`（`112×28`，黑铁紫装甲 + 古铜铆钉下裙边 + 双翼烈金发条 + 亮银旋转钻头鼻 + 绯红电子眼）、`public/assets/sprites/elite_yarn_sheet.png`（`128×32`，靛紫电蓝交叉缠绕纹理 + 炸毛短线头 + 噼啪跳跃天蓝电弧 + 亮黄怒目闪电眼）、`public/assets/sprites/elite_crown.png`（`16×16`，鎏金三尖冠 + 绯红宝石 + 对称天蓝碎钻）。
  - 渲染层为精英怪添加脚下脉冲光环、常显鎏金边框血条、头顶浮动像素皇冠；为强化发条鼠增加金红双闪虚线预警线与 `!!`，为静电毛线球增加贴地扩散脉冲预警圈与纯像素闪电标记（规避系统 emoji）。
  - 在 `src/render/particles.ts` 新增 `drawEnemyOrb`，以旋转闪烁的靛紫/天蓝像素电球鲜明区分于 Chuyi 暖金色弹体。
- **玩法亮点**：
  - 调整 `buildWaveQueue` 波次坡度：第 1-2 波保持纯教学节奏，第 3 波首发强化发条鼠，第 4 波起引入静电毛线球并与扫地机器人穿插压阵（精英数量按上限封顶防止同屏过乱）。
  - **强化发条鼠（`elite_mouse`）**：锁定后执行高速二连钻头冲刺，冲刺撞击可破坏纸箱会造成损伤并反弹进入恢复态；重击/暴击命中蓄力期可打断并清空剩余冲刺段数。
  - **静电毛线球（`elite_yarn`）**：近距蓄力引爆半径 `46px` 静电脉冲环并向四向释放慢速可闪避 `static_orb` 电球；闪避无敌帧可干脆穿越电球，障碍物可阻挡电球；双猫合体连携演出期间电球同步进入 0.25× 慢动作。
  - **击破高回报与音效**：击破精英 100% 保底掉落高价值补给（叠加「双倍小鱼干」再多掉 1 条小鱼干）、额外充能 `+10` 合体协同值、触发更强震屏与顿帧；同波仅首次精英登场弹出横幅避免刷屏。音频层新增 `elite_spawn`、`elite_zap`、`mouse_charge` 三组芯片风音效。
- **测试覆盖**：新增 `tests/elites.test.ts`（5 项测试，覆盖波次坡度与精英上限、登场横幅防刷屏与二连冲刺/重击打断、撞裂纸箱反弹、静电脉冲与电球无敌帧穿越/受击消散、击破保底掉落与协同值奖励）；全套 `typecheck`、`test`（5 文件 28 项用例）与 `build` 全部通过。
- **隐私检查**：严格未触碰/未复制 `D:/other/cat` 内任何原始照片，仓库仅含程序化像素 PNG 与脱敏文档。
- **下一轮建议**：为 Haru 与 Chuyi 增加独立蓄力重击动作与完美闪避子弹时间，随后正式推进阶段三第 5 波大体型精细像素 Boss（巨型暴走扫地机器人）多阶段战斗。

## 2026-12-31 19:47（北京时间）· v0.3.0 双猫合体连携技「银霜狮吼交响」

- **本次目标**：实装「双猫合体连携技」完整闭环，让 Haru 与 Chuyi 首次在战斗画面中同屏齐登场协同爆发，同时赋予绝境下「羁绊唤醒」复活伙伴的双向价值。
- **美术亮点**：
  - 在 `scripts/generate_sprites.py` 新增程序化生成的 `public/assets/sprites/duo_emblem.png`（`24×24` 像素菱形徽章：左侧 Haru 银渐层与橄榄绿眼、右侧 Chuyi 奶油狮鬃与黑色耳尖毛簇、顶部银金共鸣星辉与底部暖粉心光点），经目检修正后避免星辉遮挡猫眼。
  - 新增 `'duo_wave'` 银金双色穿刺月牙波与 `'duo_ring'` 双层透视震波+八向星屑特效；合体演出期间触发更深聚光暗角、双猫之间跃动的银金像素闪电光带与悬空闪烁合体徽章。
  - 顶部 HUD 重新排布为紧凑零重叠 5 模块，新增 `合体` 像素三段色阶槽（银→淡金→琥珀），满格闪烁 `[F] 合体技!` 或伙伴倒下时的 `[F] 唤醒!`；底部键位条同步补入 `F合体技`。
- **玩法亮点**：
  - 新增 `PlayerState.synergy` / `DuoUltState` 状态机与 `castDuoUlt`（按键 `F`）：命中敌人、主动切换援护（+18）、拾取金枪鱼罐头（+14）、清波（+12）与深夜跑酷擦身均可充能，并受「双猫默契羁绊」词条 +30%/层 加成。
  - 双猫均存活时演出三拍「银霜狮吼交响」：第 1 拍 Haru 跃起黑爪重砸震慑敌群与纸箱，第 2 拍 Chuyi 五向狮吼穿刺波齐射，第 3 拍双猫共鸣八向爆裂并各回复 +10 HP、奖励 +120 分；演出期间敌人进入 0.25× 慢动作以凸显双猫压场感。
  - 伙伴倒下时满协同释放转为绝境「羁绊唤醒」：立即复活伙伴至 40% 血量并释放苏醒震波与六向共鸣波震退围攻敌人。
  - 音频层新增 `duo_start`、`duo_finale`（大三和弦冲击）、`duo_revive`（温暖上行音）三组芯片风音效。
- **测试覆盖**：新增 `tests/duo-ult.test.ts`（4 项测试，覆盖协同充能与词条加成、三拍同屏演出/回血/得分、绝境复活唤醒、边界安全钳制）；全套 `typecheck`、`test`（4 文件 23 项用例）与 `build` 全部通过。
- **隐私检查**：严格未触碰/未复制 `D:/other/cat` 内任何原始照片，仓库仅含程序化像素 PNG 与脱敏文档。
- **下一轮建议**：新增 2 种精英怪变种（强化发条鼠、静电毛线球）与像素精英冠徽提示，随后推进第 5 波大体型精细像素 Boss（巨型暴走扫地机器人）多阶段战斗。

## 2026-12-31 18:45（北京时间）· v0.2.0 肉鸽三选一强化词条与阳光客厅动态细节

- **本次目标**：完成每波结算「肉鸽三选一强化词条」闭环与客厅动态环境像素细节精雕，大幅提升每局构筑乐趣与画面生动度。
- **美术亮点**：
  - 新增 `public/assets/sprites/upgrades_sheet.png`（`144×16`，9 枚 `16×16` 精细像素强化图标，含深色选择性轮廓线与多层明暗色阶），重点精雕「磨爪利刃」三道银霜爪痕、「重爪冲击波」Haru 分趾深炭黑爪垫与「双猫默契羁绊」银金双耳徽章。
  - 阳光客厅升级为动态像素场景：窗外两朵像素白云错速飘移并偶有飞鸟剪影、挂钟时针/分针与每秒咔哒跳格的砖红秒针、斜射阳光光柱内 16 颗温暖呼吸微尘粒子。
  - 小绿毛线球升级为 Y-sort 可互动滚球，猫咪奔跑/挥爪/投射物与敌人均能轻踢推动并带 45° 量化像素旋转。
  - 战斗特效新增「磨爪暴击」四角闪星与「静电蓬毛护盾」天蓝闪电环绕光点，左上 HUD 下方新增已选词条迷你像素徽章栏与护盾层数提示。
- **玩法亮点**：
  - 新增 `src/game/upgrades.ts` 与 `upgrade` 状态机：每波清怪后弹出三选一强化卡片（支持点击或快捷键 `1`/`2`/`3` 选卡，全部满级自动跳过）。
  - 实装 9 张可叠加词条效果：伤害倍率、暴击与暴击音效（`crit_hit`）、静电蓬毛护盾挡伤震退与每波补满（`shield_block`）、移速/攻速与猫薄荷延长、双猫上限与即时回血、掉落率与补给回血加成、击退/硬直/获能增强、深夜跑酷闪避冷却缩减与擦身电击、双猫切换冷却与后台回血/援护伤害加成。
  - 顺带补强 `triggerCatSwap` 的非战斗态守卫（仅允许 `playing` 态或濒危自动救场时切换）。
  - 音频层新增 `crit_hit`、`shield_block`、`upgrade_open`、`upgrade_pick` 芯片风音效。
- **测试覆盖**：新增 `tests/upgrades.test.ts`（6 项测试）并同步更新 `tests/simulation.test.ts`（修复波次清怪进入选卡态后的切换冷却测试场景）；全套 `typecheck`、`test`（3 文件 19 项用例）与 `build` 全部通过。
- **隐私检查**：严格未触碰/未复制 `D:/other/cat` 内任何原始照片，仓库仅含程序化像素 PNG 与脱敏文档。
- **下一轮建议**：实现「双猫合体连携技」协同槽（满槽释放银霜狮吼交响）与 2 种精英怪变种（强化发条鼠、静电毛线球），并筹备第 5 波大体型像素 Boss 战。

## 2026-12-31 17:50（北京时间）· v0.1.0 首次初始化与完整 MVP 上线

- **本次目标**：完成仓库初始化、工程脚手架、精细像素美术管线核验，并交付第一版完整可玩、高精细像素风的双猫平面战斗 Web 小游戏 MVP。
- **美术亮点**：
  - 严格采用 `480×270` 逻辑分辨率 + `imageSmoothingEnabled = false` + `image-rendering: pixelated`。
  - 核验并接入 9 张精细像素精灵表与头像（`public/assets/sprites/`），完整还原 Haru 的圆润银渐层发腮脸型、M 额纹、橄榄绿眼与标志性深炭黑后爪垫蹬踢/震地帧，以及 Chuyi 的奶油米白狮鬃围脖、黑色猞猁耳尖毛簇、翡翠绿大眼与大哈欠狮吼帧。
  - 预烘焙阳光客厅竞技场背景（奶杏条纹壁纸、窗外晴空白云与斜射阳光光斑、像素猫爪挂画、挂钟、橡木地板与编织地毯）。
  - 隐私红线核查通过：仓库内零原始照片文件，仅含脱敏规范 [`docs/ART_BIBLE.md`](docs/ART_BIBLE.md) 与程序化像素资产。
- **玩法亮点**：
  - 开局双猫选角界面（64×64 像素头像、属性条与技能说明）。
  - 核心模拟层（`src/game/`）与渲染/音频/UI 解耦：支持 `Haru` 三段连招（双黑后爪蹬踢击飞）与大招「银霜震地重拍」，`Chuyi` 星火/甩尾金色毛球弹与大招「狮鬃咆哮波」。
  - 首版即支持 `E`/`Tab` 双猫切换与入场援护技（离场猫缓慢回血、主力倒下自动救场）。
  - 多波次敌人 AI（发条机械鼠、失控毛线怪、带红线预警冲刺的扫地机器人先锋）、可破坏纸箱、小鱼干/猫薄荷/罐头补给、命中顿帧、震屏、像素伤害跳字、`localStorage` 最高纪录与 Web Audio API 芯片风音效。
- **测试覆盖**：新增 `tests/collision.test.ts` 与 `tests/simulation.test.ts`，覆盖几何碰撞/扇形判定、双猫连招与大招、闪避无敌帧、切换援护与冷却、掉落拾取、波次递进、暂停与结算最高分更新。
- **部署策略**：因当前 GitHub CLI 令牌不包含 `workflow` 权限，采用 Vite 输出至 `docs/`（保留 `docs/ART_BIBLE.md` 与 `.nojekyll`）配合 GitHub Pages `main:/docs` 部署。
- **下一轮建议**：引入每波结算「肉鸽三选一强化词条」与飘浮阳光尘埃/挂钟动态环境像素细节，进一步提升每局构筑乐趣与画面生动度。
