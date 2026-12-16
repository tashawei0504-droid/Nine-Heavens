/**
 * Phase 7：天規、刑罰、經濟與節慶資料模型（完全對照 GAME_DESIGN.md Q16, Q19, Q21）
 */

export type HeavenlyOffense =
  | '擅改天命'
  | '姻緣舞弊'
  | '失職'
  | '濫權'
  | '洩密'
  | '干預凡間'
  | '貪腐'
  | '傷害'
  | '違約';

/**
 * 五級刑罰（Q19）：
 * 1: 訓誡罰俸政績
 * 2: 停降職限權
 * 3: 撤職封修強制歷劫
 * 4: 貶凡削仙籍幽禁
 * 5: 極重大神魂消散
 */
export type PunishmentLevel = 1 | 2 | 3 | 4 | 5;

export type CaseVerdict = '審理中' | '定罪' | '無罪' | '已翻案';

export interface LawCase {
  caseId: string;
  accusedLifeId: string;
  offense: HeavenlyOffense;
  actualGuilty: boolean; // 真相（與證據分離，允許冤案與翻案）
  evidenceScore: number; // 0 ~ 100（天刑司掌握之證據強度）
  filedMonth: number;
  verdict: CaseVerdict;
  punishmentLevel: PunishmentLevel | null;
  resolvedMonth: number | null;
  note: string;
}

export type CurrencyType = '仙晶' | '靈石' | '銀兩' | '冥幣';

export type LivingStandard = '清修' | '常規' | '雅緻' | '豪奢';

export interface CurrencyWallet {
  仙晶: number;
  靈石: number;
  銀兩: number;
  冥幣: number;
}

export interface EconomyLedgerEntry {
  month: number;
  currency: CurrencyType;
  delta: number;
  reason: string;
}

export type FestivalType =
  | '新歲仙宴'
  | '上元燈會'
  | '蟠桃盛宴'
  | '七夕乞巧宴'
  | '中元普渡'
  | '年終述職大典';

export interface FestivalRecord {
  id: string;
  year: number;
  month: number;
  type: FestivalType;
  summary: string;
}

export interface Phase7GovernanceSystem {
  cases: Record<string, LawCase>;
  wallet: CurrencyWallet;
  livingStandard: LivingStandard;
  ledger: EconomyLedgerEntry[];
  festivals: FestivalRecord[];
}
