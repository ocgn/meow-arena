import { describe, expect, it } from 'vitest';
import {
  BGM_STEP_COUNT,
  BGM_TRACK_ORDER,
  BGM_TRACKS,
  midiToFreq,
  resolveBgmTrack,
} from '../src/audio/bgm-patterns';
import {
  clampVolume,
  DEFAULT_AUDIO_SETTINGS,
  getEffectiveBgmGain,
  getEffectiveSfxGain,
  normalizeAudioSettings,
} from '../src/audio/preferences';
import { createGameState, spawnEnemy, startNewGame } from '../src/game/simulation';

describe('音频偏好与独立音量控制', () => {
  it('正确归一化缺字段、越界值与旧版静音标记', () => {
    expect(clampVolume(1.5, 0.5)).toBe(1);
    expect(clampVolume(-0.2, 0.5)).toBe(0);
    expect(clampVolume(0.346, 0.5)).toBe(0.35);
    expect(clampVolume(Number.NaN, 0.7)).toBe(0.7);
    expect(clampVolume('bad', 0.6)).toBe(0.6);

    // 未存储新配置时自动继承旧版静音状态
    const fromLegacy = normalizeAudioSettings(null, true);
    expect(fromLegacy).toEqual({ ...DEFAULT_AUDIO_SETTINGS, muted: true });

    // 部分字段损坏时逐项安全回退
    const partial = normalizeAudioSettings({ sfxVolume: 2.2, bgmVolume: -1, bgmEnabled: false }, true);
    expect(partial).toEqual({
      muted: true,
      sfxVolume: 1,
      bgmVolume: 0,
      sfxEnabled: true,
      bgmEnabled: false,
    });
  });

  it('总静音与独立 SFX/BGM 开关、让位系数均正确作用', () => {
    const base = {
      muted: false,
      sfxVolume: 0.8,
      bgmVolume: 0.6,
      sfxEnabled: true,
      bgmEnabled: true,
    };
    expect(getEffectiveSfxGain(base)).toBe(0.8);
    expect(getEffectiveBgmGain(base, 1)).toBeCloseTo(0.6, 5);
    expect(getEffectiveBgmGain(base, 0.5)).toBeCloseTo(0.3, 5);

    // 单独关闭 BGM 不影响 SFX
    const bgmOff = { ...base, bgmEnabled: false };
    expect(getEffectiveBgmGain(bgmOff, 1)).toBe(0);
    expect(getEffectiveSfxGain(bgmOff)).toBe(0.8);

    // 单独关闭 SFX 不影响 BGM
    const sfxOff = { ...base, sfxEnabled: false };
    expect(getEffectiveSfxGain(sfxOff)).toBe(0);
    expect(getEffectiveBgmGain(sfxOff, 1)).toBeCloseTo(0.6, 5);

    // 总静音同时归零
    const muted = { ...base, muted: true };
    expect(getEffectiveSfxGain(muted)).toBe(0);
    expect(getEffectiveBgmGain(muted, 1)).toBe(0);
  });
});

describe('16-bit 芯片风 BGM 曲库与动态路由', () => {
  it('MIDI 音高换算精确且全部八首曲目结构完整无非法音符', () => {
    expect(midiToFreq(69)).toBeCloseTo(440, 4);
    expect(midiToFreq(60)).toBeCloseTo(261.6256, 3);
    expect(midiToFreq(81)).toBeCloseTo(880, 4);

    expect(BGM_TRACK_ORDER).toEqual([
      'title',
      'living',
      'balcony',
      'study',
      'greenhouse',
      'cafe',
      'onsen',
      'boss',
    ]);
    for (const id of BGM_TRACK_ORDER) {
      const def = BGM_TRACKS[id];
      expect(def.id).toBe(id);
      expect(def.title.length).toBeGreaterThan(0);
      // 雨夜拿铁为 96 BPM 舒缓 Lo-fi 芯片风，下限调整为 90
      expect(def.bpm).toBeGreaterThanOrEqual(90);
      expect(def.bpm).toBeLessThanOrEqual(170);
      expect(def.steps).toBe(BGM_STEP_COUNT);
      expect(def.lead.length).toBe(BGM_STEP_COUNT);
      expect(def.leadDur.length).toBe(BGM_STEP_COUNT);
      expect(def.arp.length).toBe(BGM_STEP_COUNT);
      expect(def.bass.length).toBe(BGM_STEP_COUNT);
      expect(def.drum.length).toBe(BGM_STEP_COUNT);

      // 确保四声部都有实际发声内容且频率处于人耳舒适区间
      expect(def.lead.some((n) => n !== null)).toBe(true);
      expect(def.arp.some((n) => n !== null)).toBe(true);
      expect(def.bass.some((n) => n !== null)).toBe(true);
      expect(def.drum.some((d) => d !== null)).toBe(true);

      for (const note of [...def.lead, ...def.arp, ...def.bass]) {
        if (note === null) continue;
        expect(Number.isFinite(note)).toBe(true);
        const freq = midiToFreq(note);
        expect(freq).toBeGreaterThanOrEqual(65);
        expect(freq).toBeLessThanOrEqual(1600);
      }
    }
  });

  it('根据场景主题、Boss 一/二阶段、子弹时间与界面状态动态切曲', () => {
    const state = createGameState(undefined, 123);
    expect(resolveBgmTrack(state)).toMatchObject({ track: 'title', playbackRate: 1, duckFactor: 1 });

    // 开战分别切换午后客厅 / 暮光阳台 / 深夜书房 / 暖阳温室
    startNewGame(state, 'haru');
    state.arenaTheme = 'living';
    expect(resolveBgmTrack(state).track).toBe('living');
    state.arenaTheme = 'balcony';
    expect(resolveBgmTrack(state).track).toBe('balcony');
    state.arenaTheme = 'study';
    expect(resolveBgmTrack(state).track).toBe('study');
    state.arenaTheme = 'greenhouse';
    expect(resolveBgmTrack(state).track).toBe('greenhouse');
    state.arenaTheme = 'cafe';
    const cafeDir = resolveBgmTrack(state);
    expect(cafeDir.track).toBe('cafe');
    expect(cafeDir.filterCutoff).toBe(3400);
    state.arenaTheme = 'onsen';
    const onsenDir = resolveBgmTrack(state);
    expect(onsenDir.track).toBe('onsen');
    expect(onsenDir.filterCutoff).toBe(5200);

    // 子弹时间触发减速与柔和闷音滤波
    state.bulletTimeTimer = 0.8;
    const slow = resolveBgmTrack(state);
    expect(slow.playbackRate).toBeCloseTo(0.78, 3);
    expect(slow.filterCutoff).toBeLessThan(2000);
    state.bulletTimeTimer = 0;

    // 暂停与选卡压低 BGM 音量让位界面
    state.phase = 'paused';
    expect(resolveBgmTrack(state).duckFactor).toBeCloseTo(0.28, 3);
    state.phase = 'upgrade';
    expect(resolveBgmTrack(state).duckFactor).toBeCloseTo(0.55, 3);

    // 登场 Boss 自动切换 Boss 战曲目，二阶段进一步提速
    state.phase = 'playing';
    const boss = spawnEnemy(state, 'boss_vacuum_golem', { x: 240, y: 120 });
    boss.bossPhase = 1;
    expect(resolveBgmTrack(state)).toMatchObject({ track: 'boss', playbackRate: 1 });
    boss.bossPhase = 2;
    expect(resolveBgmTrack(state)).toMatchObject({ track: 'boss', playbackRate: 1.09 });

    // 结算界面切回舒缓降速版序曲
    state.phase = 'gameover';
    const over = resolveBgmTrack(state);
    expect(over.track).toBe('title');
    expect(over.playbackRate).toBeLessThan(1);
    expect(over.duckFactor).toBeLessThan(0.5);
  });
});
