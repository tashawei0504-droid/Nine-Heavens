import { Character, LocationId } from '../types/game';
import { Phase2World } from '../types/phase2';
import { Phase4OfficeSystem } from '../types/phase4';
import {
  ExploreEncounterRecord,
  GatheringRecord,
  GatheringType,
  LetterKind,
  Phase8SocialSystem,
  ResidenceLetter,
} from '../types/phase8';
import { createSoulAndLife, getDirectedEmotion, updateDirectedEmotion } from './phase1Model';
import { getCareerPermissions } from './phase4Offices';

export function createPhase8SocialSystem(): Phase8SocialSystem {
  return {
    letters: [],
    cohabitantLifeIds: [],
    gatherings: [],
    encounters: [],
    seeded: false,
  };
}

/**
 * 開局預先於仙居案頭放置 1 封迎新問候信（輕量內容，不造成操作負擔）
 */
export function seedInitialLetters(sys: Phase8SocialSystem, world: Phase2World): void {
  if (sys.seeded === true) return;
  const firstCoreId = Object.entries(world.tiers).find(([, t]) => t === 'core')?.[0];
  const sender = firstCoreId ? world.registry.lives[firstCoreId] : null;
  if (sender) {
    sys.letters.unshift({
      id: `letter_init_${world.celestialMonth}_${sender.lifeId}`,
      fromLifeId: sender.lifeId,
      fromName: sender.name,
      month: world.celestialMonth,
      kind: '日常問候',
      title: `初登九重天・${sender.name}致意`,
      content: `聞君新飛升入駐仙居，特修書一封致意。日後若有閒暇，不妨赴茶會共賞三界趣聞。`,
      status: '未讀',
    });
  }
  sys.seeded = true;
}

/**
 * 處理仙居書信（Q11 / Q18：玩家可接受、婉拒或忽略，並更新情感與保留互動摘要）
 */
export function respondToLetter(
  sys: Phase8SocialSystem,
  world: Phase2World,
  letterId: string,
  decision: 'accept' | 'decline' | 'ignore'
): { ok: true; letter: ResidenceLetter } | { ok: false; error: string } {
  const letter = sys.letters.find((l) => l.id === letterId);
  if (!letter) return { ok: false, error: '找不到對應書信。' };

  if (decision === 'accept') {
    letter.status = '已接受';
    updateDirectedEmotion(world.registry, letter.fromLifeId, 'life_player', {
      affection: 8,
      trust: 5,
    });
  } else if (decision === 'decline') {
    letter.status = '已婉拒';
    updateDirectedEmotion(world.registry, letter.fromLifeId, 'life_player', {
      affection: -2,
    });
  } else {
    letter.status = '已忽略';
  }

  return { ok: true, letter };
}

/**
 * 依 NPC 唯一 id 取得或穩定註冊對應的 worldV2 lifeId（不依賴名稱或陣列順序）
 */
export function resolveOrRegisterNpcLifeId(
  world: Phase2World,
  npc: Pick<Character, 'id' | 'name' | 'gender' | 'age' | 'maxAge'>
): string {
  if (world.registry.lives[npc.id]) {
    return npc.id;
  }
  const stableLifeId = npc.id.startsWith('life_') ? npc.id : `life_npc_${npc.id}`;
  if (world.registry.lives[stableLifeId]) {
    return stableLifeId;
  }
  const stableSoulId = `soul_npc_${npc.id}`;
  createSoulAndLife(world.registry, {
    soulId: stableSoulId,
    lifeId: stableLifeId,
    name: npc.name,
    gender: npc.gender,
    orientation: '皆可',
    race: '天族',
    age: npc.age,
    apparentAge: 22,
    maxAge: npc.maxAge,
    personality: {
      sociability: 60,
      expressiveness: 60,
      empathy: 65,
      morality: 70,
      ambition: 55,
      scheming: 40,
      romanceView: 70,
      possessiveness: 50,
      initiative: 60,
      courage: 60,
      pride: 55,
      stability: 65,
    },
    avatarRef: { renderer: 'svg-procedural' },
    birthMonth: world.celestialMonth,
  });
  world.tiers[stableLifeId] = 'core';
  world.goals[stableLifeId] = '感情';
  return stableLifeId;
}

/**
 * 邀請道侶共同居住於仙居（Q18：輕量同居，不做房屋建造）
 */
export function inviteCohabitant(
  sys: Phase8SocialSystem,
  world: Phase2World,
  partnerLifeId: string
): { ok: true } | { ok: false; error: string } {
  if (!world.registry.lives[partnerLifeId]) {
    return { ok: false, error: '找不到對應仙友。' };
  }
  if (!sys.cohabitantLifeIds.includes(partnerLifeId)) {
    sys.cohabitantLifeIds.push(partnerLifeId);
  }
  return { ok: true };
}

/**
 * 多人聚會（Q20：2～4 位賓客自主互動並產出八卦情報，不增加繁瑣操作負擔）
 */
export function hostGathering(
  sys: Phase8SocialSystem,
  world: Phase2World,
  params: {
    hostLifeId: string;
    guestLifeIds: string[];
    type: GatheringType;
  }
): { ok: true; record: GatheringRecord } | { ok: false; error: string } {
  const validGuests = params.guestLifeIds
    .filter((id) => Boolean(world.registry.lives[id]))
    .slice(0, 4);
  if (validGuests.length < 2) {
    return { ok: false, error: '多人聚會至少需邀請 2 位有效仙友。' };
  }

  const highlights: string[] = [];
  for (let i = 0; i < validGuests.length; i += 1) {
    for (let j = i + 1; j < validGuests.length; j += 1) {
      const aId = validGuests[i];
      const bId = validGuests[j];
      const a = world.registry.lives[aId];
      const b = world.registry.lives[bId];
      const fAB = getDirectedEmotion(world.registry, aId, bId);

      if (fAB.resentment >= 30) {
        highlights.push(`${a.name}與${b.name}席間言語交鋒、暗潮洶湧。`);
        updateDirectedEmotion(world.registry, aId, bId, { resentment: 4 });
      } else {
        highlights.push(`${a.name}與${b.name}相談甚歡，互換了幾則三界秘聞。`);
        updateDirectedEmotion(world.registry, aId, bId, { affection: 5, trust: 3 });
        updateDirectedEmotion(world.registry, bId, aId, { affection: 5, trust: 3 });
      }
    }
  }

  const guestNames = validGuests.map((id) => world.registry.lives[id].name).join('、');
  const id = `gather_${world.celestialMonth}_${sys.gatherings.length + 1}`;
  const summary = `【${params.type}】賓客 ${guestNames} 齊聚一堂：${highlights[0] ?? '賓主盡歡。'}`;

  const record: GatheringRecord = {
    id,
    month: world.celestialMonth,
    type: params.type,
    hostLifeId: params.hostLifeId,
    guestLifeIds: validGuests,
    highlights,
    summary,
  };
  sys.gatherings.unshift(record);
  if (sys.gatherings.length > 40) sys.gatherings = sys.gatherings.slice(0, 40);

  const eventId = `ev_${id}`;
  world.events.push({
    id: eventId,
    templateId: 'multi_gathering',
    month: world.celestialMonth,
    parties: [params.hostLifeId, ...validGuests],
    severity: '一般',
    visibility: params.type === '私密密談' ? '私人' : '公開',
    outcome: params.type,
    summary,
  });
  world.intels.unshift({
    id: `intel_${id}`,
    eventRef: eventId,
    month: world.celestialMonth,
    channel: '仙友閒談',
    credibility: '目擊',
    scope: params.type === '私密密談' ? '私人' : '公開',
    heat: 58,
    knownBy: [params.hostLifeId, ...validGuests],
    summary,
  });

  return { ok: true, record };
}

/**
 * 六地點簡單探索遭遇（Q17：依身分與官職解鎖深層八卦／異常遭遇，不做大型地圖）
 */
export function triggerLocationEncounter(
  sys: Phase8SocialSystem,
  world: Phase2World,
  officeSys: Phase4OfficeSystem,
  locationId: LocationId
): ExploreEncounterRecord {
  const perms = getCareerPermissions(officeSys, 'life_player');
  const coreIds = Object.entries(world.tiers)
    .filter(([, tier]) => tier === 'core')
    .map(([id]) => id);
  const idx = (world.celestialMonth + sys.encounters.length) % Math.max(1, coreIds.length);
  const npcId = coreIds[idx];
  const npc = npcId ? world.registry.lives[npcId] : null;

  let summary: string;
  if (locationId === 'ghost_market') {
    summary = perms.canReadSecret
      ? `你在九幽鬼市憑高階仙官權限購得一則絕密線報，聽聞${npc?.name ?? '某位仙君'}近日暗中往來幽冥。`
      : `你在九幽鬼市外圍聽聞零星傳聞，似與${npc?.name ?? '某位仙君'}有關（高階官職可探更深密報）。`;
  } else if (locationId === 'mortal_realm') {
    summary = `你遙觀人界紅塵，偶見${npc?.name ?? '某位凡塵修士'}正處命運轉折點，因果線微動。`;
  } else if (locationId === 'yaochi') {
    summary = `你在瑤池仙宮偶遇${npc?.name ?? '眾仙友'}品茗論道，順道聽了幾樁天庭趣聞。`;
  } else if (locationId === 'nantian') {
    summary = `你在南天門見巡天仙衛盤查往來雲舟，聽說${npc?.name ?? '某位仙官'}剛自下界歸來。`;
  } else if (locationId === 'siming') {
    summary = `你在司命閣廊下偶見${npc?.name ?? '同僚'}翻閱命簿，神色頗為微妙。`;
  } else {
    summary = `仙居清風徐來，你於案頭整理近月三界見聞，心境澄明。`;
  }

  const record: ExploreEncounterRecord = {
    id: `enc_${world.celestialMonth}_${sys.encounters.length + 1}`,
    month: world.celestialMonth,
    locationId,
    summary,
    involvedLifeIds: npc ? [npc.lifeId] : [],
  };
  sys.encounters.unshift(record);
  if (sys.encounters.length > 50) sys.encounters = sys.encounters.slice(0, 50);
  return record;
}

/**
 * 月度書信演化：未讀信件未滿 8 封時，由核心 NPC 輪流寄送 1 封輕量書信
 */
export function stepPhase8SocialMonth(sys: Phase8SocialSystem, world: Phase2World): ResidenceLetter | null {
  const unreadCount = sys.letters.filter((l) => l.status === '未讀').length;
  if (unreadCount >= 8) return null;

  const coreIds = Object.entries(world.tiers)
    .filter(([, t]) => t === 'core')
    .map(([id]) => id);
  if (coreIds.length === 0) return null;

  const senderId = coreIds[world.celestialMonth % coreIds.length];
  const sender = world.registry.lives[senderId];
  if (!sender || sender.status !== '存續') return null;

  const kinds: LetterKind[] = ['邀約', '八卦密報', '日常問候', '請託', '贈禮'];
  const kind = kinds[world.celestialMonth % kinds.length];
  const letter: ResidenceLetter = {
    id: `letter_m${world.celestialMonth}_${sender.lifeId}`,
    fromLifeId: sender.lifeId,
    fromName: sender.name,
    month: world.celestialMonth,
    kind,
    title: `【${kind}】${sender.name}來函`,
    content: `${sender.name}自三界寄來一封「${kind}」，邀你共議近月九重天趣事。`,
    status: '未讀',
  };
  sys.letters.unshift(letter);
  if (sys.letters.length > 40) sys.letters = sys.letters.slice(0, 40);
  return letter;
}
