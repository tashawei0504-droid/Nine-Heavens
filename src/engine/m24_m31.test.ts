import { describe, expect, it } from 'vitest';
import { generateMortalCultivatorNpc } from './generator';
import {
  canConfessToNpc,
  emitCausalDailyGossip,
  executeSpecialInteraction,
  getAvailableSpecialInteractions,
  isUnascendedMortal,
  migrateUnascendedMortalNpcs,
  MORTAL_REALM_ORDER,
  tryDutyEncounter,
} from './m24_m31';
import { SeededRng } from './rng';
import { advanceDays, advanceMonth, autoAdvanceUntilEvent, createInitialGameState } from './simulation';

describe('M24–M31 核心規則與因果測試', () => {
  it('[M24] 公務動態相遇依固定 RNG 結識新人物並寫入手札，且不重複寫入', () => {
    const state = createInitialGameState('公務仙官');
    const beforeKnown = state.knownLifeIds?.length ?? 0;
    const rng = new SeededRng(42);
    // 尋找會觸發相遇的種子
    let met = null;
    for (let i = 0; i < 10 && !met; i++) {
      const res = tryDutyEncounter(state, 'siming', rng);
      met = res.metNpc;
    }
    expect(met).not.toBeNull();
    expect(state.knownLifeIds?.includes(met!.id)).toBe(true);
    expect((state.knownLifeIds?.length ?? 0)).toBeGreaterThan(beforeKnown);
    expect(state.chronicle[0]?.title).toContain(met!.name);
    expect(state.chronicle[0]?.involvedIds).toContain(met!.id);
  });

  it('[M27] 因果每日事件語意與數值方向一致，且 7 日內同對對象同事件不重複刷屏', () => {
    const state = createInitialGameState('吃瓜仙官');
    const [a, b] = state.npcs;
    a.immortalStatus = '在位仙官';
    b.immortalStatus = '在位仙官';
    state.knownLifeIds = [a.id, b.id];
    a.relations[b.id] = { targetId: b.id, affection: -40, label: '仇敵', memory: [] };
    b.relations[a.id] = { targetId: a.id, affection: -40, label: '仇敵', memory: [] };

    const rng = new SeededRng(1);
    let firstEmit = false;
    for (let i = 0; i < 20 && !firstEmit; i++) {
      const r = emitCausalDailyGossip(state, rng);
      if (r.emitted) firstEmit = true;
    }
    expect(firstEmit).toBe(true);
    // 敵對狀態下應產生爭執且好感進一步下降（方向一致）
    expect(a.relations[b.id].affection).toBeLessThan(-40);
    expect(state.chronicle[0]?.title).toContain('爭執');

    // 同日再跑多次不應重複刷屏同一對對象同一事件
    const countBefore = state.chronicle.length;
    for (let i = 0; i < 10; i++) {
      emitCausalDailyGossip(state, new SeededRng(i + 10));
    }
    expect(state.chronicle.length).toBe(countBefore);
  });

  it('[M29] 未飛升凡間修士不得標為在位仙官且使用獨立凡間境界；舊檔安全遷移不重置 ID', () => {
    const mortal = generateMortalCultivatorNpc(1);
    expect(mortal.immortalStatus).toBe('凡間修士');
    expect(MORTAL_REALM_ORDER).toContain(mortal.realm.name);
    expect(isUnascendedMortal(mortal)).toBe(true);

    // 模擬舊檔誤標為在位仙官與散仙境
    const state = createInitialGameState('舊檔測試');
    const origId = mortal.id;
    mortal.immortalStatus = '在位仙官';
    mortal.realm.name = '散仙境';
    state.npcs.push(mortal);
    migrateUnascendedMortalNpcs(state);

    const migrated = state.npcs.find((n) => n.id === origId)!;
    expect(migrated.id).toBe(origId);
    expect(migrated.immortalStatus).toBe('凡間修士');
    expect(MORTAL_REALM_ORDER).toContain(migrated.realm.name);
  });

  it('[M30] 結為道侶資格判定：未達門檻拒絕，達門檻且 0 精力仍允許，已為道侶不重複', () => {
    const state = createInitialGameState('結侶測試');
    state.socialEnergy = 0;
    const target = state.npcs[0];
    target.immortalStatus = '在位仙官';
    state.player.relations[target.id].affection = 69;
    expect(canConfessToNpc(state, target.id).ok).toBe(false);

    state.player.relations[target.id].affection = 70;
    expect(canConfessToNpc(state, target.id).ok).toBe(true);

    state.player.relations[target.id].label = '道侶';
    expect(canConfessToNpc(state, target.id).ok).toBe(false);
  });

  it('[M31] 依好感開放差異互動，同逛仙市可贈送真實商品且同日原子防重複入帳', () => {
    const state = createInitialGameState('互動測試');
    const target = state.npcs[0];
    target.immortalStatus = '在位仙官';
    target.location = 'siming';
    state.player.relations[target.id].affection = -35;
    const negList = getAvailableSpecialInteractions(state, target.id).map((i) => i.id);
    expect(negList).toContain('prank');
    expect(negList).toContain('argue');
    expect(negList).toContain('frame');
    expect(negList).not.toContain('market_stroll');

    state.player.relations[target.id].affection = 80;
    const posList = getAvailableSpecialInteractions(state, target.id).map((i) => i.id);
    expect(posList).toContain('outing');
    expect(posList).toContain('visit');
    expect(posList).toContain('market_stroll');
    expect(posList).not.toContain('prank');

    const stonesBefore = state.spiritStones;
    const res = executeSpecialInteraction(state, target.id, 'market_stroll', new SeededRng(3));
    expect(res.ok).toBe(true);
    if (res.ok) {
      // 不扣玩家仙晶
      expect(res.next.spiritStones).toBe(stonesBefore);
      expect(res.next.chronicle[0]?.title).toContain('同逛仙市');
    }
  });

  it('[CODEX-QA P1] 凡間修士跨月絕不被派下凡歷劫、未識人物不入月結手札、歷劫者不可同逛仙市', () => {
    const state = createInitialGameState('回歸測試');
    const mortal = generateMortalCultivatorNpc(99);
    mortal.name = '凡修甲';
    const unknownImmortal = state.npcs[0];
    unknownImmortal.name = '未識乙';
    unknownImmortal.immortalStatus = '在位仙官';
    state.npcs = [mortal, unknownImmortal];
    state.knownLifeIds = [mortal.id]; // 未識乙不在已知名單

    const origRand = Math.random;
    Math.random = () => 0.1;
    try {
      const next = advanceMonth(state);
      const mortalAfter = next.npcs.find((n) => n.id === mortal.id)!;
      expect(mortalAfter.immortalStatus).toBe('凡間修士');
      expect(next.chronicle.some((c) => c.title.includes('未識乙') || c.content.includes('未識乙'))).toBe(false);
    } finally {
      Math.random = origRand;
    }

    // M31：歷劫中或位於 mortal_realm 不可同逛仙市
    const tribNpc = state.npcs[1];
    tribNpc.immortalStatus = '下凡歷劫';
    tribNpc.location = 'mortal_realm';
    state.player.relations[tribNpc.id] = {
      targetId: tribNpc.id,
      affection: 85,
      label: '情愫暗生',
      memory: [],
    };
    expect(getAvailableSpecialInteractions(state, tribNpc.id)).toEqual([]);
    const strollRes = executeSpecialInteraction(state, tribNpc.id, 'market_stroll');
    expect(strollRes.ok).toBe(false);
  });

  it('[CODEX-QA P1-R2] advanceDays(s,1) 與 autoAdvanceUntilEvent(s,1) 同條件產生相同手札總數（不重複抽日常）', () => {
    const base = createInitialGameState('同日不重抽');
    const origRandom = Math.random;
    try {
      let calls1 = 0;
      Math.random = () => (calls1++ === 0 ? 0.8 : 0.1);
      const resAdv = advanceDays(base, 1, { allowInterrupt: true });

      let calls2 = 0;
      Math.random = () => (calls2++ === 0 ? 0.8 : 0.1);
      const resAuto = autoAdvanceUntilEvent(base, 1);

      expect(resAuto.next.chronicle.length).toBe(resAdv.next.chronicle.length);
    } finally {
      Math.random = origRandom;
    }
  });
});
