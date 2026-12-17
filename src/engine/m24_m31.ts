import { COSMETIC_ITEMS, GIFT_ITEMS, HERBS, PILL_RECIPES } from '../data/worldData';
import { Character, GameState, RealmName } from '../types/game';
import { DepartmentId } from '../types/phase4';
import { generateRandomNpc } from './generator';
import { SeededRng } from './rng';
import {
  addChronicle,
  advanceDays,
  computeRelationLabel,
  consumeSocialEnergy,
} from './simulation';

/** M24：公務動態相遇機率（暫定可調整值） */
export const DUTY_ENCOUNTER_CHANCE = 0.45;

/** M29：未飛升凡間修士獨立境界階序（不改動原仙界階序） */
export const MORTAL_REALM_ORDER: RealmName[] = [
  '練氣期',
  '築基期',
  '金丹期',
  '元嬰期',
  '化神期',
];

/** M30：結為道侶好感門檻 */
export const CONFESS_AFFECTION_THRESHOLD = 70;

/** M31：依好感／關係開放差異互動之集中配置門檻 */
export const INTERACTION_THRESHOLDS = {
  hostile: -30,
  negative: -10,
  friendly: 35,
  intimate: 65,
} as const;

export type SpecialInteractionId =
  | 'prank'
  | 'argue'
  | 'frame'
  | 'outing'
  | 'visit'
  | 'market_stroll';

export interface SpecialInteractionDef {
  id: SpecialInteractionId;
  label: string;
  energyCost: number;
  dayCost: number;
  category: 'negative' | 'friendly';
  minAffection?: number;
  maxAffection?: number;
}

export const SPECIAL_INTERACTIONS: SpecialInteractionDef[] = [
  { id: 'prank', label: '惡作劇', energyCost: 1, dayCost: 0, category: 'negative', maxAffection: INTERACTION_THRESHOLDS.negative },
  { id: 'argue', label: '當面爭吵', energyCost: 1, dayCost: 0, category: 'negative', maxAffection: INTERACTION_THRESHOLDS.negative },
  { id: 'frame', label: '暗中設局陷害', energyCost: 2, dayCost: 1, category: 'negative', maxAffection: INTERACTION_THRESHOLDS.hostile },
  { id: 'outing', label: '相約出遊', energyCost: 2, dayCost: 1, category: 'friendly', minAffection: INTERACTION_THRESHOLDS.friendly },
  { id: 'visit', label: '拜訪對方住所', energyCost: 1, dayCost: 1, category: 'friendly', minAffection: INTERACTION_THRESHOLDS.friendly },
  { id: 'market_stroll', label: '同逛仙市', energyCost: 2, dayCost: 1, category: 'friendly', minAffection: INTERACTION_THRESHOLDS.friendly },
];

/**
 * M29：判斷是否為未飛升凡間修士
 */
export function isUnascendedMortal(npc: Character): boolean {
  if (npc.immortalStatus === '凡間修士') return true;
  if (MORTAL_REALM_ORDER.includes(npc.realm.name)) return true;
  if (npc.origin.includes('尚未飛升') || npc.title.includes('凡間') || npc.title.includes('散修')) {
    return true;
  }
  return false;
}

/**
 * M29：安全遷移舊存檔中誤標為「在位仙官」的未飛升凡間修士（絕不重置 ID、關係與履歷）
 */
export function migrateUnascendedMortalNpcs(state: GameState): void {
  for (const npc of state.npcs) {
    if (isUnascendedMortal(npc)) {
      if (npc.immortalStatus === '在位仙官' || npc.immortalStatus === '渡劫歸位') {
        npc.immortalStatus = '凡間修士';
      }
      if (!MORTAL_REALM_ORDER.includes(npc.realm.name)) {
        npc.realm = {
          name: '築基期',
          level: Math.max(1, Math.min(9, npc.realm.level)),
          exp: npc.realm.exp,
          maxExp: npc.realm.maxExp,
        };
      }
    }
  }
}

/**
 * M24：公務流程動態相遇與結識新人物（共用首次執行與續行結算，不會重複相遇）
 */
export function tryDutyEncounter(
  state: GameState,
  deptId: DepartmentId,
  rng?: SeededRng
): { metNpc: Character | null } {
  const roll = rng ? rng.next() : Math.random();
  if (roll >= DUTY_ENCOUNTER_CHANCE) {
    return { metNpc: null };
  }

  const knownSet = new Set(state.knownLifeIds ?? state.npcs.map((n) => n.id));
  // 1. 優先從未認識的既有 NPC 中挑選
  let candidate = state.npcs.find((n) => !knownSet.has(n.id) && !isUnascendedMortal(n)) ?? null;

  // 2. 若無未認識既有 NPC，則按需生成 1 位新同僚／訪客
  if (!candidate) {
    const newId = `npc_duty_${deptId}_${state.year}_${state.month}_${state.day ?? 1}_${state.npcs.length + 1}`;
    candidate = {
      ...generateRandomNpc(state.npcs.length + 1),
      id: newId,
      location: 'siming',
    };
    candidate.relations[state.player.id] = {
      targetId: state.player.id,
      affection: 8,
      label: '點頭之交',
      memory: ['公務往來初次相識'],
    };
    state.npcs.push(candidate);
    state.player.relations[candidate.id] = {
      targetId: candidate.id,
      affection: 8,
      label: '點頭之交',
      memory: ['公務往來初次相識'],
    };
  }

  if (!state.knownLifeIds) {
    state.knownLifeIds = state.npcs.map((n) => n.id);
  }
  if (!state.knownLifeIds.includes(candidate.id)) {
    state.knownLifeIds.push(candidate.id);
  }

  const day = state.day ?? 1;
  const eventKey = `duty_meet:${deptId}:${candidate.id}:${state.year}-${state.month}-${day}`;
  if (!state.chronicle.some((c) => c.eventKey === eventKey)) {
    addChronicle(
      state,
      '宗門',
      `公務結識・${candidate.name}`,
      `辦理公務期間，你與【${candidate.name}】（${candidate.sect}）因案卷交接相識，彼此互留名帖。`,
      [candidate.id]
    );
    if (state.chronicle[0]) {
      state.chronicle[0].day = day;
      state.chronicle[0].eventKey = eventKey;
    }
  }

  return { metNpc: candidate };
}

/**
 * M27：具因果與連續性的每日可見事件生成器（取代亂抽 GOSSIP_SCENES）
 * - 依雙方好感、關係、在場狀態篩選合法事件，語意與好感增減方向完全一致
 * - 帶 stable eventKey 去重與 7 日冷卻防重複刷屏
 */
export function emitCausalDailyGossip(
  state: GameState,
  rng?: SeededRng
): { emitted: boolean; title?: string } {
  const roll = rng ? rng.next() : Math.random();
  if (roll >= 0.42) return { emitted: false };

  const knownSet = new Set(state.knownLifeIds ?? state.npcs.map((n) => n.id));
  // 歷劫中不在天界者排除於天界日常互動候選
  const available = state.npcs.filter(
    (n) => knownSet.has(n.id) && n.immortalStatus !== '下凡歷劫'
  );
  if (available.length < 2) return { emitted: false };

  const pickIdx = (len: number) => (rng ? Math.floor(rng.next() * len) : Math.floor(Math.random() * len));
  const a = available[pickIdx(available.length)];
  const others = available.filter((n) => n.id !== a.id);
  const b = others[pickIdx(others.length)];
  if (!a || !b) return { emitted: false };

  const relAB = a.relations[b.id] ?? { targetId: b.id, affection: 0, label: '陌生', memory: [] };
  const relBA = b.relations[a.id] ?? { targetId: a.id, affection: 0, label: '陌生', memory: [] };
  a.relations[b.id] = relAB;
  b.relations[a.id] = relBA;

  const aff = relAB.affection;
  const pairKey = [a.id, b.id].sort().join('_');
  const day = state.day ?? 1;
  const absDay = (state.year - 1) * 360 + (state.month - 1) * 30 + day;

  type CandidateEvent = {
    kind: string;
    title: string;
    content: string;
    delta: number;
  };

  const candidates: CandidateEvent[] = [];

  if (aff >= 65) {
    candidates.push({
      kind: 'date_walk',
      title: '瑤池並肩漫步',
      content: `有人目擊【${a.name}】與【${b.name}】並肩漫步雲階，言笑晏晏，情意頗深。`,
      delta: 4,
    });
  } else if (aff >= 30) {
    candidates.push({
      kind: 'tea_chat',
      title: '仙亭品茗論道',
      content: `【${a.name}】邀【${b.name}】於亭中共品靈茶，相談甚歡，交情更進一步。`,
      delta: 3,
    });
  } else if (aff <= -25) {
    candidates.push({
      kind: 'public_quarrel',
      title: '雲階當眾爭執',
      content: `素有嫌隙的【${a.name}】與【${b.name}】在雲階口角相向，不歡而散，氣氛愈發緊繃。`,
      delta: -6,
    });
  } else {
    candidates.push({
      kind: 'casual_meet',
      title: '途經偶遇寒暄',
      content: `【${a.name}】與【${b.name}】於仙道偶遇，簡短寒暄數句後各自離去。`,
      delta: 2,
    });
  }

  const chosen = candidates[0];
  const eventKey = `causal:${chosen.kind}:${pairKey}`;

  // 7 日冷卻去重，避免同一對對象短期重複刷屏
  const recentDup = state.chronicle.some((c) => {
    if (c.eventKey !== eventKey) return false;
    const cAbs = (c.year - 1) * 360 + (c.month - 1) * 30 + (c.day ?? 1);
    return absDay - cAbs < 7;
  });
  if (recentDup) return { emitted: false };

  // 語意與數值方向一致更新
  relAB.affection = Math.max(-100, Math.min(100, relAB.affection + chosen.delta));
  relBA.affection = Math.max(-100, Math.min(100, relBA.affection + chosen.delta));
  relAB.label = computeRelationLabel(relAB.affection, relAB.label);
  relBA.label = computeRelationLabel(relBA.affection, relBA.label);

  addChronicle(state, '八卦', chosen.title, chosen.content, [a.id, b.id]);
  if (state.chronicle[0]) {
    state.chronicle[0].day = day;
    state.chronicle[0].eventKey = eventKey;
  }

  return { emitted: true, title: chosen.title };
}

/**
 * M30：結為道侶統一資格判定（0 精力、0 日；精力為 0 仍可結侶）
 */
export function canConfessToNpc(
  state: GameState,
  npcId: string
): { ok: true } | { ok: false; reason: string } {
  const npc = state.npcs.find((n) => n.id === npcId);
  if (!npc) return { ok: false, reason: '找不到對應人物。' };
  const rel = state.player.relations[npc.id];
  if (!rel) return { ok: false, reason: '尚未與對方建立交情。' };
  if (rel.label === '道侶') return { ok: false, reason: '已與對方結為道侶。' };
  if (npc.immortalStatus === '下凡歷劫') return { ok: false, reason: '對方正在下凡歷劫，暫無法結侶。' };
  if (rel.affection < CONFESS_AFFECTION_THRESHOLD) {
    return { ok: false, reason: `尚未達結侶條件（需好感 ≥ ${CONFESS_AFFECTION_THRESHOLD}）。` };
  }
  return { ok: true };
}

/**
 * M31：依雙方好感／關係回傳當前開放之差異互動清單
 */
export function getAvailableSpecialInteractions(
  state: GameState,
  npcId: string
): SpecialInteractionDef[] {
  const npc = state.npcs.find((n) => n.id === npcId);
  if (!npc) return [];
  // M31：歷劫中或身處凡間紅塵者不可進行天界同逛仙市／出遊／拜訪／惡作劇等互動
  if (npc.immortalStatus === '下凡歷劫' || npc.location === 'mortal_realm') {
    return [];
  }
  const rel = state.player.relations[npcId];
  const aff = rel?.affection ?? 0;
  return SPECIAL_INTERACTIONS.filter((item) => {
    if (item.minAffection !== undefined && aff < item.minAffection) return false;
    if (item.maxAffection !== undefined && aff > item.maxAffection) return false;
    return true;
  });
}

/**
 * M31：執行差異互動（負向：惡作劇／爭吵／陷害；友好：出遊／拜訪／同逛仙市含原子贈禮）
 */
export function executeSpecialInteraction(
  prev: GameState,
  npcId: string,
  actionId: SpecialInteractionId,
  rng?: SeededRng
): { ok: true; next: GameState; summary: string; giftedItemName?: string } | { ok: false; error: string } {
  const def = SPECIAL_INTERACTIONS.find((i) => i.id === actionId);
  if (!def) return { ok: false, error: '無效的互動類型。' };

  const available = getAvailableSpecialInteractions(prev, npcId);
  if (!available.some((i) => i.id === actionId)) {
    return { ok: false, error: '當前好感或關係未達此互動條件。' };
  }

  const deducted = consumeSocialEnergy(prev, def.energyCost);
  if (!deducted.ok) {
    return { ok: false, error: deducted.message ?? '社交精力不足！' };
  }

  const next =
    def.dayCost > 0
      ? advanceDays(deducted.next, def.dayCost, { allowInterrupt: false }).next
      : deducted.next;

  const npc = next.npcs.find((n) => n.id === npcId);
  if (!npc) return { ok: false, error: '找不到對應人物。' };
  const rel = next.player.relations[npc.id];
  const rev = npc.relations[next.player.id];
  if (!rel || !rev) return { ok: false, error: '尚未建立關係紀錄。' };

  const roll = rng ? rng.next() : Math.random();
  let delta = 0;
  let summary = '';
  let giftedItemName: string | undefined;

  if (actionId === 'prank') {
    delta = roll < 0.6 ? -6 : -3;
    summary = `你對【${npc.name}】施了個小小惡作劇，對方氣得拂袖而去（好感 ${delta}）。`;
  } else if (actionId === 'argue') {
    delta = -10;
    summary = `你與【${npc.name}】當面爭執不休，雙方裂痕加深（好感 ${delta}）。`;
  } else if (actionId === 'frame') {
    if (roll < 0.55) {
      delta = -18;
      summary = `你暗中設局令【${npc.name}】在同僚面前失態，對方察覺端倪後對你恨意大增（好感 ${delta}）。`;
    } else {
      delta = -8;
      summary = `你試圖設局陷害【${npc.name}】卻反遭識破，只得草草收場（好感 ${delta}）。`;
    }
  } else if (actionId === 'outing') {
    if (roll < 0.8) {
      delta = 8;
      summary = `你與【${npc.name}】相約同遊雲海勝景，盡興而歸（好感 +${delta}）。`;
    } else {
      delta = -2;
      summary = `你邀【${npc.name}】出遊，對方因瑣事纏身婉拒了邀約（好感 ${delta}）。`;
    }
  } else if (actionId === 'visit') {
    if (roll < 0.82) {
      delta = 6;
      summary = `你登門拜訪【${npc.name}】的居所，相談甚歡（好感 +${delta}）。`;
    } else {
      delta = 0;
      summary = `你前往拜訪【${npc.name}】，恰逢對方閉關靜修，留帖而返。`;
    }
  } else if (actionId === 'market_stroll') {
    delta = 7;
    // M31：NPC 依好感與機率贈送仙市真實商品（四類皆可，不扣玩家仙晶，原子結算防重複入帳）
    const giftChance = rel.affection >= 70 ? 0.65 : 0.4;
    const giftRoll = rng ? rng.next() : Math.random();
    const day = next.day ?? 1;
    const txKey = `market_gift:${npc.id}:${next.year}-${next.month}-${day}`;
    const alreadyGiftedToday = next.chronicle.some((c) => c.eventKey === txKey);

    if (giftRoll < giftChance && !alreadyGiftedToday) {
      const catPick = Math.floor((rng ? rng.next() : Math.random()) * 4);
      if (catPick === 0 && HERBS.length > 0) {
        const item = HERBS[0];
        next.herbs[item.id] = (next.herbs[item.id] ?? 0) + 1;
        giftedItemName = item.name;
      } else if (catPick === 1 && PILL_RECIPES.length > 0) {
        const item = PILL_RECIPES[0];
        next.pills[item.id] = (next.pills[item.id] ?? 0) + 1;
        giftedItemName = item.name;
      } else if (catPick === 2 && COSMETIC_ITEMS.length > 0) {
        const item = COSMETIC_ITEMS[0];
        next.wardrobe = next.wardrobe ?? {};
        next.wardrobe[item.id] = (next.wardrobe[item.id] ?? 0) + 1;
        giftedItemName = item.name;
      } else if (GIFT_ITEMS.length > 0) {
        const item = GIFT_ITEMS[0];
        next.gifts = next.gifts ?? {};
        next.gifts[item.id] = (next.gifts[item.id] ?? 0) + 1;
        giftedItemName = item.name;
      }
      summary = `你與【${npc.name}】同逛仙市，對方順手買下「${giftedItemName}」相贈（已收入行囊，好感 +${delta}）。`;
      addChronicle(next, '社交', `同逛仙市・${npc.name}贈禮`, summary, [npc.id]);
      if (next.chronicle[0]) {
        next.chronicle[0].day = day;
        next.chronicle[0].eventKey = txKey;
      }
    } else {
      summary = `你與【${npc.name}】結伴逛遍仙市攤位，品評各式法寶仙草（好感 +${delta}）。`;
      addChronicle(next, '社交', `同逛仙市・${npc.name}`, summary, [npc.id]);
      if (next.chronicle[0]) {
        next.chronicle[0].day = day;
      }
    }
  }

  rel.affection = Math.max(-100, Math.min(100, rel.affection + delta));
  rev.affection = rel.affection;
  rel.label = computeRelationLabel(rel.affection, rel.label);
  rev.label = rel.label;

  if (actionId !== 'market_stroll') {
    addChronicle(next, '社交', `${def.label}・${npc.name}`, summary, [npc.id]);
    if (next.chronicle[0]) {
      next.chronicle[0].day = next.day ?? 1;
    }
  }

  return { ok: true, next, summary, giftedItemName };
}
