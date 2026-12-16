import { describe, expect, it } from 'vitest';
import {
  advanceMonths,
  createPhase2World,
  promoteToWatched,
  stepCelestialMonth,
} from './phase2Engine';

describe('Phase 2 NPC 自主模擬、分層人口與本地事件引擎', () => {
  it('相同 seed 推進 12 個月結果 100% 可重現，且批次推進等同逐月結算', () => {
    const wBatch = createPhase2World(20261216, { coreCount: 15, generalCount: 25 });
    advanceMonths(wBatch, 12);

    const wStep = createPhase2World(20261216, { coreCount: 15, generalCount: 25 });
    for (let i = 0; i < 12; i++) {
      stepCelestialMonth(wStep);
    }

    expect(wBatch.celestialMonth).toBe(13);
    expect(wBatch.mortalYearsElapsed).toBe(12); // 天界一月＝人間一年
    expect(wBatch.rngState).toBe(wStep.rngState);
    expect(wBatch.events).toEqual(wStep.events);
    expect(wBatch.intels).toEqual(wStep.intels);
  });

  it('無玩家行動仍可自主發展：產生事件、情感變化與情報紀錄（真相與情報分離）', () => {
    const world = createPhase2World(42, { coreCount: 12, generalCount: 18 });
    advanceMonths(world, 6);

    expect(world.events.length).toBeGreaterThan(0);
    expect(world.intels.length).toBe(world.events.length);
    expect(Object.keys(world.registry.emotions).length).toBeGreaterThan(0);

    // 驗證事件與情報分離且可透過 eventRef 追溯
    const firstIntel = world.intels[0];
    const matchedEvent = world.events.find((e) => e.id === firstIntel.eventRef);
    expect(matchedEvent).toBeDefined();
  });

  it('事件冷卻機制有效：同角色在冷卻期內不重複觸發同模板事件', () => {
    const world = createPhase2World(99, { coreCount: 6, generalCount: 4 });
    advanceMonths(world, 12);

    const lastMonthByKey = new Map<string, number>();
    for (const evt of world.events) {
      const actorId = evt.parties[0];
      const key = `${evt.templateId}:${actorId}`;
      const prevMonth = lastMonthByKey.get(key);
      if (prevMonth !== undefined) {
        const minGap = evt.templateId === 'evt_social_bond' ? 2 : 3;
        expect(evt.month - prevMonth).toBeGreaterThanOrEqual(minGap);
      }
      lastMonthByKey.set(key, evt.month);
    }
  });

  it('關注一般人口會自動將其模擬層級提升至 core', () => {
    const world = createPhase2World(7, { coreCount: 5, generalCount: 10 });
    const generalId = Object.keys(world.tiers).find((id) => world.tiers[id] === 'general')!;
    expect(world.tiers[generalId]).toBe('general');

    const ok = promoteToWatched(world, generalId);
    expect(ok).toBe(true);
    expect(world.tiers[generalId]).toBe('core');
    expect(world.watchedLifeIds).toContain(generalId);
  });

  it('[效能基準] 初始 100 人（30 core + 70 general）批次推進 12 個月於 500ms 內完成', () => {
    const start = performance.now();
    const world = createPhase2World(123456, { coreCount: 30, generalCount: 70 });
    advanceMonths(world, 12);
    const elapsedMs = performance.now() - start;

    expect(Object.keys(world.registry.lives).length).toBe(100);
    expect(world.events.length).toBeGreaterThan(0);
    expect(elapsedMs).toBeLessThan(500);
  });
});
