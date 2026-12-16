import { describe, expect, it } from 'vitest';
import { createPhase2World } from './phase2Engine';
import {
  applyEntryOffice,
  assignOffice,
  completeRoutineDuty,
  createPhase4OfficeSystem,
  DEPARTMENTS,
  ensureCareerRecord,
  ensureDepartmentPositions,
  evaluateMonthlyPromotion,
  getCareerPermissions,
  RANK_ORDER,
  resignOffice,
  seedInitialNpcOffices,
  stepNpcOfficesMonth,
  transferDepartment,
} from './phase4Offices';

describe('Phase 4 九部門、十階逐級升遷、防跳級與 NPC 官職聯動', () => {
  it('未任職無品小仙無任何部門專屬權限，且無法執行公務', () => {
    const sys = createPhase4OfficeSystem();
    const perms = getCareerPermissions(sys, 'life_player');

    expect(perms.hasOffice).toBe(false);
    expect(perms.canReadDepartment).toBe(false);
    expect(perms.canReadSecret).toBe(false);
    expect(perms.allowedActions).toEqual([]);

    const duty = completeRoutineDuty(sys, 'life_player');
    expect(duty.ok).toBe(false);
  });

  it('引擎層嚴格阻擋跨品階跳級，且高階唯一職缺不可重複任命', () => {
    const sys = createPhase4OfficeSystem();
    const careerA = ensureCareerRecord(sys, 'life_A');
    careerA.merit = 600;
    careerA.performance = 600;
    careerA.reputation = 250;

    // 無品直接跳一品主官 -> 必遭引擎拒絕
    const jumpAttempt = assignOffice(sys, 'life_A', 'siming_chief');
    expect(jumpAttempt.ok).toBe(false);

    // 設為二品候選人後才可合法晉升一品唯一職缺
    careerA.rank = '二品';
    const resA = assignOffice(sys, 'life_A', 'siming_chief');
    expect(resA.ok).toBe(true);
    expect(getCareerPermissions(sys, 'life_A').canReadSecret).toBe(true);

    // B 即使為二品也不可重複佔據同一唯一職缺
    const careerB = ensureCareerRecord(sys, 'life_B');
    careerB.rank = '二品';
    careerB.merit = 600;
    careerB.performance = 600;
    careerB.reputation = 250;
    expect(assignOffice(sys, 'life_B', 'siming_chief').ok).toBe(false);

    // A 辭官釋出職缺後 B 才可接任
    resignOffice(sys, 'life_A');
    expect(assignOffice(sys, 'life_B', 'siming_chief').ok).toBe(true);
  });

  it('完整逐級升遷鏈（無品→九品→八品→…→一品）與高階重要升遷標記', () => {
    const sys = createPhase4OfficeSystem();
    expect(Object.keys(DEPARTMENTS)).toHaveLength(9);
    expect(applyEntryOffice(sys, 'life_climber', 'siming').ok).toBe(true);

    const visitedRanks: string[] = [sys.careers['life_climber'].rank];
    const career = sys.careers['life_climber'];
    career.merit = 600;
    career.performance = 600;
    career.reputation = 250;

    for (let step = 0; step < 9; step += 1) {
      career.tenureMonths = 60;
      const proposal = evaluateMonthlyPromotion(sys, 'life_climber');
      expect(proposal).not.toBeNull();
      // 五品以上屬於高階重要升遷
      const expectedRank = RANK_ORDER[step + 1];
      expect(proposal!.rank).toBe(expectedRank);
      if (step + 1 >= 5) {
        expect(proposal!.isMajor).toBe(true);
      } else {
        expect(proposal!.isMajor).toBe(false);
      }
      expect(assignOffice(sys, 'life_climber', proposal!.targetPositionId).ok).toBe(true);
      visitedRanks.push(sys.careers['life_climber'].rank);
    }

    expect(visitedRanks).toEqual(RANK_ORDER);
    // 已達一品主官後不再產生升遷提案
    expect(evaluateMonthlyPromotion(sys, 'life_climber')).toBeNull();
  });

  it('跨部門平調不跳階、保留九專精，且舊存檔缺少中階槽位時自動補齊', () => {
    const sys = createPhase4OfficeSystem();
    // 模擬舊存檔刪除了中階 _rank8 職位槽
    delete sys.positions['siming_rank8'];
    delete sys.positions['danfang_rank8'];

    expect(applyEntryOffice(sys, 'life_1', 'siming').ok).toBe(true);
    for (let i = 0; i < 12; i += 1) {
      completeRoutineDuty(sys, 'life_1');
    }
    sys.careers['life_1'].tenureMonths = 6;
    // 無品 -> 九品
    const p9 = evaluateMonthlyPromotion(sys, 'life_1');
    expect(p9?.rank).toBe('九品');
    expect(assignOffice(sys, 'life_1', p9!.targetPositionId).ok).toBe(true);

    // 九品 -> 八品（自動補齊舊檔缺少的 siming_rank8）
    ensureDepartmentPositions(sys);
    sys.careers['life_1'].tenureMonths = 12;
    const p8 = evaluateMonthlyPromotion(sys, 'life_1');
    expect(p8?.rank).toBe('八品');
    expect(assignOffice(sys, 'life_1', p8!.targetPositionId).ok).toBe(true);
    expect(sys.careers['life_1'].rank).toBe('八品');

    // 平調至太上丹房：維持八品不跳階、保留命理專精並解鎖丹房操作
    const tr = transferDepartment(sys, 'life_1', 'danfang');
    expect(tr.ok).toBe(true);
    expect(sys.careers['life_1'].rank).toBe('八品');
    expect(sys.careers['life_1'].departmentId).toBe('danfang');
    expect(getCareerPermissions(sys, 'life_1').allowedActions).toContain('tend_herb');
    expect(sys.careers['life_1'].expertise['命理']).toBe(36);
  });

  it('NPC 預先任職並與玩家採相同考核規則，晉升時寫入天庭公報八卦', () => {
    const world = createPhase2World(20261216, { coreCount: 30, generalCount: 70 });
    const sys = createPhase4OfficeSystem();
    seedInitialNpcOffices(sys, world);

    const seededIds = Object.keys(sys.careers);
    expect(seededIds.length).toBeGreaterThanOrEqual(9);
    expect(sys.npcSeeded).toBe(true);

    // 某 NPC 辭官後即使再次呼叫 seedInitialNpcOffices 也絕不被重設任職
    const resignedNpcId = seededIds[0];
    resignOffice(sys, resignedNpcId);
    expect(sys.careers[resignedNpcId].positionId).toBeNull();
    seedInitialNpcOffices(sys, world);
    expect(sys.careers[resignedNpcId].positionId).toBeNull();

    // 推進 8 個月考核，應有核心 NPC 達標晉升並於 world.intels 寫入天庭公報
    let totalPromos = 0;
    for (let m = 1; m <= 8; m += 1) {
      world.celestialMonth += 1;
      totalPromos += stepNpcOfficesMonth(sys, world);
    }
    expect(totalPromos).toBeGreaterThan(0);
    expect(world.intels.some((i) => i.channel === '天庭公報' && i.summary.includes('【仙官異動】'))).toBe(true);
  });
});
