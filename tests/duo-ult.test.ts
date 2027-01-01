import { describe, expect, it } from 'vitest';
import {
  computeCometDropTargets,
  formatDuoUltBanner,
  resolveDuoUltVariant,
} from '../src/game/duo-ult';
import {
  castDuoUlt,
  createEmptyInput,
  createGameState,
  setCoopEnabled,
  spawnEnemy,
  spawnPickup,
  startNewGame,
  tickGame,
  triggerCatSwap,
} from '../src/game/simulation';
import type { GameState, InputState } from '../src/game/types';

/** 按固定 60fps 推进指定秒数 */
function advance(state: GameState, seconds: number, inputBuilder?: (i: number) => InputState): void {
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i++) {
    tickGame(state, inputBuilder ? inputBuilder(i) : createEmptyInput(), 1 / 60);
  }
}

describe('duo ult 双猫合体连携技双变体（银霜彗星破甲阵 / 金鬃万象狮吼潮）', () => {
  it('纯逻辑变体映射、横幅文案与彗星落点锁定算法准确可靠', () => {
    expect(resolveDuoUltVariant('haru')).toBe('haru_comet');
    expect(resolveDuoUltVariant('chuyi')).toBe('chuyi_roar');
    expect(formatDuoUltBanner('haru_comet', false)).toBe('银霜彗星破甲阵!');
    expect(formatDuoUltBanner('haru_comet', true)).toBe('双人共鸣 · 银霜彗星破甲阵!');
    expect(formatDuoUltBanner('chuyi_roar', false)).toBe('金鬃万象狮吼潮!');
    expect(formatDuoUltBanner('chuyi_roar', true)).toBe('双人共鸣 · 金鬃万象狮吼潮!');

    // 阵内仅有 1 名存活敌人时优先锁定，余下 2 枚以三角阵位补齐
    const targets = computeCometDropTargets(
      240,
      160,
      0,
      [
        { x: 260, y: 162, hp: 50 },
        { x: 250, y: 158, hp: 0 }, // 阵亡忽略
        { x: 420, y: 160, hp: 50 }, // 阵外忽略
      ],
      132,
    );
    expect(targets).toHaveLength(3);
    expect(targets[0]).toEqual({ x: 260, y: 162 });
    expect(Math.hypot(targets[1].x - 240, targets[1].y - 160)).toBeGreaterThan(20);
    expect(Math.hypot(targets[2].x - 240, targets[2].y - 160)).toBeGreaterThan(20);
  });

  it('切换援护、拾取罐头与清波均会积累协同值，且受双猫默契词条加成', () => {
    const state = createGameState(undefined, 808);
    startNewGame(state, 'haru');
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    const startSyn = state.player.synergy;
    expect(startSyn).toBe(25);

    // 主动切换援护增加协同值
    expect(triggerCatSwap(state, false)).toBe(true);
    expect(state.player.synergy).toBe(startSyn + 18);

    // 切换援护赋予 Chuyi 短时猫薄荷疾步（1.25x 协同），叠加双猫默契（1.6x 协同）后拾取罐头
    // 在场放置一名存活敌人避免空波次立即触发清波加协同
    spawnEnemy(state, 'robovac', { x: state.player.x + 120, y: state.player.y });
    state.upgrades.duo_bond = 2; // synergyGainMult = 1.6
    const beforeCan = state.player.synergy;
    spawnPickup(state, 'can', state.player.x + 2, state.player.y);
    advance(state, 0.05);
    expect(state.player.synergy).toBeCloseTo(beforeCan + 14 * 1.25 * 1.6, 2);

    // 协同未满时无法释放合体技
    expect(castDuoUlt(state)).toBe(false);
    expect(state.duoUlt.active).toBe(false);
  });

  it('Haru 主导释放「银霜彗星破甲阵」会展开八角阵、砸落彗星、清弹并施加寒霜与破甲易伤', () => {
    const state = createGameState(undefined, 909);
    startNewGame(state, 'haru');
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.player.roster.haru.hp = 90;
    state.player.roster.chuyi.hp = 60;
    state.player.synergy = state.player.maxSynergy;

    const e1 = spawnEnemy(state, 'boss_robovac', { x: state.player.x + 48, y: state.player.y });
    const e2 = spawnEnemy(state, 'yarn', { x: state.player.x - 42, y: state.player.y + 8 });
    const e1StartHp = e1.hp;
    const e2StartHp = e2.hp;
    const startScore = state.score;

    // 放置 1 枚阵内敌方弹幕与 1 枚阵外敌方弹幕，验证破甲阵仅清除 132px 阵内弹幕
    const innerOrbId = state.nextEntityId++;
    const outerOrbId = state.nextEntityId++;
    state.enemyOrbs.push(
      {
        id: innerOrbId,
        kind: 'static_orb',
        x: state.player.x + 60,
        y: state.player.y,
        vx: 0,
        vy: 0,
        radius: 5,
        damage: 8,
        life: 5,
        maxLife: 5,
      },
      {
        id: outerOrbId,
        kind: 'static_orb',
        x: state.player.x + 170,
        y: state.player.y,
        vx: 0,
        vy: 0,
        radius: 5,
        damage: 8,
        life: 5,
        maxLife: 5,
      },
    );

    // 通过输入按键 F 触发合体技
    tickGame(
      state,
      { ...createEmptyInput(), aimX: e1.x, aimY: e1.y, hasAim: true, duoUltPressed: true },
      1 / 60,
    );
    expect(state.duoUlt.active).toBe(true);
    expect(state.duoUlt.reviveMode).toBe(false);
    expect(state.duoUlt.variant).toBe('haru_comet');
    expect(state.duoUlt.leadCat).toBe('haru');
    expect(state.bannerText).toBe('银霜彗星破甲阵!');
    expect(state.player.synergy).toBe(0);
    expect(state.audioEvents.some((e) => e.type === 'duo_start')).toBe(true);

    // 推进至终章共鸣拍爆发瞬间（含顿帧），验证破甲阵专属音效、粒子、弹幕清除与 Boss 破甲减速
    advance(state, 1.0);
    expect(state.audioEvents.some((e) => e.type === 'slam_haru')).toBe(true);
    expect(state.audioEvents.some((e) => e.type === 'roar_chuyi')).toBe(true);
    expect(state.audioEvents.some((e) => e.type === 'duo_finale')).toBe(true);
    expect(state.audioEvents.some((e) => e.type === 'duo_comet_matrix')).toBe(true);
    expect(state.particles.some((pt) => pt.kind === 'duo_ring')).toBe(true);
    expect(state.particles.some((pt) => pt.kind === 'frost_matrix')).toBe(true);
    expect(state.particles.some((pt) => pt.kind === 'comet_drop')).toBe(true);
    expect(state.projectiles.some((pr) => pr.kind === 'duo_wave') || e1.hp <= 0 || e2.hp <= 0).toBe(true);
    expect(state.enemyOrbs.some((o) => o.id === innerOrbId)).toBe(false);
    expect(state.enemyOrbs.some((o) => o.id === outerOrbId)).toBe(true);
    expect(e1.frostTimer).toBeGreaterThan(2);
    expect(e1.armorBreakTimer ?? 0).toBeGreaterThan(3);

    // 继续推进至演出完全结束，确认状态复原、双猫各回血 +10 且敌人受重创
    advance(state, 0.7);
    expect(state.duoUlt.active).toBe(false);
    expect(state.player.roster.haru.hp).toBeGreaterThanOrEqual(100);
    expect(state.player.roster.chuyi.hp).toBeGreaterThanOrEqual(70);
    expect(e1.hp).toBeLessThan(e1StartHp);
    expect(e2.hp).toBeLessThan(e2StartHp);
    expect(state.score).toBeGreaterThanOrEqual(startScore + 120);

    // 验证破甲易伤（+25%）对后续普攻真实生效
    const p1 = state.player;
    const intact = spawnEnemy(state, 'boss_robovac', { x: 380, y: 180 });
    intact.hp = 500;
    intact.maxHp = 500;
    intact.armorBreakTimer = 0;
    const broken = spawnEnemy(state, 'boss_robovac', { x: p1.x + 22, y: p1.y });
    broken.hp = 500;
    broken.maxHp = 500;
    broken.armorBreakTimer = 3.0;
    broken.armorBreakRatio = 0.25;
    tickGame(
      state,
      { ...createEmptyInput(), aimX: broken.x, aimY: broken.y, hasAim: true, attackPressed: true },
      1 / 60,
    );
    advance(state, 0.12);
    const brokenDmg = 500 - broken.hp;
    // 把未破甲 Boss 移到相同贴身位置比较单次一阶普攻（18 * 1.25 ≈ 23，对比未破甲 18）
    expect(brokenDmg).toBeGreaterThanOrEqual(22);
    expect(intact.hp).toBe(500);
  });

  it('Chuyi 主导释放「金鬃万象狮吼潮」会掀起三层声浪、额外正面狮吼波、挂灼烧并提神加速', () => {
    const state = createGameState(undefined, 919);
    startNewGame(state, 'chuyi');
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.player.catnipTimer = 0.5;
    state.player.synergy = state.player.maxSynergy;

    const e1 = spawnEnemy(state, 'boss_robovac', { x: state.player.x + 88, y: state.player.y });
    const e1StartHp = e1.hp;
    // 在 148px 处放置弹幕（超出破甲阵 132px，但仍在狮吼潮 156px 清弹范围内）
    const roarOrbId = state.nextEntityId++;
    state.enemyOrbs.push({
      id: roarOrbId,
      kind: 'plasma_orb',
      x: state.player.x + 148,
      y: state.player.y,
      vx: 0,
      vy: 0,
      radius: 5,
      damage: 8,
      life: 5,
      maxLife: 5,
    });

    tickGame(
      state,
      { ...createEmptyInput(), aimX: e1.x, aimY: e1.y, hasAim: true, duoUltPressed: true },
      1 / 60,
    );
    expect(state.duoUlt.variant).toBe('chuyi_roar');
    expect(state.duoUlt.leadCat).toBe('chuyi');
    expect(state.bannerText).toBe('金鬃万象狮吼潮!');

    advance(state, 1.0);
    expect(state.audioEvents.some((e) => e.type === 'duo_roar_tide')).toBe(true);
    expect(state.particles.filter((pt) => pt.kind === 'roar_tide').length).toBeGreaterThanOrEqual(3);
    expect(state.projectiles.some((pr) => pr.kind === 'roarwave')).toBe(true);
    expect(state.enemyOrbs.some((o) => o.id === roarOrbId)).toBe(false);
    expect(e1.burnTimer).toBeGreaterThan(1.5);
    expect(state.player.catnipTimer).toBeGreaterThan(2.5);
    expect(e1.hp).toBeLessThan(e1StartHp);

    // 验证不会缩短已有更长的猫薄荷增益
    advance(state, 0.7);
    expect(state.duoUlt.active).toBe(false);
    state.player.catnipTimer = 6.5;
    state.player.synergy = state.player.maxSynergy;
    castDuoUlt(state);
    advance(state, 1.2);
    expect(state.player.catnipTimer).toBeGreaterThan(5.0);
  });

  it('双人同屏合作模式下由收尾合拍方决定双人共鸣的终结变体', () => {
    const state = createGameState(undefined, 929);
    setCoopEnabled(state, true);
    startNewGame(state, 'haru');
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.player.synergy = state.player.maxSynergy;

    // P1 先按，P2 后按合拍 -> Chuyi 主导「双人共鸣 · 金鬃万象狮吼潮!」
    expect(castDuoUlt(state, 'p1')).toBe(false);
    expect(castDuoUlt(state, 'p2')).toBe(true);
    expect(state.duoUlt.coopResonance).toBe(true);
    expect(state.duoUlt.variant).toBe('chuyi_roar');
    expect(state.bannerText).toBe('双人共鸣 · 金鬃万象狮吼潮!');

    // 收招后再测 P2 先按，P1 后按合拍 -> Haru 主导「双人共鸣 · 银霜彗星破甲阵!」
    advance(state, 1.8);
    state.player.synergy = state.player.maxSynergy;
    expect(castDuoUlt(state, 'p2')).toBe(false);
    expect(castDuoUlt(state, 'p1')).toBe(true);
    expect(state.duoUlt.coopResonance).toBe(true);
    expect(state.duoUlt.variant).toBe('haru_comet');
    expect(state.bannerText).toBe('双人共鸣 · 银霜彗星破甲阵!');
  });

  it('伙伴倒下时满协同释放会触发绝境「羁绊唤醒」复活伙伴并震退敌人', () => {
    const state = createGameState(undefined, 1010);
    startNewGame(state, 'haru');
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.player.roster.chuyi.fainted = true;
    state.player.roster.chuyi.hp = 0;
    state.player.synergy = state.player.maxSynergy;

    const enemy = spawnEnemy(state, 'robovac', { x: state.player.x + 30, y: state.player.y });
    const startHp = enemy.hp;

    expect(castDuoUlt(state)).toBe(true);
    expect(state.duoUlt.active).toBe(true);
    expect(state.duoUlt.reviveMode).toBe(true);
    expect(state.player.roster.chuyi.fainted).toBe(false);
    expect(state.player.roster.chuyi.hp).toBe(Math.round(state.player.roster.chuyi.maxHp * 0.4));
    expect(state.audioEvents.some((e) => e.type === 'duo_revive')).toBe(true);

    // 先检查 0.45s 苏醒震波爆发瞬间
    advance(state, 0.45);
    expect(state.particles.some((pt) => pt.kind === 'duo_ring')).toBe(true);
    expect(enemy.hp).toBeLessThan(startHp);

    // 再推进至收招完毕
    advance(state, 0.65);
    expect(state.duoUlt.active).toBe(false);
  });

  it('演出中心坐标会被安全钳制在竞技场地板内，避免双猫穿出墙外', () => {
    const state = createGameState(undefined, 1111);
    startNewGame(state, 'chuyi');
    state.player.x = 30;
    state.player.y = 70;
    state.player.synergy = state.player.maxSynergy;

    expect(castDuoUlt(state)).toBe(true);
    expect(state.duoUlt.haruX).toBeGreaterThanOrEqual(24);
    expect(state.duoUlt.chuyiX).toBeGreaterThanOrEqual(24);
    expect(state.duoUlt.centerY).toBeGreaterThanOrEqual(88);
  });
});
