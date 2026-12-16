import { AvatarGenes, Gender, PersonalityTrait } from './game';

export type RaceType =
  | '人族'
  | '天族'
  | '妖族'
  | '魔族'
  | '鬼族'
  | '神獸'
  | '上古神族'
  | '混血';

export type RomanticOrientation = '異性' | '同性' | '皆可' | '無浪漫傾向';

export type LifeStatus =
  | '存續'
  | '歷劫中'
  | '閉關'
  | '沉睡'
  | '封印'
  | '貶謫'
  | '墮魔'
  | '重傷'
  | '失憶'
  | '已逝'
  | '神魂消散';

/**
 * 十二維人格（依 Q13 規格，每維 0～100）
 */
export interface PersonalityTwelve {
  sociability: number; // 社交
  expressiveness: number; // 情緒表達
  empathy: number; // 同理心
  morality: number; // 道德
  ambition: number; // 野心
  scheming: number; // 謀略
  romanceView: number; // 感情觀（專一傾向）
  possessiveness: number; // 佔有
  initiative: number; // 主動
  courage: number; // 膽識
  pride: number; // 自尊
  stability: number; // 情緒穩定
}

/**
 * 外觀介面（依 Q23 / ASSET_GUIDE：保留抽象介面，未來可自 SVG 替換為正面胸像分層紙娃娃而不改人物 ID）
 */
export interface AvatarRef {
  renderer: 'svg-procedural' | 'layered-bust-2d';
  svgGenes?: AvatarGenes;
  assetIds?: {
    baseId: string;
    faceId: string;
    hairId: string;
    outfitId: string;
    accessoryIds: string[];
  };
}

/**
 * 靈魂實體（跨輪迴、跨歷劫不變；死亡不刪除靈魂與歷史）
 */
export interface Soul {
  soulId: string;
  lifeIds: string[];
  activeLifeId: string;
  tribulationIds: string[];
  causalRefs: string[];
  dissolved: boolean;
}

/**
 * 人生實體（每次轉世或凡間歷劫擁有獨立 lifeId，共享同一 soulId）
 */
export interface Life {
  lifeId: string;
  soulId: string;
  name: string;
  gender: Gender;
  orientation: RomanticOrientation;
  race: RaceType;
  age: number;
  apparentAge: number;
  maxAge: number;
  status: LifeStatus;
  origin: string;
  personality: PersonalityTwelve;
  derivedTags: PersonalityTrait[];
  avatarRef: AvatarRef;
  birthMonth: number;
  deathMonth: number | null;
  lifeHistory: string[];
}

/**
 * 六維單向情感（依 Q14：好感 -100～100，其餘五維 0～100；A→B 與 B→A 完全獨立）
 */
export interface DirectedEmotion {
  fromLifeId: string;
  toLifeId: string;
  affection: number; // -100 ~ 100
  admiration: number; // 0 ~ 100
  trust: number; // 0 ~ 100
  desire: number; // 0 ~ 100
  obsession: number; // 0 ~ 100
  resentment: number; // 0 ~ 100
}

export type RelationshipType =
  | '血緣'
  | '師門'
  | '職務'
  | '同門好友'
  | '凡間婚姻'
  | '天界道侶'
  | '聯姻'
  | '秘密伴侶'
  | '姻緣契約'
  | '情敵'
  | '仇敵'
  | '因果';

export type InfoVisibility = '公開' | '地區' | '部門' | '私人' | '秘密' | '傳聞';

/**
 * 多重客觀／主觀關係（同一對人物可同時擁有多筆不同類型關係，互不覆蓋）
 */
export interface Relationship {
  id: string;
  parties: [string, string];
  type: RelationshipType;
  active: boolean;
  startMonth: number;
  endMonth: number | null;
  visibility: InfoVisibility;
  sourceEventId?: string;
}

export interface Phase1Registry {
  souls: Record<string, Soul>;
  lives: Record<string, Life>;
  emotions: Record<string, DirectedEmotion>; // key: `${fromLifeId}->${toLifeId}`
  relationships: Record<string, Relationship>;
}
