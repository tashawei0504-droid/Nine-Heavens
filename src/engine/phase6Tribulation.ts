import { Life } from '../types/phase1';
import { Phase2World } from '../types/phase2';
import {
  MemoryRetention,
  MortalLifeStage,
  Phase6TribulationSystem,
  TribulationCategory,
  TribulationOutcome,
  TribulationRecord,
  TribulationTrigger,
} from '../types/phase6';
import { createNextLifeForSoul, markLifeDeceased } from './phase1Model';

export const MORTAL_STAGE_ORDER: MortalLifeStage[] = [
  '出生',
  '童年',
  '少年',
  '成年',
  '晚年',
  '死亡',
  '歸位',
];

const STAGE_MORTAL_AGE: Record<MortalLifeStage, number> = {
  出生: 0,
  童年: 8,
  少年: 16,
  成年: 28,
  晚年: 62,
  死亡: 76,
  歸位: 76,
};

const STAGE_TEMPLATES: Record<MortalLifeStage, (mortalName: string, category: TribulationCategory) => string> = {
  出生: (n, c) => `${n}降生凡間，天界記憶已封存，命格隱含「${c}劫」伏筆。`,
  童年: (n, c) => `${n}年幼聰慧，家門初現「${c}劫」因果徵兆。`,
  少年: (n, c) => `${n}豆蔻／弱冠之年，於紅塵結識故人，捲入「${c}劫」風波。`,
  成年: (n, c) => `${n}歷經「${c}劫」核心考驗，愛恨取捨刻骨銘心。`,
  晚年: (n, c) => `${n}兩鬢斑白，回首一生「${c}劫」浮沉，心境漸明。`,
  死亡: (n, c) => `${n}凡塵壽盡辭世，一世「${c}劫」因果塵埃落定，魂歸幽冥待復位。`,
  歸位: (n, c) => `${n}脫離凡胎重返九重天仙位，「${c}劫」歷練圓滿記於司命簿。`,
};

export function createPhase6TribulationSystem(): Phase6TribulationSystem {
  return {
    records: {},
    seeded: false,
  };
}

/**
 * 啟動下凡歷劫（Q05）：
 * - 原天界人生 status 標記為「歷劫中」（不刪除）
 * - 於同一 soulId 下建立獨立凡間人生 lifeId，封存天界記憶
 * - 支援多人共劫（coTribulationSoulIds）
 */
export function startTribulation(
  sys: Phase6TribulationSystem,
  world: Phase2World,
  params: {
    celestialLifeId: string;
    category: TribulationCategory;
    trigger: TribulationTrigger;
    mortalName?: string;
    coTribulationSoulIds?: string[];
  }
): { ok: true; record: TribulationRecord; mortalLife: Life } | { ok: false; error: string } {
  const celestialLife = world.registry.lives[params.celestialLifeId];
  if (!celestialLife) {
    return { ok: false, error: '找不到對應天界人物。' };
  }
  const soul = world.registry.souls[celestialLife.soulId];
  if (!soul || soul.dissolved) {
    return { ok: false, error: '該人物靈魂已消散或不存在，無法歷劫。' };
  }
  if (celestialLife.status === '歷劫中') {
    return { ok: false, error: `${celestialLife.name}目前已在凡間歷劫中。` };
  }

  const seq = Object.keys(sys.records).length + 1;
  const tribulationId = `trib_${world.celestialMonth}_${seq}`;
  const mortalLifeId = `${celestialLife.soulId}_mortal_${world.celestialMonth}_${seq}`;
  const mortalName = params.mortalName ?? `${celestialLife.name}（凡世）`;

  celestialLife.status = '歷劫中';
  celestialLife.lifeHistory.push(
    `[第${world.celestialMonth}月] 因「${params.trigger}」下凡歷「${params.category}劫」，化身凡人「${mortalName}」。`
  );

  const mortalLife = createNextLifeForSoul(world.registry, celestialLife.soulId, {
    lifeId: mortalLifeId,
    name: mortalName,
    gender: celestialLife.gender,
    orientation: celestialLife.orientation,
    race: '人族',
    age: 0,
    apparentAge: 0,
    maxAge: 80,
    origin: `下凡歷「${params.category}劫」（觸發：${params.trigger}）`,
    personality: celestialLife.personality,
    avatarRef: celestialLife.avatarRef,
    birthMonth: world.celestialMonth,
  });

  soul.tribulationIds.push(tribulationId);
  world.tiers[mortalLifeId] = 'core';
  world.goals[mortalLifeId] = '感情';

  const birthSummary = STAGE_TEMPLATES.出生(mortalName, params.category);
  mortalLife.lifeHistory.push(`[第${world.celestialMonth}月] ${birthSummary}`);

  const record: TribulationRecord = {
    tribulationId,
    soulId: celestialLife.soulId,
    celestialLifeId: celestialLife.lifeId,
    mortalLifeId,
    mortalName,
    category: params.category,
    trigger: params.trigger,
    stage: '出生',
    mortalAge: 0,
    celestialMemorySealed: true,
    coTribulationSoulIds: params.coTribulationSoulIds ?? [],
    startMonth: world.celestialMonth,
    endMonth: null,
    outcome: '進行中',
    memoryRetention: null,
    reincarnationCount: 0,
    logs: [
      {
        stage: '出生',
        celestialMonth: world.celestialMonth,
        mortalAge: 0,
        summary: birthSummary,
      },
    ],
  };

  sys.records[tribulationId] = record;

  const eventId = `ev_trib_start_${tribulationId}`;
  const summary = `【司命簿】${celestialLife.name}因「${params.trigger}」下凡歷「${params.category}劫」，凡名「${mortalName}」${
    record.coTribulationSoulIds.length > 0 ? '（多人共劫）' : ''
  }。`;
  world.events.push({
    id: eventId,
    templateId: 'tribulation_start',
    month: world.celestialMonth,
    parties: [celestialLife.lifeId, mortalLifeId],
    severity: '重大',
    visibility: '公開',
    outcome: `下凡歷${params.category}劫`,
    summary,
  });
  world.intels.unshift({
    id: `intel_trib_start_${tribulationId}`,
    eventRef: eventId,
    month: world.celestialMonth,
    channel: '司命簿',
    credibility: '已證實',
    scope: '公開',
    heat: 72,
    knownBy: [celestialLife.lifeId],
    summary,
  });

  return { ok: true, record, mortalLife };
}

/**
 * 依性格穩定度與執念計算歸位後凡間記憶與感情保留程度（Q05）
 */
function computeMemoryRetention(life: Life, outcome: TribulationOutcome): MemoryRetention {
  if (outcome === '圓滿') return '完整保留';
  if (life.personality.possessiveness >= 60 || life.personality.empathy >= 65) return '完整保留';
  if (outcome === '受挫') return '模糊殘留';
  return '模糊殘留';
}

/**
 * 推進單筆歷劫至下一個凡間關鍵節點（出生→童年→少年→成年→晚年→死亡→歸位）
 * - 抵達「死亡」時封存凡間人生（markLifeDeceased，不刪除歷史）
 * - 抵達「歸位」時依結果恢復天界仙位或觸發延長輪迴（reincarnateOnFailure）
 */
export function advanceTribulationStage(
  sys: Phase6TribulationSystem,
  world: Phase2World,
  tribulationId: string,
  options?: { forceOutcome?: Exclude<TribulationOutcome, '進行中'> }
): { ok: true; record: TribulationRecord } | { ok: false; error: string } {
  const record = sys.records[tribulationId];
  if (!record) return { ok: false, error: '找不到歷劫紀錄。' };
  if (record.outcome !== '進行中') return { ok: true, record };

  const currentIdx = MORTAL_STAGE_ORDER.indexOf(record.stage);
  if (currentIdx < 0 || currentIdx >= MORTAL_STAGE_ORDER.length - 1) {
    return { ok: true, record };
  }

  const nextStage = MORTAL_STAGE_ORDER[currentIdx + 1];
  const mortalLife = world.registry.lives[record.mortalLifeId];
  const celestialLife = world.registry.lives[record.celestialLifeId];
  const soul = world.registry.souls[record.soulId];

  record.stage = nextStage;
  record.mortalAge = STAGE_MORTAL_AGE[nextStage];
  if (mortalLife) {
    mortalLife.age = record.mortalAge;
    mortalLife.apparentAge = record.mortalAge;
  }

  const nodeSummary = STAGE_TEMPLATES[nextStage](record.mortalName, record.category);
  record.logs.push({
    stage: nextStage,
    celestialMonth: world.celestialMonth,
    mortalAge: record.mortalAge,
    summary: nodeSummary,
  });
  if (mortalLife) {
    mortalLife.lifeHistory.push(`[第${world.celestialMonth}月] ${nodeSummary}`);
  }

  if (nextStage === '死亡' && mortalLife) {
    markLifeDeceased(world.registry, mortalLife.lifeId, world.celestialMonth, `${record.mortalName}凡塵壽盡，結束此世歷劫。`);
  }

  if (nextStage === '歸位' && celestialLife && soul) {
    const resolvedOutcome: Exclude<TribulationOutcome, '進行中'> =
      options?.forceOutcome ??
      (celestialLife.personality.stability >= 55 ? '圓滿' : '渡過');

    if (resolvedOutcome === '延長輪迴') {
      // 劫敗延長：於同一靈魂再啟新凡世（跨人生可追溯）
      record.reincarnationCount += 1;
      const nextMortalId = `${record.soulId}_reinc_${world.celestialMonth}_${record.reincarnationCount}`;
      const nextMortalName = `${celestialLife.name}（第${record.reincarnationCount + 1}世）`;
      createNextLifeForSoul(world.registry, record.soulId, {
        lifeId: nextMortalId,
        name: nextMortalName,
        gender: celestialLife.gender,
        orientation: celestialLife.orientation,
        race: '人族',
        age: 0,
        apparentAge: 0,
        maxAge: 80,
        origin: `歷「${record.category}劫」未竟，再入輪迴第 ${record.reincarnationCount + 1} 世`,
        personality: celestialLife.personality,
        avatarRef: celestialLife.avatarRef,
        birthMonth: world.celestialMonth,
      });
      record.mortalLifeId = nextMortalId;
      record.mortalName = nextMortalName;
      record.stage = '出生';
      record.mortalAge = 0;
      record.outcome = '進行中';

      const reincSummary = `【幽冥輪迴簿】${celestialLife.name}前世「${record.category}劫」未竟，再入輪迴化身「${nextMortalName}」。`;
      world.events.push({
        id: `ev_reinc_${tribulationId}_${record.reincarnationCount}`,
        templateId: 'tribulation_reincarnation',
        month: world.celestialMonth,
        parties: [celestialLife.lifeId, nextMortalId],
        severity: '重大',
        visibility: '公開',
        outcome: '延長輪迴',
        summary: reincSummary,
      });
      world.intels.unshift({
        id: `intel_reinc_${tribulationId}_${record.reincarnationCount}`,
        eventRef: `ev_reinc_${tribulationId}_${record.reincarnationCount}`,
        month: world.celestialMonth,
        channel: '幽冥輪迴簿',
        credibility: '已證實',
        scope: '公開',
        heat: 80,
        knownBy: [celestialLife.lifeId],
        summary: reincSummary,
      });
      return { ok: true, record };
    }

    // 正式歸位：恢復天界仙位、解封天界記憶、依結果保留凡間記憶
    record.outcome = resolvedOutcome;
    record.endMonth = world.celestialMonth;
    record.celestialMemorySealed = false;
    record.memoryRetention = computeMemoryRetention(celestialLife, resolvedOutcome);
    celestialLife.status = '存續';
    soul.activeLifeId = celestialLife.lifeId;
    celestialLife.lifeHistory.push(
      `[第${world.celestialMonth}月] 歷「${record.category}劫」歸位（結果：${resolvedOutcome}，凡間記憶：${record.memoryRetention}）。`
    );

    const returnEventId = `ev_trib_return_${tribulationId}`;
    const returnSummary = `【歸位盛事】${celestialLife.name}歷盡「${record.category}劫」重返仙位（${resolvedOutcome}，凡間記憶${record.memoryRetention}）。`;
    world.events.push({
      id: returnEventId,
      templateId: 'tribulation_return',
      month: world.celestialMonth,
      parties: [celestialLife.lifeId, record.mortalLifeId],
      severity: '重大',
      visibility: '公開',
      outcome: resolvedOutcome,
      summary: returnSummary,
    });
    world.intels.unshift({
      id: `intel_trib_return_${tribulationId}`,
      eventRef: returnEventId,
      month: world.celestialMonth,
      channel: '司命簿',
      credibility: '已證實',
      scope: '公開',
      heat: 86,
      knownBy: [celestialLife.lifeId],
      summary: returnSummary,
    });
  }

  return { ok: true, record };
}

/**
 * 跨人生追溯：依 soulId 取得該靈魂名下所有天界與凡間人生紀錄（含已逝凡世）
 */
export function getSoulLineage(world: Phase2World, soulId: string): Life[] {
  const soul = world.registry.souls[soulId];
  if (!soul) return [];
  return soul.lifeIds
    .map((id) => world.registry.lives[id])
    .filter((life): life is Life => Boolean(life));
}

/**
 * 預先播種初始歷劫事件（Q22：世界預先存在進行中歷劫）
 */
export function seedInitialTribulations(sys: Phase6TribulationSystem, world: Phase2World): void {
  if (sys.seeded === true) return;
  const coreIds = Object.entries(world.tiers)
    .filter(([, tier]) => tier === 'core')
    .map(([id]) => id)
    .filter((id) => world.registry.lives[id]?.status === '存續');

  if (coreIds.length >= 2) {
    startTribulation(sys, world, {
      celestialLifeId: coreIds[coreIds.length - 1],
      category: '情',
      trigger: '突破',
    });
  }
  if (coreIds.length >= 4) {
    startTribulation(sys, world, {
      celestialLifeId: coreIds[coreIds.length - 2],
      category: '因果',
      trigger: '天庭指派',
      coTribulationSoulIds: [world.registry.lives[coreIds[coreIds.length - 1]].soulId],
    });
  }
  sys.seeded = true;
}

/**
 * 月度推進所有進行中之歷劫（嚴格遵守 Q06：天界一月＝人間一年）：
 * - 每月增齡與關鍵節點分離：未死亡前每月 +1 歲，僅在達年齡門檻（8/16/28/62/76）時觸發對應關鍵節點
 * - 死亡後不再增齡，於次月進入「歸位」（或觸發延長輪迴從 0 歲新生起算）
 */
export function stepPhase6TribulationMonth(sys: Phase6TribulationSystem, world: Phase2World): number {
  let advanced = 0;
  const activeRecords = Object.values(sys.records).filter((r) => r.outcome === '進行中');

  for (const rec of activeRecords) {
    // 已死亡待歸位：不再增齡，直接結算歸位或延長輪迴
    if (rec.stage === '死亡') {
      const res = advanceTribulationStage(sys, world, rec.tribulationId);
      if (res.ok) advanced += 1;
      continue;
    }

    // 正常成長：天界一月 = 人間一年（+1 歲）
    rec.mortalAge += 1;
    const mortalLife = world.registry.lives[rec.mortalLifeId];
    if (mortalLife) {
      mortalLife.age = rec.mortalAge;
      mortalLife.apparentAge = rec.mortalAge;
    }

    // 檢查是否達到下一關鍵節點之年齡門檻
    const currentIdx = MORTAL_STAGE_ORDER.indexOf(rec.stage);
    const nextStage = MORTAL_STAGE_ORDER[currentIdx + 1];
    if (nextStage && nextStage !== '歸位' && rec.mortalAge >= STAGE_MORTAL_AGE[nextStage]) {
      const res = advanceTribulationStage(sys, world, rec.tribulationId);
      if (res.ok) advanced += 1;
    }
  }

  return advanced;
}
