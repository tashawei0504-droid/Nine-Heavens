import { describe, expect, it } from 'vitest';
import { createPhase2World } from './phase2Engine';
import { applyEntryOffice, createPhase4OfficeSystem } from './phase4Offices';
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
});
