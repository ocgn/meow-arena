/**
 * 《喵星竞技场（Meow Arena）》招式百科纯数据与辅助逻辑模块
 *
 * - 全部伤害、时长、窗口与半径参数均直接引用 characters.ts / duo-ult.ts / simulation 常量单源真理，杜绝文案与实战漂移；
 * - 零 DOM / Canvas 依赖，完全支持 Vitest 单元测试；
 * - 为「喵星档案 → 招式百科」分页提供双猫动作帧序列（含三段连招、蓄力重击、闪避反击、专属大招、合体变体）与四大 Boss 弱点提示。
 */

import {
  BULLET_TIME_DURATION,
  BULLET_TIME_ENEMY_SCALE,
  CAT_CONFIGS,
  CHARGE_BASE_DAMAGE,
  CHARGE_MAX_TIME,
  CHARGE_TIER1_TIME,
  COUNTER_CHARGE_WINDOW,
  PERFECT_DODGE_WINDOW,
  ULT_BASE_DAMAGE,
} from './characters';
import { BOSS_CODEX_DEFS, BOSS_CODEX_ORDER } from './codex';
import { CHUYI_ROAR_MODS, DUO_ULT_TIMING, DUO_ULT_VARIANTS, HARU_COMET_MODS } from './duo-ult';
import type { BossKind, CatId, CompanionCommand, DuoUltVariant } from './types';

/** 招式百科条目唯一标识 */
export type MoveEntryId =
  | 'combo_1_2'
  | 'combo_3'
  | 'charge_1_2'
  | 'perfect_dodge'
  | 'ult'
  | 'duo_ult';

/** 招式百科固定展示顺序 */
export const MOVE_ENTRY_ORDER: readonly MoveEntryId[] = [
  'combo_1_2',
  'combo_3',
  'charge_1_2',
  'perfect_dodge',
  'ult',
  'duo_ult',
] as const;

/** 精灵表合法行列上限（288×336，6 列 × 7 行，单格 48×48） */
export const CAT_SHEET_ROWS = 7;
export const CAT_SHEET_COLS = 6;

/** 单帧动作预览规格 */
export interface MoveFrameSpec {
  /** 主角精灵表行索引（0..6） */
  row: number;
  /** 主角精灵表列索引（0..5） */
  col: number;
  /** 当前帧停留时长（毫秒） */
  durationMs: number;
  /** 当前帧动作说明短标签 */
  label: string;
  /** 可选：副猫同步帧（仅合体技双猫同屏演出使用） */
  partnerRow?: number;
  partnerCol?: number;
  /** 可选：触发像素残影/聚气/冲击特效提示 */
  fx?: 'none' | 'dodge_trail' | 'charge_glow' | 'impact' | 'roar' | 'duo_comet' | 'duo_roar';
  /** 可选：高光标记（如爆发帧 / 关键黑爪垫帧 / 大哈欠帧） */
  keyFrame?: boolean;
}

/** 单个主角招式百科定义 */
export interface CatMoveEntryDef {
  id: MoveEntryId;
  catId: CatId;
  name: string;
  tag: string;
  keyHint: string;
  accentColor: string;
  damageText: string;
  summary: string;
  rhythmTip: string;
  chips: readonly string[];
  isDuo?: boolean;
  duoVariant?: DuoUltVariant;
  frames: readonly MoveFrameSpec[];
}

/** 单个 Boss 弱点与克制提示定义 */
export interface BossWeaknessDef {
  bossId: BossKind;
  codeName: string;
  firstWaveTag: string;
  recommendedCat: CatId;
  recommendedTactic: CompanionCommand;
  recommendedDuo: DuoUltVariant;
  headline: string;
  basicTip: string;
  weaknessTips: readonly [string, string];
  dangerMove: string;
  punishWindow: string;
  phase2Tip: string;
}

const HARU_CFG = CAT_CONFIGS.haru;
const CHUYI_CFG = CAT_CONFIGS.chuyi;
const HARU_DUO = DUO_ULT_VARIANTS.haru_comet;
const CHUYI_DUO = DUO_ULT_VARIANTS.chuyi_roar;

/** 双猫招式百科完整字典（每只猫 6 个完整招式） */
export const CAT_MOVE_ENCYCLOPEDIA: Record<CatId, readonly CatMoveEntryDef[]> = {
  haru: [
    {
      id: 'combo_1_2',
      catId: 'haru',
      name: '银爪轻重二连',
      tag: '一段/二段',
      keyHint: '左键 / J',
      accentColor: '#AEEBFF',
      damageText: `${HARU_CFG.comboDamage[0]} / ${HARU_CFG.comboDamage[1]}`,
      summary: '敦实稳重的银光近战挥爪，第二段反手横扫扩大判定扇面，可平滑衔接第三段招牌蹬踢。',
      rhythmTip: '按住攻击键可自动连拍，命中带轻顿帧并积攒能量与协同槽。',
      chips: [
        `射程 ${HARU_CFG.comboRange[0]}/${HARU_CFG.comboRange[1]}px`,
        `耗时 ${HARU_CFG.comboDuration[0]}/${HARU_CFG.comboDuration[1]}s`,
        '高击退稳控',
      ],
      frames: [
        { row: 2, col: 0, durationMs: 140, label: '一段蓄爪', fx: 'none' },
        { row: 2, col: 1, durationMs: 190, label: '一段挥击', fx: 'impact', keyFrame: true },
        { row: 2, col: 2, durationMs: 140, label: '二段收腕', fx: 'none' },
        { row: 2, col: 3, durationMs: 210, label: '二段反扫', fx: 'impact', keyFrame: true },
      ],
    },
    {
      id: 'combo_3',
      catId: 'haru',
      name: '双黑后爪蹬踢',
      tag: '三段终结',
      keyHint: '连击第 3 段',
      accentColor: '#DCE8F7',
      damageText: `${HARU_CFG.comboDamage[2]} 爆发`,
      summary: '致敬 Haru 标志性深炭黑后爪垫！翻身腾跃双脚蹬出高额击飞，瞬间撕开近身包围圈。',
      rhythmTip: '可把发条鼠与纸箱一并踹飞连锁撞击，打断部分普通敌人扑击。',
      chips: [
        `射程 ${HARU_CFG.comboRange[2]}px`,
        `三连总伤 ${HARU_CFG.comboDamage[0] + HARU_CFG.comboDamage[1] + HARU_CFG.comboDamage[2]}`,
        '强力击飞',
      ],
      frames: [
        { row: 2, col: 3, durationMs: 130, label: '收势转髋', fx: 'none' },
        { row: 2, col: 4, durationMs: 190, label: '亮爪起跳', fx: 'charge_glow', keyFrame: true },
        { row: 2, col: 5, durationMs: 280, label: '黑爪双蹬', fx: 'impact', keyFrame: true },
        { row: 0, col: 0, durationMs: 160, label: '稳健回位', fx: 'none' },
      ],
    },
    {
      id: 'charge_1_2',
      catId: 'haru',
      name: '银霜蓄力重踢',
      tag: '两段蓄力',
      keyHint: '长按 L / C / 中键',
      accentColor: '#8FD4FF',
      damageText: `一阶 ${CHARGE_BASE_DAMAGE.haru.tier1} / 满 ${CHARGE_BASE_DAMAGE.haru.tier2}`,
      summary: '蹲伏压低重心汇聚银霜寒光，松手向前突进爆发破甲双黑爪重踢，二阶伤害超越完整三连。',
      rhythmTip: `蓄满 ${CHARGE_TIER1_TIME}s 进入一阶、${CHARGE_MAX_TIME}s 达二阶满蓄，推荐卡 Boss 硬直释放。`,
      chips: [
        `一阶 ${CHARGE_TIER1_TIME}s · 满 ${CHARGE_MAX_TIME}s`,
        '突进重踢',
        '高破箱效率',
      ],
      frames: [
        { row: 6, col: 0, durationMs: 240, label: '蹲伏聚气', fx: 'charge_glow' },
        { row: 6, col: 1, durationMs: 260, label: '二阶满霜', fx: 'charge_glow', keyFrame: true },
        { row: 6, col: 2, durationMs: 220, label: '重踢突进', fx: 'impact', keyFrame: true },
        { row: 6, col: 3, durationMs: 210, label: '震波收腿', fx: 'impact' },
      ],
    },
    {
      id: 'perfect_dodge',
      catId: 'haru',
      name: '霜影闪避反击',
      tag: '无敌反击',
      keyHint: '空格 / 右键',
      accentColor: '#9CEBFF',
      damageText: `反击 ×1.15`,
      summary: `起步 ${PERFECT_DODGE_WINDOW}s 内擦过攻击或弹幕即触发 ${BULLET_TIME_DURATION}s 子弹时间，并解锁瞬发满蓄力反击重踢。`,
      rhythmTip: `子弹时间内敌方流速降至 ${Math.round(BULLET_TIME_ENEMY_SCALE * 100)}%，立即按攻击可零蓄力轰出反击。`,
      chips: [
        `无敌 ${HARU_CFG.dodgeIFrames}s · 冷却 ${HARU_CFG.dodgeCooldown}s`,
        `反击窗 ${COUNTER_CHARGE_WINDOW}s`,
        `流速 ${Math.round(BULLET_TIME_ENEMY_SCALE * 100)}%`,
      ],
      frames: [
        { row: 3, col: 0, durationMs: 120, label: '压身起步', fx: 'dodge_trail' },
        { row: 3, col: 2, durationMs: 160, label: '擦弹无敌', fx: 'dodge_trail', keyFrame: true },
        { row: 6, col: 2, durationMs: 210, label: '瞬发反踢', fx: 'impact', keyFrame: true },
        { row: 6, col: 3, durationMs: 180, label: '寒雾余波', fx: 'none' },
      ],
    },
    {
      id: 'ult',
      catId: 'haru',
      name: HARU_CFG.ultName,
      tag: '专属大招',
      keyHint: 'Q 键（满 100）',
      accentColor: '#B8F2FF',
      damageText: `${ULT_BASE_DAMAGE.haruSlam} 范围`,
      summary: '高高跃起以标志性双黑爪垫猛力震地，大范围掀翻四周敌人并清除近身危机，适合绝境反打。',
      rhythmTip: `施放自带短时滞空节奏（${HARU_CFG.ultDuration}s），贴脸 Boss 也能稳吃全额重踏伤害。`,
      chips: [
        `消耗 ${HARU_CFG.maxEnergy} 能量`,
        `时长 ${HARU_CFG.ultDuration}s`,
        '大范围击退',
      ],
      frames: [
        { row: 4, col: 0, durationMs: 160, label: '蓄力蹲身', fx: 'charge_glow' },
        { row: 4, col: 1, durationMs: 200, label: '跃空展爪', fx: 'charge_glow', keyFrame: true },
        { row: 4, col: 2, durationMs: 260, label: '黑爪震地', fx: 'impact', keyFrame: true },
        { row: 4, col: 3, durationMs: 200, label: '余震落地', fx: 'impact' },
      ],
    },
    {
      id: 'duo_ult',
      catId: 'haru',
      name: HARU_DUO.name,
      tag: '合体变体',
      keyHint: 'F 键（满协同）',
      accentColor: HARU_DUO.primaryColor,
      damageText: `${HARU_COMET_MODS.beat1Damage}+${HARU_COMET_MODS.cometDamage}×${HARU_COMET_MODS.cometCount} · 破甲`,
      summary: 'Haru 主导的双猫合体技：铺开双层冰霜八角符文阵，附加寒霜减速与 4.5s +25% 破甲易伤，降下 3 道银霜彗星。',
      rhythmTip: '双人合作模式由收尾合拍方决定变体；攻坚高血量 Boss 首选破甲阵放大全队爆发。',
      chips: [
        `破甲 +${Math.round(HARU_COMET_MODS.armorBreakRatio * 100)}%/${HARU_COMET_MODS.armorBreakDuration}s`,
        `清弹 ${HARU_DUO.clearOrbRadius}px`,
        `三拍 ${DUO_ULT_TIMING.normalDuration}s`,
      ],
      isDuo: true,
      duoVariant: 'haru_comet',
      frames: [
        { row: 6, col: 1, partnerRow: 0, partnerCol: 1, durationMs: 200, label: '起拍共鸣', fx: 'duo_comet' },
        { row: 4, col: 2, partnerRow: 4, partnerCol: 0, durationMs: 240, label: '霜阵铺开', fx: 'duo_comet', keyFrame: true },
        { row: 6, col: 2, partnerRow: 4, partnerCol: 2, durationMs: 280, label: '三星彗坠', fx: 'duo_comet', keyFrame: true },
        { row: 5, col: 4, partnerRow: 5, partnerCol: 4, durationMs: 220, label: '双猫踩奶', fx: 'none' },
      ],
    },
  ],
  chuyi: [
    {
      id: 'combo_1_2',
      catId: 'chuyi',
      name: '金爪星火连射',
      tag: '一段/二段',
      keyHint: '左键 / J',
      accentColor: '#FFE082',
      damageText: `${CHUYI_CFG.comboDamage[0]} / ${CHUYI_CFG.comboDamage[1]}`,
      summary: '轻快灵动的琥珀金爪连击并同步激射金色星火，攻速快、位移灵活，适合拉扯风筝群怪。',
      rhythmTip: `高基础移速（${CHUYI_CFG.moveSpeed}）配合短前摇，边退边点射可稳保无伤节奏。`,
      chips: [
        `射程 ${CHUYI_CFG.comboRange[0]}/${CHUYI_CFG.comboRange[1]}px`,
        `耗时 ${CHUYI_CFG.comboDuration[0]}/${CHUYI_CFG.comboDuration[1]}s`,
        '远近兼备',
      ],
      frames: [
        { row: 2, col: 0, durationMs: 120, label: '一段蓄爪', fx: 'none' },
        { row: 2, col: 1, durationMs: 170, label: '一段星火', fx: 'impact', keyFrame: true },
        { row: 2, col: 2, durationMs: 120, label: '二段回身', fx: 'none' },
        { row: 2, col: 3, durationMs: 180, label: '二段连射', fx: 'impact', keyFrame: true },
      ],
    },
    {
      id: 'combo_3',
      catId: 'chuyi',
      name: '甩尾金色毛球弹',
      tag: '三段终结',
      keyHint: '连击第 3 段',
      accentColor: '#F4C97A',
      damageText: `${CHUYI_CFG.comboDamage[2]} 穿透`,
      summary: '超蓬松大扫把长尾一甩轰出硕大金色毛球弹，中远距离击穿直线队列并快速积攒大招能量。',
      rhythmTip: '保持横向跑位将敌人排成一线，让第三段毛球弹吃满多目标穿透收益。',
      chips: [
        `射程 ${CHUYI_CFG.comboRange[2]}px+`,
        `三连总伤 ${CHUYI_CFG.comboDamage[0] + CHUYI_CFG.comboDamage[1] + CHUYI_CFG.comboDamage[2]}`,
        '甩尾毛球弹',
      ],
      frames: [
        { row: 2, col: 3, durationMs: 120, label: '回身卷尾', fx: 'none' },
        { row: 2, col: 4, durationMs: 180, label: '狮鬃蓄甩', fx: 'charge_glow', keyFrame: true },
        { row: 2, col: 5, durationMs: 250, label: '甩尾发射', fx: 'roar', keyFrame: true },
        { row: 0, col: 1, durationMs: 150, label: '轻盈落爪', fx: 'none' },
      ],
    },
    {
      id: 'charge_1_2',
      catId: 'chuyi',
      name: '金鬃彗星毛球炮',
      tag: '两段蓄力',
      keyHint: '长按 L / C / 中键',
      accentColor: '#FFCA63',
      damageText: `一阶 ${CHARGE_BASE_DAMAGE.chuyi.tier1} / 满 ${CHARGE_BASE_DAMAGE.chuyi.tier2Comet}+${CHARGE_BASE_DAMAGE.chuyi.tier2Wing}×2`,
      summary: '炸开蓬松奶油围脖聚出耀金彗星核，满蓄力额外发射两翼伴星毛球弹，兼顾中远距轰击与清箱。',
      rhythmTip: '发射带轻微后坐滑步，正好拉开与近身精英怪的安全距离。',
      chips: [
        `一阶 ${CHARGE_TIER1_TIME}s · 满 ${CHARGE_MAX_TIME}s`,
        '主星 + 双伴星',
        '高穿透轰击',
      ],
      frames: [
        { row: 6, col: 0, durationMs: 220, label: '卷尾聚光', fx: 'charge_glow' },
        { row: 6, col: 1, durationMs: 250, label: '炸鬃满蓄', fx: 'charge_glow', keyFrame: true },
        { row: 6, col: 2, durationMs: 210, label: '彗星齐射', fx: 'roar', keyFrame: true },
        { row: 6, col: 3, durationMs: 190, label: '后坐稳姿', fx: 'none' },
      ],
    },
    {
      id: 'perfect_dodge',
      catId: 'chuyi',
      name: '金影疾闪反击',
      tag: '无敌反击',
      keyHint: '空格 / 右键',
      accentColor: '#FFE082',
      damageText: '反击 ×1.15',
      summary: `Chuyi 闪避速度更快、无敌帧更长（${CHUYI_CFG.dodgeIFrames}s），擦弹触发 ${BULLET_TIME_DURATION}s 子弹时间后瞬发满蓄三弹齐射。`,
      rhythmTip: `冷却仅 ${CHUYI_CFG.dodgeCooldown}s，迎着星羽或激光侧穿更容易稳稳吃满完美闪避奖励。`,
      chips: [
        `无敌 ${CHUYI_CFG.dodgeIFrames}s · 冷却 ${CHUYI_CFG.dodgeCooldown}s`,
        `反击窗 ${COUNTER_CHARGE_WINDOW}s`,
        '长无敌帧',
      ],
      frames: [
        { row: 3, col: 0, durationMs: 110, label: '伏身疾冲', fx: 'dodge_trail' },
        { row: 3, col: 3, durationMs: 150, label: '流金无敌', fx: 'dodge_trail', keyFrame: true },
        { row: 6, col: 2, durationMs: 210, label: '瞬发彗星', fx: 'roar', keyFrame: true },
        { row: 6, col: 3, durationMs: 170, label: '轻巧收尾', fx: 'none' },
      ],
    },
    {
      id: 'ult',
      catId: 'chuyi',
      name: CHUYI_CFG.ultName,
      tag: '专属大招',
      keyHint: 'Q 键（满 100）',
      accentColor: '#FFD36B',
      damageText: `${ULT_BASE_DAMAGE.chuyiRoarWave} × 9 波`,
      summary: '致敬 Chuyi 霸气大哈欠名场面！炸开狮鬃大张嘴发出三波三向金色声波，远距清场、贴脸伤害极高。',
      rhythmTip: `单发 ${ULT_BASE_DAMAGE.chuyiRoarWave} 伤害，远距稳定吃 3 波（66），贴近巨型 Boss 可叠加全额重创。`,
      chips: [
        `消耗 ${CHUYI_CFG.maxEnergy} 能量`,
        `时长 ${CHUYI_CFG.ultDuration}s`,
        '三波扇形穿透',
      ],
      frames: [
        { row: 4, col: 0, durationMs: 160, label: '吸气鼓胸', fx: 'charge_glow' },
        { row: 4, col: 1, durationMs: 210, label: '张嘴哈欠', fx: 'roar', keyFrame: true },
        { row: 4, col: 2, durationMs: 270, label: '狮鬃咆哮', fx: 'roar', keyFrame: true },
        { row: 4, col: 3, durationMs: 190, label: '余音收口', fx: 'none' },
      ],
    },
    {
      id: 'duo_ult',
      catId: 'chuyi',
      name: CHUYI_DUO.name,
      tag: '合体变体',
      keyHint: 'F 键（满协同）',
      accentColor: CHUYI_DUO.primaryColor,
      damageText: `${CHUYI_ROAR_MODS.beat1Damage}+${CHUYI_ROAR_MODS.surgeWaveDamage}×3 · 灼烧`,
      summary: 'Chuyi 主导的双猫合体技：掀起三层金色声波海啸，156px 超大范围清弹并附加 3.0s 灼烧与疾风猫薄荷提神。',
      rhythmTip: '面对满屏弹幕与突袭巡逻队时极为强势，击退敌群的同时自动为你续上疾风移速。',
      chips: [
        `清弹 ${CHUYI_DUO.clearOrbRadius}px`,
        `灼烧 ${CHUYI_ROAR_MODS.burnDuration}s`,
        `提神 +${CHUYI_ROAR_MODS.catnipRefreshDuration}s`,
      ],
      isDuo: true,
      duoVariant: 'chuyi_roar',
      frames: [
        { row: 0, col: 2, partnerRow: 6, partnerCol: 1, durationMs: 200, label: '起拍呼应', fx: 'duo_roar' },
        { row: 4, col: 1, partnerRow: 4, partnerCol: 2, durationMs: 240, label: '咆哮聚浪', fx: 'duo_roar', keyFrame: true },
        { row: 4, col: 2, partnerRow: 6, partnerCol: 2, durationMs: 280, label: '万象潮涌', fx: 'duo_roar', keyFrame: true },
        { row: 5, col: 5, partnerRow: 5, partnerCol: 3, durationMs: 220, label: '欢呼踩奶', fx: 'none' },
      ],
    },
  ],
};

/** 六大 Boss 弱点与克制提示单源真理（严格对齐 simulation.ts 招式机制与长度） */
export const BOSS_WEAKNESS_DEFS: Record<BossKind, BossWeaknessDef> = {
  boss_robovac: {
    bossId: 'boss_robovac',
    codeName: BOSS_CODEX_DEFS.boss_robovac.codeName,
    firstWaveTag: 'W5',
    recommendedCat: 'chuyi',
    recommendedTactic: 'kite',
    recommendedDuo: 'haru_comet',
    headline: '侧移绕背 · 激光贴圈',
    basicTip: '看到红色冲刺轨道时横向闪避，切忌直线后退硬吃冲撞。',
    weaknessTips: [
      '红圈重砸落地与冲刺煞停后留有明显硬直，可趁机贴脸倾泻三连或二阶蓄力。',
      '二阶段双束旋转激光扫速加快，建议绕 Boss 外沿同向微调或交狮吼潮/破甲阵打断压制。',
    ],
    dangerMove: '双束旋转吸尘激光（138px）',
    punishWindow: '冲刺煞停 / 重砸收势',
    phase2Tip: '50% 血量进「过载暴走态」',
  },
  boss_vacuum_golem: {
    bossId: 'boss_vacuum_golem',
    codeName: BOSS_CODEX_DEFS.boss_vacuum_golem.codeName,
    firstWaveTag: 'W10',
    recommendedCat: 'haru',
    recommendedTactic: 'guard',
    recommendedDuo: 'haru_comet',
    headline: '抗吸破阵 · 雷隙切入',
    basicTip: '旋风吸尘开启时沿切线斜向疾冲脱离吸口，避免被拖进中心区。',
    weaknessTips: [
      'Haru 高击退抗性配护主盾能稳住阵脚；在落雷阵红圈空隙内可原地满蓄重踢反打。',
      '破甲阵 +25% 易伤对高耐久魔像收益极高，螺旋电弧弹可借完美闪避直接触发反击。',
    ],
    dangerMove: '强力旋风吸尘（134px）',
    punishWindow: '落雷引导结束 / 吸尘收气',
    phase2Tip: '50% 血量进「雷暴超频态」',
  },
  boss_mecha_hound: {
    bossId: 'boss_mecha_hound',
    codeName: BOSS_CODEX_DEFS.boss_mecha_hound.codeName,
    firstWaveTag: 'W15',
    recommendedCat: 'haru',
    recommendedTactic: 'assault',
    recommendedDuo: 'chuyi_roar',
    headline: '穿链反扑 · 预判落点',
    basicTip: '扑咬锁链与飞跃重扑均有清晰预警线，侧向闪避即可抢占先手。',
    weaknessTips: [
      '长距锁链（152px）挥出后前摇明显，擦过瞬间触发子弹时间可白嫖满蓄反击重击。',
      '二阶段「狂吠猎杀态」节奏急促，建议 AI 突袭拉仇恨或开狮吼潮击退声波控场。',
    ],
    dangerMove: '扑咬锁链（152px）与飞扑',
    punishWindow: '重扑落地 / 咆哮后摇',
    phase2Tip: '50% 血量进「狂吠猎杀态」',
  },
  boss_nighthawk_drone: {
    bossId: 'boss_nighthawk_drone',
    codeName: BOSS_CODEX_DEFS.boss_nighthawk_drone.codeName,
    firstWaveTag: 'W20',
    recommendedCat: 'chuyi',
    recommendedTactic: 'kite',
    recommendedDuo: 'chuyi_roar',
    headline: '清羽控空 · 借俯冲反击',
    basicTip: '星羽扇射弹速均匀，保持斜向移位并在俯冲轨亮起时果断侧闪。',
    weaknessTips: [
      '星陨俯冲轨迹极长（186px），正对极易触发完美闪避子弹时间，落地瞬间最适合集火。',
      'Chuyi 狮吼潮拥有 156px 大范围清弹能力，可将穹顶流星阵与密集星羽一扫而空。',
    ],
    dangerMove: '星陨俯冲（186px）与流星阵',
    punishWindow: '俯冲煞停 / 扇射换弹',
    phase2Tip: '50% 血量进「星陨俯冲态」',
  },
  boss_espresso_titan: {
    bossId: 'boss_espresso_titan',
    codeName: BOSS_CODEX_DEFS.boss_espresso_titan.codeName,
    firstWaveTag: 'W25',
    recommendedCat: 'haru',
    recommendedTactic: 'guard',
    recommendedDuo: 'haru_comet',
    headline: '侧避蒸汽 · 稳穿旋压',
    basicTip: '高压蒸汽柱喷射前有明显宽扇预警，贴近侧翼或反向斜闪即可绕背。',
    weaknessTips: [
      '浓缩沸泉落点红圈留足读条间隙，退至圈外空位可安全蓄满二阶重踢或彗星炮反打。',
      '二阶段「高压萃沸态」开启三臂旋压时，迎光束擦身闪避易触发子弹时间并配破甲阵速杀。',
    ],
    dangerMove: '意式三臂旋压（144px）与沸泉',
    punishWindow: '沸泉喷毕 / 蒸汽泄压',
    phase2Tip: '50% 血量进「高压萃沸态」',
  },
  boss_onsen_tanuki: {
    bossId: 'boss_onsen_tanuki',
    codeName: BOSS_CODEX_DEFS.boss_onsen_tanuki.codeName,
    firstWaveTag: 'W30',
    recommendedCat: 'chuyi',
    recommendedTactic: 'kite',
    recommendedDuo: 'chuyi_roar',
    headline: '避柚破炮 · 雾隐抓现',
    basicTip: '竹筒水炮扇形预警线亮起时侧移规避，柚子爆弹圈外安全反打。',
    weaknessTips: [
      '水炮蓄能期间可用二阶蓄力重击打断；柚子爆弹环弹适合迎弹触发完美闪避子弹时间。',
      '二阶段「温泉雾隐态」雾隐滑行后现身必有硬直，用狮吼潮清弹并集火收尾。',
    ],
    dangerMove: '竹筒水炮（154px）与雾隐冲阵',
    punishWindow: '雾隐显形 / 爆弹引爆后',
    phase2Tip: '50% 血量进「温泉雾隐态」',
  },
};

/** 固定展示顺序直接复用 Boss 图鉴 */
export const BOSS_WEAKNESS_ORDER: readonly BossKind[] = BOSS_CODEX_ORDER;

/** 获取指定主角的全部招式条目 */
export function getCatMoves(catId: CatId): readonly CatMoveEntryDef[] {
  return CAT_MOVE_ENCYCLOPEDIA[catId];
}

/** 获取指定主角的某个招式（不存在时回退至第一条） */
export function getMoveById(catId: CatId, moveId: MoveEntryId): CatMoveEntryDef {
  const list = CAT_MOVE_ENCYCLOPEDIA[catId];
  return list.find((m) => m.id === moveId) ?? list[0];
}

/** 计算单个招式帧序列总时长（毫秒） */
export function getMoveTotalDurationMs(move: CatMoveEntryDef): number {
  let sum = 0;
  for (const f of move.frames) {
    sum += Math.max(1, f.durationMs);
  }
  return Math.max(1, sum);
}

/** 按累计毫秒数循环解析当前应播放的动作帧 */
export function resolveMoveFrameAtTime(
  move: CatMoveEntryDef,
  elapsedMs: number,
): { index: number; frame: MoveFrameSpec; totalMs: number } {
  const totalMs = getMoveTotalDurationMs(move);
  const wrapped = ((elapsedMs % totalMs) + totalMs) % totalMs;
  let acc = 0;
  for (let i = 0; i < move.frames.length; i++) {
    acc += Math.max(1, move.frames[i].durationMs);
    if (wrapped < acc) {
      return { index: i, frame: move.frames[i], totalMs };
    }
  }
  const lastIdx = move.frames.length - 1;
  return { index: lastIdx, frame: move.frames[lastIdx], totalMs };
}

/** 获取指定 Boss 弱点条目 */
export function getBossWeaknessDef(bossId: BossKind): BossWeaknessDef {
  return BOSS_WEAKNESS_DEFS[bossId];
}

/** 生成主角顶部基础面板一行速览摘要 */
export function formatCatQuickStats(catId: CatId): string {
  const cfg = CAT_CONFIGS[catId];
  const comboTotal = cfg.comboDamage[0] + cfg.comboDamage[1] + cfg.comboDamage[2];
  return `HP ${cfg.maxHp} · 移速 ${cfg.moveSpeed} · 无敌 ${cfg.dodgeIFrames}s · 三连 ${comboTotal}`;
}
