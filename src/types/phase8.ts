import { LocationId } from './game';

/**
 * Phase 8：仙居書信、簡單探索、多人互動資料模型（對照 GAME_DESIGN.md Q17, Q18, Q20）
 */

export type LetterKind = '邀約' | '贈禮' | '請託' | '八卦密報' | '日常問候';

export type LetterStatus = '未讀' | '已接受' | '已婉拒' | '已忽略';

export interface ResidenceLetter {
  id: string;
  fromLifeId: string;
  fromName: string;
  month: number;
  kind: LetterKind;
  title: string;
  content: string;
  status: LetterStatus;
}

export type GatheringType = '清茶雅集' | '瑤池仙宴' | '月下論道' | '私密密談';

export interface GatheringRecord {
  id: string;
  month: number;
  type: GatheringType;
  hostLifeId: string;
  guestLifeIds: string[];
  highlights: string[];
  summary: string;
}

export interface ExploreEncounterRecord {
  id: string;
  month: number;
  locationId: LocationId;
  summary: string;
  involvedLifeIds: string[];
}

export interface Phase8SocialSystem {
  letters: ResidenceLetter[];
  cohabitantLifeIds: string[]; // 道侶共同居住清單（不做家具或房屋養成）
  gatherings: GatheringRecord[];
  encounters: ExploreEncounterRecord[];
  seeded?: boolean;
}
