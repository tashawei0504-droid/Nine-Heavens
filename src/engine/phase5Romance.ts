import { Life, RelationshipType } from '../types/phase1';
import { Phase2World } from '../types/phase2';
import { Phase4OfficeSystem } from '../types/phase4';
import {
  ChildOrigin,
  FamilyUnit,
  PartnershipType,
  Phase5RomanceSystem,
  RedThread,
  RedThreadAction,
  RedThreadKarmaEntry,
  RedThreadType,
} from '../types/phase5';
import { addRelationship, getDirectedEmotion, updateDirectedEmotion } from './phase1Model';
import { getCareerPermissions } from './phase4Offices';

export function createPhase5RomanceSystem(): Phase5RomanceSystem {
  return {
    threads: {},
    families: {},
    karmaLogs: [],
  };
}

export function normalizeThreadKey(lifeAId: string, lifeBId: string): string {
  return lifeAId < lifeBId ? `${lifeAId}|${lifeBId}` : `${lifeBId}|${lifeAId}`;
}

/**
 * Q14 鐵律：不為攻略改變角色感情取向。
 * 檢查雙方性別與 orientation 是否相容。
 */
export function isOrientationCompatible(lifeA: Life, lifeB: Life): boolean {
  const accepts = (self: Life, target: Life): boolean => {
    if (self.orientation === '無浪漫傾向') return false;
    if (self.orientation === '皆可') return true;
    if (self.orientation === '異性') return self.gender !== target.gender;
    if (self.orientation === '同性') return self.gender === target.gender;
    return false;
  };
  return accepts(lifeA, lifeB) && accepts(lifeB, lifeA);
}

/**
 * 預先為世界生成初始紅線（Q22：世界預先存在紅線與未完姻緣）
 */
export function seedInitialRedThreads(sys: Phase5RomanceSystem, world: Phase2World): void {
  const coreIds = Object.entries(world.tiers)
    .filter(([, tier]) => tier === 'core')
    .map(([id]) => id);

  const initialTypes: RedThreadType[] = ['正緣', '桃花緣', '孽緣', '夙世緣', '未了緣', '單相思'];
  for (let i = 0; i + 1 < Math.min(coreIds.length, 12); i += 2) {
    const lifeAId = coreIds[i];
    const lifeBId = coreIds[i + 1];
    const id = `thread_${normalizeThreadKey(lifeAId, lifeBId)}`;
    if (sys.threads[id]) continue;
    sys.threads[id] = {
      id,
      lifeAId,
      lifeBId,
      type: initialTypes[(i / 2) % initialTypes.length],
      strength: 45 + ((i * 7) % 35),
      hidden: false,
      coTribulation: false,
      createdMonth: world.celestialMonth,
      history: [],
    };
  }
}

const BASIC_YINYUAN_ACTIONS: Set<RedThreadAction> = new Set(['查緣', '牽線', '強緣', '弱緣']);
const HIGH_YINYUAN_ACTIONS: Set<RedThreadAction> = new Set(['斷緣', '續緣', '移緣', '藏緣', '共劫']);

/**
 * 依 Q08 檢查操作者是否具備合法紅線權限
 */
export function checkRedThreadPermission(
  officeSys: Phase4OfficeSystem,
  actorLifeId: string,
  action: RedThreadAction
): { legal: boolean; reason: string } {
  const perms = getCareerPermissions(officeSys, actorLifeId);
  if (!perms.hasOffice) {
    return { legal: false, reason: '未任職天庭官職，無權合法干預紅線。' };
  }
  if (perms.departmentId === 'yinyuan') {
    if (BASIC_YINYUAN_ACTIONS.has(action)) {
      return { legal: true, reason: '姻緣殿職務授權' };
    }
    if (HIGH_YINYUAN_ACTIONS.has(action) && perms.canReadSecret) {
      return { legal: true, reason: '姻緣殿高階仙官授權' };
    }
    return { legal: false, reason: `【${action}】須具姻緣殿三品以上高階權限。` };
  }
  if (action === '共劫' && perms.departmentId === 'siming' && perms.canReadSecret) {
    return { legal: true, reason: '司命閣高階歷劫共劫授權' };
  }
  return { legal: false, reason: `非姻緣殿權責範圍，不可合法執行【${action}】。` };
}

/**
 * 執行紅線操作（Q08）：
 * - 紅線僅為相遇與因果牽引，絕不強制改變角色感情或強迫相愛
 * - 斷緣絕不清除現有六維感情
 * - 無論合法或非法干預（allowIllegal=true 時），皆留下不可覆寫之可追溯因果紀錄
 */
export function performRedThreadAction(
  sys: Phase5RomanceSystem,
  world: Phase2World,
  officeSys: Phase4OfficeSystem,
  actorLifeId: string,
  params: {
    action: RedThreadAction;
    lifeAId: string;
    lifeBId: string;
    threadType?: RedThreadType;
    targetNewLifeId?: string; // 移緣對象
    allowIllegal?: boolean;
  }
): { ok: true; thread: RedThread; legal: boolean } | { ok: false; error: string } {
  const { action, lifeAId, lifeBId } = params;
  const lifeA = world.registry.lives[lifeAId];
  const lifeB = world.registry.lives[lifeBId];
  if (!lifeA || !lifeB) {
    return { ok: false, error: '目標人物不存在於名冊中。' };
  }

  const permCheck = checkRedThreadPermission(officeSys, actorLifeId, action);
  if (!permCheck.legal && !params.allowIllegal) {
    return { ok: false, error: permCheck.reason };
  }

  const threadId = `thread_${normalizeThreadKey(lifeAId, lifeBId)}`;
  let thread = sys.threads[threadId];

  if (action === '查緣') {
    if (!thread) {
      return { ok: false, error: `${lifeA.name}與${lifeB.name}之間目前無顯性紅線牽引。` };
    }
    return { ok: true, thread, legal: permCheck.legal };
  }

  if (action === '牽線') {
    thread = {
      id: threadId,
      lifeAId,
      lifeBId,
      type: params.threadType ?? '正緣',
      strength: 50,
      hidden: false,
      coTribulation: false,
      createdMonth: world.celestialMonth,
      history: thread?.history ?? [],
    };
    sys.threads[threadId] = thread;
  } else {
    if (!thread) {
      return { ok: false, error: '雙方尚無紅線可操作，請先牽線。' };
    }
    if (action === '強緣') {
      thread.strength = Math.min(100, thread.strength + 20);
    } else if (action === '弱緣') {
      thread.strength = Math.max(5, thread.strength - 20);
    } else if (action === '斷緣') {
      // Q08 核心規則：斷緣只斷紅線牽引，絕不清除雙方既有六維感情
      thread.type = '斷緣';
      thread.strength = 0;
    } else if (action === '續緣') {
      thread.type = params.threadType ?? '未了緣';
      thread.strength = Math.max(40, thread.strength + 30);
    } else if (action === '藏緣') {
      thread.hidden = true;
    } else if (action === '共劫') {
      thread.coTribulation = true;
    } else if (action === '移緣') {
      if (!params.targetNewLifeId || !world.registry.lives[params.targetNewLifeId]) {
        return { ok: false, error: '移緣必須指定有效的新目標人物。' };
      }
      thread.type = '斷緣';
      thread.strength = 0;
      const newId = `thread_${normalizeThreadKey(lifeAId, params.targetNewLifeId)}`;
      const movedThread: RedThread = {
        id: newId,
        lifeAId,
        lifeBId: params.targetNewLifeId,
        type: '偽緣',
        strength: 45,
        hidden: false,
        coTribulation: false,
        createdMonth: world.celestialMonth,
        history: [],
      };
      sys.threads[newId] = movedThread;
      thread = movedThread;
    }
  }

  const entry: RedThreadKarmaEntry = {
    id: `karma_${world.celestialMonth}_${sys.karmaLogs.length + 1}`,
    month: world.celestialMonth,
    actorLifeId,
    action,
    legal: permCheck.legal,
    note: `${permCheck.legal ? '合法公務' : '私下違法干預'}：對 ${lifeA.name}×${lifeB.name} 執行【${action}】`,
  };
  thread.history.push(entry);
  sys.karmaLogs.push(entry);

  // 寫入不可覆寫之世界事件與姻緣簿／密報情報
  const eventId = `ev_thread_${world.celestialMonth}_${sys.karmaLogs.length}`;
  const summary = permCheck.legal
    ? `【姻緣簿】${lifeA.name}與${lifeB.name}之紅線經【${action}】異動，現為「${thread.type}」。`
    : `【秘聞】傳聞有人暗中對${lifeA.name}與${lifeB.name}施以【${action}】，牽動三界因果。`;

  world.events.push({
    id: eventId,
    templateId: 'red_thread_intervention',
    month: world.celestialMonth,
    parties: [lifeAId, lifeBId, actorLifeId],
    severity: permCheck.legal ? '一般' : '重大',
    visibility: permCheck.legal ? '部門' : '秘密',
    outcome: `${action}:${thread.type}`,
    summary,
  });
  world.intels.unshift({
    id: `intel_thread_${world.celestialMonth}_${sys.karmaLogs.length}`,
    eventRef: eventId,
    month: world.celestialMonth,
    channel: permCheck.legal ? '姻緣簿' : '鬼市密報',
    credibility: permCheck.legal ? '已證實' : '傳聞',
    scope: permCheck.legal ? '部門' : '秘密',
    heat: permCheck.legal ? 48 : 78,
    knownBy: [actorLifeId],
    summary,
  });

  return { ok: true, thread, legal: permCheck.legal };
}

/**
 * 締結伴侶／婚姻關係（Q14）：
 * - 戀愛／道侶／秘密伴侶須雙方取向相容且達情感門檻，允許拒絕
 * - 聯姻／姻緣契約允許非愛慕結合，但仍保留各自真實單向情感
 * - 凡間婚姻絕不自動轉為天界道侶
 */
export function proposePartnership(
  sys: Phase5RomanceSystem,
  world: Phase2World,
  lifeAId: string,
  lifeBId: string,
  partnershipType: PartnershipType
): { ok: true; family: FamilyUnit } | { ok: false; rejected: boolean; reason: string } {
  const lifeA = world.registry.lives[lifeAId];
  const lifeB = world.registry.lives[lifeBId];
  if (!lifeA || !lifeB) {
    return { ok: false, rejected: false, reason: '雙方人物不存在。' };
  }

  const isArranged = partnershipType === '聯姻' || partnershipType === '姻緣契約';
  if (!isArranged) {
    if (!isOrientationCompatible(lifeA, lifeB)) {
      return { ok: false, rejected: true, reason: '雙方感情取向不合，已婉拒結緣（不為攻略改取向）。' };
    }
    const fAB = getDirectedEmotion(world.registry, lifeAId, lifeBId);
    const fBA = getDirectedEmotion(world.registry, lifeBId, lifeAId);
    if (fAB.admiration < 45 || fBA.admiration < 45 || fBA.trust < 30) {
      return { ok: false, rejected: true, reason: '愛慕與信任尚淺，對方婉拒了結緣提議。' };
    }
  }

  const familyId = `fam_${normalizeThreadKey(lifeAId, lifeBId)}_${world.celestialMonth}`;
  const family: FamilyUnit = {
    id: familyId,
    partnerAId: lifeAId,
    partnerBId: lifeBId,
    partnershipType,
    status: partnershipType === '凡間婚姻' ? '凡間留存' : '存續',
    formedMonth: world.celestialMonth,
    children: [],
  };
  sys.families[familyId] = family;

  const relType: RelationshipType =
    partnershipType === '非正式伴侶' ? '秘密伴侶' : partnershipType;

  addRelationship(world.registry, {
    id: `rel_${familyId}`,
    partyA: lifeAId,
    partyB: lifeBId,
    type: relType,
    visibility: partnershipType === '秘密伴侶' ? '秘密' : '公開',
    startMonth: world.celestialMonth,
  });

  const eventId = `ev_partner_${familyId}`;
  const summary = `【喜訊】${lifeA.name}與${lifeB.name}締結【${partnershipType}】，三界添一樁佳話。`;
  world.events.push({
    id: eventId,
    templateId: 'partnership_formed',
    month: world.celestialMonth,
    parties: [lifeAId, lifeBId],
    severity: '重大',
    visibility: partnershipType === '秘密伴侶' ? '秘密' : '公開',
    outcome: partnershipType,
    summary,
  });
  world.intels.unshift({
    id: `intel_partner_${familyId}`,
    eventRef: eventId,
    month: world.celestialMonth,
    channel: partnershipType === '秘密伴侶' ? '鬼市密報' : '三界傳聞',
    credibility: partnershipType === '秘密伴侶' ? '傳聞' : '已證實',
    scope: partnershipType === '秘密伴侶' ? '秘密' : '公開',
    heat: 76,
    knownBy: [lifeAId, lifeBId],
    summary,
  });

  return { ok: true, family };
}

/**
 * 分手／解除伴侶關係（保留歷史與血緣子女，不抹除過往）
 */
export function breakupPartnership(
  sys: Phase5RomanceSystem,
  world: Phase2World,
  familyId: string,
  reason: string
): { ok: true; family: FamilyUnit } | { ok: false; error: string } {
  const family = sys.families[familyId];
  if (!family) return { ok: false, error: '找不到對應家庭／伴侶紀錄。' };
  family.status = '已分開';
  family.endedMonth = world.celestialMonth;

  const lifeA = world.registry.lives[family.partnerAId];
  const lifeB = world.registry.lives[family.partnerBId];
  const rel = world.registry.relationships[`rel_${familyId}`];
  if (rel) {
    rel.active = false;
    rel.endMonth = world.celestialMonth;
  }

  const eventId = `ev_breakup_${familyId}_${world.celestialMonth}`;
  const summary = `【情變】${lifeA?.name ?? family.partnerAId}與${lifeB?.name ?? family.partnerBId}因「${reason}」解除【${family.partnershipType}】。`;
  world.events.push({
    id: eventId,
    templateId: 'partnership_breakup',
    month: world.celestialMonth,
    parties: [family.partnerAId, family.partnerBId],
    severity: '重大',
    visibility: '公開',
    outcome: '分手',
    summary,
  });
  world.intels.unshift({
    id: `intel_breakup_${familyId}_${world.celestialMonth}`,
    eventRef: eventId,
    month: world.celestialMonth,
    channel: '三界傳聞',
    credibility: '已證實',
    scope: '公開',
    heat: 84,
    knownBy: [family.partnerAId, family.partnerBId],
    summary,
  });

  return { ok: true, family };
}

/**
 * 家庭添丁（生育／靈胎／收養）：建立親子血緣關係，凡間家人不因歸位消失
 */
export function addFamilyChild(
  sys: Phase5RomanceSystem,
  world: Phase2World,
  familyId: string,
  childLifeId: string,
  origin: ChildOrigin
): { ok: true; family: FamilyUnit } | { ok: false; error: string } {
  const family = sys.families[familyId];
  if (!family) return { ok: false, error: '找不到對應家庭紀錄。' };
  if (!world.registry.lives[childLifeId]) return { ok: false, error: '子嗣人物不存在。' };

  family.children.push({
    childLifeId,
    origin,
    birthMonth: world.celestialMonth,
  });

  addRelationship(world.registry, {
    id: `rel_parent_${family.partnerAId}_${childLifeId}`,
    partyA: family.partnerAId,
    partyB: childLifeId,
    type: '血緣',
    visibility: '公開',
    startMonth: world.celestialMonth,
  });
  addRelationship(world.registry, {
    id: `rel_parent_${family.partnerBId}_${childLifeId}`,
    partyA: family.partnerBId,
    partyB: childLifeId,
    type: '血緣',
    visibility: '公開',
    startMonth: world.celestialMonth,
  });

  return { ok: true, family };
}

/**
 * 月度紅線自主演化：
 * 紅線只提供相遇機會；若雙方取向相容，逐步互動累積情感並於達標時自主締結伴侶；
 * 若為孽緣則同時累積執念與怨恨。
 */
export function stepPhase5RomanceMonth(sys: Phase5RomanceSystem, world: Phase2World): number {
  let triggered = 0;
  const activeThreads = Object.values(sys.threads).filter((t) => t.type !== '斷緣' && t.strength >= 30);
  if (activeThreads.length === 0) return 0;

  // 按月輪替取最多 6 條紅線參與演化，確保第 7 條及後續新增紅線不會長期飢餓
  const batchSize = Math.min(6, activeThreads.length);
  const startOffset = ((Math.max(1, world.celestialMonth) - 1) * batchSize) % activeThreads.length;
  const selectedThreads: RedThread[] = [];
  for (let i = 0; i < batchSize; i += 1) {
    selectedThreads.push(activeThreads[(startOffset + i) % activeThreads.length]);
  }

  for (const thread of selectedThreads) {
    const lifeA = world.registry.lives[thread.lifeAId];
    const lifeB = world.registry.lives[thread.lifeBId];
    if (!lifeA || !lifeB || lifeA.status !== '存續' || lifeB.status !== '存續') continue;

    if (thread.type === '孽緣') {
      updateDirectedEmotion(world.registry, lifeA.lifeId, lifeB.lifeId, { obsession: 4, resentment: 5 });
      updateDirectedEmotion(world.registry, lifeB.lifeId, lifeA.lifeId, { obsession: 3, resentment: 4 });
      triggered += 1;
    } else if (isOrientationCompatible(lifeA, lifeB)) {
      updateDirectedEmotion(world.registry, lifeA.lifeId, lifeB.lifeId, { affection: 5, admiration: 6, trust: 4 });
      updateDirectedEmotion(world.registry, lifeB.lifeId, lifeA.lifeId, { affection: 5, admiration: 6, trust: 4 });
      triggered += 1;

      const alreadyPartnered = Object.values(sys.families).some(
        (f) =>
          f.status !== '已分開' &&
          ((f.partnerAId === lifeA.lifeId && f.partnerBId === lifeB.lifeId) ||
            (f.partnerAId === lifeB.lifeId && f.partnerBId === lifeA.lifeId))
      );
      if (!alreadyPartnered) {
        const res = proposePartnership(sys, world, lifeA.lifeId, lifeB.lifeId, '天界道侶');
        if (res.ok) {
          triggered += 1;
        }
      }
    }
  }

  return triggered;
}
