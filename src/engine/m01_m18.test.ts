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
  autoAdvanceUntilEvent,
  cancelPendingAction,
  consumeSocialEnergy,
  createInitialGameState,
  exploreLocation,
  resolvePendingEvent,
  resumePendingAction,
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

  it('[CODEX-QA P1-1/2/3] 跨月統一逐日、待決策阻擋推進與續行/取消、贈禮不扣 AP', () => {
    // P1-1：1 月 30 日精力 2，推進至次月 1 日得 2 月 1 日、精力 3
    const s1 = createInitialGameState('跨月一致');
    s1.day = DAYS_PER_MONTH;
    s1.socialEnergy = 2;
    const daysToNext = DAYS_PER_MONTH - (s1.day ?? 1) + 1;
    const nextMonthRes = advanceDays(s1, daysToNext, { allowInterrupt: false });
    expect(nextMonthRes.next.month).toBe(2);
    expect(nextMonthRes.next.day).toBe(1);
    expect(nextMonthRes.next.socialEnergy).toBe(3);

    // P1-2：15 日閉關首日中斷 -> 有 pendingEvent 時阻擋推進 -> 解決後一般推進不清空 -> 續行或取消
    const s2 = createInitialGameState('閉關中斷');
    s2.day = 1;
    s2.pendingEvent = null;
    const intr = advanceDays(s2, 15, {
      actionType: 'seclude',
      actionLabel: '仙居閉關',
      forceInterruptForTest: true,
    });
    expect(intr.interrupted).toBe(true);
    expect(intr.next.day).toBe(2);
    expect(intr.next.pendingAction?.remainingDays).toBe(14);

    // 未決策前再推進 1 日必須被阻擋，維持第 2 日且保留 14 日
    const blocked = advanceDays(intr.next, 1, { allowInterrupt: false });
    expect(blocked.next.day).toBe(2);
    expect(blocked.next.pendingAction?.remainingDays).toBe(14);

    // 解決事件後，一般推進 1 日不無條件清空 pendingAction
    const resolved = resolvePendingEvent(intr.next, 'watch');
    expect(resolved.pendingEvent).toBeNull();
    const stepOne = advanceDays(resolved, 1, { allowInterrupt: false });
    expect(stepOne.next.day).toBe(3);
    expect(stepOne.next.pendingAction?.remainingDays).toBe(14);

    // 明確取消可清除 pendingAction；明確續行可推進剩餘天數並清除
    const cancelled = cancelPendingAction(stepOne.next);
    expect(cancelled.pendingAction).toBeNull();
    const resumed = resumePendingAction(resolved);
    expect(resumed.resumedDays).toBeGreaterThan(0);

    // P1-3：贈禮扣社交精力再推進 1 日，絕不扣舊 AP
    const s3 = createInitialGameState('贈禮測試');
    s3.day = 1;
    s3.socialEnergy = 4;
    s3.actionPoints = 3;
    const deducted = consumeSocialEnergy(s3, 1);
    expect(deducted.ok).toBe(true);
    expect(deducted.next.socialEnergy).toBe(3);
    const afterGiftDay = advanceDays(deducted.next, 1, { allowInterrupt: false }).next;
    expect(afterGiftDay.day).toBe(2);
    expect(afterGiftDay.socialEnergy).toBe(4);
    expect(afterGiftDay.actionPoints).toBe(3);
  });

  it('[CODEX-QA R2-P1] 1 月 30 日閉關 15 日跨月產生新待決策時，立即停在 2 月 1 日並保留 14 日', () => {
    const origRandom = Math.random;
    // 強制 advanceMonth 的 45% pendingEvent 抽中（Math.random() < 0.45）
    Math.random = () => 0.1;
    try {
      const s = createInitialGameState('跨月中斷測試');
      s.year = 1;
      s.month = 1;
      s.day = DAYS_PER_MONTH;
      s.pendingEvent = null;
      s.pendingAction = null;

      const res = advanceDays(s, 15, {
        actionType: 'seclude',
        actionLabel: '仙居閉關',
      });
      expect(res.interrupted).toBe(true);
      expect(res.monthsCrossed).toBe(1);
      expect(res.next.month).toBe(2);
      expect(res.next.day).toBe(1);
      expect(res.next.pendingEvent).not.toBeNull();
      expect(res.remainingDays).toBe(14);
      expect(res.next.pendingAction?.remainingDays).toBe(14);

      // [CODEX-QA R3-P1] 續行最後一日遇月結事件（remainingAfterMonth === 0）：清空已完成行動、保留新 pendingEvent
      const s2 = createInitialGameState('續行末日跨月');
      s2.year = 1;
      s2.month = 1;
      s2.day = 17; // 17 + 14 日 -> 跨入 2 月 1 日，剩餘 0 日
      s2.pendingEvent = null;
      s2.pendingAction = { type: 'seclude', label: '仙居閉關', remainingDays: 14 };
      const res2 = resumePendingAction(s2);
      expect(res2.resumedDays).toBe(14);
      expect(res2.interrupted).toBe(false);
      expect(res2.next.month).toBe(2);
      expect(res2.next.day).toBe(1);
      expect(res2.next.pendingEvent).not.toBeNull();
      expect(res2.next.pendingAction).toBeNull();
    } finally {
      Math.random = origRandom;
    }
  });

  it('[M21-M22] 時間自動推進：有任職跨月領俸即停、未任職跨月不停、30 日無事件上限停止', () => {
    const origRandom = Math.random;
    // 固定 0.99 避開隨機事件與日常八卦，純測跨月領俸與 30 日上限
    Math.random = () => 0.99;
    try {
      // 1. 有任職：1 月 30 日推進 1 日跨入 2 月 1 日發放仙俸即停
      const employed = createInitialGameState('在職自動推');
      employed.day = DAYS_PER_MONTH;
      employed.pendingEvent = null;
      applyEntryOffice(employed.officeSystem!, 'life_player', 'siming');
      const r1 = autoAdvanceUntilEvent(employed, 30);
      expect(r1.stopReason).toBe('salary_paid');
      expect(r1.daysAdvanced).toBe(1);
      expect(r1.next.month).toBe(2);
      expect(r1.next.day).toBe(1);

      // 2. 未任職散仙（若無已知人物新八卦）：1 月 1 日平靜推進 30 日上限停止
      const unemployed = createInitialGameState('散仙自動推');
      unemployed.day = 1;
      unemployed.pendingEvent = null;
      const r2 = autoAdvanceUntilEvent(unemployed, 29);
      expect(r2.stopReason).toBe('max_days_reached');
      expect(r2.daysAdvanced).toBe(29);

      // 3. [CODEX-QA M21 P1] 未任職散仙 1 月 30 日跨月產生已知人物可見八卦時，立即停於 2 月 1 日（不提示領俸）
      Math.random = () => 0.6;
      const crossUnemployed = createInitialGameState('散仙跨月吃瓜');
      crossUnemployed.npcs[0].immortalStatus = '下凡歷劫';
      crossUnemployed.day = DAYS_PER_MONTH;
      crossUnemployed.pendingEvent = null;
      const r3 = autoAdvanceUntilEvent(crossUnemployed, 30);
      expect(r3.stopReason).toBe('daily_gossip');
      expect(r3.daysAdvanced).toBe(1);
      expect(r3.next.month).toBe(2);
      expect(r3.next.day).toBe(1);
      expect(r3.message).not.toContain('仙俸');
    } finally {
      Math.random = origRandom;
    }
  });
});
