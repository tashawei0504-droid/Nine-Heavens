import { describe, expect, it } from 'vitest';
import { createPhase2World } from './phase2Engine';
import {
  advanceTribulationStage,
  createPhase6TribulationSystem,
  getSoulLineage,
  seedInitialTribulations,
  startTribulation,
  stepPhase6TribulationMonth,
} from './phase6Tribulation';

describe('Phase 6 歷劫、凡間人生、死亡與跨世輪迴', () => {
  it('下凡歷劫建立獨立凡間人生並共享 soulId，推進完整關鍵節點至死亡與歸位且保留歷史', () => {
    const world = createPhase2World(20261216, { coreCount: 10, generalCount: 10 });
    const tribSys = createPhase6TribulationSystem();
    const [celestialId, coId] = Object.keys(world.registry.lives);
    const celestialLife = world.registry.lives[celestialId];
    const coLife = world.registry.lives[coId];

    const started = startTribulation(tribSys, world, {
      celestialLifeId: celestialId,
      category: '情',
      trigger: '突破',
      mortalName: '沈青雲',
      coTribulationSoulIds: [coLife.soulId],
    });
    expect(started.ok).toBe(true);
    if (!started.ok) return;

    expect(celestialLife.status).toBe('歷劫中');
    expect(started.record.celestialMemorySealed).toBe(true);
    expect(started.mortalLife.soulId).toBe(celestialLife.soulId);
    expect(started.mortalLife.lifeId).not.toBe(celestialLife.lifeId);
    expect(started.record.coTribulationSoulIds).toContain(coLife.soulId);

    // 依序推進 童年 -> 少年 -> 成年 -> 晚年 -> 死亡 -> 歸位
    for (let i = 0; i < 6; i += 1) {
      world.celestialMonth += 1;
      const step = advanceTribulationStage(tribSys, world, started.record.tribulationId);
      expect(step.ok).toBe(true);
    }

    expect(started.record.stage).toBe('歸位');
    expect(started.record.outcome).not.toBe('進行中');
    expect(started.record.celestialMemorySealed).toBe(false);
    expect(celestialLife.status).toBe('存續');
    // 凡間人生已標記已逝，但靈魂跨人生譜系完整保留可追溯
    expect(world.registry.lives[started.mortalLife.lifeId].status).toBe('已逝');
    const lineage = getSoulLineage(world, celestialLife.soulId);
    expect(lineage).toHaveLength(2);
    expect(lineage.map((l) => l.lifeId)).toEqual([celestialLife.lifeId, started.mortalLife.lifeId]);
    expect(world.intels.some((i) => i.summary.includes('【歸位盛事】'))).toBe(true);
  });

  it('劫敗觸發延長輪迴：同一靈魂再啟第二凡世，跨三世皆可追溯', () => {
    const world = createPhase2World(20261216, { coreCount: 10, generalCount: 10 });
    const tribSys = createPhase6TribulationSystem();
    const [celestialId] = Object.keys(world.registry.lives);
    const soulId = world.registry.lives[celestialId].soulId;

    const started = startTribulation(tribSys, world, {
      celestialLifeId: celestialId,
      category: '心魔',
      trigger: '心魔',
    });
    expect(started.ok).toBe(true);
    if (!started.ok) return;

    // 推進至死亡
    for (let i = 0; i < 5; i += 1) {
      world.celestialMonth += 1;
      advanceTribulationStage(tribSys, world, started.record.tribulationId);
    }
    expect(started.record.stage).toBe('死亡');

    // 歸位判定為「延長輪迴」-> 同靈魂再啟第二凡世
    world.celestialMonth += 1;
    advanceTribulationStage(tribSys, world, started.record.tribulationId, {
      forceOutcome: '延長輪迴',
    });
    expect(started.record.reincarnationCount).toBe(1);
    expect(started.record.stage).toBe('出生');
    expect(started.record.outcome).toBe('進行中');
    expect(getSoulLineage(world, soulId)).toHaveLength(3);
    expect(world.intels.some((i) => i.channel === '幽冥輪迴簿')).toBe(true);
  });

  it('嚴格遵守 Q06（天界一月＝人間一年）：6 個月為 6 歲，達門檻才觸發節點，76 歲死亡不再增齡並於次月歸位', () => {
    const world = createPhase2World(20261216, { coreCount: 10, generalCount: 10 });
    const tribSys = createPhase6TribulationSystem();
    seedInitialTribulations(tribSys, world);
    const records = Object.values(tribSys.records);
    expect(records.length).toBeGreaterThanOrEqual(2);

    const first = records[0];
    expect(first.mortalAge).toBe(0);
    expect(first.stage).toBe('出生');

    // 推進 6 個天界月 -> 凡世必為 6 歲，仍在出生階段、尚未死亡
    for (let m = 0; m < 6; m += 1) {
      world.celestialMonth += 1;
      stepPhase6TribulationMonth(tribSys, world);
    }
    expect(first.mortalAge).toBe(6);
    expect(first.stage).toBe('出生');
    expect(first.outcome).toBe('進行中');

    // 再推進 2 個月（累計第 8 年）-> 達童年門檻（8 歲）
    for (let m = 0; m < 2; m += 1) {
      world.celestialMonth += 1;
      stepPhase6TribulationMonth(tribSys, world);
    }
    expect(first.mortalAge).toBe(8);
    expect(first.stage).toBe('童年');

    // 再推進 68 個月（累計第 76 年）-> 達死亡門檻（76 歲）
    for (let m = 0; m < 68; m += 1) {
      world.celestialMonth += 1;
      stepPhase6TribulationMonth(tribSys, world);
    }
    expect(first.mortalAge).toBe(76);
    expect(first.stage).toBe('死亡');
    expect(first.outcome).toBe('進行中');

    // 次月（第 77 個月）-> 死亡後不再增齡（維持 76 歲）並正式歸位
    world.celestialMonth += 1;
    stepPhase6TribulationMonth(tribSys, world);
    expect(first.mortalAge).toBe(76);
    expect(first.stage).toBe('歸位');
    expect(first.outcome).not.toBe('進行中');
  });
});
