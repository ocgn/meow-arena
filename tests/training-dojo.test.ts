import { describe, expect, it } from 'vitest';
import { resolveBgmTrack } from '../src/audio/bgm-patterns';
import { CHARGE_MAX_TIME } from '../src/game/characters';
import {
  createEmptyInput,
  createGameState,
  resetTrainingDojo,
  returnToTitle,
  selectStartTheme,
  startTrainingDojo,
  tickGame,
  toggleTrainingAutoRefill,
  toggleTrainingSparring,
  triggerCatSwap,
  castDuoUlt,
} from '../src/game/simulation';
import { TRAINING_DRILL_ORDER } from '../src/game/training';
import type { GameState, InputState } from '../src/game/types';

/** 按固定 60fps 推进指定秒数 */
function advance(state: GameState, seconds: number, inputBuilder?: (i: number) => InputState): void {
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i++) {
    tickGame(state, inputBuilder ? inputBuilder(i) : createEmptyInput(), 1 / 60);
  }
}

describe('招式训练木桩房（Training Dojo）', () => {
  it('进入与演练全程严格隔离最高分、猫罐头、生涯统计、图鉴与历史战报', () => {
    const state = createGameState({ bestScore: 1200, bestWave: 5, bestCombo: 18 }, 2027);
    selectStartTheme(state, 'balcony');
    const prevMeta = JSON.stringify(state.meta);
    const prevHigh = JSON.stringify(state.highScore);
    const prevModes = JSON.stringify(state.modeRecords);
    const prevDaily = JSON.stringify(state.dailyRecord);

    startTrainingDojo(state, 'haru');
    expect(state.phase).toBe('playing');
    expect(state.training.active).toBe(true);
    expect(state.arenaTheme).toBe('balcony');
    expect(state.trainingDummies).toHaveLength(2);
    expect(state.player.synergy).toBe(state.player.maxSynergy);
    expect(state.player.roster.haru.energy).toBe(state.player.roster.haru.maxEnergy);

    // 确认 BGM 路由进入舒缓场景曲（0.96 倍率）
    const bgm = resolveBgmTrack(state);
    expect(bgm.track).toBe('balcony');
    expect(bgm.playbackRate).toBe(0.96);

    // 贴近左侧稻草木桩并完整打出三段连招
    const straw = state.trainingDummies.find((d) => d.kind === 'straw')!;
    state.player.x = straw.homeX + 34;
    state.player.y = straw.homeY;
    advance(state, 1.0, (i) => ({
      ...createEmptyInput(),
      attackPressed: i % 10 === 0,
      attackHeld: true,
      hasAim: true,
      aimX: straw.homeX,
      aimY: straw.homeY,
    }));

    expect(state.training.sessionHits).toBeGreaterThanOrEqual(3);
    expect(state.training.peakHit).toBeGreaterThan(0);
    expect(state.training.currentDps).toBeGreaterThan(0);
    expect(state.training.completedDrills).toContain('combo3');
    expect(straw.hp).toBe(straw.maxHp);

    // 切换援护 + 释放双猫合体
    state.player.swapCooldown = 0;
    expect(triggerCatSwap(state)).toBe(true);
    expect(state.training.completedDrills).toContain('swap_assist');
    state.player.synergy = state.player.maxSynergy;
    expect(castDuoUlt(state)).toBe(true);
    expect(state.training.completedDrills).toContain('duo_ult');
    advance(state, 1.4);

    // 严格核对零污染
    expect(JSON.stringify(state.meta)).toBe(prevMeta);
    expect(JSON.stringify(state.highScore)).toBe(prevHigh);
    expect(JSON.stringify(state.modeRecords)).toBe(prevModes);
    expect(JSON.stringify(state.dailyRecord)).toBe(prevDaily);
    expect(state.battleHistory).toHaveLength(0);
    expect(state.score).toBe(0);
    expect(state.kills).toBe(0);
    expect(state.runDuration).toBe(0);
    expect(state.perfectDodges).toBe(0);
    expect(state.runStats.damageByCat.haru).toBe(0);
    expect(state.runStats.damageByCat.chuyi).toBe(0);

    // 停手超过 3 秒后实时 DPS 自动回落归零
    advance(state, 3.6);
    expect(state.training.currentDps).toBe(0);

    returnToTitle(state);
    expect(state.phase).toBe('title');
    expect(state.training.active).toBe(false);
    expect(state.trainingDummies).toHaveLength(0);
  });

  it('演武木桩支持预警软球、完美闪避子弹时间点亮，且受击最低保留 1 HP 永不判负', () => {
    const state = createGameState(undefined, 2028);
    startTrainingDojo(state, 'haru');
    const sparring = state.trainingDummies.find((d) => d.kind === 'sparring')!;
    expect(sparring).toBeDefined();

    // 推进等待演武桩发出预警并射出软球
    advance(state, 2.3);
    expect(state.enemyOrbs.length).toBeGreaterThanOrEqual(1);

    // 在软球即将擦身时触发闪避 -> 应触发子弹时间并点亮 perfect_dodge
    const orb = state.enemyOrbs[0];
    state.player.x = orb.x - 10;
    state.player.y = orb.y + 2;
    state.player.dodgeCooldown = 0;
    state.player.invulnTimer = 0;
    advance(state, 0.1, (i) => ({
      ...createEmptyInput(),
      dodgePressed: i === 0,
      hasAim: true,
      aimX: orb.x,
      aimY: orb.y,
    }));
    expect(state.bulletTimeTimer).toBeGreaterThan(0);
    expect(state.training.perfectDodgeCount).toBe(1);
    expect(state.training.completedDrills).toContain('perfect_dodge');
    expect(resolveBgmTrack(state).playbackRate).toBe(0.76);

    // 验证玩家残血吃演武软球最低停在 1 HP，绝不 gameover
    state.bulletTimeTimer = 0;
    state.player.invulnTimer = 0;
    state.player.dodgeTimer = 0;
    state.player.hurtTimer = 0;
    state.player.shieldCharges = 0;
    state.player.roster.haru.hp = 3;
    state.enemyOrbs = [
      {
        id: 999,
        kind: 'static_orb',
        x: state.player.x,
        y: state.player.y - 2,
        vx: 0,
        vy: 0,
        radius: 6,
        damage: 25,
        life: 1,
        maxLife: 1,
      },
    ];
    advance(state, 0.05);
    expect(state.phase).toBe('playing');
    expect(state.player.roster.haru.hp).toBe(1);
    expect(state.player.roster.haru.fainted).toBe(false);

    // 硬直结束后应自动缓缓回血
    advance(state, 1.0);
    expect(state.player.roster.haru.hp).toBeGreaterThan(1);
  });

  it('支持二阶蓄力重击检核、五招全精通反馈、演武弹球/满能开关与一键重置', () => {
    const state = createGameState(undefined, 2029);
    startTrainingDojo(state, 'chuyi');

    // Chuyi 按住蓄力满二阶并松开释放彗星毛球炮 -> 直接点亮 charge2
    advance(state, CHARGE_MAX_TIME + 0.08, () => ({
      ...createEmptyInput(),
      chargeHeld: true,
      hasAim: true,
      aimX: 152,
      aimY: 162,
    }));
    advance(state, 0.35);
    expect(state.training.completedDrills).toContain('charge2');

    // 完成全部 5 项招式触发庆祝横幅
    const straw = state.trainingDummies.find((d) => d.kind === 'straw')!;
    state.player.x = straw.homeX + 32;
    state.player.y = straw.homeY;
    advance(state, 0.8, (i) => ({
      ...createEmptyInput(),
      attackPressed: i % 8 === 0,
      attackHeld: true,
      hasAim: true,
      aimX: straw.homeX,
      aimY: straw.homeY,
    }));
    state.player.swapCooldown = 0;
    triggerCatSwap(state);
    state.player.synergy = state.player.maxSynergy;
    castDuoUlt(state);
    state.training.sparringEnabled = true;
    state.enemyOrbs = [
      {
        id: 777,
        kind: 'static_orb',
        x: state.player.x + 8,
        y: state.player.y - 2,
        vx: -20,
        vy: 0,
        radius: 5,
        damage: 6,
        life: 2,
        maxLife: 2,
      },
    ];
    state.player.dodgeCooldown = 0;
    state.duoUlt.active = false;
    advance(state, 0.1, (i) => ({
      ...createEmptyInput(),
      dodgePressed: i === 0,
    }));
    expect(state.training.completedDrills.length).toBe(TRAINING_DRILL_ORDER.length);
    expect(state.bannerText).toContain('五招精通');

    // 关闭演武弹球会清空场上软球；关闭自动满能不会强行拉满能量
    expect(toggleTrainingSparring(state)).toBe(false);
    expect(state.enemyOrbs).toHaveLength(0);
    expect(toggleTrainingAutoRefill(state)).toBe(false);
    state.player.roster[state.player.activeCat].energy = 10;
    advance(state, 0.2);
    expect(state.player.roster[state.player.activeCat].energy).toBeLessThan(state.player.roster[state.player.activeCat].maxEnergy);

    // 重置统计保留开关偏好并清空招式与 DPS
    resetTrainingDojo(state);
    expect(state.training.sparringEnabled).toBe(false);
    expect(state.training.autoRefill).toBe(false);
    expect(state.training.completedDrills).toHaveLength(0);
    expect(state.training.sessionHits).toBe(0);
    expect(state.training.peakHit).toBe(0);
    expect(state.training.currentDps).toBe(0);
  });
});
