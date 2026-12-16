export type DepartmentId =
  | 'siming' // 司命閣
  | 'yinyuan' // 姻緣殿
  | 'tianxing' // 天刑司
  | 'nantian' // 南天門
  | 'danfang' // 太上丹房
  | 'yaochi' // 瑤池仙宮
  | 'youming' // 幽冥司
  | 'tianji' // 天機閣
  | 'xianji'; // 仙籍司

export type ExpertiseType =
  | '命理'
  | '姻緣'
  | '律法'
  | '武力'
  | '丹道'
  | '交際'
  | '輪迴'
  | '推演'
  | '庶務';

export type OfficeRank =
  | '無品'
  | '九品'
  | '八品'
  | '七品'
  | '六品'
  | '五品'
  | '四品'
  | '三品'
  | '二品'
  | '一品';

export interface DepartmentMeta {
  id: DepartmentId;
  name: string;
  expertise: ExpertiseType;
  routineTitle: string;
  specialScope: string;
}

/**
 * 官職編制（Q07：基層不限編制 maxIncumbents = null，高階固定職缺 maxIncumbents = 1）
 */
export interface PositionSlot {
  positionId: string;
  departmentId: DepartmentId;
  title: string;
  rank: OfficeRank;
  maxIncumbents: number | null;
  incumbents: string[]; // lifeIds
  requiredMerit: number;
  requiredPerformance: number;
}

export interface CareerRecord {
  lifeId: string;
  departmentId: DepartmentId | null;
  positionId: string | null;
  rank: OfficeRank;
  /** M07：現職累計任期（月），升遷／降職／新任時歸零，跨月遞增 */
  tenureMonths?: number;
  merit: number; // 功德
  performance: number; // 政績
  reputation: number; // 聲望
  expertise: Record<ExpertiseType, number>; // 九專精跨部門永久保留
}

export interface OfficePermissions {
  hasOffice: boolean;
  departmentId: DepartmentId | null;
  canReadDepartment: boolean;
  canReadSecret: boolean;
  allowedActions: string[];
}

export interface Phase4OfficeSystem {
  positions: Record<string, PositionSlot>;
  careers: Record<string, CareerRecord>;
  /** 一次性核心 NPC 任職初始化標記（避免舊檔遷移漏初始化，亦絕不每月重設離職者） */
  npcSeeded?: boolean;
}
