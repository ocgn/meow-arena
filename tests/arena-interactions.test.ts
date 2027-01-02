import { describe, expect, it } from 'vitest';
import {
  BOX_SLOTS,
  createInitialObstacles,
  getSlotObstacleKind,
  replenishBoxes,
  syncThemeObstacles,
} from '../src/game/arena';
import {
  chooseUpgrade,
  createEmptyInput,
  createGameState,
  returnToTitle,
  selectStartMode,
  selectStartTheme,
  spawnEnemy,
  startNewGame,
  tickGame,
} from '../src/game/simulation';

/** 推进游戏世界指定秒数 */
function advance(state: ReturnType<typeof createGameState>, seconds: number): void {
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i++) {
    tickGame(state, createEmptyInput(), 1 / 60);
  }
}

describe('五套竞技场可破坏与动态环境互动', () => {
  it('五套主题槽位映射正确：客厅全纸箱、阳台含陶花盆、书房含小书堆、温室含青釉盆栽、咖啡角含陶瓷马克杯', () => {
    expect(BOX_SLOTS.map((_, i) => getSlotObstacleKind('living', i))).toEqual([
      'box',
      'box',
      'box',
      'box',
    ]);
    expect(BOX_SLOTS.map((_, i) => getSlotObstacleKind('balcony', i))).toEqual([
      'box',
      'box',
      'planter',
      'planter',
    ]);
    expect(BOX_SLOTS.map((_, i) => getSlotObstacleKind('study', i))).toEqual([
      'box',
      'box',
      'bookStack',
      'bookStack',
    ]);
    expect(BOX_SLOTS.map((_, i) => getSlotObstacleKind('greenhouse', i))).toEqual([
      'box',
      'box',
      'greenhousePot',
      'greenhousePot',
    ]);
    expect(BOX_SLOTS.map((_, i) => getSlotObstacleKind('cafe', i))).toEqual([
      'box',
      'box',
      'cafeMug',
      'cafeMug',
    ]);
    expect(BOX_SLOTS.map((_, i) => getSlotObstacleKind('onsen', i))).toEqual([
      'box',
      'box',
      'onsenTub',
      'onsenTub',
    ]);

    let id = 1;
    const studyObs = createInitialObstacles(() => id++, 'study');
    expect(studyObs.filter((o) => o.kind === 'catTower')).toHaveLength(1);
    expect(studyObs.filter((o) => o.kind === 'box')).toHaveLength(2);
    expect(studyObs.filter((o) => o.kind === 'bookStack')).toHaveLength(2);
  });

  it('标题页切换主题与模式会实时同步下排互动道具并在开局/返回后保留', () => {
    const state = createGameState(undefined, 101);
    expect(state.obstacles.filter((o) => o.kind === 'box')).toHaveLength(4);

    selectStartTheme(state, 'study');
    expect(state.obstacles.filter((o) => o.kind === 'bookStack')).toHaveLength(2);
    expect(state.obstacles.filter((o) => o.kind === 'planter')).toHaveLength(0);

    // 切换 Boss 连战时预览锁定至午后客厅，下排同步切回纸箱
    selectStartMode(state, 'boss_rush');
    expect(state.arenaTheme).toBe('living');
    expect(state.obstacles.filter((o) => o.kind === 'box')).toHaveLength(4);

    // 切回无尽模式并选择暮光阳台开局，生成陶花盆
    selectStartMode(state, 'endless');
    selectStartTheme(state, 'balcony');
    startNewGame(state, 'chuyi');
    expect(state.arenaTheme).toBe('balcony');
    expect(state.obstacles.filter((o) => o.kind === 'planter')).toHaveLength(2);

    // 返回标题界面保持所选主题与花盆道具
    returnToTitle(state);
    expect(state.obstacles.filter((o) => o.kind === 'planter')).toHaveLength(2);
  });

  it('第 5 波切入暮光阳台、第 10 波切入深夜书房自动替换下排可破坏道具', () => {
    const state = createGameState(undefined, 202);
    startNewGame(state, 'haru');
    state.wave = 5;
    state.arenaTheme = 'living';
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.enemies = [];

    advance(state, 1.5);
    expect(state.phase).toBe('upgrade');
    expect(chooseUpgrade(state, state.upgradeChoices[0])).toBe(true);
    expect(state.arenaTheme).toBe('balcony');
    expect(state.obstacles.filter((o) => o.kind === 'planter')).toHaveLength(2);

    // 模拟下排花盆被击碎后执行补充，应仍按当前主题补出陶花盆
    state.obstacles = state.obstacles.filter((o) => o.kind !== 'planter');
    state.player.x = 240;
    state.player.y = 140;
    replenishBoxes(state);
    expect(state.obstacles.filter((o) => o.kind === 'planter')).toHaveLength(2);

    // 直接切换至深夜书房同步为小书堆
    syncThemeObstacles(state, 'study');
    expect(state.obstacles.filter((o) => o.kind === 'bookStack')).toHaveLength(2);
    expect(state.obstacles.filter((o) => o.kind === 'planter')).toHaveLength(0);
  });

  it('书房小书堆支持跑动轻推晃动、闪避撞倒掀翻书浪伤害敌方并计入拆箱成就统计', () => {
    const state = createGameState(undefined, 303);
    selectStartTheme(state, 'study');
    startNewGame(state, 'haru');
    state.pendingSpawns = [];
    state.waveState = 'fighting';

    const book = state.obstacles.find((o) => o.kind === 'bookStack')!;
    const enemy = spawnEnemy(state, 'mouse', { x: book.x + 28, y: book.y });
    const startEnemyHp = enemy.hp;
    const startScore = state.score;

    // 1. 闪避撞向书堆 -> 立即推倒触发 book_topple 音效、paper_leaf 粒子与书浪伤害
    state.player.x = book.x - 20;
    state.player.y = book.y;
    state.player.dodgeTimer = 0.2;
    state.player.dodgeDirX = 1;
    state.player.dodgeDirY = 0;
    state.audioEvents = [];

    const input = createEmptyInput();
    input.moveX = 1;
    tickGame(state, input, 1 / 60);

    expect(state.obstacles.some((o) => o.id === book.id)).toBe(false);
    expect(state.audioEvents.some((e) => e.type === 'book_topple')).toBe(true);
    expect(state.particles.some((pt) => pt.kind === 'paper_leaf')).toBe(true);
    expect(enemy.hp).toBeLessThan(startEnemyHp);
    expect(state.score).toBeGreaterThanOrEqual(startScore + 50);
    expect(state.meta.stats.totalBoxesBroken).toBe(1);
  });

  it('书房跑动轻蹭小书堆仅触发摇晃与散落书页，不会误毁掩体', () => {
    const state = createGameState(undefined, 404);
    selectStartTheme(state, 'study');
    startNewGame(state, 'chuyi');
    state.pendingSpawns = [];
    state.waveState = 'fighting';

    const book = state.obstacles.find((o) => o.kind === 'bookStack')!;
    const startHp = book.hp;
    state.player.x = book.x - 20;
    state.player.y = book.y;
    state.player.vx = 110;
    state.player.vy = 0;
    state.particles = [];

    const input = createEmptyInput();
    input.moveX = 1;
    tickGame(state, input, 1 / 60);

    expect(book.hp).toBe(startHp);
    expect(book.wobbleTimer ?? 0).toBeGreaterThan(0);
    expect(state.particles.some((pt) => pt.kind === 'paper_leaf')).toBe(true);
  });

  it('阳台陶花盆被闪避/重击击碎时播放 planter_break 音效并飞散花瓣粒子与补给', () => {
    const state = createGameState(undefined, 505);
    selectStartTheme(state, 'balcony');
    startNewGame(state, 'chuyi');
    state.pendingSpawns = [];
    state.waveState = 'fighting';

    const planter = state.obstacles.find((o) => o.kind === 'planter')!;
    state.player.x = planter.x - 20;
    state.player.y = planter.y;
    state.player.dodgeTimer = 0.2;
    state.player.dodgeDirX = 1;
    state.player.dodgeDirY = 0;
    state.audioEvents = [];
    state.particles = [];
    state.pickups = [];

    const input = createEmptyInput();
    input.moveX = 1;
    tickGame(state, input, 1 / 60);
    // 24 HP 花盆首撞 18 伤进入裂纹破损态，冷却结束再撞一次彻底碎裂
    expect(planter.hp).toBeLessThan(planter.maxHp);
    expect(planter.hp).toBeGreaterThan(0);
    expect(state.particles.some((pt) => pt.kind === 'petal')).toBe(true);

    planter.pushCooldown = 0;
    state.player.x = planter.x - 20;
    state.player.y = planter.y;
    state.player.dodgeTimer = 0.2;
    tickGame(state, input, 1 / 60);

    expect(state.obstacles.some((o) => o.id === planter.id)).toBe(false);
    expect(state.audioEvents.some((e) => e.type === 'planter_break')).toBe(true);
    // 冲刺撞碎花盆后会立即生成补给（若恰好落在拾取半径内则被玩家当帧拾取）
    const gotPickupEvent = state.audioEvents.some((e) => e.type.startsWith('pickup_'));
    expect(state.pickups.length >= 1 || gotPickupEvent).toBe(true);
    expect(state.meta.stats.totalBoxesBroken).toBe(1);
  });

  it('温室青釉盆栽跑动轻蹭仅摇晃飘瓣，闪避击碎触发 pot_shatter、花露回血与补给掉落', () => {
    const state = createGameState(undefined, 606);
    selectStartTheme(state, 'greenhouse');
    startNewGame(state, 'haru');
    state.pendingSpawns = [];
    state.waveState = 'fighting';

    const pot = state.obstacles.find((o) => o.kind === 'greenhousePot')!;
    const startHp = pot.hp;
    // 跑动轻蹭：仅轻晃并飘出 petal 花瓣，不扣耐久
    state.player.x = pot.x - 20;
    state.player.y = pot.y;
    state.player.vx = 110;
    state.player.vy = 0;
    state.particles = [];
    const input = createEmptyInput();
    input.moveX = 1;
    tickGame(state, input, 1 / 60);
    expect(pot.hp).toBe(startHp);
    expect(pot.wobbleTimer ?? 0).toBeGreaterThan(0);
    expect(state.particles.some((pt) => pt.kind === 'petal')).toBe(true);

    // 压低当前猫血量以验证花露微疗 +6 HP
    const haruVital = state.player.roster.haru;
    haruVital.hp = haruVital.maxHp - 20;

    // 连续两次闪避撞碎 26 HP 青釉盆栽
    pot.pushCooldown = 0;
    state.player.x = pot.x - 20;
    state.player.y = pot.y;
    state.player.dodgeTimer = 0.2;
    state.player.dodgeDirX = 1;
    state.player.dodgeDirY = 0;
    tickGame(state, input, 1 / 60);
    expect(pot.hp).toBe(8);

    pot.pushCooldown = 0;
    state.audioEvents = [];
    state.pickups = [];
    state.player.x = pot.x - 20;
    state.player.y = pot.y;
    state.player.dodgeTimer = 0.2;
    tickGame(state, input, 1 / 60);

    expect(state.obstacles.some((o) => o.id === pot.id)).toBe(false);
    expect(state.audioEvents.some((e) => e.type === 'pot_shatter')).toBe(true);
    expect(haruVital.hp).toBeGreaterThanOrEqual(haruVital.maxHp - 14);
    expect(state.meta.stats.totalBoxesBroken).toBe(1);
    const gotPickupEvent = state.audioEvents.some((e) => e.type.startsWith('pickup_'));
    expect(state.pickups.length >= 1 || gotPickupEvent).toBe(true);
  });

  it('雨夜咖啡陶瓷马克杯跑动轻蹭仅晃动冒热气，闪避击碎触发 mug_shatter、回能提神与补给掉落', () => {
    const state = createGameState(undefined, 707);
    selectStartTheme(state, 'cafe');
    startNewGame(state, 'chuyi');
    state.pendingSpawns = [];
    state.waveState = 'fighting';

    const mug = state.obstacles.find((o) => o.kind === 'cafeMug')!;
    const startHp = mug.hp;
    // 跑动轻蹭：仅轻晃并冒出 steam_puff 热气粒子，不扣耐久
    state.player.x = mug.x - 20;
    state.player.y = mug.y;
    state.player.vx = 110;
    state.player.vy = 0;
    state.particles = [];
    const input = createEmptyInput();
    input.moveX = 1;
    tickGame(state, input, 1 / 60);
    expect(mug.hp).toBe(startHp);
    expect(mug.wobbleTimer ?? 0).toBeGreaterThan(0);
    expect(state.particles.some((pt) => pt.kind === 'steam_puff')).toBe(true);

    // 压低当前猫能量以验证拿铁提神 +20 能量与猫薄荷加速
    const chuyiVital = state.player.roster.chuyi;
    chuyiVital.energy = 10;
    state.player.catnipTimer = 0;

    // 连续两次闪避撞碎 26 HP 陶瓷马克杯
    mug.pushCooldown = 0;
    state.player.x = mug.x - 20;
    state.player.y = mug.y;
    state.player.dodgeTimer = 0.2;
    state.player.dodgeDirX = 1;
    state.player.dodgeDirY = 0;
    tickGame(state, input, 1 / 60);
    expect(mug.hp).toBe(8);

    mug.pushCooldown = 0;
    state.audioEvents = [];
    state.pickups = [];
    state.player.x = mug.x - 20;
    state.player.y = mug.y;
    state.player.dodgeTimer = 0.2;
    tickGame(state, input, 1 / 60);

    expect(state.obstacles.some((o) => o.id === mug.id)).toBe(false);
    expect(state.audioEvents.some((e) => e.type === 'mug_shatter')).toBe(true);
    expect(chuyiVital.energy).toBeGreaterThanOrEqual(30);
    expect(state.player.catnipTimer).toBeGreaterThanOrEqual(1.9);
    expect(state.meta.stats.totalBoxesBroken).toBe(1);
    const gotPickupEvent = state.audioEvents.some((e) => e.type.startsWith('pickup_'));
    expect(state.pickups.length >= 1 || gotPickupEvent).toBe(true);
  });

  it('晴雪温泉桧木柚子汤桶轻蹭仅晃动冒热雾，闪避击碎触发 onsen_splash 与暖汤双效温补', () => {
    const state = createGameState(undefined, 808);
    selectStartTheme(state, 'onsen');
    startNewGame(state, 'haru');
    state.pendingSpawns = [];
    state.waveState = 'fighting';

    const tub = state.obstacles.find((o) => o.kind === 'onsenTub')!;
    const startHp = tub.hp;
    // 跑动轻蹭：轻晃并冒出 steam_puff 与水花粒子，不扣耐久
    state.player.x = tub.x - 20;
    state.player.y = tub.y;
    state.player.vx = 110;
    state.player.vy = 0;
    state.particles = [];
    const input = createEmptyInput();
    input.moveX = 1;
    tickGame(state, input, 1 / 60);
    expect(tub.hp).toBe(startHp);
    expect(tub.wobbleTimer ?? 0).toBeGreaterThan(0);
    expect(state.particles.some((pt) => pt.kind === 'steam_puff')).toBe(true);

    // 压低血量与能量以验证「暖汤驱寒」+4 HP、+12 能量与暖身提速
    const haruVital = state.player.roster.haru;
    haruVital.hp = Math.max(10, haruVital.maxHp - 20);
    const hpBefore = haruVital.hp;
    haruVital.energy = 10;
    state.player.catnipTimer = 0;

    // 连续两次闪避撞裂并击破 28 HP 温泉柚子木桶
    tub.pushCooldown = 0;
    state.player.x = tub.x - 20;
    state.player.y = tub.y;
    state.player.dodgeTimer = 0.2;
    state.player.dodgeDirX = 1;
    state.player.dodgeDirY = 0;
    tickGame(state, input, 1 / 60);
    expect(tub.hp).toBe(10);

    tub.pushCooldown = 0;
    state.audioEvents = [];
    state.pickups = [];
    state.player.x = tub.x - 20;
    state.player.y = tub.y;
    state.player.dodgeTimer = 0.2;
    tickGame(state, input, 1 / 60);

    expect(state.obstacles.some((o) => o.id === tub.id)).toBe(false);
    expect(state.audioEvents.some((e) => e.type === 'onsen_splash')).toBe(true);
    expect(haruVital.hp).toBeGreaterThanOrEqual(hpBefore + 4);
    expect(haruVital.energy).toBeGreaterThanOrEqual(22);
    expect(state.player.catnipTimer).toBeGreaterThanOrEqual(1.1);
    expect(state.meta.stats.totalBoxesBroken).toBe(1);
    const gotPickupEvent = state.audioEvents.some((e) => e.type.startsWith('pickup_'));
    expect(state.pickups.length >= 1 || gotPickupEvent).toBe(true);
  });
});
