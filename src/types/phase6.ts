/**
 * Phase 6：歷劫、凡間人生、死亡與輪迴資料模型（對照 GAME_DESIGN.md Q05 & Q15）
 */

export type TribulationCategory =
  | '情'
  | '親緣'
  | '權勢'
  | '生死'
  | '心魔'
  | '因果'
  | '富貴'
  | '複合';

export type TribulationTrigger =
  | '突破'
  | '貶謫'
  | '因果'
  | '申請'
  | '天庭指派'
  | '心魔'
  | '命簿干預';

export type MortalLifeStage =
  | '出生'
  | '童年'
  | '少年'
  | '成年'
  | '晚年'
  | '死亡'
  | '歸位';

export type TribulationOutcome = '進行中' | '圓滿' | '渡過' | '受挫' | '延長輪迴';

export type MemoryRetention = '完整保留' | '模糊殘留' | '封存遺忘';

export interface TribulationNodeLog {
  stage: MortalLifeStage;
  celestialMonth: number;
  mortalAge: number;
  summary: string;
}

export interface TribulationRecord {
  tribulationId: string;
  soulId: string;
  celestialLifeId: string; // 原天界人生 ID
  mortalLifeId: string; // 凡間獨立人生 ID（與天界共享同一 soulId）
  mortalName: string;
  category: TribulationCategory;
  trigger: TribulationTrigger;
  stage: MortalLifeStage;
  mortalAge: number;
  celestialMemorySealed: boolean; // 下凡封存天界記憶
  coTribulationSoulIds: string[]; // 多人共劫之靈魂 ID
  startMonth: number;
  endMonth: number | null;
  outcome: TribulationOutcome;
  memoryRetention: MemoryRetention | null;
  reincarnationCount: number; // 失敗延長輪迴次數
  logs: TribulationNodeLog[];
}

export interface Phase6TribulationSystem {
  records: Record<string, TribulationRecord>;
  seeded?: boolean;
}
