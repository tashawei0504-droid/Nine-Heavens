import { describe, expect, it } from 'vitest';
import { DAYS_PER_MONTH, DEFAULT_MAX_SOCIAL_ENERGY } from '../types/game';
import { createPhase2World, spawnOnDemandNpc } from './phase2Engine';
import { createDefaultViewer, createEmptyWatchlist, queryVisibleIntels } from './phase3Gossip';
import {
  applyEntryOffice,
  completeRoutineDuty,
  createPhase4OfficeSystem,
  evaluateMonthlyPromotion,
  incrementAllOfficeTenures,
} from './phase4Offices';
import { parseAndMigrateSave } from './saveManager';
import {
  advanceDays,
  consumeSocialEnergy,
  createInitialGameState,
  exploreLocation,
  syncPlayerOfficeIdentity,
} from './simulation';

describe('M01–M18 核心試玩修正驗收', () => {
  it('[M01-M02] 開局僅生成少量初期角色、按需生成穩定 ID，且八卦過濾完全陌生人私密動態', () => {
    const state = createInitialGameState('測試仙官');
    expect(state.npcs.length).toBeLessThanOrEqual(8);
    expect(Object.keys(state.worldV2?.registry.lives ?? {}).length).toBeLessThan(20);
    expect((state.knownLifeIds ?? []).length).toBeGreaterThan(0);

    const world = createPhase2World(12345, { coreCount: 4, generalCount: 2 });
    const beforeCount = Object.keys(world.registry.lives).length;
    const newLifeId = spawnOnDemandNpc(world, { tier: 'general' });
    expect(Object.keys(world.registry.lives).length).toBe(beforeCount + 1);
    expect(world.registry.lives[newLifeId]).toBeDefined();

    // 寫入一筆完全陌生人八卦與一筆涉及已認識角色的八卦
    const knownId = Object.keys(world.registry.lives)[0];
    world.intels.push(
      {
        id: 'intel_stranger',
        month: 1,
        channel: '天庭公報',
        credibility: '傳聞',
        scope: '公開',
        heat: 50,
        summary: '陌生人私密八卦',
        knownBy: [newLifeId],
        eventRef: 'evt_none_1',
      },
      {
        id: 'intel_known',
        month: 1,
        channel: '天庭公報',
        credibility: '傳聞',
        scope: '公開',
        heat: 60,
        summary: '已認識同僚八卦',
        knownBy: [knownId],
        eventRef: 'evt_none_2',
      }
    );

    const visible = queryVisibleIntels(world, createDefaultViewer(), createEmptyWatchlist(), {
      knownLifeIds: [knownId],
    });
    expect(visible.map((i) => i.id)).toContain('intel_known');
    expect(visible.map((i) => i.id)).not.toContain('intel_stranger');
  });

  it('[M03-M06] 日數制跨 30 日始觸發一次月結、社交精力每日 +1 不隨跨月重製、多日行動遇事件中斷', () => {
    let state = createInitialGameState('日數測試');
    state.socialEnergy = 2;

    // 社交互動消耗 2 點歸 0，第 3 次被阻擋
    const c1 = consumeSocialEnergy(state, 2);
    expect(c1.ok).toBe(true);
    expect(c1.next.socialEnergy).toBe(0);
    const c2 = consumeSocialEnergy(c1.next, 1);
    expect(c2.ok).toBe(false);

    // 精力為 0 仍可執行非社交探索（消耗最多 3 日，若遇事件中斷則提前暫停，且每推進 1 日恢復 +1 精力）
    const expRes = exploreLocation(c1.next, 'yaochi');
    expect(expRes.next.day).toBeGreaterThanOrEqual(2);
    expect(expRes.next.socialEnergy).toBe((expRes.next.day ?? 1) - 1);

    // 推進至跨月邊界（30 日），確認月結僅觸發一次且社交精力不因換月重置
    state = createInitialGameState('跨月測試');
    state.day = DAYS_PER_MONTH;
    state.socialEnergy = 4;
    const cross = advanceDays(state, 1, { allowInterrupt: false });
    expect(cross.monthsCrossed).toBe(1);
    expect(cross.next.month).toBe(2);
    expect(cross.next.day).toBe(1);
    expect(cross.next.socialEnergy).toBe(5); // 4 + 1，未重置為 10

    // 多日行動遇重大事件中斷，保留剩餘天數與 pendingAction
    const secludeBase = createInitialGameState('中斷測試');
    secludeBase.day = 1;
    secludeBase.pendingEvent = null;
    const intr = advanceDays(secludeBase, 10, {
      actionType: 'seclude',
      actionLabel: '仙居閉關',
      forceInterruptForTest: true,
    });
    expect(intr.interrupted).toBe(true);
    expect(intr.remainingDays).toBe(9);
    expect(intr.next.pendingAction?.remainingDays).toBe(9);
    expect(intr.next.pendingEvent).not.toBeNull();
  });

  it('[M07-M08] 3 次例行公務不得直接升遷，須滿最低任期始具考評資格，且玩家身分即時同步', () => {
    const state = createInitialGameState('考評測試');
    const sys = createPhase4OfficeSystem();
    applyEntryOffice(sys, 'life_player', 'siming');
    state.officeSystem = sys;
    syncPlayerOfficeIdentity(state);
    expect(state.player.sect).toBe('司命閣');
    expect(state.player.title).toContain('無品');

    // 連續 3 次例行公務，即便功德政績足夠，任期為 0 月亦不得升遷
    for (let i = 0; i < 3; i++) {
      completeRoutineDuty(sys, 'life_player');
    }
    sys.careers.life_player.merit = 100;
    sys.careers.life_player.performance = 100;
    sys.careers.life_player.reputation = 50;
    expect(evaluateMonthlyPromotion(sys, 'life_player')).toBeNull();

    // 任滿 3 個月後始具九品考評提案資格
    incrementAllOfficeTenures(sys);
    incrementAllOfficeTenures(sys);
    incrementAllOfficeTenures(sys);
    const proposal = evaluateMonthlyPromotion(sys, 'life_player');
    expect(proposal).not.toBeNull();
    expect(proposal?.rank).toBe('九品');
  });

  it('[M01-M18 保守舊檔遷移] 缺 M01-M18 欄位觸發遷移，且不把既有陌生人全標為已認識', () => {
    const base = createInitialGameState('舊檔測試');
    // 模擬舊檔：移除 M01-M18 欄位，並把第 2 位 NPC 設為完全陌生（0 好感、無記憶）
    const strangerId = base.npcs[1].id;
    base.player.relations[strangerId] = {
      targetId: strangerId,
      affection: 0,
      label: '陌生',
      memory: [],
    };
    const legacy = { ...base } as Record<string, unknown>;
    delete legacy.day;
    delete legacy.socialEnergy;
    delete legacy.knownLifeIds;

    const parsed = parseAndMigrateSave(JSON.stringify(legacy));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.migratedFromVersion).not.toBeNull();
    expect(parsed.envelope.state.day).toBe(1);
    expect(parsed.envelope.state.socialEnergy).toBe(DEFAULT_MAX_SOCIAL_ENERGY);
    expect(parsed.envelope.state.knownLifeIds).not.toContain(strangerId);
  });
});
