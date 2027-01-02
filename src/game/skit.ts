/**
 * 双猫像素对话气泡小剧场模块（开场 / Boss 击败 / 凯旋）
 *
 * 严格保持零 DOM / Canvas 依赖，保证所有剧本选择、打字机推进、自动翻页、
 * 点击命中区与跳过逻辑均可由 Vitest 直接验证。
 * 角色人设：
 * - Haru（银渐层英短）：严肃冷幽默、话少护短、讲究体面，爱一本正经吐槽。
 * - Chuyi（金棕虎斑长毛）：蓬松元气、自豪围脖与大扫把尾，招牌大哈欠狮吼。
 */

import type {
  ArenaThemeId,
  BossKind,
  CatId,
  GameMode,
  SkitLine,
  SkitScript,
  SkitState,
} from './types';

/** 打字机速度（字/秒），兼顾像素对话质感与节奏利落 */
export const SKIT_TYPE_SPEED = 26;

/** 打字完成后单句默认停留秒数 */
export const SKIT_DEFAULT_HOLD_SEC = 2.25;

/** 语音气泡滴答音触发间隔（每 N 个可见字播放一次） */
export const SKIT_BLIP_STEP = 3;

/** 480×270 画布内小剧场对话框单源几何坐标（供渲染器与点击命中检测共用） */
export const SKIT_BOX_RECT = {
  x: 64,
  y: 198,
  w: 352,
  h: 46,
} as const;

/** 画布内「跳过」按钮点击热区（严密贴合气泡右下角内边距） */
export const SKIT_SKIP_RECT = {
  x: 322,
  y: 226,
  w: 42,
  h: 12,
} as const;

/** 内置双猫幽默对话剧本库（每句严格 ≤ 18 字，保证 480×270 像素画布单行清晰锐利） */
export const SKIT_SCRIPTS: Record<string, SkitScript> = {
  // ---------- 开场小剧场（intro） ----------
  intro_living_1: {
    id: 'intro_living_1',
    trigger: 'intro',
    lines: [
      {
        speaker: 'haru',
        mood: 'calm',
        text: '毛线怪把地毯踩皱了，体面不能丢。',
        duration: 2.35,
      },
      {
        speaker: 'chuyi',
        mood: 'roar',
        text: '吼哇——本狮王围脖已吹蓬，开冲！',
        duration: 2.35,
      },
    ],
  },
  intro_living_2: {
    id: 'intro_living_2',
    trigger: 'intro',
    lines: [
      {
        speaker: 'chuyi',
        mood: 'smug',
        text: 'Haru，你后脚黑肉垫蹭亮了吗？',
        duration: 2.25,
      },
      {
        speaker: 'haru',
        mood: 'smug',
        text: '一直很亮。别乱吼把毛舔顺再上。',
        duration: 2.3,
      },
    ],
  },
  intro_balcony: {
    id: 'intro_balcony',
    trigger: 'intro',
    lines: [
      {
        speaker: 'chuyi',
        mood: 'happy',
        text: '晚风吹得大扫把尾巴飘飘的！',
        duration: 2.25,
      },
      {
        speaker: 'haru',
        mood: 'calm',
        text: '围脖别糊我脸上，先清掉铁皮鼠。',
        duration: 2.35,
      },
    ],
  },
  intro_study: {
    id: 'intro_study',
    trigger: 'intro',
    lines: [
      {
        speaker: 'chuyi',
        mood: 'smug',
        text: '深夜书房跑酷，这叫巡逻加班！',
        duration: 2.25,
      },
      {
        speaker: 'haru',
        mood: 'calm',
        text: '书堆留给我踹，你负责别碰墨水。',
        duration: 2.35,
      },
    ],
  },
  intro_greenhouse: {
    id: 'intro_greenhouse',
    trigger: 'intro',
    lines: [
      {
        speaker: 'chuyi',
        mood: 'happy',
        text: '耳尖毛簇接住一瓣山茶花啦！',
        duration: 2.25,
      },
      {
        speaker: 'haru',
        mood: 'shock',
        text: '巡逻期间不准偷啃猫薄荷，真的。',
        duration: 2.35,
      },
    ],
  },
  intro_cafe: {
    id: 'intro_cafe',
    trigger: 'intro',
    lines: [
      {
        speaker: 'haru',
        mood: 'calm',
        text: '雨声刚好催眠，别撞翻窗台热可可。',
        duration: 2.35,
      },
      {
        speaker: 'chuyi',
        mood: 'happy',
        text: '放心！奶泡只会沾到我一点点围脖！',
        duration: 2.35,
      },
    ],
  },
  intro_onsen: {
    id: 'intro_onsen',
    trigger: 'intro',
    lines: [
      {
        speaker: 'chuyi',
        mood: 'happy',
        text: '泡完暖汤围脖超蓬，像颗金云朵！',
        duration: 2.35,
      },
      {
        speaker: 'haru',
        mood: 'calm',
        text: '别甩水珠溅我黑肉垫，先护住柚子。',
        duration: 2.35,
      },
    ],
  },
  intro_boss_rush: {
    id: 'intro_boss_rush',
    trigger: 'intro',
    lines: [
      {
        speaker: 'haru',
        mood: 'smug',
        text: '六个大家伙排好队，省得跑来跑去。',
        duration: 2.35,
      },
      {
        speaker: 'chuyi',
        mood: 'roar',
        text: '哈欠蓄力完毕！狮鬃咆哮连战开始！',
        duration: 2.35,
      },
    ],
  },
  intro_daily: {
    id: 'intro_daily',
    trigger: 'intro',
    lines: [
      {
        speaker: 'chuyi',
        mood: 'happy',
        text: '今日限定风味！打完能多开一罐？',
        duration: 2.3,
      },
      {
        speaker: 'haru',
        mood: 'calm',
        text: '先记好种子编号，金枪鱼不许抢。',
        duration: 2.3,
      },
    ],
  },
  intro_coop: {
    id: 'intro_coop',
    trigger: 'intro',
    lines: [
      {
        speaker: 'haru',
        mood: 'smug',
        text: '左路归我守，合体记得看我节奏。',
        duration: 2.3,
      },
      {
        speaker: 'chuyi',
        mood: 'roar',
        text: '收到！右路蓬松火力全开啦！',
        duration: 2.3,
      },
    ],
  },

  // ---------- Boss 击败小剧场（boss_ko） ----------
  boss_ko_robovac: {
    id: 'boss_ko_robovac',
    trigger: 'boss_ko',
    lines: [
      {
        speaker: 'haru',
        mood: 'smug',
        text: '后爪精准按到关机键，优雅。',
        duration: 2.35,
      },
      {
        speaker: 'chuyi',
        mood: 'happy',
        text: '哼哼，它被我哈欠吹到卡灰啦！',
        duration: 2.35,
      },
    ],
  },
  boss_ko_golem: {
    id: 'boss_ko_golem',
    trigger: 'boss_ko',
    lines: [
      {
        speaker: 'chuyi',
        mood: 'shock',
        text: '好险！我的大围脖差点被吸卷了！',
        duration: 2.35,
      },
      {
        speaker: 'haru',
        mood: 'calm',
        text: '没卷。我一直站在你前面挡风呢。',
        duration: 2.35,
      },
    ],
  },
  boss_ko_hound: {
    id: 'boss_ko_hound',
    trigger: 'boss_ko',
    lines: [
      {
        speaker: 'haru',
        mood: 'calm',
        text: '嗓门挺唬人，可惜底盘不太稳。',
        duration: 2.35,
      },
      {
        speaker: 'chuyi',
        mood: 'roar',
        text: '听好！这才叫正宗大哈欠狮吼！',
        duration: 2.35,
      },
    ],
  },
  boss_ko_nighthawk: {
    id: 'boss_ko_nighthawk',
    trigger: 'boss_ko',
    lines: [
      {
        speaker: 'chuyi',
        mood: 'happy',
        text: '哇，掉一根星辉羽毛当逗猫棒！',
        duration: 2.35,
      },
      {
        speaker: 'haru',
        mood: 'smug',
        text: '先说好，左边那半片归我磨爪。',
        duration: 2.35,
      },
    ],
  },
  boss_ko_espresso: {
    id: 'boss_ko_espresso',
    trigger: 'boss_ko',
    lines: [
      {
        speaker: 'chuyi',
        mood: 'shock',
        text: '呼——胡须差点被热蒸汽熏成卷！',
        duration: 2.35,
      },
      {
        speaker: 'haru',
        mood: 'calm',
        text: '浓缩太苦，打完还是回家开罐头。',
        duration: 2.35,
      },
    ],
  },
  boss_ko_onsen: {
    id: 'boss_ko_onsen',
    trigger: 'boss_ko',
    lines: [
      {
        speaker: 'haru',
        mood: 'calm',
        text: '湿哒哒的柚子皮，勉强没溅湿肚皮。',
        duration: 2.35,
      },
      {
        speaker: 'chuyi',
        mood: 'happy',
        text: '蓬松狮鬃一甩就干，泡汤加双罐！',
        duration: 2.35,
      },
    ],
  },

  // ---------- 凯旋小剧场（victory） ----------
  victory_flawless: {
    id: 'victory_flawless',
    trigger: 'victory',
    lines: [
      {
        speaker: 'haru',
        mood: 'smug',
        text: '全程连一撮银毛都没乱，满分。',
        duration: 2.5,
      },
      {
        speaker: 'chuyi',
        mood: 'happy',
        text: '零伤凯旋！铲屎官快加双倍罐头！',
        duration: 2.5,
      },
    ],
  },
  victory_boss_rush: {
    id: 'victory_boss_rush',
    trigger: 'victory',
    lines: [
      {
        speaker: 'chuyi',
        mood: 'roar',
        text: '六冠全制霸！本狮王宣布统治客厅！',
        duration: 2.5,
      },
      {
        speaker: 'haru',
        mood: 'sleepy',
        text: '嗯，统治完记得陪我晒肚皮打盹。',
        duration: 2.5,
      },
    ],
  },
  victory_daily: {
    id: 'victory_daily',
    trigger: 'victory',
    lines: [
      {
        speaker: 'haru',
        mood: 'calm',
        text: '今天的巡逻打卡完了，字迹工整。',
        duration: 2.5,
      },
      {
        speaker: 'chuyi',
        mood: 'happy',
        text: '明天也要一起拆罐头拍合照哦！',
        duration: 2.5,
      },
    ],
  },
  victory_balanced: {
    id: 'victory_balanced',
    trigger: 'victory',
    lines: [
      {
        speaker: 'haru',
        mood: 'smug',
        text: '今天输出差不多，勉强算你厉害。',
        duration: 2.5,
      },
      {
        speaker: 'chuyi',
        mood: 'happy',
        text: '嘿嘿，那合体功劳一人一半！',
        duration: 2.5,
      },
    ],
  },
  victory_sprint10: {
    id: 'victory_sprint10',
    trigger: 'victory',
    lines: [
      {
        speaker: 'chuyi',
        mood: 'happy',
        text: '十波全清啦！蓬松毛发闪闪发光！',
        duration: 2.5,
      },
      {
        speaker: 'haru',
        mood: 'sleepy',
        text: '收工。午睡位置已经替你捂热了。',
        duration: 2.5,
      },
    ],
  },
};

/** 凯旋剧场上下文（纯数据） */
export interface VictorySkitContext {
  flawless: boolean;
  balancedDuo: boolean;
}

/** 创建初始小剧场运行态（默认开启） */
export function createInitialSkitState(enabled = true): SkitState {
  return {
    enabled,
    active: false,
    scriptId: null,
    trigger: null,
    lineIndex: 0,
    visibleChars: 0,
    typeTimer: 0,
    holdTimer: 0,
    lastBlipChar: 0,
    lines: [],
    lastVictoryScriptId: null,
  };
}

/** 按开局模式、主题、双人状态确定性挑选开场剧本（不消费 game.rngState） */
export function selectIntroSkitScript(
  mode: GameMode,
  theme: ArenaThemeId,
  coopActive: boolean,
  startCat: CatId,
  dailySeed = 0,
): SkitScript {
  if (coopActive) return SKIT_SCRIPTS.intro_coop;
  if (mode === 'boss_rush') return SKIT_SCRIPTS.intro_boss_rush;
  if (mode === 'daily') {
    return dailySeed % 3 === 0 ? SKIT_SCRIPTS.intro_living_2 : SKIT_SCRIPTS.intro_daily;
  }
  if (theme === 'balcony') return SKIT_SCRIPTS.intro_balcony;
  if (theme === 'study') return SKIT_SCRIPTS.intro_study;
  if (theme === 'greenhouse') return SKIT_SCRIPTS.intro_greenhouse;
  if (theme === 'cafe') return SKIT_SCRIPTS.intro_cafe;
  if (theme === 'onsen') return SKIT_SCRIPTS.intro_onsen;
  return startCat === 'chuyi' ? SKIT_SCRIPTS.intro_living_2 : SKIT_SCRIPTS.intro_living_1;
}

/** 按被击破的 Boss 类型挑选专属冷幽默吐槽剧本 */
export function selectBossKoSkitScript(bossKind: BossKind): SkitScript {
  switch (bossKind) {
    case 'boss_vacuum_golem':
      return SKIT_SCRIPTS.boss_ko_golem;
    case 'boss_mecha_hound':
      return SKIT_SCRIPTS.boss_ko_hound;
    case 'boss_nighthawk_drone':
      return SKIT_SCRIPTS.boss_ko_nighthawk;
    case 'boss_espresso_titan':
      return SKIT_SCRIPTS.boss_ko_espresso;
    case 'boss_onsen_tanuki':
      return SKIT_SCRIPTS.boss_ko_onsen;
    case 'boss_robovac':
    default:
      return SKIT_SCRIPTS.boss_ko_robovac;
  }
}

/** 按通关模式与表现挑选凯旋小剧场剧本 */
export function selectVictorySkitScript(mode: GameMode, ctx: VictorySkitContext): SkitScript {
  if (ctx.flawless) return SKIT_SCRIPTS.victory_flawless;
  if (mode === 'boss_rush') return SKIT_SCRIPTS.victory_boss_rush;
  if (mode === 'daily') return SKIT_SCRIPTS.victory_daily;
  if (ctx.balancedDuo) return SKIT_SCRIPTS.victory_balanced;
  return SKIT_SCRIPTS.victory_sprint10;
}

/** 启动指定剧本（若开关关闭且非强制重播则静默忽略） */
export function startSkit(skit: SkitState, script: SkitScript, force = false): boolean {
  if (!skit.enabled && !force) return false;
  if (!script.lines || script.lines.length === 0) return false;
  skit.active = true;
  skit.scriptId = script.id;
  skit.trigger = script.trigger;
  skit.lineIndex = 0;
  skit.visibleChars = 0;
  skit.typeTimer = 0;
  skit.holdTimer = script.lines[0].duration ?? SKIT_DEFAULT_HOLD_SEC;
  skit.lastBlipChar = 0;
  skit.lines = script.lines.map((line) => ({ ...line }));
  if (script.trigger === 'victory') {
    skit.lastVictoryScriptId = script.id;
  }
  return true;
}

/** 立即清空当前播放中的小剧场（保留 enabled 与 lastVictoryScriptId） */
export function skipSkitState(skit: SkitState): boolean {
  if (!skit.active) return false;
  skit.active = false;
  skit.scriptId = null;
  skit.trigger = null;
  skit.lineIndex = 0;
  skit.visibleChars = 0;
  skit.typeTimer = 0;
  skit.holdTimer = 0;
  skit.lastBlipChar = 0;
  skit.lines = [];
  return true;
}

/** 获取当前正在播放的对话行 */
export function getSkitCurrentLine(skit: SkitState): SkitLine | null {
  if (!skit.active || skit.lineIndex < 0 || skit.lineIndex >= skit.lines.length) {
    return null;
  }
  return skit.lines[skit.lineIndex];
}

/** 获取当前行已通过打字机展开的文本子串 */
export function getSkitVisibleText(skit: SkitState): string {
  const line = getSkitCurrentLine(skit);
  if (!line) return '';
  return line.text.slice(0, Math.min(line.text.length, Math.max(0, skit.visibleChars)));
}

/** 手动推进小剧场：打字中补全整句，否则跳往下一句或收尾关闭 */
export function advanceSkitState(skit: SkitState): 'revealed' | 'next' | 'closed' | 'idle' {
  const line = getSkitCurrentLine(skit);
  if (!line) return 'idle';
  if (skit.visibleChars < line.text.length) {
    skit.visibleChars = line.text.length;
    skit.typeTimer = 0;
    skit.lastBlipChar = line.text.length;
    return 'revealed';
  }
  const nextIdx = skit.lineIndex + 1;
  if (nextIdx >= skit.lines.length) {
    skipSkitState(skit);
    return 'closed';
  }
  skit.lineIndex = nextIdx;
  skit.visibleChars = 0;
  skit.typeTimer = 0;
  skit.holdTimer = skit.lines[nextIdx].duration ?? SKIT_DEFAULT_HOLD_SEC;
  skit.lastBlipChar = 0;
  return 'next';
}

/** 逐帧推进小剧场打字机与自动翻页逻辑（不阻塞主战斗） */
export function stepSkit(
  skit: SkitState,
  dt: number,
  onBlip?: (speaker: CatId) => void,
): void {
  if (!skit.active || dt <= 0) return;
  const line = getSkitCurrentLine(skit);
  if (!line) {
    skipSkitState(skit);
    return;
  }

  const totalLen = line.text.length;
  if (skit.visibleChars < totalLen) {
    skit.typeTimer += dt;
    const stepTime = 1 / SKIT_TYPE_SPEED;
    while (skit.typeTimer >= stepTime && skit.visibleChars < totalLen) {
      skit.typeTimer -= stepTime;
      skit.visibleChars += 1;
      const ch = line.text[skit.visibleChars - 1];
      if (
        onBlip &&
        ch &&
        !/[\s，。！？—…·、]/.test(ch) &&
        skit.visibleChars - skit.lastBlipChar >= SKIT_BLIP_STEP
      ) {
        skit.lastBlipChar = skit.visibleChars;
        onBlip(line.speaker);
      }
    }
    return;
  }

  // 本句已完全展开，进入自动翻页倒计时
  skit.holdTimer -= dt;
  if (skit.holdTimer <= 0) {
    advanceSkitState(skit);
  }
}

/** 检测逻辑画布坐标是否命中对话小剧场的「跳过」或「推进」热区 */
export function getSkitHitZone(canvasX: number, canvasY: number): 'skip' | 'advance' | null {
  if (
    canvasX >= SKIT_SKIP_RECT.x &&
    canvasX <= SKIT_SKIP_RECT.x + SKIT_SKIP_RECT.w &&
    canvasY >= SKIT_SKIP_RECT.y &&
    canvasY <= SKIT_SKIP_RECT.y + SKIT_SKIP_RECT.h
  ) {
    return 'skip';
  }
  if (
    canvasX >= SKIT_BOX_RECT.x &&
    canvasX <= SKIT_BOX_RECT.x + SKIT_BOX_RECT.w &&
    canvasY >= SKIT_BOX_RECT.y &&
    canvasY <= SKIT_BOX_RECT.y + SKIT_BOX_RECT.h
  ) {
    return 'advance';
  }
  return null;
}

/** 生成小剧场用于 DOM 增量刷新的轻量签名 */
export function getSkitDomSignature(skit: SkitState): string {
  if (!skit.active) {
    return `0|${skit.lastVictoryScriptId ?? ''}`;
  }
  return `1|${skit.scriptId ?? ''}|${skit.lineIndex}|${skit.visibleChars}|${skit.lines.length}`;
}
