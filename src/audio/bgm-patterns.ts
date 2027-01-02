/**
 * 《喵星竞技场（Meow Arena）》16-bit 芯片风原创循环 BGM 曲库与音轨路由
 * - 零外部音频文件，纯音序器乐谱数据（无 DOM / AudioContext 依赖）
 * - 每首曲目包含 64 个十六分音符步进（4 小节），4 条独立声部：
 *   lead（主旋律）、arp（伴奏琶音）、bass（低音贝斯）、drum（鼓组）
 * - 支持标题、午后客厅、暮光阳台、深夜书房、暖阳温室、雨夜咖啡（Lo-fi）、晴雪温泉、Boss 强敌战八套主题无缝切曲
 */

import type { GameState } from '../game/types';

/** BGM 曲目 ID */
export type BgmTrackId = 'title' | 'living' | 'balcony' | 'study' | 'greenhouse' | 'cafe' | 'onsen' | 'boss';

/** 鼓组击打标识：K=底鼓，S=军鼓，H=闭镲，O=开镲，T=轻边击 */
export type DrumHit = 'K' | 'S' | 'H' | 'O' | 'T' | null;

/** 单首芯片风乐曲定义 */
export interface BgmTrackDef {
  id: BgmTrackId;
  /** 面板显示短名 */
  title: string;
  /** 速度（四分音符 BPM） */
  bpm: number;
  /** 步数（统一 64 步 = 4 小节 × 16 十六分音符） */
  steps: number;
  /** 主旋律波形与音量 */
  leadWave: OscillatorType;
  leadGain: number;
  /** 琶音波形与音量 */
  arpWave: OscillatorType;
  arpGain: number;
  /** 贝斯波形与音量 */
  bassWave: OscillatorType;
  bassGain: number;
  /** 主旋律 MIDI 音符序列（null=休止，0 以外正整数表示音高） */
  lead: ReadonlyArray<number | null>;
  /** 每个主旋律音符持续步数（缺省按 1.6 步清脆连音） */
  leadDur: ReadonlyArray<number>;
  /** 伴奏琶音 MIDI 音符序列 */
  arp: ReadonlyArray<number | null>;
  /** 贝斯低音 MIDI 音符序列 */
  bass: ReadonlyArray<number | null>;
  /** 鼓组击打序列 */
  drum: ReadonlyArray<DrumHit>;
}

/** 音轨路由解析结果 */
export interface BgmDirective {
  track: BgmTrackId;
  /** 播放倍率（Boss 二阶段加速、子弹时间慢放） */
  playbackRate: number;
  /** 动态音量压低系数（暂停/升级/结算时柔和让位） */
  duckFactor: number;
  /** 低通滤波截止频率（Hz），用于暂停与子弹时间营造复古闷音氛围 */
  filterCutoff: number;
}

/** 标准 64 步曲长（4 小节 × 16 步） */
export const BGM_STEP_COUNT = 64;

/** 将 MIDI 音高编号转换为十二平均律频率（Hz） */
export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** 常用音高简写（方便作曲与阅读核对调性） */
const N = {
  _: null as number | null,
  D2: 38,
  E2: 40,
  F2: 41,
  G2: 43,
  A2: 45,
  Bb2: 46,
  B2: 47,
  C3: 48,
  Cs3: 49,
  D3: 50,
  Eb3: 51,
  E3: 52,
  F3: 53,
  Fs3: 54,
  G3: 55,
  Gs3: 56,
  A3: 57,
  Bb3: 58,
  B3: 59,
  C4: 60,
  Cs4: 61,
  D4: 62,
  Eb4: 63,
  E4: 64,
  F4: 65,
  Fs4: 66,
  G4: 67,
  Gs4: 68,
  A4: 69,
  Bb4: 70,
  B4: 71,
  C5: 72,
  Cs5: 73,
  D5: 74,
  Eb5: 75,
  E5: 76,
  F5: 77,
  Fs5: 78,
  G5: 79,
  Gs5: 80,
  A5: 81,
  Bb5: 82,
  B5: 83,
  C6: 84,
} as const;

/** 将 4 组 16 步字符鼓谱展开为 DrumHit 数组 */
function parseDrum(pattern: string): DrumHit[] {
  const cleaned = pattern.replace(/[\s|]/g, '');
  const out: DrumHit[] = [];
  for (const ch of cleaned) {
    if (ch === 'K' || ch === 'S' || ch === 'H' || ch === 'O' || ch === 'T') {
      out.push(ch);
    } else {
      out.push(null);
    }
  }
  return out;
}

/** 构造固定时值数组 */
function fillDur(value: number, overrides: Record<number, number> = {}): number[] {
  const arr = new Array<number>(BGM_STEP_COUNT).fill(value);
  for (const [k, v] of Object.entries(overrides)) {
    const idx = Number(k);
    if (idx >= 0 && idx < BGM_STEP_COUNT) arr[idx] = v;
  }
  return arr;
}

/** 重复一小节的 16 步序列构造完整 4 小节 */
function repeatChordArp(bars: Array<ReadonlyArray<number | null>>): Array<number | null> {
  return bars.flat();
}

const { _ } = N;

/** 1. 标题选角 · C 大调轻快「喵星序曲」 */
const TITLE_TRACK: BgmTrackDef = {
  id: 'title',
  title: '喵星序曲',
  bpm: 116,
  steps: BGM_STEP_COUNT,
  leadWave: 'triangle',
  leadGain: 0.14,
  arpWave: 'square',
  arpGain: 0.045,
  bassWave: 'triangle',
  bassGain: 0.15,
  lead: [
    // 第 1 小节 (C)
    N.E5, _, N.G5, _, N.A5, _, N.G5, _, N.E5, _, N.D5, _, N.C5, _, _, _,
    // 第 2 小节 (Am)
    N.C5, _, N.E5, _, N.G5, _, N.E5, _, N.D5, _, N.C5, _, N.B4, _, _, _,
    // 第 3 小节 (F)
    N.A4, _, N.C5, _, N.F5, _, N.E5, _, N.D5, _, N.C5, _, N.D5, _, N.E5, _,
    // 第 4 小节 (G)
    N.G5, _, _, N.E5, N.D5, _, N.C5, _, N.B4, _, N.D5, _, N.C5, _, _, _,
  ],
  leadDur: fillDur(1.8, { 12: 3, 28: 3, 48: 2.5, 60: 3.4 }),
  arp: repeatChordArp([
    [N.C4, _, N.E4, _, N.G4, _, N.C5, _, N.G4, _, N.E4, _, N.G4, _, N.E4, _],
    [N.A3, _, N.C4, _, N.E4, _, N.A4, _, N.E4, _, N.C4, _, N.E4, _, N.C4, _],
    [N.F3, _, N.A3, _, N.C4, _, N.F4, _, N.C4, _, N.A3, _, N.C4, _, N.A3, _],
    [N.G3, _, N.B3, _, N.D4, _, N.G4, _, N.D4, _, N.B3, _, N.G3, _, N.B3, _],
  ]),
  bass: [
    N.C3, _, _, _, N.G3, _, _, _, N.C3, _, _, _, N.G3, _, N.E3, _,
    N.A2, _, _, _, N.E3, _, _, _, N.A2, _, _, _, N.E3, _, N.C3, _,
    N.F2, _, _, _, N.C3, _, _, _, N.F2, _, _, _, N.C3, _, N.A2, _,
    N.G2, _, _, _, N.D3, _, _, _, N.G2, _, N.A2, _, N.B2, _, N.G2, _,
  ],
  drum: parseDrum(
    'K... H... T... H... | K... H... T.K. H... | K... H... T... H... | K... H.K. T... O...',
  ),
};

/** 2. 午后客厅 · F 大调暖阳活泼「阳光猫爪舞」 */
const LIVING_TRACK: BgmTrackDef = {
  id: 'living',
  title: '阳光猫爪舞',
  bpm: 128,
  steps: BGM_STEP_COUNT,
  leadWave: 'square',
  leadGain: 0.085,
  arpWave: 'triangle',
  arpGain: 0.065,
  bassWave: 'triangle',
  bassGain: 0.16,
  lead: [
    // 第 1 小节 (F) - 跳跃的午后猫步
    N.A4, _, N.C5, N.F5, _, N.E5, N.C5, _, N.D5, _, N.C5, N.A4, _, N.G4, N.A4, _,
    // 第 2 小节 (Dm)
    N.F4, _, N.A4, N.D5, _, N.C5, N.A4, _, N.Bb4, _, N.A4, N.G4, _, N.F4, _, _,
    // 第 3 小节 (Bb)
    N.D5, _, N.F5, N.Bb5, _, N.A5, N.G5, _, N.F5, _, N.E5, N.D5, _, N.C5, N.D5, _,
    // 第 4 小节 (C7) - 回旋衔接开头
    N.E5, _, N.G5, N.E5, N.D5, _, N.C5, _, N.Bb4, _, N.A4, N.G4, N.C5, _, _, _,
  ],
  leadDur: fillDur(1.4, { 3: 1.8, 19: 1.8, 29: 2.4, 35: 1.8, 60: 2.8 }),
  arp: repeatChordArp([
    [N.F4, N.A4, N.C5, N.A4, N.F4, N.A4, N.C5, N.F5, N.C5, N.A4, N.F4, N.A4, N.C5, N.A4, N.F4, _],
    [N.D4, N.F4, N.A4, N.F4, N.D4, N.F4, N.A4, N.D5, N.A4, N.F4, N.D4, N.F4, N.A4, N.F4, N.D4, _],
    [N.Bb3, N.D4, N.F4, N.D4, N.Bb3, N.D4, N.F4, N.Bb4, N.F4, N.D4, N.Bb3, N.D4, N.F4, N.D4, N.Bb3, _],
    [N.C4, N.E4, N.G4, N.E4, N.Bb4, N.G4, N.E4, N.C4, N.C4, N.E4, N.G4, N.Bb4, N.C5, _, N.G4, _],
  ]),
  bass: [
    N.F2, _, N.C3, _, N.F3, _, N.C3, _, N.F2, _, N.A2, _, N.C3, _, N.E3, _,
    N.D3, _, N.A3, _, N.D3, _, N.F3, _, N.D3, _, N.A2, _, N.D3, _, N.C3, _,
    N.Bb2, _, N.F3, _, N.Bb2, _, N.D3, _, N.Bb2, _, N.F3, _, N.D3, _, N.Bb2, _,
    N.C3, _, N.G3, _, N.C3, _, N.E3, _, N.C3, _, N.G3, _, N.E3, _, N.C3, _,
  ],
  drum: parseDrum(
    'K.H. S.H. K.K. S.O. | K.H. S.H. K.H. S.H. | K.H. S.H. K.K. S.O. | K.H. S.H. K.S. S.O.',
  ),
};

/** 3. 暮光阳台 · G 大调微风抒情「晚霞小步曲」 */
const BALCONY_TRACK: BgmTrackDef = {
  id: 'balcony',
  title: '晚霞小步曲',
  bpm: 122,
  steps: BGM_STEP_COUNT,
  leadWave: 'triangle',
  leadGain: 0.15,
  arpWave: 'square',
  arpGain: 0.04,
  bassWave: 'triangle',
  bassGain: 0.15,
  lead: [
    // 第 1 小节 (Em)
    N.G5, _, _, N.Fs5, N.E5, _, N.B4, _, N.D5, _, N.E5, _, N.G5, _, _, _,
    // 第 2 小节 (C)
    N.E5, _, _, N.D5, N.C5, _, N.G4, _, N.A4, _, N.C5, _, N.E5, _, D_FILL_NOTE(), _,
    // 第 3 小节 (G)
    N.D5, _, N.B4, _, N.G4, _, N.A4, N.B4, N.C5, _, N.D5, _, N.G5, _, Fs_NOTE(), _,
    // 第 4 小节 (D)
    N.Fs5, _, N.E5, _, N.D5, _, N.A4, _, N.B4, _, N.A4, _, N.D5, _, _, _,
  ],
  leadDur: fillDur(2.0, { 0: 2.6, 12: 3.2, 16: 2.6, 28: 2.2, 44: 2.2, 60: 3.4 }),
  arp: repeatChordArp([
    [N.E4, _, N.G4, _, N.B4, _, N.E5, _, N.B4, _, N.G4, _, N.B4, _, N.G4, _],
    [N.C4, _, N.E4, _, N.G4, _, N.C5, _, N.G4, _, N.E4, _, N.G4, _, N.E4, _],
    [N.G3, _, N.B3, _, N.D4, _, N.G4, _, N.D4, _, N.B3, _, N.G4, _, N.D4, _],
    [N.D4, _, N.Fs4, _, N.A4, _, N.D5, _, N.A4, _, N.Fs4, _, N.A4, _, N.Fs4, _],
  ]),
  bass: [
    N.E2, _, _, N.B2, _, _, N.E3, _, N.E2, _, _, N.B2, _, _, N.E3, _,
    N.C3, _, _, N.G3, _, _, N.C3, _, N.C3, _, _, N.G3, _, _, N.E3, _,
    N.G2, _, _, N.D3, _, _, N.G3, _, N.G2, _, _, N.D3, _, _, N.B2, _,
    N.D3, _, _, N.A3, _, _, N.D3, _, N.D3, _, N.C3, _, N.B2, _, N.A2, _,
  ],
  drum: parseDrum(
    'K.H. T.H. K... S.H. | K.H. T.H. .K.. S.O. | K.H. T.H. K... S.H. | K.H. S.H. K.T. S.O.',
  ),
};

function D_FILL_NOTE(): number {
  return N.D5;
}
function Fs_NOTE(): number {
  return N.Fs5;
}

/** 4. 深夜书房 · A 小调灵动神秘「星夜跑酷」 */
const STUDY_TRACK: BgmTrackDef = {
  id: 'study',
  title: '星夜跑酷',
  bpm: 134,
  steps: BGM_STEP_COUNT,
  leadWave: 'square',
  leadGain: 0.08,
  arpWave: 'triangle',
  arpGain: 0.068,
  bassWave: 'sawtooth',
  bassGain: 0.08,
  lead: [
    // 第 1 小节 (Am) - 灵动潜行跳跃
    N.A4, _, N.C5, N.E5, _, N.A5, _, N.G5, N.F5, _, N.E5, N.D5, _, N.E5, _, _,
    // 第 2 小节 (F)
    N.C5, _, N.F5, N.A5, _, N.G5, _, N.F5, N.E5, _, N.D5, N.C5, _, N.D5, _, _,
    // 第 3 小节 (Dm)
    N.F5, _, N.E5, N.D5, _, N.A4, _, N.C5, N.D5, _, N.F5, N.A5, _, N.G5, _, _,
    // 第 4 小节 (E7) - 带戏剧性的导音 G#
    N.Gs5, _, N.E5, _, N.B4, _, N.D5, _, N.E5, _, N.Gs5, N.A5, N.E5, _, _, _,
  ],
  leadDur: fillDur(1.35, { 5: 1.9, 13: 2.3, 21: 1.9, 29: 2.3, 45: 2.1, 60: 2.8 }),
  arp: repeatChordArp([
    [N.A4, N.E5, N.C5, N.E5, N.A4, N.E5, N.C5, N.E5, N.A4, N.E5, N.C5, N.E5, N.B4, N.E5, N.C5, _],
    [N.F4, N.C5, N.A4, N.C5, N.F4, N.C5, N.A4, N.C5, N.F4, N.C5, N.A4, N.C5, N.G4, N.C5, N.A4, _],
    [N.D4, N.A4, N.F4, N.A4, N.D4, N.A4, N.F4, N.A4, N.D4, N.A4, N.F4, N.A4, N.E4, N.A4, N.F4, _],
    [N.E4, N.B4, N.Gs4, N.B4, N.E4, N.B4, N.Gs4, N.B4, N.E4, N.Gs4, N.B4, N.E5, N.B4, _, N.Gs4, _],
  ]),
  bass: [
    N.A2, N.A3, _, N.A2, N.A2, N.A3, _, N.G2, N.F2, _, N.E2, _, N.A2, _, N.C3, _,
    N.F2, N.F3, _, N.F2, N.F2, N.F3, _, N.E2, N.D2, _, N.C3, _, N.F2, _, N.A2, _,
    N.D2, N.D3, _, N.D2, N.D2, N.D3, _, C2_SAFE(), N.F2, _, N.A2, _, N.D3, _, N.C3, _,
    N.E2, N.E3, _, N.E2, Gs2_SAFE(), N.B2, _, N.E3, N.E2, _, Gs2_SAFE(), _, N.B2, _, N.E3, _,
  ],
  drum: parseDrum(
    'K.H. S.H. K.O. S.H. | K.H. S.H. K.K. S.O. | K.H. S.H. K.H. S.H. | K.K. S.H. K.S. S.O.',
  ),
};

function C2_SAFE(): number {
  return 48;
}
function Gs2_SAFE(): number {
  return 44;
}

/** 5. 暖阳温室 · D 大调清新田园「晨露圆舞曲」 */
const GREENHOUSE_TRACK: BgmTrackDef = {
  id: 'greenhouse',
  title: '晨露圆舞曲',
  bpm: 124,
  steps: BGM_STEP_COUNT,
  leadWave: 'triangle',
  leadGain: 0.155,
  arpWave: 'triangle',
  arpGain: 0.072,
  bassWave: 'triangle',
  bassGain: 0.145,
  lead: [
    // 第 1 小节 (D) - 晨曦斜照玻璃天窗的清脆木笛旋律
    N.Fs5, _, N.A5, _, N.G5, N.Fs5, N.E5, _, N.D5, _, N.Fs5, _, N.A5, _, _, _,
    // 第 2 小节 (Bm) - 轻盈花瓣随风回旋
    N.Fs5, _, N.D5, _, N.B4, _, N.D5, N.E5, N.Fs5, _, N.E5, _, N.D5, _, _, _,
    // 第 3 小节 (G) - 舒展开阔的温室翠绿气息
    N.G5, _, N.B5, _, N.A5, N.G5, N.Fs5, _, N.E5, _, N.G5, _, N.D5, _, _, _,
    // 第 4 小节 (A7) - 晶莹露珠上扬收束回环至 D
    N.E5, _, N.Cs5, _, N.A4, _, N.D5, N.E5, N.Fs5, _, N.G5, _, N.E5, _, _, _,
  ],
  leadDur: fillDur(1.85, { 12: 3.1, 28: 3.1, 44: 2.9, 60: 3.3 }),
  arp: repeatChordArp([
    [N.D4, _, N.Fs4, N.A4, N.D5, _, N.A4, N.Fs4, N.D4, _, N.Fs4, N.A4, N.D5, _, N.A4, _],
    [N.B3, _, N.D4, N.Fs4, N.B4, _, N.Fs4, N.D4, N.B3, _, N.D4, N.Fs4, N.B4, _, N.Fs4, _],
    [N.G3, _, N.B3, N.D4, N.G4, _, N.D4, N.B3, N.G3, _, N.B3, N.D4, N.G4, _, N.D4, _],
    [N.A3, _, N.Cs4, N.E4, N.G4, _, N.E4, N.Cs4, N.A3, _, N.Cs4, N.E4, N.A4, _, N.E4, _],
  ]),
  bass: [
    N.D3, _, _, _, N.A3, _, _, _, N.D3, _, _, _, N.A3, _, N.Fs3, _,
    N.B2, _, _, _, N.Fs3, _, _, _, N.B2, _, _, _, N.Fs3, _, N.A2, _,
    N.G2, _, _, _, N.D3, _, _, _, N.G2, _, _, _, N.D3, _, N.B2, _,
    N.A2, _, _, _, N.E3, _, _, _, N.A2, _, N.B2, _, N.Cs3, _, N.A2, _,
  ],
  drum: parseDrum(
    'K.H. T.H. K... T.O. | K.H. T.H. .K.. S.H. | K.H. T.H. K... T.O. | K.H. S.H. T.K. O...',
  ),
};

/** 6. 雨夜窗台咖啡角 · F maj7 舒缓芯片风 Lo-fi「雨夜拿铁」 */
const CAFE_TRACK: BgmTrackDef = {
  id: 'cafe',
  title: '雨夜拿铁',
  bpm: 96,
  steps: BGM_STEP_COUNT,
  leadWave: 'triangle',
  leadGain: 0.145,
  arpWave: 'triangle',
  arpGain: 0.058,
  bassWave: 'sine',
  bassGain: 0.19,
  lead: [
    // 第 1 小节 (Fmaj7) - 慵懒雨夜电钢琴长音
    N.A4, _, _, _, N.C5, _, N.E5, _, _, N.D5, _, _, N.C5, _, _, _,
    // 第 2 小节 (Em7) - 轻敲窗玻璃的舒缓下行
    N.B4, _, _, _, N.G4, _, N.D5, _, _, N.B4, _, _, N.G4, _, _, _,
    // 第 3 小节 (Dm7) - 暖灯热可可的微微摇摆
    N.A4, _, _, N.C5, N.F5, _, N.E5, _, N.D5, _, _, N.C5, N.A4, _, _, _,
    // 第 4 小节 (Cmaj7) - 温柔留白衔接下一循环
    N.G4, _, _, _, N.B4, _, N.E5, _, N.D5, _, N.C5, _, _, _, _, _,
  ],
  leadDur: fillDur(2.4, {
    0: 3.4,
    12: 3.6,
    16: 3.4,
    28: 3.6,
    36: 2.0,
    44: 3.4,
    48: 3.4,
    58: 4.0,
  }),
  arp: repeatChordArp([
    [N.F3, _, N.A3, _, N.C4, _, N.E4, _, N.C4, _, N.A3, _, N.E4, _, N.C4, _],
    [N.E3, _, N.G3, _, N.B3, _, N.D4, _, N.B3, _, N.G3, _, N.D4, _, N.B3, _],
    [N.D3, _, N.F3, _, N.A3, _, N.C4, _, N.A3, _, N.F3, _, N.C4, _, N.A3, _],
    [N.C3, _, N.E3, _, N.G3, _, N.B3, _, N.G3, _, N.E3, _, N.B3, _, N.G3, _],
  ]),
  bass: [
    N.F2, _, _, _, _, _, N.C3, _, N.F2, _, _, _, _, _, N.E2, _,
    N.E2, _, _, _, _, _, N.B2, _, N.E2, _, _, _, _, _, N.D3, _,
    N.D3, _, _, _, _, _, N.A2, _, N.D3, _, _, _, _, _, N.C3, _,
    N.C3, _, _, _, _, _, N.G2, _, N.C3, _, _, _, N.E3, _, _, _,
  ],
  drum: parseDrum(
    'K... ..H. T... ..H. | K... ..K. T... ..H. | K... ..H. T... ..H. | K... ..K. T... O...',
  ),
};

/** 7. 晴雪露台温泉角 · G 大调五声冬日暖汤「雪霁暖汤曲」 */
const ONSEN_TRACK: BgmTrackDef = {
  id: 'onsen',
  title: '雪霁暖汤曲',
  bpm: 108,
  steps: BGM_STEP_COUNT,
  leadWave: 'triangle',
  leadGain: 0.15,
  arpWave: 'sine',
  arpGain: 0.068,
  bassWave: 'triangle',
  bassGain: 0.145,
  lead: [
    // 第 1 小节 (Gmaj7) - 清冽晴雪钟琴五声旋律
    N.D5, _, N.E5, _, N.G5, _, N.B5, _, N.A5, _, N.G5, _, N.E5, _, _, _,
    // 第 2 小节 (Em7) - 温泉雾气袅袅回旋
    N.G5, _, N.E5, _, N.D5, _, N.B4, _, N.D5, _, N.E5, _, N.G5, _, _, _,
    // 第 3 小节 (Cmaj9) - 暖木柚子香气舒展
    N.E5, _, N.G5, _, N.A5, _, N.B5, _, N.A5, _, N.G5, _, N.D5, _, E5_SAFE(), _,
    // 第 4 小节 (Dsus4→D) - 晶莹雪花轻落衔接循环
    N.A4, _, N.B4, _, N.D5, _, N.E5, _, N.G5, _, N.E5, _, N.D5, _, _, _,
  ],
  leadDur: fillDur(2.2, { 6: 2.8, 12: 3.3, 28: 3.3, 44: 2.4, 60: 3.6 }),
  arp: repeatChordArp([
    [N.G4, _, N.B4, _, N.D5, _, N.G5, _, N.D5, _, N.B4, _, N.Fs5, _, N.D5, _],
    [N.E4, _, N.G4, _, N.B4, _, N.E5, _, N.B4, _, N.G4, _, N.D5, _, N.B4, _],
    [N.C4, _, N.E4, _, N.G4, _, N.D5, _, N.G4, _, N.E4, _, N.B4, _, N.G4, _],
    [N.D4, _, N.G4, _, N.A4, _, N.D5, _, N.A4, _, N.Fs4, _, N.D5, _, N.A4, _],
  ]),
  bass: [
    N.G2, _, _, _, N.D3, _, _, _, N.G2, _, _, _, N.D3, _, N.B2, _,
    N.E2, _, _, _, N.B2, _, _, _, N.E2, _, _, _, N.B2, _, N.G2, _,
    N.C3, _, _, _, N.G3, _, _, _, N.C3, _, _, _, N.G3, _, N.E3, _,
    N.D3, _, _, _, N.A3, _, _, _, N.D3, _, N.A2, _, N.B2, _, N.D3, _,
  ],
  drum: parseDrum(
    'K... T.H. K... T.O. | K... T.H. .K.. T.H. | K... T.H. K... T.O. | K... T.H. T.K. O...',
  ),
};

function E5_SAFE(): number {
  return N.E5;
}

/** 8. 强敌 Boss 战 · D 小调紧迫疾驰「吸尘警报」 */
const BOSS_TRACK: BgmTrackDef = {
  id: 'boss',
  title: '吸尘警报!',
  bpm: 150,
  steps: BGM_STEP_COUNT,
  leadWave: 'sawtooth',
  leadGain: 0.085,
  arpWave: 'square',
  arpGain: 0.052,
  bassWave: 'sawtooth',
  bassGain: 0.105,
  lead: [
    // 第 1 小节 (Dm) - 疾驰逼近
    N.D5, _, N.F5, N.A5, N.G5, _, N.F5, _, N.E5, _, N.D5, N.Cs5, N.D5, _, N.A4, _,
    // 第 2 小节 (Bb)
    N.Bb4, _, N.D5, N.F5, N.A5, _, N.G5, _, N.F5, _, N.D5, _, N.C5, _, N.D5, _,
    // 第 3 小节 (Gm)
    N.G5, _, N.Bb5, N.A5, N.G5, _, N.F5, _, N.E5, _, N.D5, N.E5, N.F5, _, N.G5, _,
    // 第 4 小节 (A7) - 高压冲顶拉回 Dm
    N.A5, _, N.Gs5, _, N.G5, _, N.E5, _, N.Cs5, _, N.E5, N.G5, N.A5, _, _, _,
  ],
  leadDur: fillDur(1.2, { 4: 1.5, 12: 1.8, 20: 1.5, 28: 1.6, 56: 1.5, 60: 2.8 }),
  arp: repeatChordArp([
    [N.D4, N.F4, N.A4, N.D5, N.A4, N.F4, N.D4, N.F4, N.A4, N.D5, N.F5, N.D5, N.A4, N.F4, N.D4, N.A4],
    [N.Bb3, N.D4, N.F4, N.Bb4, N.F4, N.D4, N.Bb3, N.D4, N.F4, N.Bb4, N.D5, N.Bb4, N.F4, N.D4, N.Bb3, N.F4],
    [N.G3, N.Bb3, N.D4, N.G4, N.D4, N.Bb3, N.G3, N.Bb3, N.D4, N.G4, N.Bb4, N.G4, N.D4, N.Bb3, N.G3, N.D4],
    [N.A3, N.Cs4, N.E4, N.G4, N.A4, N.G4, N.E4, N.Cs4, N.A3, N.Cs4, N.E4, N.A4, N.Cs5, N.A4, N.G4, N.E4],
  ]),
  bass: [
    N.D2, N.D3, N.D2, N.D3, N.D2, N.D3, N.F2, N.G2, N.A2, N.D3, N.D2, N.D3, N.D2, N.C3, N.Bb2, N.A2,
    N.Bb2, N.Bb2, N.F3, N.Bb2, N.Bb2, N.F3, N.D3, N.C3, N.Bb2, N.Bb2, N.F3, N.D3, N.C3, N.A2, N.Bb2, N.C3,
    N.G2, N.G3, N.G2, N.G3, N.G2, N.G3, N.Bb2, N.C3, N.D3, N.G3, N.G2, N.G3, N.F2, N.G2, N.A2, N.Bb2,
    N.A2, N.A3, N.A2, N.A3, N.A2, N.A3, N.G2, N.F2, N.E2, N.A2, N.Cs4 - 12, N.E3, N.A2, N.G2, N.F2, N.E2,
  ],
  drum: parseDrum(
    'KKHS KKSO KKHS KKSO | KKHS KKSO KKSK KSOO | KKHS KKSO KKHS KKSO | KKSK KSOH KKSK SOOO',
  ),
};

/** 全部 BGM 曲目字典 */
export const BGM_TRACKS: Record<BgmTrackId, BgmTrackDef> = {
  title: TITLE_TRACK,
  living: LIVING_TRACK,
  balcony: BALCONY_TRACK,
  study: STUDY_TRACK,
  greenhouse: GREENHOUSE_TRACK,
  cafe: CAFE_TRACK,
  onsen: ONSEN_TRACK,
  boss: BOSS_TRACK,
};

/** 曲目顺序列表（供测试与遍历） */
export const BGM_TRACK_ORDER: ReadonlyArray<BgmTrackId> = [
  'title',
  'living',
  'balcony',
  'study',
  'greenhouse',
  'cafe',
  'onsen',
  'boss',
];

/**
 * 根据游戏状态纯函数解析当前应播放的曲目、倍率、音量让位与滤波频率
 */
export function resolveBgmTrack(
  state: Pick<GameState, 'phase' | 'arenaTheme' | 'enemies' | 'bulletTimeTimer'> & {
    victory?: boolean;
    training?: { active: boolean };
  },
): BgmDirective {
  if (state.phase === 'title') {
    return { track: 'title', playbackRate: 1, duckFactor: 1, filterCutoff: 6500 };
  }
  if (state.phase === 'gameover') {
    if (state.victory) {
      // 通关凯旋保持明亮欢快的上扬序曲
      return { track: 'title', playbackRate: 1.06, duckFactor: 0.65, filterCutoff: 5800 };
    }
    return { track: 'title', playbackRate: 0.86, duckFactor: 0.42, filterCutoff: 2400 };
  }

  // 招式训练道场使用对应场景舒缓乐曲，进入子弹时间同样享受经典低通慢放
  if (state.training?.active) {
    const baseCut = state.arenaTheme === 'cafe' ? 3200 : state.arenaTheme === 'onsen' ? 4800 : 5600;
    if (state.phase === 'paused') {
      return { track: state.arenaTheme, playbackRate: 0.96, duckFactor: 0.28, filterCutoff: 950 };
    }
    if (state.bulletTimeTimer > 0) {
      return { track: state.arenaTheme, playbackRate: 0.76, duckFactor: 0.82, filterCutoff: 1350 };
    }
    return { track: state.arenaTheme, playbackRate: 0.96, duckFactor: 0.88, filterCutoff: baseCut };
  }

  const activeBoss = state.enemies.find((e) => e.isBoss && e.hp > 0);
  const track: BgmTrackId = activeBoss ? 'boss' : state.arenaTheme;
  const baseRate = activeBoss && activeBoss.bossPhase === 2 ? 1.09 : 1;
  // 雨夜咖啡角自带柔和 Lo-fi 磁带低通滤波（3400Hz）；晴雪温泉柔和晶莹（5200Hz）
  const normalCutoff = track === 'cafe' ? 3400 : track === 'onsen' ? 5200 : 6500;

  if (state.phase === 'paused') {
    return { track, playbackRate: baseRate, duckFactor: 0.28, filterCutoff: 950 };
  }
  if (state.phase === 'upgrade') {
    return { track: state.arenaTheme, playbackRate: 0.96, duckFactor: 0.55, filterCutoff: state.arenaTheme === 'cafe' ? 2400 : 3000 };
  }
  if (state.bulletTimeTimer > 0) {
    return { track, playbackRate: baseRate * 0.78, duckFactor: 0.82, filterCutoff: 1350 };
  }

  return { track, playbackRate: baseRate, duckFactor: 1, filterCutoff: normalCutoff };
}
