/**
 * 8-bit/16-bit 芯片风程序化音效引擎（基于 Web Audio API）
 * - 零外部音频依赖，首次交互自动解锁 AudioContext
 * - 支持静音开关并持久化至 localStorage
 */

import type { AudioEvent } from '../game/types';

const MUTE_KEY = 'meow-arena-muted';

export class RetroAudio {
  private ctx: AudioContext | null = null;
  private muted: boolean;

  constructor() {
    this.muted = this.readMuted();
  }

  private readMuted(): boolean {
    try {
      return window.localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      return false;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      window.localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
    } catch {
      // 隐私模式下忽略写入异常
    }
    return this.muted;
  }

  /** 在用户点击或按键时解锁音频上下文 */
  public unlock(): void {
    if (this.muted) return;
    if (!this.ctx && typeof window !== 'undefined' && 'AudioContext' in window) {
      this.ctx = new window.AudioContext();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  /** 播放一组离散音效事件 */
  public playEvents(events: AudioEvent[]): void {
    if (events.length === 0) return;
    if (!this.muted) {
      for (const ev of events) {
        this.playOne(ev.type, ev.gain ?? 1);
      }
    }
    events.length = 0;
  }

  private tone(
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    duration: number,
    gainPeak = 0.08,
    delay = 0,
  ): void {
    const ctx = this.ctx;
    if (!ctx || this.muted || ctx.state !== 'running') return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playOne(type: AudioEvent['type'], g: number): void {
    switch (type) {
      case 'select':
        this.tone('square', 520, 740, 0.07, 0.05 * g);
        break;
      case 'slash_haru':
        this.tone('sawtooth', 320, 110, 0.09, 0.06 * g);
        break;
      case 'kick_haru':
        this.tone('square', 220, 58, 0.16, 0.095 * g);
        this.tone('triangle', 480, 140, 0.1, 0.06 * g, 0.02);
        break;
      case 'slam_haru':
        this.tone('sawtooth', 160, 38, 0.34, 0.12 * g);
        this.tone('square', 92, 32, 0.28, 0.09 * g, 0.04);
        break;
      case 'slash_chuyi':
        this.tone('triangle', 680, 420, 0.07, 0.06 * g);
        break;
      case 'star_chuyi':
        this.tone('square', 580, 980, 0.12, 0.065 * g);
        this.tone('triangle', 880, 1280, 0.14, 0.05 * g, 0.05);
        break;
      case 'roar_chuyi':
        this.tone('sawtooth', 360, 140, 0.42, 0.11 * g);
        this.tone('triangle', 540, 220, 0.36, 0.07 * g, 0.05);
        break;
      case 'dodge':
        this.tone('triangle', 420, 210, 0.09, 0.05 * g);
        break;
      case 'swap':
        // 俏皮双音“喵呜”感
        this.tone('triangle', 620, 920, 0.1, 0.07 * g);
        this.tone('triangle', 920, 540, 0.13, 0.06 * g, 0.09);
        break;
      case 'hit_enemy':
        this.tone('square', 190, 95, 0.06, 0.055 * g);
        break;
      case 'enemy_ko':
        this.tone('square', 440, 160, 0.12, 0.065 * g);
        this.tone('triangle', 660, 880, 0.08, 0.05 * g, 0.05);
        break;
      case 'player_hurt':
        this.tone('sawtooth', 180, 72, 0.18, 0.085 * g);
        break;
      case 'box_hit':
        this.tone('square', 160, 90, 0.05, 0.05 * g);
        break;
      case 'box_break':
        this.tone('sawtooth', 210, 55, 0.16, 0.08 * g);
        break;
      case 'pickup_fish':
        this.tone('square', 523, 784, 0.08, 0.06 * g);
        this.tone('square', 784, 1046, 0.1, 0.05 * g, 0.07);
        break;
      case 'pickup_catnip':
        this.tone('triangle', 523, 1046, 0.12, 0.06 * g);
        this.tone('triangle', 659, 1318, 0.16, 0.06 * g, 0.09);
        break;
      case 'pickup_can':
        this.tone('square', 440, 659, 0.08, 0.065 * g);
        this.tone('square', 659, 880, 0.1, 0.065 * g, 0.08);
        this.tone('square', 880, 1174, 0.14, 0.06 * g, 0.16);
        break;
      case 'wave_start':
        this.tone('square', 392, 523, 0.1, 0.06 * g);
        this.tone('square', 523, 659, 0.12, 0.06 * g, 0.1);
        break;
      case 'wave_clear':
        this.tone('triangle', 523, 659, 0.1, 0.07 * g);
        this.tone('triangle', 659, 784, 0.1, 0.07 * g, 0.1);
        this.tone('triangle', 784, 1046, 0.2, 0.075 * g, 0.2);
        break;
      case 'robovac_warn':
        this.tone('square', 780, 560, 0.07, 0.045 * g);
        this.tone('square', 780, 560, 0.07, 0.045 * g, 0.1);
        break;
      case 'gameover':
        this.tone('sawtooth', 349, 261, 0.18, 0.07 * g);
        this.tone('sawtooth', 261, 164, 0.28, 0.07 * g, 0.18);
        break;
      case 'crit_hit':
        // 清脆明亮的暴击双叮音
        this.tone('square', 740, 1180, 0.06, 0.065 * g);
        this.tone('triangle', 1046, 1568, 0.09, 0.06 * g, 0.03);
        break;
      case 'shield_block':
        // 蓬毛静电弹开护盾音
        this.tone('triangle', 980, 420, 0.14, 0.08 * g);
        this.tone('square', 660, 1320, 0.12, 0.05 * g, 0.03);
        break;
      case 'upgrade_open':
        // 强化三选一展开三连琶音
        this.tone('triangle', 523, 659, 0.08, 0.06 * g);
        this.tone('triangle', 659, 784, 0.08, 0.06 * g, 0.07);
        this.tone('triangle', 1046, 1046, 0.16, 0.065 * g, 0.14);
        break;
      case 'upgrade_pick':
        // 确认强化叮咚音
        this.tone('square', 659, 988, 0.08, 0.065 * g);
        this.tone('triangle', 988, 1318, 0.15, 0.07 * g, 0.06);
        break;
      case 'duo_start':
        // 双猫合体登场银金交错上行音
        this.tone('triangle', 440, 659, 0.14, 0.075 * g);
        this.tone('square', 523, 784, 0.14, 0.06 * g, 0.06);
        this.tone('triangle', 784, 1046, 0.22, 0.075 * g, 0.14);
        break;
      case 'duo_finale':
        // 银霜狮吼交响终章大三和弦 + 重低音冲击
        this.tone('sawtooth', 146, 42, 0.36, 0.11 * g);
        this.tone('square', 523, 523, 0.28, 0.055 * g, 0.02);
        this.tone('triangle', 659, 659, 0.28, 0.06 * g, 0.02);
        this.tone('triangle', 784, 784, 0.32, 0.065 * g, 0.05);
        this.tone('square', 1046, 1318, 0.36, 0.07 * g, 0.08);
        break;
      case 'duo_revive':
        // 羁绊唤醒温暖竖琴上行音
        this.tone('triangle', 392, 494, 0.12, 0.07 * g);
        this.tone('triangle', 494, 587, 0.12, 0.07 * g, 0.07);
        this.tone('triangle', 587, 784, 0.14, 0.075 * g, 0.14);
        this.tone('triangle', 784, 988, 0.22, 0.08 * g, 0.21);
        break;
      case 'elite_spawn':
        // 精英登场低音警报 + 金冠金属叮响
        this.tone('sawtooth', 220, 146, 0.18, 0.075 * g);
        this.tone('square', 440, 330, 0.12, 0.055 * g, 0.08);
        this.tone('triangle', 880, 1174, 0.14, 0.05 * g, 0.14);
        break;
      case 'elite_zap':
        // 静电毛线球高压放电噼啪声
        this.tone('sawtooth', 1120, 260, 0.18, 0.085 * g);
        this.tone('square', 740, 1480, 0.09, 0.05 * g, 0.03);
        break;
      case 'mouse_charge':
        // 强化发条鼠高速拧紧蓄力声
        this.tone('square', 320, 780, 0.14, 0.055 * g);
        this.tone('triangle', 540, 1080, 0.09, 0.045 * g, 0.05);
        break;
      case 'charge_ready':
        // 蓄力一阶清脆就绪叮音
        this.tone('triangle', 587, 880, 0.08, 0.06 * g);
        break;
      case 'charge_full':
        // 蓄力二阶满格共振双叮音
        this.tone('square', 784, 1174, 0.08, 0.065 * g);
        this.tone('triangle', 1046, 1568, 0.14, 0.07 * g, 0.04);
        break;
      case 'charge_release_haru':
        // Haru 破甲双黑爪重踢轰鸣
        this.tone('sawtooth', 240, 48, 0.24, 0.11 * g);
        this.tone('square', 360, 78, 0.18, 0.085 * g, 0.02);
        break;
      case 'charge_release_chuyi':
        // Chuyi 金色彗星毛球炮喷射
        this.tone('triangle', 460, 1320, 0.14, 0.08 * g);
        this.tone('sawtooth', 280, 110, 0.22, 0.075 * g, 0.04);
        break;
      case 'perfect_dodge':
        // 完美闪避子弹时间降频晶体叮鸣
        this.tone('triangle', 1174, 587, 0.16, 0.085 * g);
        this.tone('sine', 1568, 392, 0.28, 0.06 * g, 0.03);
        break;
      case 'boss_spawn':
        // 巨型 Boss 登场重低音铜号 + 警示双鸣
        this.tone('sawtooth', 110, 82, 0.42, 0.12 * g);
        this.tone('square', 220, 165, 0.26, 0.075 * g, 0.1);
        this.tone('square', 659, 440, 0.11, 0.06 * g, 0.22);
        this.tone('square', 659, 440, 0.12, 0.065 * g, 0.36);
        break;
      case 'boss_phase2':
        // 半血过载警报升频轰鸣
        this.tone('sawtooth', 146, 392, 0.32, 0.11 * g);
        this.tone('square', 440, 880, 0.18, 0.075 * g, 0.08);
        this.tone('sawtooth', 98, 42, 0.42, 0.11 * g, 0.22);
        break;
      case 'boss_slam':
        // 重装地面重砸爆裂
        this.tone('sawtooth', 140, 32, 0.38, 0.13 * g);
        this.tone('square', 84, 28, 0.32, 0.1 * g, 0.04);
        break;
      case 'boss_laser':
        // 旋转吸尘激光启动高能嗡鸣
        this.tone('sawtooth', 260, 520, 0.22, 0.08 * g);
        this.tone('square', 520, 196, 0.35, 0.06 * g, 0.12);
        break;
      case 'boss_ko':
        // Boss 击破震撼凯旋大爆破与上行号角
        this.tone('sawtooth', 160, 34, 0.46, 0.13 * g);
        this.tone('square', 110, 28, 0.38, 0.1 * g, 0.1);
        this.tone('triangle', 523, 659, 0.14, 0.075 * g, 0.2);
        this.tone('triangle', 659, 784, 0.14, 0.08 * g, 0.34);
        this.tone('triangle', 784, 1046, 0.32, 0.09 * g, 0.48);
        break;
      case 'boss_suction':
        // 雷霆魔像旋风吸尘低沉负压嗡鸣
        this.tone('sawtooth', 96, 178, 0.42, 0.08 * g);
        this.tone('triangle', 142, 82, 0.56, 0.07 * g, 0.14);
        this.tone('sine', 210, 120, 0.48, 0.05 * g, 0.32);
        break;
      case 'boss_thunder':
        // 雷霆落雷阵噼啪爆裂惊雷
        this.tone('sawtooth', 1280, 160, 0.18, 0.11 * g);
        this.tone('square', 420, 58, 0.32, 0.1 * g, 0.02);
        this.tone('sawtooth', 120, 34, 0.36, 0.12 * g, 0.06);
        break;
      case 'scene_shift':
        // 场景主题切换柔和四连上行芯片琶音
        this.tone('triangle', 392, 494, 0.14, 0.06 * g);
        this.tone('triangle', 523, 659, 0.16, 0.065 * g, 0.09);
        this.tone('triangle', 659, 784, 0.18, 0.07 * g, 0.18);
        this.tone('sine', 784, 1046, 0.28, 0.065 * g, 0.28);
        break;
    }
  }
}
