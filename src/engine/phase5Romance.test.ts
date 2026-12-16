import { describe, expect, it } from 'vitest';
import { getDirectedEmotion, updateDirectedEmotion } from './phase1Model';
import { createPhase2World } from './phase2Engine';
import { applyEntryOffice, assignOffice, createPhase4OfficeSystem, ensureCareerRecord } from './phase4Offices';
import {
  addFamilyChild,
  breakupPartnership,
  createPhase5RomanceSystem,
  isOrientationCompatible,
  performRedThreadAction,
  proposePartnership,
  seedInitialRedThreads,
  stepPhase5RomanceMonth,
} from './phase5Romance';

describe('Phase 5 紅線、姻緣、家庭與因果連續', () => {
  it('牽線不強制改變感情，斷緣不清除現有六維感情，且違法干預留下可追溯因果', () => {
    const world = createPhase2World(20261216, { coreCount: 10, generalCount: 10 });
    const officeSys = createPhase4OfficeSystem();
    const romanceSys = createPhase5RomanceSystem();

    const lifeIds = Object.keys(world.registry.lives);
    const [aId, bId, actorId] = lifeIds;

    // 預設先設定 A -> B 深厚愛慕與好感
    updateDirectedEmotion(world.registry, aId, bId, { affection: 70, admiration: 80, trust: 65 });

    // 未任職操作者無法合法牽線
    const denied = performRedThreadAction(romanceSys, world, officeSys, actorId, {
      action: '牽線',
      lifeAId: aId,
      lifeBId: bId,
    });
    expect(denied.ok).toBe(false);

    // 任職姻緣殿後可合法牽線，但不強制更動 B -> A 情感
    expect(applyEntryOffice(officeSys, actorId, 'yinyuan').ok).toBe(true);
    const beforeBA = getDirectedEmotion(world.registry, bId, aId);
    const tied = performRedThreadAction(romanceSys, world, officeSys, actorId, {
      action: '牽線',
      lifeAId: aId,
      lifeBId: bId,
      threadType: '正緣',
    });
    expect(tied.ok).toBe(true);
    expect(getDirectedEmotion(world.registry, bId, aId).admiration).toBe(beforeBA.admiration);

    // 私下違法斷緣（無三品權限但 allowIllegal = true）：
    // 1. 紅線變「斷緣」且記錄 legal=false 之可追溯因果
    // 2. 絕不清除既有 A -> B 的愛慕與好感
    const cut = performRedThreadAction(romanceSys, world, officeSys, actorId, {
      action: '斷緣',
      lifeAId: aId,
      lifeBId: bId,
      allowIllegal: true,
    });
    expect(cut.ok).toBe(true);
    if (cut.ok) {
      expect(cut.legal).toBe(false);
      expect(cut.thread.type).toBe('斷緣');
    }
    const afterAB = getDirectedEmotion(world.registry, aId, bId);
    expect(afterAB.affection).toBe(70);
    expect(afterAB.admiration).toBe(80);
    expect(romanceSys.karmaLogs.some((k) => k.action === '斷緣' && k.legal === false)).toBe(true);

    // 姻緣殿三品以上高階仙官可合法續緣
    const actorCareer = ensureCareerRecord(officeSys, actorId);
    actorCareer.rank = '四品';
    actorCareer.merit = 400;
    actorCareer.performance = 400;
    actorCareer.reputation = 200;
    expect(assignOffice(officeSys, actorId, 'yinyuan_rank3').ok).toBe(true);
    const resumed = performRedThreadAction(romanceSys, world, officeSys, actorId, {
      action: '續緣',
      lifeAId: aId,
      lifeBId: bId,
    });
    expect(resumed.ok).toBe(true);
    if (resumed.ok) expect(resumed.legal).toBe(true);
  });

  it('尊重取向不為攻略強改、允許拒絕與分手，並支援家庭添丁且凡間婚姻不自動轉天界道侶', () => {
    const world = createPhase2World(20261216, { coreCount: 10, generalCount: 10 });
    const romanceSys = createPhase5RomanceSystem();
    const [aId, bId, childId] = Object.keys(world.registry.lives);
    const lifeA = world.registry.lives[aId];
    const lifeB = world.registry.lives[bId];

    // 強制設定不相容取向（男異性 vs 男異性）-> 即使情感高也必須被婉拒
    lifeA.gender = 'male';
    lifeA.orientation = '異性';
    lifeB.gender = 'male';
    lifeB.orientation = '異性';
    expect(isOrientationCompatible(lifeA, lifeB)).toBe(false);
    updateDirectedEmotion(world.registry, aId, bId, { admiration: 80, trust: 80 });
    updateDirectedEmotion(world.registry, bId, aId, { admiration: 80, trust: 80 });
    const rejectedByOrientation = proposePartnership(romanceSys, world, aId, bId, '天界道侶');
    expect(rejectedByOrientation.ok).toBe(false);

    // 取向相容但情感不足 -> 允許拒絕
    lifeB.gender = 'female';
    updateDirectedEmotion(world.registry, bId, aId, { admiration: -70 });
    const rejectedByFeeling = proposePartnership(romanceSys, world, aId, bId, '天界道侶');
    expect(rejectedByFeeling.ok).toBe(false);

    // 情感達標 -> 締結凡間婚姻（status = '凡間留存'，絕不自動轉天界道侶）
    updateDirectedEmotion(world.registry, bId, aId, { admiration: 75, trust: 50 });
    const married = proposePartnership(romanceSys, world, aId, bId, '凡間婚姻');
    expect(married.ok).toBe(true);
    if (married.ok) {
      expect(married.family.partnershipType).toBe('凡間婚姻');
      expect(married.family.status).toBe('凡間留存');

      // 家庭收養／誕育子嗣 -> 建立血緣關係
      const added = addFamilyChild(romanceSys, world, married.family.id, childId, '靈胎');
      expect(added.ok).toBe(true);
      expect(married.family.children).toHaveLength(1);
      expect(world.registry.relationships[`rel_parent_${aId}_${childId}`]?.type).toBe('血緣');

      // 分手保留歷史與血緣子女
      const broke = breakupPartnership(romanceSys, world, married.family.id, '道心分歧');
      expect(broke.ok).toBe(true);
      expect(married.family.status).toBe('已分開');
      expect(married.family.children).toHaveLength(1);
    }
  });

  it('世界初始化預先存在紅線，且月度演化能自主推進感情與結緣八卦', () => {
    const world = createPhase2World(20261216, { coreCount: 12, generalCount: 10 });
    const romanceSys = createPhase5RomanceSystem();
    seedInitialRedThreads(romanceSys, world);
    expect(Object.keys(romanceSys.threads).length).toBeGreaterThanOrEqual(4);

    // 將首條正緣雙方設為皆可取向，連續推進月度後應自主締結道侶並產出三界傳聞
    const firstThread = Object.values(romanceSys.threads)[0];
    world.registry.lives[firstThread.lifeAId].orientation = '皆可';
    world.registry.lives[firstThread.lifeBId].orientation = '皆可';
    firstThread.type = '正緣';

    for (let m = 0; m < 10; m += 1) {
      world.celestialMonth += 1;
      stepPhase5RomanceMonth(romanceSys, world);
    }
    expect(Object.values(romanceSys.families).some((f) => f.partnershipType === '天界道侶')).toBe(true);
    expect(world.intels.some((i) => i.summary.includes('【喜訊】'))).toBe(true);
  });

  it('超過 6 條紅線時採月度輪替，第 7 條新增紅線也能參與自主情感演化', () => {
    const world = createPhase2World(20261216, { coreCount: 16, generalCount: 10 });
    const romanceSys = createPhase5RomanceSystem();
    const officeSys = createPhase4OfficeSystem();
    seedInitialRedThreads(romanceSys, world);
    expect(Object.keys(romanceSys.threads).length).toBe(6);

    // 額外新增第 7 條紅線（core 第 13 與 第 14 位）
    const coreIds = Object.entries(world.tiers)
      .filter(([, tier]) => tier === 'core')
      .map(([id]) => id);
    const seventhA = coreIds[12];
    const seventhB = coreIds[13];
    const actorId = coreIds[14];
    world.registry.lives[seventhA].orientation = '皆可';
    world.registry.lives[seventhB].orientation = '皆可';
    expect(applyEntryOffice(officeSys, actorId, 'yinyuan').ok).toBe(true);
    const tied7 = performRedThreadAction(romanceSys, world, officeSys, actorId, {
      action: '牽線',
      lifeAId: seventhA,
      lifeBId: seventhB,
      threadType: '正緣',
    });
    expect(tied7.ok).toBe(true);
    expect(Object.keys(romanceSys.threads).length).toBe(7);

    const before = getDirectedEmotion(world.registry, seventhA, seventhB).admiration;
    // 連續推進 2 個月，第 7 條必被輪替選中並提升愛慕
    world.celestialMonth = 1;
    stepPhase5RomanceMonth(romanceSys, world);
    world.celestialMonth = 2;
    stepPhase5RomanceMonth(romanceSys, world);
    const after = getDirectedEmotion(world.registry, seventhA, seventhB).admiration;
    expect(after).toBeGreaterThan(before);
  });
});
