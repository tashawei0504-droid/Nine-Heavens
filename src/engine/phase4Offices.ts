import {
  CareerRecord,
  DepartmentId,
  DepartmentMeta,
  ExpertiseType,
  OfficePermissions,
  OfficeRank,
  Phase4OfficeSystem,
  PositionSlot,
} from '../types/phase4';
import { Phase2World } from '../types/phase2';

/**
 * 九部門正式定義（完全對照 GAME_DESIGN.md Q07 & Q12）
 */
export const DEPARTMENTS: Record<DepartmentId, DepartmentMeta> = {
  siming: {
    id: 'siming',
    name: '司命閣',
    expertise: '命理',
    routineTitle: '校對命簿',
    specialScope: '歷劫與命格',
  },
  yinyuan: {
    id: 'yinyuan',
    name: '姻緣殿',
    expertise: '姻緣',
    routineTitle: '查核紅線',
    specialScope: '牽斷緣與情債',
  },
  tianxing: {
    id: 'tianxing',
    name: '天刑司',
    expertise: '律法',
    routineTitle: '核驗案卷',
    specialScope: '調查審判貶謫',
  },
  nantian: {
    id: 'nantian',
    name: '南天門',
    expertise: '武力',
    routineTitle: '巡查天門',
    specialScope: '異常出入盤查',
  },
  danfang: {
    id: 'danfang',
    name: '太上丹房',
    expertise: '丹道',
    routineTitle: '照料仙藥',
    specialScope: '研製丹藥與事故',
  },
  yaochi: {
    id: 'yaochi',
    name: '瑤池仙宮',
    expertise: '交際',
    routineTitle: '籌備仙宴',
    specialScope: '賓客座次與風波',
  },
  youming: {
    id: 'youming',
    name: '幽冥司',
    expertise: '輪迴',
    routineTitle: '校核生死簿',
    specialScope: '轉世與因果',
  },
  tianji: {
    id: 'tianji',
    name: '天機閣',
    expertise: '推演',
    routineTitle: '觀測天象',
    specialScope: '推演三界異常',
  },
  xianji: {
    id: 'xianji',
    name: '仙籍司',
    expertise: '庶務',
    routineTitle: '整理仙籍',
    specialScope: '任免與飛升登錄',
  },
};

const ALL_EXPERTISES: ExpertiseType[] = [
  '命理',
  '姻緣',
  '律法',
  '武力',
  '丹道',
  '交際',
  '輪迴',
  '推演',
  '庶務',
];

export const RANK_ORDER: OfficeRank[] = [
  '無品',
  '九品',
  '八品',
  '七品',
  '六品',
  '五品',
  '四品',
  '三品',
  '二品',
  '一品',
];

const HIGH_RANKS: Set<OfficeRank> = new Set(['三品', '二品', '一品']);

interface RankTierSpec {
  rank: OfficeRank;
  suffix: string;
  roleTitle: string;
  maxIncumbents: number | null;
  requiredMerit: number;
  requiredPerformance: number;
  requiredReputation: number;
  isMajor: boolean;
}

/**
 * 完整十階官職編制（無品→九品→八品→七品→六品→五品→四品→三品→二品→一品）
 * 保留既有 _clerk / _junior / _chief 之 positionId 以確保舊存檔 100% 向下相容。
 */
export const RANK_TIER_SPECS: RankTierSpec[] = [
  { rank: '無品', suffix: 'clerk', roleTitle: '無品仙吏', maxIncumbents: null, requiredMerit: 0, requiredPerformance: 0, requiredReputation: 0, isMajor: false },
  { rank: '九品', suffix: 'junior', roleTitle: '九品仙官', maxIncumbents: null, requiredMerit: 30, requiredPerformance: 30, requiredReputation: 0, isMajor: false },
  { rank: '八品', suffix: 'rank8', roleTitle: '八品典簿', maxIncumbents: null, requiredMerit: 60, requiredPerformance: 60, requiredReputation: 15, isMajor: false },
  { rank: '七品', suffix: 'rank7', roleTitle: '七品掌事', maxIncumbents: null, requiredMerit: 100, requiredPerformance: 100, requiredReputation: 30, isMajor: false },
  { rank: '六品', suffix: 'rank6', roleTitle: '六品判官', maxIncumbents: null, requiredMerit: 150, requiredPerformance: 150, requiredReputation: 50, isMajor: false },
  { rank: '五品', suffix: 'rank5', roleTitle: '五品司丞', maxIncumbents: 5, requiredMerit: 210, requiredPerformance: 210, requiredReputation: 75, isMajor: true },
  { rank: '四品', suffix: 'rank4', roleTitle: '四品副使', maxIncumbents: 3, requiredMerit: 280, requiredPerformance: 280, requiredReputation: 105, isMajor: true },
  { rank: '三品', suffix: 'rank3', roleTitle: '三品掌院', maxIncumbents: 2, requiredMerit: 360, requiredPerformance: 360, requiredReputation: 140, isMajor: true },
  { rank: '二品', suffix: 'rank2', roleTitle: '二品仙卿', maxIncumbents: 2, requiredMerit: 450, requiredPerformance: 450, requiredReputation: 180, isMajor: true },
  { rank: '一品', suffix: 'chief', roleTitle: '主官', maxIncumbents: 1, requiredMerit: 550, requiredPerformance: 550, requiredReputation: 220, isMajor: true },
];

export interface PromotionProposal {
  targetPositionId: string;
  departmentId: DepartmentId;
  title: string;
  rank: OfficeRank;
  fromRank?: OfficeRank;
  isMajor?: boolean;
  reason: string;
}

export function createEmptyExpertise(): Record<ExpertiseType, number> {
  return ALL_EXPERTISES.reduce((acc, k) => {
    acc[k] = 0;
    return acc;
  }, {} as Record<ExpertiseType, number>);
}

export function getPositionIdForRank(departmentId: DepartmentId, rank: OfficeRank): string {
  const spec = RANK_TIER_SPECS.find((s) => s.rank === rank) ?? RANK_TIER_SPECS[0];
  return `${departmentId}_${spec.suffix}`;
}

/**
 * 補齊所有九部門十階職位槽位（兼容僅含 _clerk/_junior/_chief 的既有存檔，絕不覆蓋在位者）
 */
export function ensureDepartmentPositions(sys: Phase4OfficeSystem): Phase4OfficeSystem {
  if (!sys.positions) sys.positions = {};
  if (!sys.careers) sys.careers = {};

  (Object.values(DEPARTMENTS) as DepartmentMeta[]).forEach((dept) => {
    RANK_TIER_SPECS.forEach((spec) => {
      const posId = `${dept.id}_${spec.suffix}`;
      if (!sys.positions[posId]) {
        sys.positions[posId] = {
          positionId: posId,
          departmentId: dept.id,
          title: `${dept.name}${spec.roleTitle}`,
          rank: spec.rank,
          maxIncumbents: spec.maxIncumbents,
          incumbents: [],
          requiredMerit: spec.requiredMerit,
          requiredPerformance: spec.requiredPerformance,
        };
      }
    });
  });

  return sys;
}

/**
 * 初始化九部門完整十階編制（無品→九品→…→一品）
 */
export function createPhase4OfficeSystem(): Phase4OfficeSystem {
  const sys: Phase4OfficeSystem = { positions: {}, careers: {} };
  return ensureDepartmentPositions(sys);
}

/**
 * 取得或建立角色無品初始履歷（Q02：新飛升無品小仙，未任職、無專屬權限）
 */
export function ensureCareerRecord(sys: Phase4OfficeSystem, lifeId: string): CareerRecord {
  ensureDepartmentPositions(sys);
  if (!sys.careers[lifeId]) {
    sys.careers[lifeId] = {
      lifeId,
      departmentId: null,
      positionId: null,
      rank: '無品',
      merit: 0,
      performance: 0,
      reputation: 0,
      expertise: createEmptyExpertise(),
    };
  }
  return sys.careers[lifeId];
}

/**
 * 計算官職權限（TEST_PLAN：未任職無專屬權限）
 */
export function getCareerPermissions(sys: Phase4OfficeSystem, lifeId: string): OfficePermissions {
  const career = ensureCareerRecord(sys, lifeId);
  if (!career.departmentId || !career.positionId) {
    return {
      hasOffice: false,
      departmentId: null,
      canReadDepartment: false,
      canReadSecret: false,
      allowedActions: [],
    };
  }

  const actionsByDept: Record<DepartmentId, string[]> = {
    siming: ['routine_siming', 'inspect_fate_book', 'inspect_tribulation'],
    yinyuan: ['routine_yinyuan', 'inspect_red_thread'],
    tianxing: ['routine_tianxing', 'inspect_case_file'],
    nantian: ['routine_nantian', 'patrol_gate'],
    danfang: ['routine_danfang', 'tend_herb', 'craft_office_pill'], // 僅太上丹房保留少量仙藥丹道操作
    yaochi: ['routine_yaochi', 'host_banquet'],
    youming: ['routine_youming', 'inspect_reincarnation'],
    tianji: ['routine_tianji', 'divine_anomaly'],
    xianji: ['routine_xianji', 'manage_registry'],
  };

  return {
    hasOffice: true,
    departmentId: career.departmentId,
    canReadDepartment: true,
    canReadSecret: HIGH_RANKS.has(career.rank),
    allowedActions: actionsByDept[career.departmentId],
  };
}

/**
 * 任職／調職／升遷（嚴格檢查防跳階、高階唯一職缺與資格，九專精跨部門完整保留）
 */
export function assignOffice(
  sys: Phase4OfficeSystem,
  lifeId: string,
  targetPositionId: string
): { ok: true; career: CareerRecord } | { ok: false; error: string } {
  ensureDepartmentPositions(sys);
  const target = sys.positions[targetPositionId];
  if (!target) {
    return { ok: false, error: `職位不存在：${targetPositionId}` };
  }

  const career = ensureCareerRecord(sys, lifeId);
  if (career.positionId === targetPositionId) {
    return { ok: true, career };
  }

  // 嚴格防跳級：單次升遷不可跨越超過 1 個品階
  const currentRankIdx = RANK_ORDER.indexOf(career.rank);
  const targetRankIdx = RANK_ORDER.indexOf(target.rank);
  if (targetRankIdx - currentRankIdx > 1) {
    return {
      ok: false,
      error: `不可跨階跳級：目前為【${career.rank}】，無法直接任職【${target.rank}・${target.title}】。`,
    };
  }

  // 檢查高階職缺名額限制
  if (target.maxIncumbents !== null && target.incumbents.length >= target.maxIncumbents) {
    return { ok: false, error: `職位【${target.title}】已滿額（職缺已有在位者）。` };
  }

  // 檢查功德、政績與聲望門檻
  const tierSpec = RANK_TIER_SPECS.find((s) => s.rank === target.rank);
  const reqRep = tierSpec?.requiredReputation ?? 0;
  if (
    career.merit < target.requiredMerit ||
    career.performance < target.requiredPerformance ||
    career.reputation < reqRep
  ) {
    return { ok: false, error: `功德、政績或聲望不足，尚未達【${target.title}】任職門檻。` };
  }

  // 先釋放原職缺
  if (career.positionId && sys.positions[career.positionId]) {
    sys.positions[career.positionId].incumbents = sys.positions[
      career.positionId
    ].incumbents.filter((id) => id !== lifeId);
  }

  const previousRank = career.rank;
  const hadOffice = Boolean(career.positionId);
  target.incumbents.push(lifeId);
  career.departmentId = target.departmentId;
  career.positionId = target.positionId;
  career.rank = target.rank;
  if (!hadOffice || previousRank !== target.rank) {
    career.tenureMonths = 0;
  }
  return { ok: true, career };
}

/**
 * 辭官／不任職：釋放職缺並收回權限，保留九專精與既有功德政績
 */
export function resignOffice(sys: Phase4OfficeSystem, lifeId: string): CareerRecord {
  ensureDepartmentPositions(sys);
  const career = ensureCareerRecord(sys, lifeId);
  if (career.positionId && sys.positions[career.positionId]) {
    sys.positions[career.positionId].incumbents = sys.positions[
      career.positionId
    ].incumbents.filter((id) => id !== lifeId);
  }
  career.departmentId = null;
  career.positionId = null;
  career.rank = '無品';
  career.tenureMonths = 0;
  return career;
}

/**
 * 降職一階（供天刑司二級刑罰呼叫）：
 * 同步釋放原職缺 incumbents、轉入同部門下一品階職位並更新 career.positionId 與 rank，九專精完整保留；
 * 若原已為無品基層仙吏則直接撤職。
 */
export function demoteOfficeOneRank(sys: Phase4OfficeSystem, lifeId: string): CareerRecord {
  ensureDepartmentPositions(sys);
  const career = ensureCareerRecord(sys, lifeId);
  if (!career.departmentId || !career.positionId) {
    return career;
  }

  const currentIdx = RANK_ORDER.indexOf(career.rank);
  if (currentIdx <= 0) {
    return resignOffice(sys, lifeId);
  }

  // 釋放原職缺（高階唯一職缺立即釋出）
  const oldPos = sys.positions[career.positionId];
  if (oldPos) {
    oldPos.incumbents = oldPos.incumbents.filter((id) => id !== lifeId);
  }

  // 往下尋找第一個未滿額之同部門品階職位（避免高階限額槽位超編；六品以下不限編制必可安全落位）
  for (let idx = currentIdx - 1; idx >= 0; idx -= 1) {
    const candidateRank = RANK_ORDER[idx];
    const candidatePosId = getPositionIdForRank(career.departmentId, candidateRank);
    const candidatePos = sys.positions[candidatePosId];
    if (
      candidatePos &&
      (candidatePos.maxIncumbents === null ||
        candidatePos.incumbents.length < candidatePos.maxIncumbents)
    ) {
      if (!candidatePos.incumbents.includes(lifeId)) {
        candidatePos.incumbents.push(lifeId);
      }
      career.positionId = candidatePos.positionId;
      career.rank = candidatePos.rank;
      return career;
    }
  }

  return resignOffice(sys, lifeId);
}

/** M07 可設定之各品階最低任期月數（未滿任期不得晉升，防止 3 次例行公務直跳） */
export const MIN_TENURE_MONTHS_BY_RANK: Record<OfficeRank, number> = {
  無品: 3,
  九品: 6,
  八品: 12,
  七品: 12,
  六品: 24,
  五品: 24,
  四品: 36,
  三品: 60,
  二品: 60,
  一品: 999,
};

/**
 * 跨月遞增所有在職角色之現職任期（M07）
 */
export function incrementAllOfficeTenures(sys: Phase4OfficeSystem): void {
  for (const career of Object.values(sys.careers)) {
    if (career.departmentId && career.positionId) {
      career.tenureMonths = (career.tenureMonths ?? 0) + 1;
    }
  }
}

/**
 * 一鍵完成當前部門例行公務（M07：僅提供小幅累積，絕不直接觸發升遷）
 */
export function completeRoutineDuty(
  sys: Phase4OfficeSystem,
  lifeId: string
): { ok: true; departmentName: string; expertiseGained: ExpertiseType } | { ok: false; error: string } {
  const career = ensureCareerRecord(sys, lifeId);
  if (!career.departmentId) {
    return { ok: false, error: '目前尚未任職任何天庭部門，無法執行公務。' };
  }
  const dept = DEPARTMENTS[career.departmentId];
  career.performance += 6;
  career.merit += 5;
  career.reputation += 2;
  career.expertise[dept.expertise] += 3;
  return {
    ok: true,
    departmentName: dept.name,
    expertiseGained: dept.expertise,
  };
}

/**
 * 求職入職：新入職皆為該部門「無品基層仙吏」（不跳級）
 */
export function applyEntryOffice(
  sys: Phase4OfficeSystem,
  lifeId: string,
  departmentId: DepartmentId
): { ok: true; career: CareerRecord } | { ok: false; error: string } {
  return assignOffice(sys, lifeId, `${departmentId}_clerk`);
}

/**
 * 跨部門平調：依現任品階申請他部同品階職位（絕不跳級，九專精完整保留）
 */
export function transferDepartment(
  sys: Phase4OfficeSystem,
  lifeId: string,
  targetDepartmentId: DepartmentId
): { ok: true; career: CareerRecord } | { ok: false; error: string } {
  const career = ensureCareerRecord(sys, lifeId);
  if (!career.positionId) {
    return applyEntryOffice(sys, lifeId, targetDepartmentId);
  }
  const targetPosId = getPositionIdForRank(targetDepartmentId, career.rank);
  return assignOffice(sys, lifeId, targetPosId);
}

/**
 * 完整逐級月度考核（無品→九品→八品→…→一品）：
 * 檢查是否具備下一品階候選資格與職缺，符合時回傳任命提案（由玩家選擇接受／婉拒／延後）。
 */
export function evaluateMonthlyPromotion(
  sys: Phase4OfficeSystem,
  lifeId: string
): PromotionProposal | null {
  ensureDepartmentPositions(sys);
  const career = ensureCareerRecord(sys, lifeId);
  if (!career.departmentId || !career.positionId) return null;

  const currentIdx = RANK_ORDER.indexOf(career.rank);
  if (currentIdx < 0 || currentIdx >= RANK_ORDER.length - 1) {
    return null; // 已是一品主官
  }

  const nextRank = RANK_ORDER[currentIdx + 1];
  const nextSpec = RANK_TIER_SPECS[currentIdx + 1];
  const nextPosId = `${career.departmentId}_${nextSpec.suffix}`;
  const nextPos = sys.positions[nextPosId];
  if (!nextPos) return null;

  // M07：定期考評須先檢查現職任期門檻（未滿任期不得晉升）
  const minTenure = MIN_TENURE_MONTHS_BY_RANK[career.rank] ?? 3;
  if ((career.tenureMonths ?? 0) < minTenure) {
    return null;
  }

  // 職缺已滿額則暫不推薦
  if (nextPos.maxIncumbents !== null && nextPos.incumbents.length >= nextPos.maxIncumbents) {
    return null;
  }

  if (
    career.merit >= nextPos.requiredMerit &&
    career.performance >= nextPos.requiredPerformance &&
    career.reputation >= nextSpec.requiredReputation
  ) {
    return {
      targetPositionId: nextPos.positionId,
      departmentId: nextPos.departmentId,
      title: nextPos.title,
      rank: nextPos.rank,
      fromRank: career.rank,
      isMajor: nextSpec.isMajor,
      reason: nextSpec.isMajor
        ? `你在${DEPARTMENTS[career.departmentId].name}德望兼隆、功績卓著，獲天庭考功推舉出任高階要職。`
        : `你在${DEPARTMENTS[career.departmentId].name}勤勉任事，功德與政績俱達標準，獲仙籍司推薦晉升。`,
    };
  }

  return null;
}

/**
 * 檢查是否為舊版編制（缺少十階完整 90 職位，或尚未進行一次性 NPC 官職初始化）
 */
export function needsOfficeRosterMigration(sys: Phase4OfficeSystem | undefined): boolean {
  if (!sys || !sys.positions || !sys.careers) return true;
  const expectedSlotCount = Object.keys(DEPARTMENTS).length * RANK_TIER_SPECS.length;
  if (Object.keys(sys.positions).length < expectedSlotCount) return true;
  if (sys.npcSeeded !== true) {
    const hasAnyNpcCareer = Object.keys(sys.careers).some((id) => id !== 'life_player');
    if (!hasAnyNpcCareer) return true;
  }
  return false;
}

/**
 * 為初始世界核心 NPC 預先安排九部門官職（符合 Q22「世界預先存在官職」），
 * 採一次性旗標 npcSeeded：完整保留既有玩家與 NPC 任職，絕不每月重設離職者。
 */
export function seedInitialNpcOffices(sys: Phase4OfficeSystem, world: Phase2World): void {
  ensureDepartmentPositions(sys);
  if (sys.npcSeeded === true) return;

  const deptIds = Object.keys(DEPARTMENTS) as DepartmentId[];
  const coreLifeIds = Object.entries(world.tiers)
    .filter(([, tier]) => tier === 'core')
    .map(([id]) => id)
    .slice(0, 18);

  coreLifeIds.forEach((lifeId, idx) => {
    // 若該 NPC 已有履歷（含曾任職或已離職）皆完整保留，不覆蓋
    if (sys.careers[lifeId]) return;

    const deptId = deptIds[idx % deptIds.length];
    const career = ensureCareerRecord(sys, lifeId);
    // 先入無品仙吏，前 9 位核心仙官略具資歷（從無品逐階升至九品）
    applyEntryOffice(sys, lifeId, deptId);
    if (idx < 9) {
      career.merit = 35;
      career.performance = 35;
      career.reputation = 10;
      assignOffice(sys, lifeId, `${deptId}_junior`);
    }
  });

  sys.npcSeeded = true;
}

/**
 * NPC 月度公務與逐級考核（與玩家採完全相同規則），晉升時寫入天庭公報八卦情報
 */
export function stepNpcOfficesMonth(sys: Phase4OfficeSystem, world: Phase2World): number {
  ensureDepartmentPositions(sys);
  let promotions = 0;

  const npcLifeIds = Object.keys(sys.careers).filter(
    (id) => id !== 'life_player' && Boolean(sys.careers[id]?.positionId) && Boolean(world.registry.lives[id])
  );

  for (const lifeId of npcLifeIds) {
    const life = world.registry.lives[lifeId];
    if (!life || life.status !== '存續') continue;

    // 核心／關注 NPC 每月累積任期並辦理公務累積功德政績
    sys.careers[lifeId].tenureMonths = (sys.careers[lifeId].tenureMonths ?? 0) + 1;
    const tier = world.tiers[lifeId];
    if (tier === 'core' || world.watchedLifeIds.includes(lifeId)) {
      completeRoutineDuty(sys, lifeId);
    }

    const proposal = evaluateMonthlyPromotion(sys, lifeId);
    if (proposal) {
      const fromRank = sys.careers[lifeId].rank;
      const res = assignOffice(sys, lifeId, proposal.targetPositionId);
      if (res.ok) {
        promotions += 1;
        const eventId = `ev_office_promo_${world.celestialMonth}_${lifeId}_${proposal.rank}`;
        const summary = `【仙官異動】${life.name}經仙籍司月度考評，自${fromRank}晉升【${proposal.title}】（${proposal.rank}）。`;
        world.events.push({
          id: eventId,
          templateId: 'office_promotion',
          month: world.celestialMonth,
          parties: [lifeId],
          severity: proposal.isMajor ? '重大' : '一般',
          visibility: '公開',
          outcome: `晉升${proposal.title}`,
          summary,
        });
        world.intels.unshift({
          id: `intel_office_${world.celestialMonth}_${lifeId}_${proposal.rank}`,
          eventRef: eventId,
          month: world.celestialMonth,
          channel: '天庭公報',
          credibility: '已證實',
          scope: '公開',
          heat: proposal.isMajor ? 82 : 52,
          knownBy: [lifeId],
          summary,
        });
      }
    }
  }

  return promotions;
}
