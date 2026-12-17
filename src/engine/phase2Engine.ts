import { Gender } from '../types/game';
import { RaceType, RomanticOrientation } from '../types/phase1';
import {
  IntelRecord,
  NpcGoalType,
  Phase2World,
  PopulationTier,
  WorldEvent,
} from '../types/phase2';
import {
  addRelationship,
  createEmptyPhase1Registry,
  createSoulAndLife,
  getDirectedEmotion,
  getRelationshipsBetween,
  updateDirectedEmotion,
} from './phase1Model';
import { SeededRng } from './rng';

const SURNAMES = ['雲', '沈', '謝', '陸', '蕭', '楚', '白', '溫', '慕', '江', '秦', '洛', '墨', '君', '容', '祁'];
const GIVEN_FEMALE = ['清秋', '挽月', '如煙', '靈溪', '青禾', '疏影', '知微', '錦書', '采薇', '凝霜'];
const GIVEN_MALE = ['無塵', '清晏', '長風', '景行', '辭鏡', '墨白', '懷瑾', '星河', '玄策', '青崖'];
const RACES: RaceType[] = ['天族', '人族', '妖族', '魔族', '鬼族', '神獸', '上古神族', '混血'];
const ORIENTATIONS: RomanticOrientation[] = ['異性', '同性', '皆可', '無浪漫傾向'];
const GOALS: NpcGoalType[] = ['修煉', '職業', '感情', '家庭', '財富', '復仇', '享樂', '執念', '權勢', '自由'];

export interface CreateWorldOptions {
  coreCount?: number;
  generalCount?: number;
}

/**
 * 依種子建立可重現的 Phase 2 分層人口世界（預設 30 核心 + 70 一般，依 Q03 暫定基準）
 */
export function createPhase2World(seed: number, options: CreateWorldOptions = {}): Phase2World {
  const coreCount = options.coreCount ?? 30;
  const generalCount = options.generalCount ?? 70;
  const rng = new SeededRng(seed);
  const registry = createEmptyPhase1Registry();
  const tiers: Record<string, PopulationTier> = {};
  const goals: Record<string, NpcGoalType> = {};

  const total = coreCount + generalCount;
  for (let i = 0; i < total; i++) {
    const gender: Gender = rng.next() < 0.5 ? 'female' : 'male';
    const name = rng.pick(SURNAMES) + rng.pick(gender === 'female' ? GIVEN_FEMALE : GIVEN_MALE);
    const soulId = `soul_${i + 1}`;
    const lifeId = `life_${i + 1}_1`;
    const tier: PopulationTier = i < coreCount ? 'core' : 'general';

    createSoulAndLife(registry, {
      soulId,
      lifeId,
      name,
      gender,
      orientation: rng.pick(ORIENTATIONS),
      race: rng.pick(RACES),
      age: rng.int(80, 1200),
      apparentAge: rng.int(18, 32),
      maxAge: 10000,
      personality: {
        sociability: rng.int(10, 95),
        expressiveness: rng.int(10, 95),
        empathy: rng.int(10, 95),
        morality: rng.int(10, 95),
        ambition: rng.int(10, 95),
        scheming: rng.int(10, 95),
        romanceView: rng.int(10, 95),
        possessiveness: rng.int(10, 95),
        initiative: rng.int(10, 95),
        courage: rng.int(10, 95),
        pride: rng.int(10, 95),
        stability: rng.int(10, 95),
      },
      avatarRef: { renderer: 'svg-procedural' },
      birthMonth: 1,
    });

    tiers[lifeId] = tier;
    goals[lifeId] = rng.pick(GOALS);
  }

  return {
    seed,
    rngState: rng.getState(),
    celestialMonth: 1,
    mortalYearsElapsed: 0,
    registry,
    tiers,
    goals,
    watchedLifeIds: [],
    cooldowns: {},
    events: [],
    intels: [],
    eventSeq: 0,
  };
}

/**
 * M01 按需生成新 NPC（遊歷、公務、宴會、介紹等情境使用），確保 soulId / lifeId 唯一且不重骰既有角色
 */
export function spawnOnDemandNpc(
  world: Phase2World,
  options: { tier?: PopulationTier; gender?: Gender; race?: RaceType } = {}
): string {
  const rng = new SeededRng(world.rngState);
  const existingCount = Object.keys(world.registry.souls).length;
  let seq = existingCount + 1;
  while (world.registry.souls[`soul_${seq}`]) {
    seq += 1;
  }
  const soulId = `soul_${seq}`;
  const lifeId = `life_${seq}_1`;
  const gender: Gender = options.gender ?? (rng.next() < 0.5 ? 'female' : 'male');
  const name = rng.pick(SURNAMES) + rng.pick(gender === 'female' ? GIVEN_FEMALE : GIVEN_MALE);

  createSoulAndLife(world.registry, {
    soulId,
    lifeId,
    name,
    gender,
    orientation: rng.pick(ORIENTATIONS),
    race: options.race ?? rng.pick(RACES),
    age: rng.int(80, 1200),
    apparentAge: rng.int(18, 32),
    maxAge: 10000,
    personality: {
      sociability: rng.int(10, 95),
      expressiveness: rng.int(10, 95),
      empathy: rng.int(10, 95),
      morality: rng.int(10, 95),
      ambition: rng.int(10, 95),
      scheming: rng.int(10, 95),
      romanceView: rng.int(10, 95),
      possessiveness: rng.int(10, 95),
      initiative: rng.int(10, 95),
      courage: rng.int(10, 95),
      pride: rng.int(10, 95),
      stability: rng.int(10, 95),
    },
    avatarRef: { renderer: 'svg-procedural' },
    birthMonth: world.celestialMonth,
  });

  world.tiers[lifeId] = options.tier ?? 'general';
  world.goals[lifeId] = rng.pick(GOALS);
  world.rngState = rng.getState();
  return lifeId;
}

/**
 * 關注人物（Q03）：將一般人口提升至 core 模擬層級（不改變情感機率）
 */
export function promoteToWatched(world: Phase2World, lifeId: string): boolean {
  if (!world.registry.lives[lifeId]) return false;
  if (!world.watchedLifeIds.includes(lifeId)) {
    world.watchedLifeIds.push(lifeId);
  }
  if (world.tiers[lifeId] !== 'core') {
    world.tiers[lifeId] = 'core';
  }
  return true;
}

function isOnCooldown(world: Phase2World, templateId: string, actorLifeId: string): boolean {
  const key = `${templateId}:${actorLifeId}`;
  const nextEligible = world.cooldowns[key] ?? 0;
  return world.celestialMonth < nextEligible;
}

function setCooldown(
  world: Phase2World,
  templateId: string,
  actorLifeId: string,
  cooldownMonths: number
) {
  const key = `${templateId}:${actorLifeId}`;
  world.cooldowns[key] = world.celestialMonth + cooldownMonths;
}

function recordEventAndIntel(
  world: Phase2World,
  event: Omit<WorldEvent, 'id' | 'month'>,
  intel: Omit<IntelRecord, 'id' | 'eventRef' | 'month'>
) {
  world.eventSeq += 1;
  const eventId = `evt_${world.celestialMonth}_${world.eventSeq}`;
  const fullEvent: WorldEvent = {
    ...event,
    id: eventId,
    month: world.celestialMonth,
  };
  const fullIntel: IntelRecord = {
    ...intel,
    id: `intel_${world.celestialMonth}_${world.eventSeq}`,
    eventRef: eventId,
    month: world.celestialMonth,
  };
  world.events.push(fullEvent);
  world.intels.push(fullIntel);
}

/**
 * 單月自主推進（Q06：天界 +1 月、人間 +1 年；無玩家行動仍可自主發展）
 */
export function stepCelestialMonth(world: Phase2World): Phase2World {
  const rng = new SeededRng(world.rngState);
  world.celestialMonth += 1;
  world.mortalYearsElapsed += 1;

  const aliveLifeIds = Object.keys(world.registry.lives).filter(
    (id) => world.registry.lives[id].status === '存續'
  );

  // 僅對 core（含關注提升者）執行完整自主決策；一般人口採簡化演算，避免兩兩全掃描
  const activeCoreIds = aliveLifeIds.filter((id) => world.tiers[id] === 'core');

  // 每月抽取最多 6 位核心角色執行顯著自主事件，控制事件密度
  const maxActorsThisMonth = Math.min(6, activeCoreIds.length);
  for (let step = 0; step < maxActorsThisMonth; step++) {
    const actorId = rng.pick(activeCoreIds);
    const actor = world.registry.lives[actorId];
    if (!actor || aliveLifeIds.length < 2) continue;

    // 抽樣 1 位對象
    let targetId = rng.pick(activeCoreIds);
    if (targetId === actorId) {
      targetId = rng.pick(aliveLifeIds);
    }
    if (targetId === actorId) continue;
    const target = world.registry.lives[targetId];
    if (!target) continue;

    const emo = getDirectedEmotion(world.registry, actorId, targetId);
    const goal = world.goals[actorId];

    // 1. 情愫暗生（前置條件：好感 >= 25 且不在冷卻）
    if (
      (goal === '感情' || goal === '執念' || emo.affection >= 25) &&
      emo.affection >= 25 &&
      !isOnCooldown(world, 'evt_romance_spark', actorId)
    ) {
      updateDirectedEmotion(world.registry, actorId, targetId, {
        affection: rng.int(8, 16),
        admiration: rng.int(5, 12),
        desire: rng.int(4, 10),
      });
      updateDirectedEmotion(world.registry, targetId, actorId, {
        affection: rng.int(3, 10),
      });
      setCooldown(world, 'evt_romance_spark', actorId, 3);
      recordEventAndIntel(
        world,
        {
          templateId: 'evt_romance_spark',
          parties: [actorId, targetId],
          severity: '一般',
          visibility: '地區',
          outcome: '情愫升溫',
          summary: `${actor.name}與${target.name}月下共論大道，彼此心弦微動。`,
        },
        {
          channel: '三界傳聞',
          credibility: '傳聞',
          heat: 45,
          scope: '地區',
          knownBy: [actorId, targetId],
          summary: `傳聞${actor.name}近來對${target.name}頗為在意，二人常於雲海同行。`,
        }
      );
      continue;
    }

    // 2. 結怨衝突（前置條件：怨恨 >= 30 或好感 <= -15，且不在冷卻）
    if (
      (goal === '復仇' || emo.resentment >= 30 || emo.affection <= -15) &&
      (emo.resentment >= 20 || emo.affection <= -10 || actor.personality.morality <= 35) &&
      !isOnCooldown(world, 'evt_rivalry_clash', actorId)
    ) {
      updateDirectedEmotion(world.registry, actorId, targetId, {
        affection: -rng.int(10, 20),
        resentment: rng.int(12, 22),
        trust: -rng.int(8, 15),
      });
      updateDirectedEmotion(world.registry, targetId, actorId, {
        affection: -rng.int(8, 16),
        resentment: rng.int(10, 18),
      });
      const existingRels = getRelationshipsBetween(world.registry, actorId, targetId, true);
      if (!existingRels.some((r) => r.type === '仇敵')) {
        addRelationship(world.registry, {
          id: `rel_rival_${world.celestialMonth}_${world.eventSeq + 1}`,
          partyA: actorId,
          partyB: targetId,
          type: '仇敵',
          startMonth: world.celestialMonth,
          visibility: '公開',
        });
      }
      setCooldown(world, 'evt_rivalry_clash', actorId, 3);
      recordEventAndIntel(
        world,
        {
          templateId: 'evt_rivalry_clash',
          parties: [actorId, targetId],
          severity: '特殊',
          visibility: '公開',
          outcome: '結下樑子',
          summary: `${actor.name}與${target.name}因立場與舊怨當眾起衝突，氣氛劍拔弩張。`,
        },
        {
          channel: '天庭公報',
          credibility: '目擊',
          heat: 68,
          scope: '公開',
          knownBy: [actorId, targetId],
          summary: `眾仙目擊${actor.name}與${target.name}爆發口角，疑已結仇。`,
        }
      );
      continue;
    }

    // 3. 雲海結交（一般自主社交，冷卻 2 個月）
    if (!isOnCooldown(world, 'evt_social_bond', actorId)) {
      const updated = updateDirectedEmotion(world.registry, actorId, targetId, {
        affection: rng.int(10, 18),
        trust: rng.int(6, 14),
      });
      updateDirectedEmotion(world.registry, targetId, actorId, {
        affection: rng.int(6, 14),
        trust: rng.int(4, 10),
      });
      if (updated.affection >= 25) {
        const existingRels = getRelationshipsBetween(world.registry, actorId, targetId, true);
        if (!existingRels.some((r) => r.type === '同門好友')) {
          addRelationship(world.registry, {
            id: `rel_friend_${world.celestialMonth}_${world.eventSeq + 1}`,
            partyA: actorId,
            partyB: targetId,
            type: '同門好友',
            startMonth: world.celestialMonth,
            visibility: '公開',
          });
        }
      }
      setCooldown(world, 'evt_social_bond', actorId, 2);
      recordEventAndIntel(
        world,
        {
          templateId: 'evt_social_bond',
          parties: [actorId, targetId],
          severity: '日常',
          visibility: '地區',
          outcome: '結交同道',
          summary: `${actor.name}與${target.name}以茶會友，相談甚歡。`,
        },
        {
          channel: '仙友閒談',
          credibility: '已證實',
          heat: 25,
          scope: '地區',
          knownBy: [actorId, targetId],
          summary: `${actor.name}與${target.name}近來常被目擊同席飲茶，相談甚歡。`,
        }
      );
    }
  }

  world.rngState = rng.getState();
  return world;
}

/**
 * 批次推進 N 個天界月（完全等同逐月呼叫 stepCelestialMonth）
 */
export function advanceMonths(world: Phase2World, months: number): Phase2World {
  const safeMonths = Math.max(0, Math.floor(months));
  for (let i = 0; i < safeMonths; i++) {
    stepCelestialMonth(world);
  }
  return world;
}
