import { describe, expect, it } from 'vitest';
import {
  BULLET_TIME_DURATION,
  CAT_CONFIGS,
  CHARGE_BASE_DAMAGE,
  PERFECT_DODGE_WINDOW,
  ULT_BASE_DAMAGE,
} from '../src/game/characters';
import { BOSS_CODEX_ORDER } from '../src/game/codex';
import { CHUYI_ROAR_MODS, HARU_COMET_MODS } from '../src/game/duo-ult';
import {
  BOSS_WEAKNESS_DEFS,
  BOSS_WEAKNESS_ORDER,
  CAT_SHEET_COLS,
  CAT_SHEET_ROWS,
  formatCatQuickStats,
  getBossWeaknessDef,
  getCatMoves,
  getMoveById,
  getMoveTotalDurationMs,
  MOVE_ENTRY_ORDER,
  resolveMoveFrameAtTime,
} from '../src/game/move-encyclopedia';

describe('招式百科纯逻辑模块（move-encyclopedia）', () => {
  it('双猫均提供完整 6 招且与 MOVE_ENTRY_ORDER 严格一致', () => {
    for (const catId of ['haru', 'chuyi'] as const) {
      const moves = getCatMoves(catId);
      expect(moves.map((m) => m.id)).toEqual([...MOVE_ENTRY_ORDER]);
      for (const m of moves) {
        expect(m.catId).toBe(catId);
        expect(m.name.trim().length).toBeGreaterThan(0);
        expect(m.summary.trim().length).toBeGreaterThan(0);
        expect(m.rhythmTip.trim().length).toBeGreaterThan(0);
        expect(m.chips.length).toBeGreaterThanOrEqual(2);
      }
      // 缺省回退至第一条
      expect(getMoveById(catId, 'combo_3').id).toBe('combo_3');
      expect(getMoveById(catId, 'duo_ult').isDuo).toBe(true);
    }
  });

  it('全部动作帧索引（含副猫合体帧）均落在精灵表合法范围内', () => {
    for (const catId of ['haru', 'chuyi'] as const) {
      const moves = getCatMoves(catId);
      for (const m of moves) {
        expect(m.frames.length).toBeGreaterThanOrEqual(3);
        expect(m.frames.some((f) => f.keyFrame)).toBe(true);
        for (const f of m.frames) {
          expect(f.row).toBeGreaterThanOrEqual(0);
          expect(f.row).toBeLessThan(CAT_SHEET_ROWS);
          expect(f.col).toBeGreaterThanOrEqual(0);
          expect(f.col).toBeLessThan(CAT_SHEET_COLS);
          expect(f.durationMs).toBeGreaterThan(0);
          expect(f.label.trim().length).toBeGreaterThan(0);
          if (f.partnerRow !== undefined) {
            expect(f.partnerRow).toBeGreaterThanOrEqual(0);
            expect(f.partnerRow).toBeLessThan(CAT_SHEET_ROWS);
          }
          if (f.partnerCol !== undefined) {
            expect(f.partnerCol).toBeGreaterThanOrEqual(0);
            expect(f.partnerCol).toBeLessThan(CAT_SHEET_COLS);
          }
        }
      }
    }
  });

  it('招式文案数值严格对齐角色与合体技单源真理常量', () => {
    const haruCombo = getMoveById('haru', 'combo_1_2');
    expect(haruCombo.damageText).toContain(String(CAT_CONFIGS.haru.comboDamage[0]));
    expect(haruCombo.damageText).toContain(String(CAT_CONFIGS.haru.comboDamage[1]));

    const haruCharge = getMoveById('haru', 'charge_1_2');
    expect(haruCharge.damageText).toContain(String(CHARGE_BASE_DAMAGE.haru.tier1));
    expect(haruCharge.damageText).toContain(String(CHARGE_BASE_DAMAGE.haru.tier2));

    const haruUlt = getMoveById('haru', 'ult');
    expect(haruUlt.damageText).toContain(String(ULT_BASE_DAMAGE.haruSlam));

    const haruDodge = getMoveById('haru', 'perfect_dodge');
    expect(haruDodge.summary).toContain(String(PERFECT_DODGE_WINDOW));
    expect(haruDodge.summary).toContain(String(BULLET_TIME_DURATION));

    const haruDuo = getMoveById('haru', 'duo_ult');
    expect(haruDuo.duoVariant).toBe('haru_comet');
    expect(haruDuo.damageText).toContain(String(HARU_COMET_MODS.beat1Damage));
    expect(haruDuo.damageText).toContain(String(HARU_COMET_MODS.cometDamage));

    const chuyiCharge = getMoveById('chuyi', 'charge_1_2');
    expect(chuyiCharge.damageText).toContain(String(CHARGE_BASE_DAMAGE.chuyi.tier2Comet));
    expect(chuyiCharge.damageText).toContain(String(CHARGE_BASE_DAMAGE.chuyi.tier2Wing));

    const chuyiUlt = getMoveById('chuyi', 'ult');
    expect(chuyiUlt.damageText).toContain(String(ULT_BASE_DAMAGE.chuyiRoarWave));

    const chuyiDuo = getMoveById('chuyi', 'duo_ult');
    expect(chuyiDuo.duoVariant).toBe('chuyi_roar');
    expect(chuyiDuo.damageText).toContain(String(CHUYI_ROAR_MODS.surgeWaveDamage));
  });

  it('帧时间解析器正确支持边界切换、循环回绕与负数容错', () => {
    const move = getMoveById('haru', 'combo_1_2');
    const total = getMoveTotalDurationMs(move);
    const f0 = move.frames[0];
    const f1 = move.frames[1];

    expect(total).toBe(move.frames.reduce((s, f) => s + f.durationMs, 0));
    expect(resolveMoveFrameAtTime(move, 0).index).toBe(0);
    expect(resolveMoveFrameAtTime(move, f0.durationMs - 1).index).toBe(0);
    expect(resolveMoveFrameAtTime(move, f0.durationMs).index).toBe(1);
    expect(resolveMoveFrameAtTime(move, f0.durationMs + f1.durationMs).index).toBe(2);
    // 完整一圈回绕
    expect(resolveMoveFrameAtTime(move, total).index).toBe(0);
    expect(resolveMoveFrameAtTime(move, total + f0.durationMs).index).toBe(1);
    // 负数安全回绕
    expect(resolveMoveFrameAtTime(move, -10).index).toBe(move.frames.length - 1);
  });

  it('四大 Boss 弱点速查与 Boss 图鉴严格一一对应且推荐字段合法', () => {
    expect([...BOSS_WEAKNESS_ORDER]).toEqual([...BOSS_CODEX_ORDER]);
    for (const bid of BOSS_CODEX_ORDER) {
      const def = getBossWeaknessDef(bid);
      expect(def).toBe(BOSS_WEAKNESS_DEFS[bid]);
      expect(def.bossId).toBe(bid);
      expect(['haru', 'chuyi']).toContain(def.recommendedCat);
      expect(['guard', 'assault', 'kite']).toContain(def.recommendedTactic);
      expect(['haru_comet', 'chuyi_roar']).toContain(def.recommendedDuo);
      expect(def.headline.trim().length).toBeGreaterThan(0);
      expect(def.basicTip.trim().length).toBeGreaterThan(0);
      expect(def.weaknessTips[0].trim().length).toBeGreaterThan(0);
      expect(def.weaknessTips[1].trim().length).toBeGreaterThan(0);
      expect(def.dangerMove.trim().length).toBeGreaterThan(0);
      expect(def.punishWindow.trim().length).toBeGreaterThan(0);
      expect(def.phase2Tip).toContain('50%');
    }
  });

  it('formatCatQuickStats 输出双猫核心面板速览', () => {
    const h = formatCatQuickStats('haru');
    const c = formatCatQuickStats('chuyi');
    expect(h).toContain(`HP ${CAT_CONFIGS.haru.maxHp}`);
    expect(h).toContain(`三连 ${CAT_CONFIGS.haru.comboDamage[0] + CAT_CONFIGS.haru.comboDamage[1] + CAT_CONFIGS.haru.comboDamage[2]}`);
    expect(c).toContain(`HP ${CAT_CONFIGS.chuyi.maxHp}`);
    expect(c).toContain(`移速 ${CAT_CONFIGS.chuyi.moveSpeed}`);
  });
});
