import { Phase2World } from '../types/phase2';
import { OfficeRank, Phase4OfficeSystem } from '../types/phase4';
import { Phase6TribulationSystem } from '../types/phase6';
import {
  FestivalRecord,
  FestivalType,
  HeavenlyOffense,
  LawCase,
  LivingStandard,
  Phase7GovernanceSystem,
  PunishmentLevel,
} from '../types/phase7';
import { demoteOfficeOneRank, ensureCareerRecord, resignOffice } from './phase4Offices';
import { startTribulation } from './phase6Tribulation';

export const LIVING_STANDARD_COST: Record<LivingStandard, number> = {
  清修: 5,
  常規: 15,
  雅緻: 35,
  豪奢: 80,
};

export const MONTHLY_SALARY_BY_RANK: Record<OfficeRank, number> = {
  無品: 10,
  九品: 20,
  八品: 30,
  七品: 45,
  六品: 65,
  五品: 90,
  四品: 120,
  三品: 160,
  二品: 210,
  一品: 280,
};

export function createPhase7GovernanceSystem(initialSpiritStones = 120): Phase7GovernanceSystem {
  return {
    cases: {},
    wallet: {
      仙晶: Math.max(0, Math.floor(initialSpiritStones)),
      靈石: 50,
      銀兩: 100,
      冥幣: 20,
    },
    livingStandard: '常規',
    ledger: [],
    festivals: [],
  };
}

/**
 * 天刑司立案（Q19：真相 actualGuilty 與證據 evidenceScore 分離）
 */
export function fileLawCase(
  sys: Phase7GovernanceSystem,
  world: Phase2World,
  params: {
    accusedLifeId: string;
    offense: HeavenlyOffense;
    actualGuilty: boolean;
    evidenceScore: number;
    note?: string;
  }
): { ok: true; lawCase: LawCase } | { ok: false; error: string } {
  const accused = world.registry.lives[params.accusedLifeId];
  if (!accused) return { ok: false, error: '被告人物不存在。' };

  const seq = Object.keys(sys.cases).length + 1;
  const caseId = `case_${world.celestialMonth}_${seq}`;
  const lawCase: LawCase = {
    caseId,
    accusedLifeId: params.accusedLifeId,
    offense: params.offense,
    actualGuilty: params.actualGuilty,
    evidenceScore: Math.max(0, Math.min(100, params.evidenceScore)),
    filedMonth: world.celestialMonth,
    verdict: '審理中',
    punishmentLevel: null,
    resolvedMonth: null,
    note: params.note ?? `因涉嫌「${params.offense}」遭天刑司立案查辦。`,
  };
  sys.cases[caseId] = lawCase;

  const eventId = `ev_law_file_${caseId}`;
  const summary = `【天刑卷宗】${accused.name}因涉嫌「${params.offense}」遭立案調查（證據強度 ${lawCase.evidenceScore}）。`;
  world.events.push({
    id: eventId,
    templateId: 'law_case_filed',
    month: world.celestialMonth,
    parties: [params.accusedLifeId],
    severity: '重大',
    visibility: '部門',
    outcome: '立案',
    summary,
  });
  world.intels.unshift({
    id: `intel_law_file_${caseId}`,
    eventRef: eventId,
    month: world.celestialMonth,
    channel: '天刑卷宗',
    credibility: '已證實',
    scope: '部門',
    heat: 70,
    knownBy: [params.accusedLifeId],
    summary,
  });

  return { ok: true, lawCase };
}

/**
 * 天刑審判與五級刑罰事件連動（Q19）：
 * - 允許偏袒（bias = 'leniency'）或嚴辦（bias = 'strict'），可能造成冤案
 * - 1 級：罰政績與仙晶
 * - 2 級：降職一階
 * - 3 級：撤職並強制下凡歷劫（聯動 Phase 6 startTribulation）
 * - 4 級：撤職貶凡（status = '貶謫'）
 * - 5 級：極重大神魂消散（soul.dissolved = true）
 */
export function adjudicateLawCase(
  sys: Phase7GovernanceSystem,
  world: Phase2World,
  officeSys: Phase4OfficeSystem,
  tribSys: Phase6TribulationSystem,
  caseId: string,
  options: { punishmentLevel: PunishmentLevel; convict?: boolean }
): { ok: true; lawCase: LawCase } | { ok: false; error: string } {
  const lawCase = sys.cases[caseId];
  if (!lawCase) return { ok: false, error: '找不到對應案件。' };
  const accused = world.registry.lives[lawCase.accusedLifeId];
  if (!accused) return { ok: false, error: '被告人物不存在。' };

  const shouldConvict = options.convict ?? lawCase.evidenceScore >= 50;
  lawCase.resolvedMonth = world.celestialMonth;

  if (!shouldConvict) {
    lawCase.verdict = '無罪';
    lawCase.punishmentLevel = null;
    return { ok: true, lawCase };
  }

  lawCase.verdict = '定罪';
  lawCase.punishmentLevel = options.punishmentLevel;
  const career = ensureCareerRecord(officeSys, accused.lifeId);

  if (options.punishmentLevel === 1) {
    career.performance = Math.max(0, career.performance - 15);
    career.reputation = Math.max(0, career.reputation - 10);
  } else if (options.punishmentLevel === 2) {
    demoteOfficeOneRank(officeSys, accused.lifeId);
    career.reputation = Math.max(0, career.reputation - 20);
  } else if (options.punishmentLevel === 3) {
    resignOffice(officeSys, accused.lifeId);
    startTribulation(tribSys, world, {
      celestialLifeId: accused.lifeId,
      category: '因果',
      trigger: '貶謫',
    });
  } else if (options.punishmentLevel === 4) {
    resignOffice(officeSys, accused.lifeId);
    accused.status = '貶謫';
  } else if (options.punishmentLevel === 5) {
    resignOffice(officeSys, accused.lifeId);
    accused.status = '神魂消散';
    const soul = world.registry.souls[accused.soulId];
    if (soul) soul.dissolved = true;
  }

  const eventId = `ev_law_verdict_${caseId}`;
  const summary = `【天庭公報】${accused.name}因「${lawCase.offense}」定罪，處第 ${options.punishmentLevel} 級天刑。`;
  world.events.push({
    id: eventId,
    templateId: 'law_verdict',
    month: world.celestialMonth,
    parties: [accused.lifeId],
    severity: options.punishmentLevel >= 3 ? '重大' : '一般',
    visibility: '公開',
    outcome: `天刑${options.punishmentLevel}級`,
    summary,
  });
  world.intels.unshift({
    id: `intel_law_verdict_${caseId}`,
    eventRef: eventId,
    month: world.celestialMonth,
    channel: '天庭公報',
    credibility: '已證實',
    scope: '公開',
    heat: 65 + options.punishmentLevel * 6,
    knownBy: [accused.lifeId],
    summary,
  });

  return { ok: true, lawCase };
}

/**
 * 冤案翻案（Q19）：平反並恢復聲望與產生三界八卦
 */
export function overturnLawCase(
  sys: Phase7GovernanceSystem,
  world: Phase2World,
  officeSys: Phase4OfficeSystem,
  caseId: string
): { ok: true; lawCase: LawCase } | { ok: false; error: string } {
  const lawCase = sys.cases[caseId];
  if (!lawCase || lawCase.verdict !== '定罪') {
    return { ok: false, error: '僅已定罪之案件可申請翻案。' };
  }
  const accused = world.registry.lives[lawCase.accusedLifeId];
  lawCase.verdict = '已翻案';
  if (accused) {
    const career = ensureCareerRecord(officeSys, accused.lifeId);
    career.reputation += 25;
    if (accused.status === '貶謫') accused.status = '存續';

    const eventId = `ev_law_overturn_${caseId}`;
    const summary = `【沉冤得雪】${accused.name}「${lawCase.offense}」一案獲重審翻案，三界譁然！`;
    world.events.push({
      id: eventId,
      templateId: 'law_overturned',
      month: world.celestialMonth,
      parties: [accused.lifeId],
      severity: '重大',
      visibility: '公開',
      outcome: '已翻案',
      summary,
    });
    world.intels.unshift({
      id: `intel_law_overturn_${caseId}`,
      eventRef: eventId,
      month: world.celestialMonth,
      channel: '三界傳聞',
      credibility: '已證實',
      scope: '公開',
      heat: 88,
      knownBy: [accused.lifeId],
      summary,
    });
  }
  return { ok: true, lawCase };
}

/**
 * 月度經濟結算（Q16：依官職發放仙俸、依生活水準自動扣款）
 */
export function settleMonthlyEconomy(
  sys: Phase7GovernanceSystem,
  officeSys: Phase4OfficeSystem,
  celestialMonth: number
): { salary: number; upkeep: number; net: number } {
  const playerCareer = ensureCareerRecord(officeSys, 'life_player');
  const salary = playerCareer.positionId ? MONTHLY_SALARY_BY_RANK[playerCareer.rank] : 0;
  const upkeep = LIVING_STANDARD_COST[sys.livingStandard];

  if (salary > 0) {
    sys.wallet.仙晶 += salary;
    sys.ledger.unshift({
      month: celestialMonth,
      currency: '仙晶',
      delta: salary,
      reason: `仙官月俸（${playerCareer.rank}）`,
    });
  }

  const paid = Math.min(sys.wallet.仙晶, upkeep);
  sys.wallet.仙晶 -= paid;
  sys.ledger.unshift({
    month: celestialMonth,
    currency: '仙晶',
    delta: -paid,
    reason: `日常起居（${sys.livingStandard}）`,
  });
  if (sys.ledger.length > 60) {
    sys.ledger = sys.ledger.slice(0, 60);
  }

  return { salary, upkeep: paid, net: salary - paid };
}

/**
 * 定期節慶檢查與事件連動（Q21）：
 * 正月新歲仙宴、二月上元燈會、七月七夕乞巧宴、八月中元普渡、十二月年終述職大典、每十年三月蟠桃盛宴
 */
export function checkAndTriggerFestival(
  sys: Phase7GovernanceSystem,
  world: Phase2World,
  year: number,
  month: number
): FestivalRecord | null {
  let type: FestivalType | null = null;
  if (month === 1) type = '新歲仙宴';
  else if (month === 2) type = '上元燈會';
  else if (month === 3 && year % 10 === 0) type = '蟠桃盛宴';
  else if (month === 7) type = '七夕乞巧宴';
  else if (month === 8) type = '中元普渡';
  else if (month === 12) type = '年終述職大典';

  if (!type) return null;

  const id = `fest_y${year}_m${month}_${type}`;
  if (sys.festivals.some((f) => f.id === id)) return null;

  const summary = `【三界盛典】天元 ${year} 年 ${month} 月迎來「${type}」，九重天仙友雲集、八卦頻傳。`;
  const rec: FestivalRecord = { id, year, month, type, summary };
  sys.festivals.unshift(rec);

  const eventId = `ev_${id}`;
  world.events.push({
    id: eventId,
    templateId: 'festival',
    month: world.celestialMonth,
    parties: [],
    severity: type === '蟠桃盛宴' ? '傳奇' : '一般',
    visibility: '公開',
    outcome: type,
    summary,
  });
  world.intels.unshift({
    id: `intel_${id}`,
    eventRef: eventId,
    month: world.celestialMonth,
    channel: '天庭公報',
    credibility: '已證實',
    scope: '公開',
    heat: type === '蟠桃盛宴' ? 95 : 62,
    knownBy: [],
    summary,
  });

  return rec;
}

/**
 * Phase 7 月度總結算（經濟＋節慶）
 */
export function stepPhase7GovernanceMonth(
  sys: Phase7GovernanceSystem,
  world: Phase2World,
  officeSys: Phase4OfficeSystem,
  year: number,
  month: number
): { economy: { salary: number; upkeep: number; net: number }; festival: FestivalRecord | null } {
  const economy = settleMonthlyEconomy(sys, officeSys, world.celestialMonth);
  const festival = checkAndTriggerFestival(sys, world, year, month);
  return { economy, festival };
}
