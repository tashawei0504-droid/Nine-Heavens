import { describe, expect, it } from 'vitest';
import {
  applyEntryOffice,
  assignOffice,
  completeRoutineDuty,
  createPhase4OfficeSystem,
  DEPARTMENTS,
  ensureCareerRecord,
  evaluateMonthlyPromotion,
  getCareerPermissions,
  resignOffice,
} from './phase4Offices';

describe('Phase 4 九部門、官階、防跳級與公務權限', () => {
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
    careerA.merit = 120;
    careerA.performance = 120;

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
    careerB.merit = 120;
    careerB.performance = 120;
    expect(assignOffice(sys, 'life_B', 'siming_chief').ok).toBe(false);

    // A 辭官釋出職缺後 B 才可接任
    resignOffice(sys, 'life_A');
    expect(assignOffice(sys, 'life_B', 'siming_chief').ok).toBe(true);
  });

  it('新入職為無品基層仙吏，累積政績功德後觸發月度考核晉升九品，且九專精跨部門保留', () => {
    const sys = createPhase4OfficeSystem();
    expect(Object.keys(DEPARTMENTS)).toHaveLength(9);

    expect(applyEntryOffice(sys, 'life_1', 'siming').ok).toBe(true);
    expect(sys.careers['life_1'].rank).toBe('無品');
    expect(getCareerPermissions(sys, 'life_1').hasOffice).toBe(true);
    expect(getCareerPermissions(sys, 'life_1').allowedActions).not.toContain('tend_herb');

    // 執行 3 次例行公務達標（merit 30, performance 36）-> 月度考核觸發九品任命提案
    completeRoutineDuty(sys, 'life_1');
    completeRoutineDuty(sys, 'life_1');
    completeRoutineDuty(sys, 'life_1');
    const proposal = evaluateMonthlyPromotion(sys, 'life_1');
    expect(proposal).not.toBeNull();
    expect(proposal?.rank).toBe('九品');

    // 接受任命
    expect(assignOffice(sys, 'life_1', proposal!.targetPositionId).ok).toBe(true);
    expect(sys.careers['life_1'].rank).toBe('九品');

    // 轉調太上丹房：原命理專精保留，並解鎖太上丹房專屬仙藥操作
    expect(applyEntryOffice(sys, 'life_1', 'danfang').ok).toBe(true);
    expect(getCareerPermissions(sys, 'life_1').allowedActions).toContain('tend_herb');
    expect(sys.careers['life_1'].expertise['命理']).toBe(15);
  });
});
