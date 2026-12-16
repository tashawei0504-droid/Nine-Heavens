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

export interface PromotionProposal {
  targetPositionId: string;
  departmentId: DepartmentId;
  title: string;
  rank: OfficeRank;
  reason: string;
}

export function createEmptyExpertise(): Record<ExpertiseType, number> {
  return ALL_EXPERTISES.reduce((acc, k) => {
    acc[k] = 0;
    return acc;
  }, {} as Record<ExpertiseType, number>);
}

/**
 * 初始化九部門編制：
 * - 基層仙吏（無品，不限編制）：新入職入口，與未任職無品小仙區別
 * - 九品仙官（九品，不限編制）：初次考核晉升目標
 * - 主官（一品，maxIncumbents = 1）：高階唯一職缺，禁止跳級直達
 */
export function createPhase4OfficeSystem(): Phase4OfficeSystem {
  const positions: Record<string, PositionSlot> = {};

  (Object.values(DEPARTMENTS) as DepartmentMeta[]).forEach((dept) => {
    const clerkId = `${dept.id}_clerk`;
    const juniorId = `${dept.id}_junior`;
    const chiefId = `${dept.id}_chief`;

    positions[clerkId] = {
      positionId: clerkId,
      departmentId: dept.id,
      title: `${dept.name}無品仙吏`,
      rank: '無品',
      maxIncumbents: null,
      incumbents: [],
      requiredMerit: 0,
      requiredPerformance: 0,
    };

    positions[juniorId] = {
      positionId: juniorId,
      departmentId: dept.id,
      title: `${dept.name}九品仙官`,
      rank: '九品',
      maxIncumbents: null,
      incumbents: [],
      requiredMerit: 30,
      requiredPerformance: 30,
    };

    positions[chiefId] = {
      positionId: chiefId,
      departmentId: dept.id,
      title: `${dept.name}主官`,
      rank: '一品',
      maxIncumbents: 1, // 高階唯一職缺
      incumbents: [],
      requiredMerit: 100,
      requiredPerformance: 100,
    };
  });

  return { positions, careers: {} };
}

/**
 * 取得或建立角色無品初始履歷（Q02：新飛升無品小仙，未任職、無專屬權限）
 */
export function ensureCareerRecord(sys: Phase4OfficeSystem, lifeId: string): CareerRecord {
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
 * 任職／調職／升遷（嚴格檢查高階唯一職缺與資格，九專精跨部門完整保留）
 */
export function assignOffice(
  sys: Phase4OfficeSystem,
  lifeId: string,
  targetPositionId: string
): { ok: true; career: CareerRecord } | { ok: false; error: string } {
  const target = sys.positions[targetPositionId];
  if (!target) {
    return { ok: false, error: `職位不存在：${targetPositionId}` };
  }

  const career = ensureCareerRecord(sys, lifeId);
  if (career.positionId === targetPositionId) {
    return { ok: true, career };
  }

  // 嚴格防跳級：單次升遷不可跨越超過 1 個品階（無品→九品合法，無品／九品→一品非法）
  const currentRankIdx = RANK_ORDER.indexOf(career.rank);
  const targetRankIdx = RANK_ORDER.indexOf(target.rank);
  if (targetRankIdx - currentRankIdx > 1) {
    return {
      ok: false,
      error: `不可跨階跳級：目前為【${career.rank}】，無法直接任職【${target.rank}・${target.title}】。`,
    };
  }

  // 檢查高階職缺唯一性
  if (target.maxIncumbents !== null && target.incumbents.length >= target.maxIncumbents) {
    return { ok: false, error: `職位【${target.title}】已滿額（唯一職缺已有在位者）。` };
  }

  // 檢查晉升門檻
  if (career.merit < target.requiredMerit || career.performance < target.requiredPerformance) {
    return { ok: false, error: `功德或政績不足，尚未達【${target.title}】任職門檻。` };
  }

  // 先釋放原職缺
  if (career.positionId && sys.positions[career.positionId]) {
    sys.positions[career.positionId].incumbents = sys.positions[
      career.positionId
    ].incumbents.filter((id) => id !== lifeId);
  }

  target.incumbents.push(lifeId);
  career.departmentId = target.departmentId;
  career.positionId = target.positionId;
  career.rank = target.rank;
  return { ok: true, career };
}

/**
 * 辭官／不任職：釋放職缺並收回權限，保留九專精與既有功德政績
 */
export function resignOffice(sys: Phase4OfficeSystem, lifeId: string): CareerRecord {
  const career = ensureCareerRecord(sys, lifeId);
  if (career.positionId && sys.positions[career.positionId]) {
    sys.positions[career.positionId].incumbents = sys.positions[
      career.positionId
    ].incumbents.filter((id) => id !== lifeId);
  }
  career.departmentId = null;
  career.positionId = null;
  career.rank = '無品';
  return career;
}

/**
 * 一鍵完成當前部門例行公務（Q12：未任職無法執行；完成提升政績、功德與所屬部門專精）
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
  career.performance += 12;
  career.merit += 10;
  career.reputation += 4;
  career.expertise[dept.expertise] += 5;
  return {
    ok: true,
    departmentName: dept.name,
    expertiseGained: dept.expertise,
  };
}

/**
 * 求職／轉調入職：新入職皆為該部門「無品基層仙吏」（不跳級）
 */
export function applyEntryOffice(
  sys: Phase4OfficeSystem,
  lifeId: string,
  departmentId: DepartmentId
): { ok: true; career: CareerRecord } | { ok: false; error: string } {
  return assignOffice(sys, lifeId, `${departmentId}_clerk`);
}

/**
 * 月度考核：檢查是否具備下一品階候選資格，符合時回傳任命提案（由玩家選擇接受／婉拒／延後）
 */
export function evaluateMonthlyPromotion(
  sys: Phase4OfficeSystem,
  lifeId: string
): PromotionProposal | null {
  const career = ensureCareerRecord(sys, lifeId);
  if (!career.departmentId || !career.positionId) return null;

  // 無品仙吏達標 -> 考核推薦九品仙官
  if (career.rank === '無品') {
    const nextPos = sys.positions[`${career.departmentId}_junior`];
    if (
      nextPos &&
      career.merit >= nextPos.requiredMerit &&
      career.performance >= nextPos.requiredPerformance
    ) {
      return {
        targetPositionId: nextPos.positionId,
        departmentId: nextPos.departmentId,
        title: nextPos.title,
        rank: nextPos.rank,
        reason: `你在${DEPARTMENTS[career.departmentId].name}勤勉任事，功德與政績俱達標準，獲仙籍司推薦晉升。`,
      };
    }
  }

  return null;
}
