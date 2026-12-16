import { describe, expect, it } from 'vitest';
import {
  assignOffice,
  completeRoutineDuty,
  createPhase4OfficeSystem,
  DEPARTMENTS,
  ensureCareerRecord,
  getCareerPermissions,
  resignOffice,
} from './phase4Offices';

describe('Phase 4 九部門、官階、唯一職缺與公務權限', () => {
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

  it('高階職缺唯一：已有在位者時拒絕重複任命；辭官釋出後才可接任', () => {
    const sys = createPhase4OfficeSystem();
    const careerA = ensureCareerRecord(sys, 'life_A');
    const careerB = ensureCareerRecord(sys, 'life_B');
    careerA.merit = 120;
    careerA.performance = 120;
    careerB.merit = 120;
    careerB.performance = 120;

    const resA = assignOffice(sys, 'life_A', 'siming_chief');
    expect(resA.ok).toBe(true);
    expect(getCareerPermissions(sys, 'life_A').canReadSecret).toBe(true);

    // B 申請同一唯一職缺必遭拒
    const resB1 = assignOffice(sys, 'life_B', 'siming_chief');
    expect(resB1.ok).toBe(false);

    // A 辭官釋出職缺後，A 失去權限，B 可順利接任
    resignOffice(sys, 'life_A');
    expect(getCareerPermissions(sys, 'life_A').hasOffice).toBe(false);

    const resB2 = assignOffice(sys, 'life_B', 'siming_chief');
    expect(resB2.ok).toBe(true);
  });

  it('九專精跨部門完整保留，且僅太上丹房保留仙藥丹道操作（舊種田不再通用）', () => {
    const sys = createPhase4OfficeSystem();
    expect(Object.keys(DEPARTMENTS)).toHaveLength(9);

    // 先入司命閣累積命理專精
    expect(assignOffice(sys, 'life_1', 'siming_junior').ok).toBe(true);
    expect(getCareerPermissions(sys, 'life_1').allowedActions).not.toContain('tend_herb');
    expect(completeRoutineDuty(sys, 'life_1').ok).toBe(true);
    expect(sys.careers['life_1'].expertise['命理']).toBe(5);

    // 調職太上丹房：原命理專精保留，並解鎖太上丹房專屬仙藥操作
    expect(assignOffice(sys, 'life_1', 'danfang_junior').ok).toBe(true);
    expect(getCareerPermissions(sys, 'life_1').allowedActions).toContain('tend_herb');
    expect(completeRoutineDuty(sys, 'life_1').ok).toBe(true);
    expect(sys.careers['life_1'].expertise['命理']).toBe(5);
    expect(sys.careers['life_1'].expertise['丹道']).toBe(5);
  });
});
