import { InfoVisibility, Phase1Registry } from './phase1';

/**
 * 分層人口模擬層級（Q03）：
 * - core：核心角色與關注者，執行完整自主決策與事件互動
 * - general：一般人口，簡化運算
 * - background：背景人物，按需生成
 */
export type PopulationTier = 'core' | 'general' | 'background';

/**
 * NPC 短長期目標（Q09）
 */
export type NpcGoalType =
  | '修煉'
  | '職業'
  | '感情'
  | '家庭'
  | '財富'
  | '復仇'
  | '享樂'
  | '執念'
  | '權勢'
  | '自由';

export type EventSeverity = '日常' | '一般' | '特殊' | '重大' | '傳奇';

export type IntelChannel =
  | '天庭公報'
  | '三界傳聞'
  | '司命簿'
  | '姻緣簿'
  | '幽冥輪迴簿'
  | '天刑卷宗'
  | '鬼市密報'
  | '私人書信'
  | '仙友閒談'
  | '個人手札';

export type IntelCredibility = '已證實' | '目擊' | '傳聞' | '存疑' | '失實';

/**
 * 真實世界事件（歷史不可覆寫，與傳聞／情報分離）
 */
export interface WorldEvent {
  id: string;
  templateId: string;
  month: number;
  parties: string[]; // lifeIds
  severity: EventSeverity;
  visibility: InfoVisibility;
  outcome: string;
  summary: string;
}

/**
 * 情報／八卦紀錄（Q10：獨立於真實事件，含管道、可信度、熱度與知情範圍）
 */
export interface IntelRecord {
  id: string;
  eventRef: string;
  month: number;
  channel: IntelChannel;
  credibility: IntelCredibility;
  heat: number; // 0 ~ 100
  scope: InfoVisibility;
  knownBy: string[]; // lifeIds
  summary: string;
}

export interface Phase2World {
  seed: number;
  rngState: number;
  celestialMonth: number; // 天界月數（每 +1 月，人間 +1 年）
  mortalYearsElapsed: number;
  registry: Phase1Registry;
  tiers: Record<string, PopulationTier>; // lifeId -> tier
  goals: Record<string, NpcGoalType>; // lifeId -> current primary goal
  watchedLifeIds: string[];
  cooldowns: Record<string, number>; // `${templateId}:${actorLifeId}` -> nextEligibleMonth
  events: WorldEvent[];
  intels: IntelRecord[];
  eventSeq: number;
}
