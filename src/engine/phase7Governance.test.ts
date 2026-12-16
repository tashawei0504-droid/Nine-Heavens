import { describe, expect, it } from 'vitest';
import { createPhase2World } from './phase2Engine';
import { applyEntryOffice, assignOffice, completeRoutineDuty, createPhase4OfficeSystem, ensureCareerRecord } from './phase4Offices';
import { createPhase6TribulationSystem } from './phase6Tribulation';
import {
  adjudicateLawCase,
  checkAndTriggerFestival,
  createPhase7GovernanceSystem,
  fileLawCase,
  overturnLawCase,
  settleMonthlyEconomy,
} from './phase7Governance';

describe('Phase 7 天規、五級刑罰、四幣別經濟與節慶聯動', () => {
  it('真相與證據分離支援冤案與翻案，且三級刑罰聯動撤職並強制下凡歷劫', () => {
    const world = createPhase2World(20261216, { coreCount: 10, generalCount: 10 });
    const officeSys = createPhase4OfficeSystem();
    const tribSys = createPhase6TribulationSystem();
    const govSys = createPhase7GovernanceSystem();
    const [accusedId] = Object.keys(world.registry.lives);

    // 被告原任職司命閣
    expect(applyEntryOffice(officeSys, accusedId, 'siming').ok).toBe(true);

    // 真相無罪（actualGuilty = false）但證據強度高（evidenceScore = 80）-> 形成冤案並判 3 級天刑
    const filed = fileLawCase(govSys, world, {
      accusedLifeId: accusedId,
      offense: '擅改天命',
      actualGuilty: false,
      evidenceScore: 80,
    });
    expect(filed.ok).toBe(true);
    if (!filed.ok) return;

    const ruled = adjudicateLawCase(govSys, world, officeSys, tribSys, filed.lawCase.caseId, {
      punishmentLevel: 3,
    });
    expect(ruled.ok).toBe(true);
    expect(filed.lawCase.verdict).toBe('定罪');
    // 3 級刑罰：撤職 + 強制下凡歷劫
    expect(officeSys.careers[accusedId].positionId).toBeNull();
    expect(world.registry.lives[accusedId].status).toBe('歷劫中');
    expect(Object.keys(tribSys.records).length).toBe(1);

    // 日後翻案平反
    const overturned = overturnLawCase(govSys, world, officeSys, filed.lawCase.caseId);
    expect(overturned.ok).toBe(true);
    expect(filed.lawCase.verdict).toBe('已翻案');
    expect(world.intels.some((i) => i.summary.includes('【沉冤得雪】'))).toBe(true);
  });

  it('月度經濟依官職發放仙俸並依生活水準自動扣款', () => {
    const officeSys = createPhase4OfficeSystem();
    const govSys = createPhase7GovernanceSystem();
    govSys.livingStandard = '清修'; // 5 仙晶/月
    expect(applyEntryOffice(officeSys, 'life_player', 'xianji').ok).toBe(true); // 無品 10 仙晶/月

    const before = govSys.wallet.仙晶;
    const settled = settleMonthlyEconomy(govSys, officeSys, 2);
    expect(settled.salary).toBe(10);
    expect(settled.upkeep).toBe(5);
    expect(govSys.wallet.仙晶).toBe(before + 5);
    expect(govSys.ledger.length).toBeGreaterThanOrEqual(2);
  });

  it('定期節慶於對應年月自動觸發並寫入天庭公報（含十年蟠桃盛宴）', () => {
    const world = createPhase2World(20261216, { coreCount: 6, generalCount: 6 });
    const govSys = createPhase7GovernanceSystem();

    const qixi = checkAndTriggerFestival(govSys, world, 1, 7);
    expect(qixi?.type).toBe('七夕乞巧宴');

    const peach = checkAndTriggerFestival(govSys, world, 10, 3);
    expect(peach?.type).toBe('蟠桃盛宴');
    expect(world.intels.some((i) => i.summary.includes('蟠桃盛宴'))).toBe(true);
  });

  it('二級降職同步更新 positionId、釋出原高階職缺並保留九專精', () => {
    const world = createPhase2World(20261216, { coreCount: 10, generalCount: 10 });
    const officeSys = createPhase4OfficeSystem();
    const tribSys = createPhase6TribulationSystem();
    const govSys = createPhase7GovernanceSystem();
    const [npcA, npcB] = Object.keys(world.registry.lives);

    // 案例 1：九品降職 -> 履歷無品、positionId 同步為 siming_clerk、原 siming_junior 移出、專精保留
    expect(applyEntryOffice(officeSys, npcA, 'siming').ok).toBe(true);
    for (let i = 0; i < 3; i += 1) completeRoutineDuty(officeSys, npcA);
    expect(assignOffice(officeSys, npcA, 'siming_junior').ok).toBe(true);
    expect(officeSys.careers[npcA].expertise['命理']).toBe(15);

    const f1 = fileLawCase(govSys, world, {
      accusedLifeId: npcA,
      offense: '擅改天命',
      actualGuilty: true,
      evidenceScore: 90,
    });
    expect(f1.ok).toBe(true);
    if (!f1.ok) return;
    expect(adjudicateLawCase(govSys, world, officeSys, tribSys, f1.lawCase.caseId, { punishmentLevel: 2 }).ok).toBe(true);
    expect(officeSys.careers[npcA].rank).toBe('無品');
    expect(officeSys.careers[npcA].positionId).toBe('siming_clerk');
    expect(officeSys.positions['siming_junior'].incumbents).not.toContain(npcA);
    expect(officeSys.positions['siming_clerk'].incumbents).toContain(npcA);
    expect(officeSys.careers[npcA].expertise['命理']).toBe(15);

    // 案例 2：一品唯一主官降職 -> 降為二品且一品唯一職缺立即釋出
    const careerB = ensureCareerRecord(officeSys, npcB);
    careerB.rank = '二品';
    careerB.merit = 600;
    careerB.performance = 600;
    careerB.reputation = 250;
    expect(assignOffice(officeSys, npcB, 'tianxing_chief').ok).toBe(true);
    expect(officeSys.positions['tianxing_chief'].incumbents).toEqual([npcB]);

    const f2 = fileLawCase(govSys, world, {
      accusedLifeId: npcB,
      offense: '濫權',
      actualGuilty: true,
      evidenceScore: 85,
    });
    expect(f2.ok).toBe(true);
    if (!f2.ok) return;
    expect(adjudicateLawCase(govSys, world, officeSys, tribSys, f2.lawCase.caseId, { punishmentLevel: 2 }).ok).toBe(true);
    expect(officeSys.careers[npcB].rank).toBe('二品');
    expect(officeSys.careers[npcB].positionId).toBe('tianxing_rank2');
    expect(officeSys.positions['tianxing_chief'].incumbents).toHaveLength(0);
    expect(officeSys.positions['tianxing_rank2'].incumbents).toContain(npcB);

    // 案例 3（P2 滿額降職不超編）：同部門一品 1 人 + 二品 2 人滿額 -> 主官判二級後，二品維持 2 人不超編，主官順降有空缺之三品
    const [, , npcC, npcD, npcE] = Object.keys(world.registry.lives);
    [npcC, npcD, npcE].forEach((id) => {
      const c = ensureCareerRecord(officeSys, id);
      c.rank = '三品';
      c.merit = 600;
      c.performance = 600;
      c.reputation = 250;
    });
    expect(assignOffice(officeSys, npcC, 'yaochi_rank2').ok).toBe(true);
    expect(assignOffice(officeSys, npcD, 'yaochi_rank2').ok).toBe(true);
    expect(officeSys.positions['yaochi_rank2'].incumbents).toHaveLength(2);
    officeSys.careers[npcE].rank = '二品';
    expect(assignOffice(officeSys, npcE, 'yaochi_chief').ok).toBe(true);

    const f3 = fileLawCase(govSys, world, {
      accusedLifeId: npcE,
      offense: '濫權',
      actualGuilty: true,
      evidenceScore: 90,
    });
    expect(f3.ok).toBe(true);
    if (!f3.ok) return;
    expect(adjudicateLawCase(govSys, world, officeSys, tribSys, f3.lawCase.caseId, { punishmentLevel: 2 }).ok).toBe(true);
    expect(officeSys.positions['yaochi_chief'].incumbents).toHaveLength(0);
    expect(officeSys.positions['yaochi_rank2'].incumbents).toHaveLength(2);
    expect(officeSys.careers[npcE].rank).toBe('三品');
    expect(officeSys.careers[npcE].positionId).toBe('yaochi_rank3');
  });
});
