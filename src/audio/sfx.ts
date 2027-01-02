/**
 * 16-bit 芯片风程序化音效与循环 BGM 音频引擎（基于 Web Audio API）
 * - 零外部音频依赖，首次用户交互自动解锁 AudioContext
 * - 独立 SFX 与 BGM 总线：总静音、单独开关、0–100% 音量控制并持久化至 localStorage
 * - BGM 采用前瞻调度器（Lookahead Scheduler）驱动 4 声部芯片乐（主旋律/琶音/贝斯/鼓组）
 * - 随场景主题、Boss 战一/二阶段、暂停、选卡、子弹时间动态切换曲目、倍率与低通滤波
 */

import type { AudioEvent, GameState } from '../game/types';
import {
  BGM_TRACKS,
  type BgmTrackDef,
  type BgmTrackId,
  type DrumHit,
  midiToFreq,
  resolveBgmTrack,
} from './bgm-patterns';
import {
  AUDIO_STORAGE_KEY,
  type AudioSettings,
  clampVolume,
  DEFAULT_AUDIO_SETTINGS,
  getEffectiveBgmGain,
  getEffectiveSfxGain,
  LEGACY_MUTE_KEY,
  normalizeAudioSettings,
} from './preferences';

/** BGM 前瞻调度窗口（秒），确保帧率波动也不拖拍 */
const BGM_LOOKAHEAD_SEC = 0.14;

/** 构造确定性白噪声缓冲区，供军鼓/踩镲/边击合成使用 */
function createNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * 0.45);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 0x5f3759df;
  for (let i = 0; i < length; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    data[i] = (seed / 0xffffffff) * 2 - 1;
  }
  return buffer;
}

export class RetroAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private bgmFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private settings: AudioSettings;
  private currentTrack: BgmTrackId = 'title';
  private stepIndex = 0;
  private nextStepTime = 0;
  private lastDuckFactor = 1;
  private lastFilterCutoff = 6500;
  private lastPlaybackRate = 1;

  constructor() {
    this.settings = this.readSettings();
  }

  /** 读取本地音频设置，自动兼容旧版仅存静音状态的键 */
  private readSettings(): AudioSettings {
    try {
      const legacyMuted = window.localStorage.getItem(LEGACY_MUTE_KEY) === '1';
      const rawText = window.localStorage.getItem(AUDIO_STORAGE_KEY);
      if (!rawText) {
        return normalizeAudioSettings(null, legacyMuted);
      }
      const parsed = JSON.parse(rawText) as Partial<AudioSettings>;
      return normalizeAudioSettings(parsed, legacyMuted);
    } catch {
      return { ...DEFAULT_AUDIO_SETTINGS };
    }
  }

  /** 持久化当前音频设置并同步旧版静音键 */
  private saveSettings(): void {
    try {
      window.localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify(this.settings));
      window.localStorage.setItem(LEGACY_MUTE_KEY, this.settings.muted ? '1' : '0');
    } catch {
      // 隐私模式下忽略写入异常
    }
  }

  /** 同步总线 GainNode 与低通滤波器参数 */
  private applyGainNodes(): void {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || !this.sfxGain || !this.bgmGain || !this.bgmFilter) return;
    const now = ctx.currentTime;
    const sfxTarget = getEffectiveSfxGain(this.settings);
    const bgmTarget = getEffectiveBgmGain(this.settings, this.lastDuckFactor);

    this.masterGain.gain.setTargetAtTime(this.settings.muted ? 0 : 1, now, 0.02);
    this.sfxGain.gain.setTargetAtTime(sfxTarget, now, 0.02);
    this.bgmGain.gain.setTargetAtTime(bgmTarget, now, 0.06);
    this.bgmFilter.frequency.setTargetAtTime(this.lastFilterCutoff, now, 0.08);
  }

  /** 获取当前音频设置副本 */
  public getSettings(): AudioSettings {
    return { ...this.settings };
  }

  /** 获取当前正在调度或对应的 BGM 曲目 ID */
  public getCurrentTrack(): BgmTrackId {
    return this.currentTrack;
  }

  /** 是否处于总静音状态 */
  public isMuted(): boolean {
    return this.settings.muted;
  }

  /** 切换总静音状态 */
  public toggleMute(): boolean {
    this.settings.muted = !this.settings.muted;
    this.saveSettings();
    this.applyGainNodes();
    if (!this.settings.muted && this.ctx) {
      this.nextStepTime = Math.max(this.nextStepTime, this.ctx.currentTime + 0.03);
    }
    return this.settings.muted;
  }

  /** 设置独立音效音量（0..1） */
  public setSfxVolume(volume: number): number {
    const v = clampVolume(volume, this.settings.sfxVolume);
    this.settings.sfxVolume = v;
    if (v > 0 && !this.settings.sfxEnabled) {
      this.settings.sfxEnabled = true;
    }
    this.saveSettings();
    this.applyGainNodes();
    return v;
  }

  /** 设置独立背景音乐音量（0..1） */
  public setBgmVolume(volume: number): number {
    const v = clampVolume(volume, this.settings.bgmVolume);
    this.settings.bgmVolume = v;
    if (v > 0 && !this.settings.bgmEnabled) {
      this.settings.bgmEnabled = true;
    }
    this.saveSettings();
    this.applyGainNodes();
    return v;
  }

  /** 单独开关背景音乐 */
  public toggleBgm(): boolean {
    this.settings.bgmEnabled = !this.settings.bgmEnabled;
    this.saveSettings();
    this.applyGainNodes();
    if (this.settings.bgmEnabled && this.ctx) {
      this.nextStepTime = this.ctx.currentTime + 0.04;
    }
    return this.settings.bgmEnabled;
  }

  /** 单独开关离散音效 */
  public toggleSfx(): boolean {
    this.settings.sfxEnabled = !this.settings.sfxEnabled;
    this.saveSettings();
    this.applyGainNodes();
    return this.settings.sfxEnabled;
  }

  /** 播放一声清脆试听音（供滑块调节音效音量时即时反馈） */
  public previewSfx(): void {
    this.unlock();
    if (getEffectiveSfxGain(this.settings) <= 0) return;
    this.playOne('select', 0.9);
  }

  /** 在剧情图鉴内播放双猫对白滴答音（独立于战斗事件队列） */
  public playSkitBlip(speaker: 'haru' | 'chuyi'): void {
    this.unlock();
    if (getEffectiveSfxGain(this.settings) <= 0) return;
    this.playOne(speaker === 'haru' ? 'skit_blip_haru' : 'skit_blip_chuyi', 0.72);
  }

  /** 在用户点击或按键时初始化/唤醒音频上下文 */
  public unlock(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!this.ctx && AudioCtx) {
      const ctx = new AudioCtx();
      const masterGain = ctx.createGain();
      const sfxGain = ctx.createGain();
      const bgmGain = ctx.createGain();
      const bgmFilter = ctx.createBiquadFilter();
      bgmFilter.type = 'lowpass';
      bgmFilter.frequency.value = this.lastFilterCutoff;
      bgmFilter.Q.value = 0.7;

      sfxGain.connect(masterGain);
      bgmGain.connect(bgmFilter);
      bgmFilter.connect(masterGain);
      masterGain.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = masterGain;
      this.sfxGain = sfxGain;
      this.bgmGain = bgmGain;
      this.bgmFilter = bgmFilter;
      this.noiseBuffer = createNoiseBuffer(ctx);
      this.nextStepTime = ctx.currentTime + 0.05;
      this.applyGainNodes();
    }
    if (this.ctx && this.ctx.state === 'suspended' && !this.settings.muted) {
      void this.ctx.resume();
    }
  }

  /** 每帧由主循环调用，根据游戏状态前瞻调度 16-bit 循环 BGM */
  public updateBgm(state: Pick<GameState, 'phase' | 'arenaTheme' | 'enemies' | 'bulletTimeTimer'>): void {
    const directive = resolveBgmTrack(state);
    const trackChanged = directive.track !== this.currentTrack;

    this.lastDuckFactor = directive.duckFactor;
    this.lastFilterCutoff = directive.filterCutoff;
    this.lastPlaybackRate = directive.playbackRate;

    if (trackChanged) {
      this.currentTrack = directive.track;
      this.stepIndex = 0;
      if (this.ctx) {
        // 切曲时预留极短缓冲避开瞬时爆音
        this.nextStepTime = this.ctx.currentTime + 0.05;
      }
    }

    this.applyGainNodes();

    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    if (getEffectiveBgmGain(this.settings, this.lastDuckFactor) <= 0.001) {
      // 静音或关音乐时保持时钟对齐，恢复播放时立刻衔接不断拍
      this.nextStepTime = ctx.currentTime + 0.06;
      return;
    }

    // 切后台回来导致落后过多时重新对齐，避免一次爆出一堆音符
    if (this.nextStepTime < ctx.currentTime - 0.15) {
      this.nextStepTime = ctx.currentTime + 0.04;
    }

    const def = BGM_TRACKS[this.currentTrack];
    while (this.nextStepTime < ctx.currentTime + BGM_LOOKAHEAD_SEC) {
      const stepDuration = 60 / (def.bpm * this.lastPlaybackRate) / 4;
      this.scheduleBgmStep(def, this.stepIndex, this.nextStepTime, stepDuration);
      this.stepIndex = (this.stepIndex + 1) % def.steps;
      this.nextStepTime += stepDuration;
    }
  }

  /** 调度 BGM 单个十六分音符步进的四条声部 */
  private scheduleBgmStep(def: BgmTrackDef, step: number, time: number, stepDur: number): void {
    const leadMidi = def.lead[step];
    if (leadMidi !== null && leadMidi !== undefined) {
      const durSteps = def.leadDur[step] ?? 1.5;
      this.bgmTone(
        def.leadWave,
        midiToFreq(leadMidi),
        time,
        Math.max(0.05, durSteps * stepDur * 0.92),
        def.leadGain,
        0.008,
      );
    }

    const arpMidi = def.arp[step];
    if (arpMidi !== null && arpMidi !== undefined) {
      this.bgmTone(def.arpWave, midiToFreq(arpMidi), time, stepDur * 0.78, def.arpGain, 0.005);
    }

    const bassMidi = def.bass[step];
    if (bassMidi !== null && bassMidi !== undefined) {
      this.bgmTone(def.bassWave, midiToFreq(bassMidi), time, stepDur * 1.15, def.bassGain, 0.006);
    }

    const drumHit = def.drum[step];
    if (drumHit) {
      // 雨夜咖啡角使用柔和轻爵士刷鼓力度，Boss 战则增强鼓组冲击力
      const energy = def.id === 'boss' ? 1.12 : def.id === 'cafe' ? 0.62 : def.id === 'onsen' ? 0.78 : 1;
      this.scheduleDrum(drumHit, time, energy);
    }
  }

  /** 播放单个 BGM 芯片音符（路由至 bgmGain） */
  private bgmTone(
    wave: OscillatorType,
    freq: number,
    startTime: number,
    duration: number,
    peak: number,
    attack: number,
  ): void {
    const ctx = this.ctx;
    const bus = this.bgmGain;
    if (!ctx || !bus) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peak, startTime + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(bus);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  /** 合成复古 16-bit 鼓组（底鼓俯冲 / 噪声军鼓 / 闭镲 / 开镲 / 轻边击） */
  private scheduleDrum(hit: DrumHit, startTime: number, energy: number): void {
    const ctx = this.ctx;
    const bus = this.bgmGain;
    if (!ctx || !bus || !hit) return;

    if (hit === 'K') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(148, startTime);
      osc.frequency.exponentialRampToValueAtTime(42, startTime + 0.1);
      gain.gain.setValueAtTime(0.24 * energy, startTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.12);
      osc.connect(gain);
      gain.connect(bus);
      osc.start(startTime);
      osc.stop(startTime + 0.14);
      return;
    }

    if (hit === 'T') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(640, startTime);
      osc.frequency.exponentialRampToValueAtTime(260, startTime + 0.045);
      gain.gain.setValueAtTime(0.075 * energy, startTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.055);
      osc.connect(gain);
      gain.connect(bus);
      osc.start(startTime);
      osc.stop(startTime + 0.07);
      return;
    }

    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    if (hit === 'S') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1650, startTime);
      filter.Q.value = 0.9;
      gain.gain.setValueAtTime(0.11 * energy, startTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.11);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(bus);
      src.start(startTime);
      src.stop(startTime + 0.13);
      return;
    }

    // 闭镲 H / 开镲 O
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(hit === 'O' ? 5400 : 7200, startTime);
    const dur = hit === 'O' ? 0.11 : 0.036;
    const peak = hit === 'O' ? 0.05 : 0.038;
    gain.gain.setValueAtTime(peak * energy, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(bus);
    src.start(startTime);
    src.stop(startTime + dur + 0.02);
  }

  /** 播放一组离散音效事件 */
  public playEvents(events: AudioEvent[]): void {
    if (events.length === 0) return;
    if (getEffectiveSfxGain(this.settings) > 0) {
      for (const ev of events) {
        this.playOne(ev.type, ev.gain ?? 1);
      }
    }
    events.length = 0;
  }

  /** 播放单个离散音效音符（路由至独立 sfxGain） */
  private tone(
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    duration: number,
    gainPeak = 0.08,
    delay = 0,
  ): void {
    const ctx = this.ctx;
    const bus = this.sfxGain;
    if (!ctx || !bus || ctx.state !== 'running' || getEffectiveSfxGain(this.settings) <= 0) return;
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
    gain.connect(bus);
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
      case 'book_topple':
        // 精装书堆哗啦倒塌：木质闷响 + 三连清脆书页翻落音
        this.tone('triangle', 150, 58, 0.18, 0.085 * g);
        this.tone('square', 680, 420, 0.045, 0.032 * g, 0.02);
        this.tone('square', 790, 490, 0.045, 0.028 * g, 0.07);
        this.tone('square', 620, 380, 0.055, 0.025 * g, 0.12);
        break;
      case 'planter_break':
        // 阳台赤陶花盆清脆碎裂：高频瓷裂双音 + 低频闷土坠地
        this.tone('square', 1120, 520, 0.06, 0.055 * g);
        this.tone('sawtooth', 760, 290, 0.09, 0.05 * g, 0.03);
        this.tone('triangle', 220, 90, 0.12, 0.06 * g, 0.02);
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
        // 双猫合体技终章大三和弦 + 重低音冲击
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
      case 'boss_chain':
        // 机械狗王 K-9 精钢锁链甩出铿锵金属连响
        this.tone('square', 920, 1480, 0.06, 0.065 * g);
        this.tone('triangle', 640, 290, 0.11, 0.07 * g, 0.04);
        this.tone('square', 1120, 420, 0.09, 0.055 * g, 0.09);
        break;
      case 'boss_bark':
        // 机械狗王 K-9 低沉金属双连声波吠吼
        this.tone('sawtooth', 240, 92, 0.16, 0.11 * g);
        this.tone('square', 180, 74, 0.14, 0.08 * g, 0.02);
        this.tone('sawtooth', 210, 62, 0.24, 0.12 * g, 0.14);
        break;
      case 'boss_wing':
        // 星辉夜鹰无人机 O-IV 金属羽翼振风与清冽星弹齐射
        this.tone('triangle', 320, 780, 0.12, 0.075 * g);
        this.tone('sine', 880, 1320, 0.14, 0.055 * g, 0.04);
        this.tone('square', 220, 140, 0.14, 0.05 * g, 0.05);
        break;
      case 'boss_meteor':
        // 星辉夜鹰无人机 O-IV 穹顶流星陨落重轰鸣与晶体碎响
        this.tone('sawtooth', 1080, 130, 0.22, 0.1 * g);
        this.tone('sawtooth', 148, 36, 0.4, 0.12 * g, 0.04);
        this.tone('triangle', 1568, 784, 0.18, 0.06 * g, 0.07);
        break;
      case 'boss_steam':
        // 蒸汽浓缩咖啡泰坦 E-X 高压蒸汽柱嘶鸣与低频铜管轰震
        this.tone('sawtooth', 180, 96, 0.26, 0.095 * g);
        this.tone('triangle', 920, 420, 0.22, 0.065 * g, 0.02);
        this.tone('square', 520, 190, 0.18, 0.045 * g, 0.05);
        break;
      case 'boss_geyser':
        // 蒸汽浓缩咖啡泰坦 E-X 浓缩沸泉涌爆与炽热气泡碎裂
        this.tone('sawtooth', 160, 48, 0.34, 0.115 * g);
        this.tone('triangle', 340, 720, 0.14, 0.07 * g, 0.03);
        this.tone('sine', 640, 260, 0.2, 0.065 * g, 0.08);
        break;
      case 'boss_yuzu':
        // 晴雪温泉机械狸猫 T-VI 柚子爆弹清脆爆裂与温泉气泡溅响
        this.tone('sawtooth', 220, 66, 0.28, 0.1 * g);
        this.tone('triangle', 480, 960, 0.13, 0.07 * g, 0.02);
        this.tone('sine', 740, 320, 0.18, 0.06 * g, 0.07);
        break;
      case 'boss_water':
        // 晴雪温泉机械狸猫 T-VI 高压竹筒水炮嘶鸣与清冽拍水
        this.tone('triangle', 760, 280, 0.24, 0.085 * g);
        this.tone('square', 420, 160, 0.18, 0.05 * g, 0.03);
        this.tone('sine', 980, 520, 0.14, 0.055 * g, 0.06);
        break;
      case 'boss_mist':
        // 晴雪温泉机械狸猫 T-VI 温泉雾隐瞬闪与岚雾扩散泛音
        this.tone('sine', 520, 880, 0.24, 0.065 * g);
        this.tone('triangle', 660, 330, 0.28, 0.055 * g, 0.04);
        break;
      case 'scene_shift':
        // 场景主题切换柔和四连上行芯片琶音
        this.tone('triangle', 392, 494, 0.14, 0.06 * g);
        this.tone('triangle', 523, 659, 0.16, 0.065 * g, 0.09);
        this.tone('triangle', 659, 784, 0.18, 0.07 * g, 0.18);
        this.tone('sine', 784, 1046, 0.28, 0.065 * g, 0.28);
        break;
      case 'achievement_unlock':
        // 成就达成荣耀四连叮咚音
        this.tone('square', 587, 587, 0.08, 0.06 * g);
        this.tone('square', 784, 784, 0.08, 0.06 * g, 0.07);
        this.tone('triangle', 988, 1174, 0.12, 0.075 * g, 0.14);
        this.tone('triangle', 1174, 1568, 0.22, 0.08 * g, 0.22);
        break;
      case 'shop_buy':
        // 猫罐头兑换解锁清脆金币双响
        this.tone('square', 988, 1318, 0.07, 0.065 * g);
        this.tone('triangle', 1318, 1568, 0.16, 0.07 * g, 0.06);
        break;
      case 'skin_equip':
        // 轻快双音换装反馈
        this.tone('triangle', 523, 698, 0.08, 0.06 * g);
        this.tone('triangle', 698, 880, 0.1, 0.055 * g, 0.05);
        break;
      case 'synergy_unlock':
        // 词条协同羁绊激活华丽五音上行共鸣
        this.tone('triangle', 523, 659, 0.1, 0.07 * g);
        this.tone('triangle', 659, 784, 0.1, 0.07 * g, 0.06);
        this.tone('square', 784, 1046, 0.14, 0.06 * g, 0.12);
        this.tone('triangle', 1046, 1318, 0.24, 0.08 * g, 0.18);
        break;
      case 'synergy_melt':
        // 「冰火双爪」融爆清脆冰裂 + 低沉蒸腾爆轰
        this.tone('sawtooth', 320, 72, 0.2, 0.095 * g);
        this.tone('triangle', 1240, 620, 0.12, 0.075 * g, 0.01);
        this.tone('square', 988, 1480, 0.09, 0.055 * g, 0.04);
        break;
      case 'synergy_zap':
        // 「静电连环」跳跃高频电弧弹射音
        this.tone('sawtooth', 1320, 340, 0.11, 0.065 * g);
        this.tone('square', 920, 1680, 0.08, 0.05 * g, 0.03);
        break;
      case 'synergy_lucky':
        // 「罐头幸运星」欢快金币星雨铃音
        this.tone('triangle', 880, 1174, 0.07, 0.06 * g);
        this.tone('triangle', 1174, 1568, 0.09, 0.06 * g, 0.05);
        this.tone('sine', 1568, 2093, 0.12, 0.055 * g, 0.1);
        break;
      case 'run_victory':
        // 挑战模式通关凯旋五连明亮大三和弦号角
        this.tone('square', 523, 523, 0.09, 0.065 * g);
        this.tone('square', 659, 659, 0.09, 0.065 * g, 0.08);
        this.tone('square', 784, 784, 0.11, 0.07 * g, 0.16);
        this.tone('triangle', 1046, 1046, 0.22, 0.09 * g, 0.26);
        this.tone('triangle', 1318, 1568, 0.36, 0.08 * g, 0.34);
        break;
      case 'pot_shatter':
        // 暖阳温室青釉花盆碎裂：清脆瓷音 + 柔和花露风铃三连闪音
        this.tone('triangle', 1640, 920, 0.08, 0.075 * g);
        this.tone('sine', 1174, 1760, 0.14, 0.06 * g, 0.03);
        this.tone('sine', 1480, 2217, 0.16, 0.05 * g, 0.08);
        this.tone('triangle', 260, 110, 0.11, 0.055 * g, 0.01);
        break;
      case 'mug_shatter':
        // 雨夜咖啡角陶瓷马克杯碎裂：脆亮杯壁瓷鸣 + 温暖拿铁提神上扬双音
        this.tone('triangle', 1920, 1080, 0.07, 0.07 * g);
        this.tone('square', 1320, 880, 0.05, 0.035 * g, 0.015);
        this.tone('sine', 587, 880, 0.11, 0.055 * g, 0.04);
        this.tone('sine', 880, 1174, 0.15, 0.05 * g, 0.09);
        break;
      case 'onsen_splash':
        // 晴雪温泉桧木柚子木桶溅泉：温润木桶闷击 + 清澈泉水气泡 + 五声钟琴暖音
        this.tone('triangle', 260, 128, 0.11, 0.075 * g);
        this.tone('sine', 660, 1180, 0.08, 0.055 * g, 0.02);
        this.tone('sine', 988, 1480, 0.11, 0.05 * g, 0.055);
        this.tone('triangle', 1174, 1568, 0.16, 0.05 * g, 0.1);
        break;
      case 'command_switch':
        // AI 伙伴战术指令切换：清脆利落的芯片风指挥哨双音
        this.tone('square', 659, 988, 0.055, 0.05 * g);
        this.tone('triangle', 988, 1318, 0.08, 0.045 * g, 0.045);
        break;
      case 'tandem_strike':
        // 双猫「默契连携」银金交错和谐和弦叮鸣
        this.tone('triangle', 784, 1174, 0.09, 0.065 * g);
        this.tone('square', 1046, 1568, 0.11, 0.05 * g, 0.03);
        this.tone('sine', 1568, 2093, 0.14, 0.05 * g, 0.06);
        break;
      case 'event_airdrop':
        // 「罐头空投雨」轻快高空降落伞三连铃音 + 暖金叮咚
        this.tone('triangle', 587, 880, 0.11, 0.06 * g);
        this.tone('triangle', 784, 1174, 0.12, 0.06 * g, 0.07);
        this.tone('square', 1046, 1568, 0.16, 0.05 * g, 0.14);
        break;
      case 'event_catnip':
        // 「黄金猫薄荷狂欢」俏皮快速翡翠琶音
        this.tone('triangle', 523, 784, 0.07, 0.065 * g);
        this.tone('triangle', 659, 988, 0.08, 0.065 * g, 0.06);
        this.tone('triangle', 784, 1174, 0.09, 0.065 * g, 0.12);
        this.tone('sine', 1046, 1568, 0.18, 0.07 * g, 0.18);
        break;
      case 'event_patrol':
        // 「突袭发条巡逻队」急促发条警报双短鸣
        this.tone('square', 820, 560, 0.07, 0.055 * g);
        this.tone('square', 820, 560, 0.07, 0.055 * g, 0.09);
        this.tone('sawtooth', 420, 680, 0.12, 0.05 * g, 0.18);
        break;
      case 'event_clear':
        // 截击巡逻队圆满达成欢快四连凯旋叮咚
        this.tone('square', 523, 659, 0.07, 0.06 * g);
        this.tone('triangle', 659, 784, 0.08, 0.065 * g, 0.06);
        this.tone('triangle', 784, 1046, 0.1, 0.07 * g, 0.12);
        this.tone('sine', 1046, 1568, 0.22, 0.075 * g, 0.18);
        break;
      case 'skit_blip_haru':
        // Haru 严肃冷幽默对话气泡低中频轻短声（英短沉稳口吻）
        this.tone('triangle', 310, 265, 0.042, 0.032 * g);
        break;
      case 'skit_blip_chuyi':
        // Chuyi 元气蓬松狮吼小剧场明快轻跃气泡音
        this.tone('triangle', 540, 690, 0.046, 0.034 * g);
        break;
      case 'duo_comet_matrix':
        // Haru「银霜彗星破甲阵」：清冽八角冰晶阵展开泛音 + 彗星坠落破甲重击
        this.tone('triangle', 1046, 1568, 0.14, 0.065 * g, 0.01);
        this.tone('sine', 1318, 2093, 0.18, 0.055 * g, 0.05);
        this.tone('sawtooth', 260, 48, 0.34, 0.115 * g, 0.12);
        this.tone('square', 784, 392, 0.2, 0.06 * g, 0.14);
        break;
      case 'duo_roar_tide':
        // Chuyi「金鬃万象狮吼潮」：恢弘双层狮吼轰鸣 + 三连渐宽金色声浪扫频
        this.tone('sawtooth', 280, 96, 0.38, 0.11 * g);
        this.tone('triangle', 440, 880, 0.16, 0.065 * g, 0.04);
        this.tone('triangle', 587, 1174, 0.18, 0.065 * g, 0.11);
        this.tone('square', 784, 1568, 0.22, 0.055 * g, 0.19);
        break;
      case 'dash_cancel':
        // 冲刺取消拍：干脆利落的节拍切音 + 银青上挑滑音
        this.tone('square', 660, 1180, 0.055, 0.055 * g);
        this.tone('triangle', 988, 1568, 0.08, 0.06 * g, 0.025);
        break;
      case 'combo_rank_up':
        // 连击评级升阶：清脆晶莹的街机三连上行泛音
        this.tone('triangle', 587, 880, 0.06, 0.05 * g);
        this.tone('square', 880, 1174, 0.075, 0.045 * g, 0.045);
        this.tone('sine', 1174, 1760, 0.12, 0.055 * g, 0.09);
        break;
      case 'weather_shift':
        // 无尽守护天气切换：柔和空灵的三音风铃转场
        this.tone('sine', 659, 659, 0.08, 0.032 * g);
        this.tone('sine', 988, 988, 0.1, 0.03 * g, 0.055);
        this.tone('triangle', 1318, 1568, 0.16, 0.028 * g, 0.11);
        break;
      case 'weather_resonance':
        // 双猫天气共鸣彩蛋：清脆柔和的双音水晶泛音铃
        this.tone('sine', 1046, 1318, 0.09, 0.038 * g);
        this.tone('triangle', 1568, 2093, 0.15, 0.032 * g, 0.045);
        break;
      case 'double_event':
        // 双倍事件彩蛋触发：双声部紫金叮当琶音
        this.tone('triangle', 523, 784, 0.08, 0.06 * g);
        this.tone('square', 784, 1046, 0.09, 0.048 * g, 0.04);
        this.tone('triangle', 1046, 1568, 0.12, 0.06 * g, 0.09);
        this.tone('sine', 1568, 2093, 0.2, 0.055 * g, 0.15);
        break;
      case 'tour_complete':
        // 六主题全巡礼 / 双倍彩蛋圆满：欢快六音上行拱形凯旋琶音
        this.tone('triangle', 523, 523, 0.07, 0.055 * g);
        this.tone('triangle', 659, 659, 0.07, 0.055 * g, 0.055);
        this.tone('triangle', 784, 784, 0.08, 0.06 * g, 0.11);
        this.tone('square', 1046, 1046, 0.09, 0.05 * g, 0.165);
        this.tone('sine', 1318, 1318, 0.12, 0.06 * g, 0.22);
        this.tone('sine', 1568, 2093, 0.26, 0.065 * g, 0.28);
        break;
    }
  }
}
