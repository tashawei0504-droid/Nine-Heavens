import { Character, Gender, PersonalityTrait } from '../types/game';
import {
  AvatarRef,
  DirectedEmotion,
  InfoVisibility,
  Life,
  PersonalityTwelve,
  Phase1Registry,
  RaceType,
  Relationship,
  RelationshipType,
  RomanticOrientation,
  Soul,
} from '../types/phase1';

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

export function createEmptyPhase1Registry(): Phase1Registry {
  return {
    souls: {},
    lives: {},
    emotions: {},
    relationships: {},
  };
}

export function createDefaultPersonality(overrides: Partial<PersonalityTwelve> = {}): PersonalityTwelve {
  return {
    sociability: clamp(overrides.sociability ?? 50, 0, 100),
    expressiveness: clamp(overrides.expressiveness ?? 50, 0, 100),
    empathy: clamp(overrides.empathy ?? 50, 0, 100),
    morality: clamp(overrides.morality ?? 50, 0, 100),
    ambition: clamp(overrides.ambition ?? 50, 0, 100),
    scheming: clamp(overrides.scheming ?? 50, 0, 100),
    romanceView: clamp(overrides.romanceView ?? 50, 0, 100),
    possessiveness: clamp(overrides.possessiveness ?? 50, 0, 100),
    initiative: clamp(overrides.initiative ?? 50, 0, 100),
    courage: clamp(overrides.courage ?? 50, 0, 100),
    pride: clamp(overrides.pride ?? 50, 0, 100),
    stability: clamp(overrides.stability ?? 50, 0, 100),
  };
}

/**
 * 依十二維人格自然推導動態性格標籤（不覆蓋核心十二維數值）
 */
export function derivePersonalityTags(p: PersonalityTwelve): PersonalityTrait[] {
  const tags: PersonalityTrait[] = [];
  if (p.expressiveness <= 30 && p.sociability <= 40) tags.push('清冷');
  if (p.empathy >= 70 && p.stability >= 65) tags.push('溫潤');
  if (p.scheming >= 75 && p.morality <= 45) tags.push('腹黑');
  if (p.pride >= 75 && p.expressiveness <= 45) tags.push('傲嬌');
  if (p.possessiveness >= 80 && p.stability <= 35) tags.push('病嬌');
  if (p.courage >= 75 && p.sociability >= 65) tags.push('豪爽');
  if (p.romanceView >= 80) tags.push('癡情');
  if (p.romanceView <= 25 && p.sociability >= 65) tags.push('風流');
  if (p.ambition <= 25 && p.stability >= 65) tags.push('淡泊');
  if (p.possessiveness >= 75 && p.ambition >= 70) tags.push('偏執');

  if (tags.length === 0) {
    tags.push(p.empathy >= 50 ? '溫潤' : '淡泊');
  }
  return tags.slice(0, 3);
}

export interface CreateLifeInput {
  soulId: string;
  lifeId: string;
  name: string;
  gender: Gender;
  orientation?: RomanticOrientation;
  race?: RaceType;
  age?: number;
  apparentAge?: number;
  maxAge?: number;
  origin?: string;
  personality?: Partial<PersonalityTwelve>;
  avatarRef: AvatarRef;
  birthMonth?: number;
}

/**
 * 建立全新靈魂與首個人生實體
 */
export function createSoulAndLife(
  registry: Phase1Registry,
  input: CreateLifeInput
): { soul: Soul; life: Life } {
  const personality = createDefaultPersonality(input.personality);
  const life: Life = {
    lifeId: input.lifeId,
    soulId: input.soulId,
    name: input.name,
    gender: input.gender,
    orientation: input.orientation ?? '皆可',
    race: input.race ?? '天族',
    age: input.age ?? 100,
    apparentAge: input.apparentAge ?? 20,
    maxAge: input.maxAge ?? 10000,
    status: '存續',
    origin: input.origin ?? '新飛升無品小仙',
    personality,
    derivedTags: derivePersonalityTags(personality),
    avatarRef: input.avatarRef,
    birthMonth: input.birthMonth ?? 1,
    deathMonth: null,
    lifeHistory: [],
  };

  const soul: Soul = {
    soulId: input.soulId,
    lifeIds: [input.lifeId],
    activeLifeId: input.lifeId,
    tribulationIds: [],
    causalRefs: [],
    dissolved: false,
  };

  registry.souls[soul.soulId] = soul;
  registry.lives[life.lifeId] = life;
  return { soul, life };
}

/**
 * 輪迴或下凡歷劫：於既有靈魂下建立獨立新人生（soulId 不變、舊人生歷史永久保留）
 */
export function createNextLifeForSoul(
  registry: Phase1Registry,
  soulId: string,
  nextInput: Omit<CreateLifeInput, 'soulId'>
): Life {
  const soul = registry.souls[soulId];
  if (!soul) {
    throw new Error(`找不到靈魂：${soulId}`);
  }
  if (soul.dissolved) {
    throw new Error(`靈魂 ${soulId} 已神魂消散，無法建立新人生。`);
  }

  const personality = createDefaultPersonality(nextInput.personality);
  const life: Life = {
    lifeId: nextInput.lifeId,
    soulId,
    name: nextInput.name,
    gender: nextInput.gender,
    orientation: nextInput.orientation ?? '皆可',
    race: nextInput.race ?? '人族',
    age: nextInput.age ?? 0,
    apparentAge: nextInput.apparentAge ?? 0,
    maxAge: nextInput.maxAge ?? 80,
    status: '存續',
    origin: nextInput.origin ?? '下凡歷劫轉世',
    personality,
    derivedTags: derivePersonalityTags(personality),
    avatarRef: nextInput.avatarRef,
    birthMonth: nextInput.birthMonth ?? 1,
    deathMonth: null,
    lifeHistory: [],
  };

  registry.lives[life.lifeId] = life;
  soul.lifeIds.push(life.lifeId);
  soul.activeLifeId = life.lifeId;
  return life;
}

/**
 * 標記人生逝去：不刪除靈魂、不刪除人生與歷史
 */
export function markLifeDeceased(
  registry: Phase1Registry,
  lifeId: string,
  month: number,
  reason: string
): Life {
  const life = registry.lives[lifeId];
  if (!life) {
    throw new Error(`找不到人生：${lifeId}`);
  }
  life.status = '已逝';
  life.deathMonth = month;
  life.lifeHistory.push(`[第${month}月] ${reason}`);
  return life;
}

export function emotionKey(fromLifeId: string, toLifeId: string): string {
  return `${fromLifeId}->${toLifeId}`;
}

export function getDirectedEmotion(
  registry: Phase1Registry,
  fromLifeId: string,
  toLifeId: string
): DirectedEmotion {
  const existing = registry.emotions[emotionKey(fromLifeId, toLifeId)];
  if (existing) return existing;
  return {
    fromLifeId,
    toLifeId,
    affection: 0,
    admiration: 0,
    trust: 0,
    desire: 0,
    obsession: 0,
    resentment: 0,
  };
}

/**
 * 更新六維單向情感（僅影響 from -> to，絕不自動改動 to -> from，並嚴格夾制數值範圍）
 */
export function updateDirectedEmotion(
  registry: Phase1Registry,
  fromLifeId: string,
  toLifeId: string,
  delta: Partial<Omit<DirectedEmotion, 'fromLifeId' | 'toLifeId'>>
): DirectedEmotion {
  const current = getDirectedEmotion(registry, fromLifeId, toLifeId);
  const updated: DirectedEmotion = {
    fromLifeId,
    toLifeId,
    affection: clamp(current.affection + (delta.affection ?? 0), -100, 100),
    admiration: clamp(current.admiration + (delta.admiration ?? 0), 0, 100),
    trust: clamp(current.trust + (delta.trust ?? 0), 0, 100),
    desire: clamp(current.desire + (delta.desire ?? 0), 0, 100),
    obsession: clamp(current.obsession + (delta.obsession ?? 0), 0, 100),
    resentment: clamp(current.resentment + (delta.resentment ?? 0), 0, 100),
  };
  registry.emotions[emotionKey(fromLifeId, toLifeId)] = updated;
  return updated;
}

/**
 * 新增多重關係：同一對人物可並存不同類型（如師門 + 天界道侶 + 仇敵）互不覆蓋
 */
export function addRelationship(
  registry: Phase1Registry,
  input: {
    id: string;
    partyA: string;
    partyB: string;
    type: RelationshipType;
    startMonth: number;
    visibility?: InfoVisibility;
    sourceEventId?: string;
  }
): Relationship {
  const rel: Relationship = {
    id: input.id,
    parties: [input.partyA, input.partyB],
    type: input.type,
    active: true,
    startMonth: input.startMonth,
    endMonth: null,
    visibility: input.visibility ?? '公開',
    sourceEventId: input.sourceEventId,
  };
  registry.relationships[rel.id] = rel;
  return rel;
}

export function endRelationship(
  registry: Phase1Registry,
  relationshipId: string,
  endMonth: number
): Relationship {
  const rel = registry.relationships[relationshipId];
  if (!rel) {
    throw new Error(`找不到關係：${relationshipId}`);
  }
  rel.active = false;
  rel.endMonth = endMonth;
  return rel;
}

export function getRelationshipsBetween(
  registry: Phase1Registry,
  lifeA: string,
  lifeB: string,
  activeOnly = false
): Relationship[] {
  return Object.values(registry.relationships).filter((rel) => {
    const match =
      (rel.parties[0] === lifeA && rel.parties[1] === lifeB) ||
      (rel.parties[0] === lifeB && rel.parties[1] === lifeA);
    if (!match) return false;
    return activeOnly ? rel.active : true;
  });
}

/**
 * 更換外觀渲染器或素材：保證不變動 soulId 與 lifeId
 */
export function replaceLifeAvatar(
  registry: Phase1Registry,
  lifeId: string,
  nextAvatarRef: AvatarRef
): Life {
  const life = registry.lives[lifeId];
  if (!life) {
    throw new Error(`找不到人生：${lifeId}`);
  }
  life.avatarRef = nextAvatarRef;
  return life;
}

/**
 * 向下相容橋接：將既有 Character 無損映射為 Phase 1 Soul + Life，不破壞舊存檔
 */
export function bridgeCharacterToPhase1(
  registry: Phase1Registry,
  char: Character,
  currentMonth = 1
): { soul: Soul; life: Life } {
  const soulId = `soul_${char.id}`;
  const lifeId = `life_${char.id}_1`;
  const { soul, life } = createSoulAndLife(registry, {
    soulId,
    lifeId,
    name: char.name,
    gender: char.gender,
    age: char.age,
    apparentAge: Math.min(char.age, 26),
    maxAge: char.maxAge,
    origin: char.origin,
    avatarRef: {
      renderer: 'svg-procedural',
      svgGenes: char.avatar,
    },
    birthMonth: currentMonth,
  });
  life.lifeHistory = [...char.lifeHistory];
  return { soul, life };
}
