/**
 * Phase 5：紅線、姻緣、家庭資料模型（完全對照 GAME_DESIGN.md Q08 & Q14）
 */

export type RedThreadType =
  | '正緣'
  | '桃花緣'
  | '孽緣'
  | '夙世緣'
  | '單相思'
  | '未了緣'
  | '斷緣'
  | '偽緣';

export type RedThreadAction =
  | '查緣'
  | '牽線'
  | '強緣'
  | '弱緣'
  | '斷緣'
  | '續緣'
  | '移緣'
  | '藏緣'
  | '共劫';

export interface RedThreadKarmaEntry {
  id: string;
  month: number;
  actorLifeId: string;
  action: RedThreadAction;
  legal: boolean;
  note: string;
}

export interface RedThread {
  id: string;
  lifeAId: string;
  lifeBId: string;
  type: RedThreadType;
  strength: number; // 0 ~ 100（僅代表相遇與因果牽引強度，不強制愛情）
  hidden: boolean; // 藏緣狀態
  coTribulation: boolean; // 共劫標記
  createdMonth: number;
  history: RedThreadKarmaEntry[];
}

export type PartnershipType =
  | '凡間婚姻'
  | '天界道侶'
  | '聯姻'
  | '秘密伴侶'
  | '姻緣契約'
  | '非正式伴侶';

export type ChildOrigin = '生育' | '靈胎' | '收養';

export interface FamilyChildRecord {
  childLifeId: string;
  origin: ChildOrigin;
  birthMonth: number;
}

export interface FamilyUnit {
  id: string;
  partnerAId: string;
  partnerBId: string;
  partnershipType: PartnershipType;
  status: '存續' | '已分開' | '凡間留存';
  formedMonth: number;
  endedMonth?: number;
  children: FamilyChildRecord[];
}

export interface Phase5RomanceSystem {
  threads: Record<string, RedThread>;
  families: Record<string, FamilyUnit>;
  karmaLogs: RedThreadKarmaEntry[];
}
