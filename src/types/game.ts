import type { Phase2World } from './phase2';
import type { Watchlist } from '../engine/phase3Gossip';
import type { Phase4OfficeSystem } from './phase4';
import type { PromotionProposal } from '../engine/phase4Offices';
import type { Phase5RomanceSystem } from './phase5';
import type { Phase6TribulationSystem } from './phase6';
import type { Phase7GovernanceSystem } from './phase7';
import type { Phase8SocialSystem } from './phase8';

export type Gender = 'female' | 'male';

export interface AvatarGenes {
  faceShape: number; // 0: 鵝蛋臉, 1: 瓜子臉, 2: 圓潤臉, 3: 清瘦長臉
  skinColor: string;
  hairStyle: number; // 0: 長直披髮, 1: 雙髻/高馬尾, 2: 仙氣半束, 3: 俠客束冠, 4: 溫婉低盤
  hairColor: string;
  eyeShape: number; // 0: 丹鳳眼, 1: 杏眼, 2: 桃花眼, 3: 細長冷眼
  eyeColor: string;
  browShape: number; // 0: 柳葉眉, 1: 劍眉, 2: 遠山眉
  noseShape: number; // 0: 秀氣小鼻, 1: 挺直鼻樑, 2: 柔和圓鼻
  mouthShape: number; // 0: 櫻桃微笑, 1: 清冷抿唇, 2: 溫柔淺笑, 3: 桀驁微揚
  lipColor: string;
  robeColor: string;
  robeAccent: string;
  accessory: number; // 0: 無, 1: 額間花鈿, 2: 雲紋抹額, 3: 淚痣, 4: 硃砂眉心點
}

export type RealmName = '散仙境' | '靈官境' | '地仙境' | '天仙境' | '上神境';

export interface RealmInfo {
  name: RealmName;
  level: number; // 1 ~ 9
  exp: number;
  maxExp: number;
}

export type ElementType = '金' | '木' | '水' | '火' | '土';

export interface SpiritRoot {
  type: '天靈根' | '雙靈根' | '三靈根' | '雜靈根';
  elements: ElementType[];
  bonus: number; // 修煉速度倍率
}

export type PersonalityTrait =
  | '清冷'
  | '溫潤'
  | '腹黑'
  | '傲嬌'
  | '病嬌'
  | '豪爽'
  | '癡情'
  | '風流'
  | '淡泊'
  | '偏執';

export type RelationLabel =
  | '陌生'
  | '點頭之交'
  | '同門好友'
  | '情愫暗生'
  | '道侶'
  | '情敵'
  | '仇敵'
  | '師徒';

export interface RelationRecord {
  targetId: string;
  affection: number; // -100 ~ 100
  label: RelationLabel;
  memory: string[]; // 近期互動記憶
}

export type ImmortalStatus = '在位仙官' | '下凡歷劫' | '渡劫歸位';

export type LocationId = 'residence' | 'siming' | 'yaochi' | 'nantian' | 'ghost_market' | 'mortal_realm';

export interface LocationInfo {
  id: LocationId;
  name: string;
  subtitle: string;
  desc: string;
}

export interface Character {
  id: string;
  name: string;
  gender: Gender;
  age: number;
  maxAge: number;
  title: string;
  sect: string;
  location: LocationId;
  immortalStatus: ImmortalStatus;
  tribulationCount: number;
  origin: string;
  appearanceDesc: string;
  lifeHistory: string[];
  realm: RealmInfo;
  spiritRoot: SpiritRoot;
  traits: PersonalityTrait[];
  charm: number; // 魅力 1~100
  alchemy: number; // 丹道造詣 1~100
  mood: number; // 心境 0~100
  avatar: AvatarGenes;
  bio: string;
  relations: Record<string, RelationRecord>; // key 為對象 id
}

export interface HerbItem {
  id: string;
  name: string;
  grade: '凡品' | '靈品' | '玄品';
  growMonths: number;
  value: number;
  desc: string;
}

export interface HerbPlot {
  plotId: number;
  herbId: string | null;
  progress: number; // 已成長月數
  ready: boolean;
}

export interface PillRecipe {
  id: string;
  name: string;
  requiredHerbId: string;
  requiredHerbCount: number;
  requiredAlchemy: number;
  effectType: 'exp' | 'charm' | 'gift' | 'lifespan' | 'breakthrough';
  effectValue: number;
  desc: string;
}

export interface SectMission {
  id: string;
  title: string;
  desc: string;
  rewardStones: number;
  rewardExp: number;
  rewardAlchemy: number;
  completed: boolean;
}

export type ChronicleCategory = '修煉' | '社交' | '八卦' | '丹道' | '宗門' | '奇遇';

export interface ChronicleEntry {
  id: string;
  year: number;
  month: number;
  category: ChronicleCategory;
  title: string;
  content: string;
  involvedIds?: string[];
}

export interface InterventionChoice {
  label: string;
  desc: string;
  effect: 'help' | 'sabotage' | 'watch';
}

export interface PendingEvent {
  id: string;
  title: string;
  desc: string;
  npcId: string;
  secondNpcId?: string;
  choices: InterventionChoice[];
}

export interface GiftItem {
  id: string;
  name: string;
  price: number;
  preferredTraits: PersonalityTrait[];
  baseAffection: number;
  bonusAffection: number;
  desc: string;
}

export interface CosmeticItem {
  id: string;
  name: string;
  type: 'robe' | 'accessory';
  price: number;
  charmBonus: number;
  robeColor?: string;
  robeAccent?: string;
  accessoryId?: number;
  desc: string;
}

export interface GameState {
  year: number;
  month: number;
  actionPoints: number;
  maxActionPoints: number;
  spiritStones: number;
  player: Character;
  npcs: Character[];
  herbs: Record<string, number>; // herbId -> 數量
  pills: Record<string, number>; // pillId -> 數量
  gifts: Record<string, number>; // giftId -> 數量
  wardrobe: Record<string, number>; // cosmeticId -> 持有數量
  unlockedRecipes: string[];
  plots: HerbPlot[];
  missions: SectMission[];
  chronicle: ChronicleEntry[];
  pendingEvent: PendingEvent | null;
  // Phase 1-8 統一整合狀態（向下相容舊存檔）
  worldV2?: Phase2World;
  watchlist?: Watchlist;
  officeSystem?: Phase4OfficeSystem;
  romanceSystem?: Phase5RomanceSystem;
  tribulationSystem?: Phase6TribulationSystem;
  governanceSystem?: Phase7GovernanceSystem;
  socialSystem?: Phase8SocialSystem;
  onboardingDone?: boolean;
  pendingPromotion?: PromotionProposal | null;
  aiSettings: {
    enabled: boolean;
    provider: 'local' | 'custom-openai-compatible';
    endpoint: string;
    apiKey: string;
    model: string;
  };
}
