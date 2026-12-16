import { generateMonthlyMissions, HERBS, PILL_RECIPES } from '../data/worldData';
import { createPhase2World, spawnOnDemandNpc, stepCelestialMonth } from './phase2Engine';
import { createEmptyWatchlist } from './phase3Gossip';
import {
  completeRoutineDuty,
  createPhase4OfficeSystem,
  DEPARTMENTS,
  evaluateMonthlyPromotion,
  incrementAllOfficeTenures,
  seedInitialNpcOffices,
  stepNpcOfficesMonth,
} from './phase4Offices';
import {
  createPhase5RomanceSystem,
  seedInitialRedThreads,
  stepPhase5RomanceMonth,
} from './phase5Romance';
import {
  createPhase6TribulationSystem,
  seedInitialTribulations,
  stepPhase6TribulationMonth,
} from './phase6Tribulation';
import {
  createPhase7GovernanceSystem,
  stepPhase7GovernanceMonth,
} from './phase7Governance';
import {
  createPhase8SocialSystem,
  seedInitialLetters,
  stepPhase8SocialMonth,
} from './phase8Social';
import {
  Character,
  ChronicleCategory,
  ChronicleEntry,
  DAYS_PER_MONTH,
  DEFAULT_MAX_SOCIAL_ENERGY,
  GameState,
  LocationId,
  PendingDayAction,
  PendingEvent,
  RealmName,
  RelationLabel,
} from '../types/game';
import {
  assignNpcLocation,
  createRealm,
  generateAvatar,
  generateMortalCultivatorNpc,
  generateRandomNpc,
  generateSpiritRoot,
  pick,
  randInt,
  seedInitialRelations,
} from './generator';

const REALM_ORDER: RealmName[] = ['散仙境', '靈官境', '地仙境', '天仙境', '上神境'];

const TRIBULATION_START_SCENES = [
  '奉天帝法旨下凡歷情劫，投胎成人間落魄書生／千金，聽聞開局就被退婚，命格跌宕起伏！',
  '因心魔微動被派往凡間歷劫，竟誤入妖族領地，與一隻千年狐妖糾纏不清。',
  '領旨下凡渡九重雷劫，卻在凡間王朝捲入奪嫡風波，司命簿上紅光頻閃。',
  '自請下凡斬斷前塵因果，化作凡間醫者，卻意外救下了一名滿身煞氣的神秘劍客。',
];

const TRIBULATION_RETURN_SCENES = [
  '於凡間大徹大悟，一劍斬斷紅塵情絲，伴隨九天霞光重歸仙位！但據說歸位後眼底仍藏著一抹忘不掉的執念。',
  '在凡間歷盡愛恨離別，功德圓滿飛升歸位！瑤池眾仙紛紛前去賀喜，順便打聽他在凡間究竟愛上了誰。',
  '本該喝下忘情水歸位，卻硬生生吐了出來，帶著滿身凡塵記憶重返仙籍，引得司命閣上下熱議！',
  '歷劫途中竟意外頓悟無上大道，不僅順利回到仙位，修為更是一日千里，令昔日對頭臉色鐵青。',
];

const GOSSIP_SCENES = [
  (a: Character, b: Character) =>
    `【南天門爆料】巡天仙兵親眼撞見${a.sect}的【${a.name}】與${b.sect}的【${b.name}】深夜在雲橋私會，兩人見人來竟慌張分開，紅線瞬間打結！`,
  (a: Character, b: Character) =>
    `【瑤池酒後八卦】【${a.name}】在蟠桃小宴上多飲了三杯瓊漿，當眾拉著【${b.name}】的衣袖訴說心事，隔日全九重天都在傳二人早有私情。`,
  (a: Character, b: Character) =>
    `【秘境奪寶反目】【${a.name}】與【${b.name}】在太虛秘境同時看中一朵萬年冰蓮，雙方一言不合大打出手，最後冰蓮被路過靈鶴叼走，二人結下樑子。`,
  (a: Character, b: Character) =>
    `【紅線異動】司命簿無風自動！【${a.name}】竟偷偷向月老打聽【${b.name}】的生辰八字，不知是想牽紅線還是想下咒。`,
];

export function computeRelationLabel(affection: number, current: RelationLabel): RelationLabel {
  if (current === '道侶' && affection >= 40) return '道侶';
  if (affection <= -30) return '仇敵';
  if (affection <= -10) return '情敵';
  if (affection >= 65) return '情愫暗生';
  if (affection >= 35) return '同門好友';
  if (affection >= 12) return '點頭之交';
  return '陌生';
}

export function addChronicle(
  state: GameState,
  category: ChronicleCategory,
  title: string,
  content: string,
  involvedIds?: string[]
): ChronicleEntry {
  const entry: ChronicleEntry = {
    id: `log_${Date.now()}_${randInt(1000, 9999)}`,
    year: state.year,
    month: state.month,
    category,
    title,
    content,
    involvedIds,
  };
  state.chronicle = [entry, ...state.chronicle].slice(0, 150);
  return entry;
}

export function pushNpcHistory(npc: Character, year: number, month: number, text: string) {
  npc.lifeHistory = [`[天元${year}年${month}月] ${text}`, ...npc.lifeHistory].slice(0, 20);
}

export function createInitialGameState(playerName = '雲知微'): GameState {
  const player: Character = {
    id: 'player',
    name: playerName,
    gender: 'female',
    age: 118,
    maxAge: 1000,
    title: '姻緣司小仙官',
    sect: '司命閣',
    location: 'siming',
    immortalStatus: '在位仙官',
    tribulationCount: 1,
    origin: '人間才女飛升，因洞悉人心紅塵被天帝親點入主司命閣',
    appearanceDesc: '眉目如畫，氣質靈動清雅，提筆批命時自有一股令人心折的威儀。',
    lifeHistory: ['[天元1年1月] 領旨入駐九重天司命閣，掌管空白《司命簿》。'],
    realm: createRealm(2, '散仙境'),
    spiritRoot: generateSpiritRoot(),
    traits: ['溫潤', '腹黑'],
    charm: 76,
    alchemy: 22,
    mood: 88,
    avatar: generateAvatar('female'),
    bio: '初入九重天司命閣的女仙官，掌管一卷空白《司命簿》，既修仙道，亦觀三界情緣。',
    relations: {},
  };

  // M01：開局僅生成少量符合身分／居所的初期角色，不再一開始塞滿陌生人
  const npcs: Character[] = [
    ...Array.from({ length: 3 }, (_, i) => generateRandomNpc(i)),
    generateMortalCultivatorNpc(3),
  ];
  seedInitialRelations(player, npcs);

  // M01：世界初期僅生成少量角色，其餘依遊歷／公務／事件按需生成
  const worldV2 = createPhase2World(20261216, { coreCount: 6, generalCount: 2 });
  const officeSystem = createPhase4OfficeSystem();
  seedInitialNpcOffices(officeSystem, worldV2);
  const romanceSystem = createPhase5RomanceSystem();
  seedInitialRedThreads(romanceSystem, worldV2);
  const tribulationSystem = createPhase6TribulationSystem();
  seedInitialTribulations(tribulationSystem, worldV2);
  const governanceSystem = createPhase7GovernanceSystem();
  const socialSystem = createPhase8SocialSystem();
  seedInitialLetters(socialSystem, worldV2);

  const initialWorldLifeIds = Object.keys(worldV2.registry.lives).slice(0, 3);
  const knownLifeIds = [...npcs.map((n) => n.id), ...initialWorldLifeIds];

  const state: GameState = {
    year: 1,
    month: 1,
    day: 1,
    socialEnergy: DEFAULT_MAX_SOCIAL_ENERGY,
    maxSocialEnergy: DEFAULT_MAX_SOCIAL_ENERGY,
    knownLifeIds,
    pendingAction: null,
    actionPoints: 3,
    maxActionPoints: 3,
    spiritStones: 120,
    player,
    npcs,
    herbs: {
      herb_xiangsi: 4,
      herb_wangyou: 2,
    },
    pills: {
      pill_juling: 1,
      pill_qiansi: 1,
    },
    gifts: {
      gift_tea: 1,
    },
    wardrobe: {},
    unlockedRecipes: PILL_RECIPES.map((r) => r.id),
    plots: [
      { plotId: 0, herbId: 'herb_xiangsi', progress: 1, ready: false },
      { plotId: 1, herbId: null, progress: 0, ready: false },
      { plotId: 2, herbId: null, progress: 0, ready: false },
    ],
    missions: generateMonthlyMissions(1, 1),
    chronicle: [],
    pendingEvent: null,
    worldV2,
    watchlist: createEmptyWatchlist(),
    officeSystem,
    romanceSystem,
    tribulationSystem,
    governanceSystem,
    socialSystem,
    onboardingDone: false,
    pendingPromotion: null,
    aiSettings: {
      enabled: false,
      provider: 'local',
      endpoint: '',
      apiKey: '',
      model: 'gpt-4o-mini',
    },
  };

  addChronicle(
    state,
    '奇遇',
    '初掌司命簿',
    `你奉旨入駐九重天司命閣，領了一方小靈圃與一卷《司命簿》。三界男女仙魔的渡劫秘聞、歸位盛事與紅線八卦，皆將盡收眼底。`
  );

  return state;
}

export function cloneState(state: GameState): GameState {
  return JSON.parse(JSON.stringify(state)) as GameState;
}

function generatePendingEvent(state: GameState): PendingEvent | null {
  if (state.npcs.length < 2) return null;
  const roll = Math.random();
  const a = pick(state.npcs);
  const b = pick(state.npcs.filter((n) => n.id !== a.id));

  if (roll < 0.4) {
    return {
      id: `evt_${Date.now()}`,
      title: `突發命劫：${a.name}凡間情劫失控`,
      desc: `司命簿驟然發燙！${a.sect}的【${a.name}】在凡間歷劫時竟被一名妖魅迷惑，道心搖搖欲墜，再不管恐怕要渡劫失敗、跌落仙階！身為司命仙官，你打算如何處置？`,
      npcId: a.id,
      choices: [
        { label: '偷改命簿・暗中擋劫', desc: '消耗少許仙力替他化解劫數（大幅提升對方好感 +18，助其順利歸位）', effect: 'help' },
        { label: '火上澆油・再添情敵', desc: '惡趣味發作，在簿上多寫一段狗血三角戀（獲得大量吃瓜樂趣與仙晶 +40，好感 -8）', effect: 'sabotage' },
        { label: '秉公吃瓜・冷眼旁觀', desc: '不干預天道因果，靜靜看他自己怎麼收場（獲得修為 +20）', effect: 'watch' },
      ],
    };
  }

  if (roll < 0.75) {
    return {
      id: `evt_${Date.now()}`,
      title: `南天門抓包：${a.name}與${b.name}私會`,
      desc: `巡天仙官快步來報，【${a.name}】與【${b.name}】正在雲海秘亭私會，眼看執法長老就要撞見！你手握二人今日的行程命格，要怎麼做？`,
      npcId: a.id,
      secondNpcId: b.id,
      choices: [
        { label: '降下濃霧・替他們打掩護', desc: '順水推舟賣個人情（兩位仙君好感各 +10，並記下你的恩情）', effect: 'help' },
        { label: '吹散雲霧・讓全天庭吃瓜', desc: '把這樁大八卦公諸於世！（全天庭轟動，二人關係大亂，獲得仙晶 +35）', effect: 'sabotage' },
        { label: '記進司命簿・悄悄離去', desc: '只記錄不插手，順便體悟紅塵大道（修為 +18）', effect: 'watch' },
      ],
    };
  }

  return {
    id: `evt_${Date.now()}`,
    title: `夜半訪客：${a.name}欲偷改紅線`,
    desc: `深夜，${a.sect}的【${a.name}】竟悄無聲息翻進司命閣，紅著耳尖塞給你一袋仙晶，想求你把他的紅線牽到心儀之人身上……`,
    npcId: a.id,
    choices: [
      { label: '收下仙晶・順手牽線', desc: '幫他一把（仙晶 +50，對方好感 +15）', effect: 'help' },
      { label: '故意反牽・戲弄一番', desc: '笑著把紅線牽到你自己身上（對方臉紅氣急，好感大幅波動，觸發曖昧記憶）', effect: 'sabotage' },
      { label: '嚴詞拒絕・維護閣規', desc: '展現司命威嚴（修為 +25，心境穩固）', effect: 'watch' },
    ],
  };
}

export function resolvePendingEvent(prev: GameState, effect: 'help' | 'sabotage' | 'watch'): GameState {
  const next = cloneState(prev);
  const evt = next.pendingEvent;
  if (!evt) return next;

  const npc = next.npcs.find((n) => n.id === evt.npcId);
  const npc2 = evt.secondNpcId ? next.npcs.find((n) => n.id === evt.secondNpcId) : undefined;

  if (npc) {
    const rel = next.player.relations[npc.id];
    const rev = npc.relations[next.player.id];

    if (effect === 'help') {
      if (rel && rev) {
        rel.affection = Math.min(100, rel.affection + 15);
        rev.affection = rel.affection;
        rel.label = computeRelationLabel(rel.affection, rel.label);
        rev.label = rel.label;
      }
      if (npc.immortalStatus === '下凡歷劫') {
        npc.immortalStatus = '渡劫歸位';
        npc.tribulationCount += 1;
        pushNpcHistory(npc, next.year, next.month, `得司命仙官暗中相助，平安渡劫重歸仙位。`);
      } else {
        pushNpcHistory(npc, next.year, next.month, `受司命仙官照拂，欠下一份人情。`);
      }
      if (npc2) {
        const rel2 = next.player.relations[npc2.id];
        if (rel2) {
          rel2.affection = Math.min(100, rel2.affection + 10);
          rel2.label = computeRelationLabel(rel2.affection, rel2.label);
        }
      }
      next.spiritStones += 20;
      addChronicle(
        next,
        '奇遇',
        `司命干預：暗中相助`,
        `你在【${evt.title}】中選擇出手相助，【${npc.name}】對你感激涕零（好感大幅提升，仙晶 +20）。`,
        [npc.id]
      );
    } else if (effect === 'sabotage') {
      next.spiritStones += 40;
      if (rel && rev) {
        const delta = evt.title.includes('偷改紅線') ? 12 : -8;
        rel.affection = Math.max(-100, Math.min(100, rel.affection + delta));
        rev.affection = rel.affection;
        rel.label = computeRelationLabel(rel.affection, rel.label);
        rev.label = rel.label;
      }
      pushNpcHistory(npc, next.year, next.month, `被捲入九重天一場轟動八卦，名聲一時無兩。`);
      addChronicle(
        next,
        '八卦',
        `司命干預：攪動風雲`,
        `你在【${evt.title}】中暗中添油加醋，全九重天瞬間炸開了鍋，茶餘飯後全在議論【${npc.name}】的秘聞！（仙晶 +40）`,
        [npc.id]
      );
    } else {
      next.player.realm.exp += 22;
      addChronicle(
        next,
        '修煉',
        `司命干預：觀劫悟道`,
        `你在【${evt.title}】中選擇冷眼旁觀，記錄天道因果後心境澄明（修為 +22）。`,
        [npc.id]
      );
    }
  }

  next.pendingEvent = null;
  return next;
}

/**
 * M08：即時同步玩家角色卡片（title / sect）與官職系統狀態，避免畫面顯示與實際任職不一致
 */
export function syncPlayerOfficeIdentity(state: GameState): void {
  const career = state.officeSystem?.careers?.life_player;
  if (!career || !career.departmentId || !career.positionId) {
    state.player.sect = '無所屬部門';
    state.player.title = '暫未任職散仙';
    return;
  }
  const dept = DEPARTMENTS[career.departmentId];
  const pos = state.officeSystem?.positions?.[career.positionId];
  state.player.sect = dept ? dept.name : state.player.sect;
  state.player.title = pos ? `${pos.rank}・${pos.title}` : `${career.rank}仙吏`;
}

export function advanceMonth(prev: GameState): GameState {
  const next = cloneState(prev);

  next.month += 1;
  if (next.month > 12) {
    next.month = 1;
    next.year += 1;
    next.player.age += 1;
    next.npcs.forEach((n) => {
      n.age += 1;
    });
  }
  next.actionPoints = next.maxActionPoints;
  next.missions = generateMonthlyMissions(next.year, next.month);

  // 同步推進統一三界沙盒世界（共用同一月曆）
  if (!next.worldV2) {
    next.worldV2 = createPhase2World(20261216, { coreCount: 30, generalCount: 70 });
  }
  stepCelestialMonth(next.worldV2);

  // 月度官職考核（NPC 同規則考核＋天庭公報八卦；玩家達標產生升遷任命提案，不跳級）
  if (!next.officeSystem) {
    next.officeSystem = createPhase4OfficeSystem();
    seedInitialNpcOffices(next.officeSystem, next.worldV2);
  }
  incrementAllOfficeTenures(next.officeSystem);
  stepNpcOfficesMonth(next.officeSystem, next.worldV2);
  syncPlayerOfficeIdentity(next);

  // 月度紅線、姻緣與家庭自主演化（Phase 5）
  if (!next.romanceSystem) {
    next.romanceSystem = createPhase5RomanceSystem();
    seedInitialRedThreads(next.romanceSystem, next.worldV2);
  }
  stepPhase5RomanceMonth(next.romanceSystem, next.worldV2);

  // 月度歷劫關鍵節點與輪迴演化（Phase 6）
  if (!next.tribulationSystem) {
    next.tribulationSystem = createPhase6TribulationSystem();
    seedInitialTribulations(next.tribulationSystem, next.worldV2);
  }
  stepPhase6TribulationMonth(next.tribulationSystem, next.worldV2);

  // 月度天規經濟與節慶結算（Phase 7：與主畫面 spiritStones 共用同一仙晶來源）
  if (!next.governanceSystem) {
    next.governanceSystem = createPhase7GovernanceSystem(next.spiritStones);
  } else {
    next.governanceSystem.wallet.仙晶 = next.spiritStones;
  }
  const govRes = stepPhase7GovernanceMonth(
    next.governanceSystem,
    next.worldV2,
    next.officeSystem,
    next.year,
    next.month
  );
  next.spiritStones = next.governanceSystem.wallet.仙晶;
  if (govRes.festival) {
    addChronicle(next, '奇遇', govRes.festival.type, govRes.festival.summary);
  }

  // 月度仙居輕量書信推進（Phase 8，受未讀上限保護）
  if (!next.socialSystem) {
    next.socialSystem = createPhase8SocialSystem();
    seedInitialLetters(next.socialSystem, next.worldV2);
  }
  stepPhase8SocialMonth(next.socialSystem, next.worldV2);
  if (!next.pendingPromotion) {
    const proposal = evaluateMonthlyPromotion(next.officeSystem, 'life_player');
    if (proposal) {
      next.pendingPromotion = proposal;
      addChronicle(
        next,
        '宗門',
        `仙籍司晉升推薦：${proposal.title}`,
        `${proposal.reason}請前往「仙官公務」處理任命（接受／婉拒／延後）。`
      );
    }
  }

  // 0. 每月所有 NPC 隨機輪換所在地點（下凡歷劫者固定在人界紅塵）
  next.npcs.forEach((n) => {
    n.location = assignNpcLocation(n.sect, n.immortalStatus);
  });

  // 1. 靈圃仙草成長
  next.plots.forEach((plot) => {
    if (plot.herbId && !plot.ready) {
      const herb = HERBS.find((h) => h.id === plot.herbId);
      if (herb) {
        plot.progress += 1;
        if (plot.progress >= herb.growMonths) {
          plot.ready = true;
          addChronicle(
            next,
            '丹道',
            `${herb.name}成熟`,
            `靈圃第 ${plot.plotId + 1} 畦的【${herb.name}】靈氣盈滿，已可採收。`
          );
        }
      }
    }
  });

  // 2. 渡劫與歸位大事件（必看特色！）
  const inTribulation = next.npcs.filter((n) => n.immortalStatus === '下凡歷劫');
  const inHeaven = next.npcs.filter((n) => n.immortalStatus !== '下凡歷劫');

  // 2a. 有正在歷劫的仙人 -> 高機率「重歸仙位」
  if (inTribulation.length > 0 && Math.random() < 0.65) {
    const returning = pick(inTribulation);
    returning.immortalStatus = '渡劫歸位';
    returning.tribulationCount += 1;
    returning.realm.level = Math.min(9, returning.realm.level + 1);
    const scene = pick(TRIBULATION_RETURN_SCENES);
    pushNpcHistory(returning, next.year, next.month, `完成第 ${returning.tribulationCount} 次歷劫，重歸仙位。`);
    addChronicle(
      next,
      '八卦',
      `仙君歸位：${returning.name}`,
      `${returning.sect}的【${returning.name}】（${returning.gender === 'male' ? '男仙' : '女仙'}）${scene}`,
      [returning.id]
    );
  }

  // 2b. 有在位仙官 -> 觸發「下凡渡劫」
  if (inHeaven.length > 0 && Math.random() < 0.55) {
    const going = pick(inHeaven);
    going.immortalStatus = '下凡歷劫';
    const scene = pick(TRIBULATION_START_SCENES);
    pushNpcHistory(going, next.year, next.month, `奉旨下凡歷劫，墜入人間紅塵。`);
    addChronicle(
      next,
      '八卦',
      `下凡渡劫：${going.name}`,
      `${going.sect}的【${going.name}】${scene}`,
      [going.id]
    );
  }

  // 3. 每月額外產出 3 則三界吃瓜八卦與社交演化（總計 4~5 則）
  for (let g = 0; g < 3; g++) {
    if (next.npcs.length < 2) break;
    const a = pick(next.npcs);
    const others = next.npcs.filter((n) => n.id !== a.id);
    const b = pick(others);

    const existing = a.relations[b.id] ?? {
      targetId: b.id,
      affection: 0,
      label: '陌生' as RelationLabel,
      memory: [],
    };
    const existingB = b.relations[a.id] ?? {
      targetId: a.id,
      affection: 0,
      label: '陌生' as RelationLabel,
      memory: [],
    };

    const roll = Math.random();
    if (roll < 0.35) {
      const delta = randInt(8, 18);
      existing.affection = Math.min(100, existing.affection + delta);
      existingB.affection = Math.min(100, existingB.affection + delta);
      existing.label = computeRelationLabel(existing.affection, existing.label);
      existingB.label = computeRelationLabel(existingB.affection, existingB.label);

      const gossipText = pick(GOSSIP_SCENES)(a, b);
      pushNpcHistory(a, next.year, next.month, `與${b.name}傳出紅線緋聞。`);
      addChronicle(next, '八卦', '三界吃瓜', gossipText, [a.id, b.id]);
    } else if (roll < 0.65) {
      const delta = -randInt(10, 22);
      existing.affection = Math.max(-100, existing.affection + delta);
      existingB.affection = Math.max(-100, existingB.affection + delta);
      existing.label = computeRelationLabel(existing.affection, existing.label);
      existingB.label = computeRelationLabel(existingB.affection, existingB.label);

      const aLikesPlayer = (next.player.relations[a.id]?.affection ?? 0) >= 35;
      const bLikesPlayer = (next.player.relations[b.id]?.affection ?? 0) >= 35;

      const text =
        aLikesPlayer && bLikesPlayer
          ? `【修羅場！】${a.sect}的【${a.name}】與${b.sect}的【${b.name}】在司命閣外狹路相逢，竟為了誰該先送你靈茶而冷言相向，氣氛劍拔弩張！`
          : `【仙君失和】【${a.name}】與【${b.name}】因爭奪一處靈脈洞府鬧得不歡而散，彼此心生芥蒂。`;

      pushNpcHistory(a, next.year, next.month, `與${b.name}爆發爭執，關係轉冷。`);
      addChronicle(next, '八卦', aLikesPlayer && bLikesPlayer ? '閣外修羅場' : '仙君失和', text, [
        a.id,
        b.id,
      ]);
    } else if (roll < 0.85) {
      const rel = next.player.relations[a.id];
      if (rel) {
        const bonus = randInt(4, 10);
        rel.affection = Math.min(100, rel.affection + bonus);
        rel.label = computeRelationLabel(rel.affection, rel.label);
        addChronicle(
          next,
          '社交',
          `${a.name}夜訪司命閣`,
          `${a.sect}的【${a.name}】趁著月色來司命閣探望你，留下一壺雲霧靈茶與一則三界秘聞便匆匆離去（好感 +${bonus}）。`,
          [a.id]
        );
      }
    } else {
      a.realm.level += 1;
      if (a.realm.level > 9) {
        const idx = REALM_ORDER.indexOf(a.realm.name);
        if (idx < REALM_ORDER.length - 1) {
          a.realm = createRealm(1, REALM_ORDER[idx + 1]);
          pushNpcHistory(a, next.year, next.month, `成功晉升${a.realm.name}！`);
          addChronicle(
            next,
            '八卦',
            `${a.name}破境飛升`,
            `九重天降下祥雲，【${a.name}】成功晉升【${a.realm.name}】，引得各方仙君道賀。`,
            [a.id]
          );
        } else {
          a.realm.level = 9;
        }
      }
    }

    a.relations[b.id] = existing;
    b.relations[a.id] = existingB;
  }

  // 4. 偶爾有新仙君飛升 / 造訪（上限 18 人）
  if (next.npcs.length < 18 && Math.random() < 0.25) {
    const newcomer = generateRandomNpc(next.npcs.length);
    next.player.relations[newcomer.id] = {
      targetId: newcomer.id,
      affection: randInt(0, 12),
      label: '陌生',
      memory: ['初入九重天，名字剛登上《司命簿》。'],
    };
    newcomer.relations[next.player.id] = {
      targetId: next.player.id,
      affection: randInt(0, 12),
      label: '陌生',
      memory: [],
    };
    next.npcs.push(newcomer);
    addChronicle(
      next,
      '奇遇',
      '新星登錄司命簿',
      `${newcomer.sect}新添一位${newcomer.gender === 'male' ? '男仙' : '女仙'}【${newcomer.name}】（${newcomer.title}），出身「${newcomer.origin}」，已收錄於你的司命簿中。`,
      [newcomer.id]
    );
  }

  // 5. 約 45% 機率彈出「司命干預」突發抉擇事件
  if (Math.random() < 0.45) {
    next.pendingEvent = generatePendingEvent(next);
  }

  return next;
}

/**
 * M04：檢查並扣除社交精力（僅與他人互動消耗；非社交行動不呼叫此函式）
 */
export function consumeSocialEnergy(
  state: GameState,
  cost = 1
): { ok: boolean; next: GameState; message?: string } {
  const maxEnergy = state.maxSocialEnergy ?? DEFAULT_MAX_SOCIAL_ENERGY;
  const current = state.socialEnergy ?? maxEnergy;
  if (current < cost) {
    return {
      ok: false,
      next: state,
      message: `社交精力不足（目前 ${current}/${maxEnergy}，需 ${cost} 點），可先進行公務、修練或休息恢復。`,
    };
  }
  const next = cloneState(state);
  next.maxSocialEnergy = maxEnergy;
  next.socialEnergy = current - cost;
  return { ok: true, next };
}

/**
 * M03–M06：逐日推進引擎（批次推進等價逐日推進）
 * - 每日社交精力 +1（上限 maxSocialEnergy，不隨換月重製）
 * - 僅於跨月邊界（day > DAYS_PER_MONTH）觸發一次月結
 * - 多日行動遇涉及玩家之重大事件時暫停，保留剩餘天數於 pendingAction
 */
export function advanceDays(
  prev: GameState,
  days: number,
  options: {
    actionType?: PendingDayAction['type'];
    actionLabel?: string;
    allowInterrupt?: boolean;
    forceInterruptForTest?: boolean;
    clearPendingAction?: boolean;
  } = {}
): { next: GameState; interrupted: boolean; remainingDays: number; monthsCrossed: number } {
  // P1-2：有待決策事件時嚴格阻擋推進，絕不覆寫或清掉既有 pendingAction
  if (prev.pendingEvent) {
    return {
      next: prev,
      interrupted: true,
      remainingDays: prev.pendingAction?.remainingDays ?? 0,
      monthsCrossed: 0,
    };
  }
  if (days <= 0) {
    return { next: prev, interrupted: false, remainingDays: 0, monthsCrossed: 0 };
  }

  let cur = cloneState(prev);
  const maxEnergy = cur.maxSocialEnergy ?? DEFAULT_MAX_SOCIAL_ENERGY;
  cur.maxSocialEnergy = maxEnergy;
  if (typeof cur.socialEnergy !== 'number') cur.socialEnergy = maxEnergy;
  if (typeof cur.day !== 'number' || cur.day < 1) cur.day = 1;

  let monthsCrossed = 0;

  for (let step = 0; step < days; step++) {
    // 每日社交精力恢復 +1（不超過上限，跨月不重製）
    cur.socialEnergy = Math.min(maxEnergy, (cur.socialEnergy ?? maxEnergy) + 1);
    cur.day = (cur.day ?? 1) + 1;

    if (cur.day > DAYS_PER_MONTH) {
      const preservedEnergy = cur.socialEnergy;
      const preservedKnown = cur.knownLifeIds ? [...cur.knownLifeIds] : undefined;
      const preservedPendingAction = cur.pendingAction ? { ...cur.pendingAction } : null;
      cur = advanceMonth(cur);
      cur.day = 1;
      cur.socialEnergy = preservedEnergy;
      cur.maxSocialEnergy = maxEnergy;
      if (preservedKnown) cur.knownLifeIds = preservedKnown;
      if (preservedPendingAction) cur.pendingAction = preservedPendingAction;
      monthsCrossed += 1;

      // P1：月結若產生新的 pendingEvent，立即處理多日行動（剩餘 > 0 保存中斷，剩餘 === 0 且 clearPendingAction 則清空已完成行動）
      const remainingAfterMonth = days - step - 1;
      if (cur.pendingEvent) {
        if (remainingAfterMonth > 0 && options.allowInterrupt !== false) {
          cur.pendingAction = {
            type: options.actionType ?? 'rest',
            label: options.actionLabel ?? '日程推進',
            remainingDays: remainingAfterMonth,
          };
        } else if (remainingAfterMonth === 0 && options.clearPendingAction) {
          cur.pendingAction = null;
        }
        return {
          next: cur,
          interrupted: remainingAfterMonth > 0,
          remainingDays: remainingAfterMonth,
          monthsCrossed,
        };
      }
    }

    const remaining = days - step - 1;
    const shouldInterrupt =
      options.allowInterrupt !== false &&
      remaining > 0 &&
      !cur.pendingEvent &&
      cur.npcs.length > 0 &&
      (options.forceInterruptForTest === true || Math.random() < 0.06);

    if (shouldInterrupt) {
      cur.pendingEvent = generatePendingEvent(cur);
      cur.pendingAction = {
        type: options.actionType ?? 'rest',
        label: options.actionLabel ?? '日程推進',
        remainingDays: remaining,
      };
      return { next: cur, interrupted: true, remainingDays: remaining, monthsCrossed };
    }
  }

  if (options.clearPendingAction) {
    cur.pendingAction = null;
  }
  return { next: cur, interrupted: false, remainingDays: 0, monthsCrossed };
}

/**
 * P1-2：事件解決後明確續行被中斷的多日行動
 */
export function resumePendingAction(prev: GameState): {
  next: GameState;
  resumedDays: number;
  interrupted: boolean;
} {
  if (prev.pendingEvent || !prev.pendingAction || prev.pendingAction.remainingDays <= 0) {
    return { next: prev, resumedDays: 0, interrupted: false };
  }
  const action = prev.pendingAction;
  const adv = advanceDays(prev, action.remainingDays, {
    actionType: action.type,
    actionLabel: action.label,
    clearPendingAction: true,
  });
  const completedDays = action.remainingDays - adv.remainingDays;
  if (action.type === 'seclude' && completedDays > 0) {
    const gain = Math.max(1, Math.round(completedDays * 4 * adv.next.player.spiritRoot.bonus));
    adv.next.player.realm.exp += gain;
    addChronicle(
      adv.next,
      '修煉',
      '續行仙居閉關',
      `你續行【${action.label}】${completedDays} 日，修為精進 +${gain}。`
    );
  }
  // CODEX-QA 公務 P1：公務僅在完整做滿剩餘天數（未再中斷）時才結算一次政績／功德／專精
  if (action.type === 'duty' && !adv.interrupted && adv.next.officeSystem) {
    const dutyRes = completeRoutineDuty(adv.next.officeSystem, 'life_player');
    if (dutyRes.ok) {
      syncPlayerOfficeIdentity(adv.next);
      addChronicle(
        adv.next,
        '奇遇',
        `${dutyRes.departmentName}公務`,
        `你續行完成【${dutyRes.departmentName}】例行公務（共 3 日），政績 +6、功德 +5、${dutyRes.expertiseGained}專精 +3。`
      );
    }
  }
  return { next: adv.next, resumedDays: completedDays, interrupted: adv.interrupted };
}

/**
 * M22：每日依機率為已認識人物產生一則合理日常或八卦（不保證每日硬湊、不洩漏隱藏真相）
 */
function tryEmitDailyGossipOrSlice(state: GameState): boolean {
  const knownSet = state.knownLifeIds ? new Set(state.knownLifeIds) : null;
  const knownNpcs = knownSet ? state.npcs.filter((n) => knownSet.has(n.id)) : state.npcs;
  if (knownNpcs.length === 0) return false;
  if (Math.random() >= 0.22) return false;

  const a = pick(knownNpcs);
  const others = knownNpcs.filter((n) => n.id !== a.id);
  if (others.length > 0 && Math.random() < 0.65) {
    const b = pick(others);
    const scene = pick(GOSSIP_SCENES)(a, b);
    addChronicle(state, '八卦', `三界見聞：${a.name}與${b.name}`, scene, [a.id, b.id]);
    return true;
  }

  const dailyLines = [
    `【日常見聞】${a.sect}的【${a.name}】今日在雲海亭獨自品茗悟道，神色淡然，引得幾位路過仙友駐足寒暄。`,
    `【司命手記】聽聞【${a.name}】近日忙於${a.sect}事務，托靈鶴捎來一盞清茶向你致意。`,
    `【坊間傳聞】【${a.name}】在九重天坊市相中一枚古玉，與掌櫃討價還價半晌，趣聞傳遍半座仙街。`,
  ];
  addChronicle(state, '八卦', `三界日常：${a.name}`, pick(dailyLines), [a.id]);
  return true;
}

/**
 * M21：單一「時間自動推進」引擎（上限預設 30 日，可配置）
 * 逐日演算直到首個可見事件發生即停：
 * 1. 玩家待決策重大事件（pendingEvent）
 * 2. 跨月實際發放仙俸（僅有任職官職者；未任職散仙無俸祿不因此停下）
 * 3. 當日產生可見日常或八卦（至少涉及一名已認識人物）
 * 若連續 maxDays 日無事件，停於上限並回報原因。
 */
export const AUTO_ADVANCE_MAX_DAYS = 30;

export function autoAdvanceUntilEvent(
  prev: GameState,
  maxDays = AUTO_ADVANCE_MAX_DAYS
): {
  next: GameState;
  daysAdvanced: number;
  stopReason: 'pending_event' | 'salary_paid' | 'daily_gossip' | 'max_days_reached' | 'blocked_by_pending';
  message: string;
} {
  if (prev.pendingEvent) {
    return {
      next: prev,
      daysAdvanced: 0,
      stopReason: 'blocked_by_pending',
      message: '尚有待決策事件，請先完成處置後再推進時間。',
    };
  }

  let cur = cloneState(prev);
  let daysAdvanced = 0;

  for (let i = 0; i < maxDays; i++) {
    const hadOfficeBefore = Boolean(
      cur.officeSystem?.careers?.life_player?.departmentId &&
        cur.officeSystem?.careers?.life_player?.positionId
    );
    const beforeChronicleIds = new Set(cur.chronicle.map((c) => c.id));
    const adv = advanceDays(cur, 1, { allowInterrupt: true });
    cur = adv.next;
    daysAdvanced += 1;

    if (cur.pendingEvent) {
      return {
        next: cur,
        daysAdvanced,
        stopReason: 'pending_event',
        message: `推進 ${daysAdvanced} 日後遭遇待決策事件，時間已暫停。`,
      };
    }

    // 跨月且實際任職發放仙俸（未任職散仙無俸祿，不因單純跨月無俸停下）
    if (adv.monthsCrossed > 0 && hadOfficeBefore) {
      return {
        next: cur,
        daysAdvanced,
        stopReason: 'salary_paid',
        message: `推進 ${daysAdvanced} 日至天元 ${cur.year} 年 ${cur.month} 月 1 日，已發放本月仙俸。`,
      };
    }

    // M22：每日依機率產生已知人物日常／八卦，並一併比對當日 advanceDays（含月結）新增之已知人物可見八卦
    const emitted = tryEmitDailyGossipOrSlice(cur);
    const knownSet = cur.knownLifeIds ? new Set(cur.knownLifeIds) : null;
    const hasNewVisibleGossip = cur.chronicle.some((entry) => {
      if (beforeChronicleIds.has(entry.id)) return false;
      if (entry.category !== '八卦' && entry.category !== '社交') return false;
      if (!knownSet) return true;
      if (!entry.involvedIds || entry.involvedIds.length === 0) return true;
      return entry.involvedIds.some((id) => knownSet.has(id));
    });
    if (emitted || hasNewVisibleGossip) {
      return {
        next: cur,
        daysAdvanced,
        stopReason: 'daily_gossip',
        message: `推進 ${daysAdvanced} 日，吃瓜手札迎來新動態。`,
      };
    }
  }

  return {
    next: cur,
    daysAdvanced,
    stopReason: 'max_days_reached',
    message: `已平靜推進 ${daysAdvanced} 日，期間暫無特殊事件（可再次點擊「時間自動推進」續推）。`,
  };
}

/**
 * P1-2：明確取消被中斷的多日行動
 */
export function cancelPendingAction(prev: GameState): GameState {
  if (!prev.pendingAction) return prev;
  const next = cloneState(prev);
  next.pendingAction = null;
  return next;
}

export function exploreLocation(prev: GameState, locationId: LocationId): { next: GameState; message: string } {
  // M03–M04：三界遊歷消耗 3 天，不消耗社交精力，亦不受舊 AP 上限阻擋
  const advanced = advanceDays(prev, 3, {
    actionType: 'explore',
    actionLabel: '三界遊歷',
  });
  const next = advanced.next;
  const knownSet = new Set(next.knownLifeIds ?? []);

  // 55% 機率偶遇全新隨機 NPC（人界必出修仙者），並按需納入已認識名單
  if (next.npcs.length < 24 && Math.random() < 0.55) {
    const newcomer =
      locationId === 'mortal_realm'
        ? generateMortalCultivatorNpc(next.npcs.length)
        : generateRandomNpc(next.npcs.length);
    newcomer.location = locationId;
    next.player.relations[newcomer.id] = {
      targetId: newcomer.id,
      affection: randInt(8, 20),
      label: '點頭之交',
      memory: [`於此地偶然邂逅，一見如故。`],
    };
    newcomer.relations[next.player.id] = {
      targetId: next.player.id,
      affection: randInt(8, 20),
      label: '點頭之交',
      memory: [],
    };
    next.npcs.push(newcomer);
    knownSet.add(newcomer.id);
    if (next.worldV2) {
      const worldLifeId = spawnOnDemandNpc(next.worldV2, { tier: 'general' });
      knownSet.add(worldLifeId);
    }
    next.knownLifeIds = Array.from(knownSet);

    const msg =
      locationId === 'mortal_realm'
        ? `你在人界紅塵遊歷三日，偶遇凡間修仙者【${newcomer.name}】（${newcomer.sect}・${newcomer.title}），二人相談甚歡，已收錄進人物名冊！`
        : `你在此處遊歷三日，邂逅了【${newcomer.name}】（${newcomer.sect}・${newcomer.title}），已收錄進人物名冊！`;
    addChronicle(next, '奇遇', `偶遇新面孔：${newcomer.name}`, msg, [newcomer.id]);
    return { next, message: msg };
  }

  // 45% 機率觸發地點奇遇（仙晶 / 靈草 / 修為）
  const stones = randInt(15, 35);
  next.spiritStones += stones;
  const expGain = randInt(10, 20);
  next.player.realm.exp += expGain;
  const msg = `你在此地遊歷三日，意外拾得散落仙晶 +${stones}，觀景悟道修為 +${expGain}。`;
  addChronicle(next, '奇遇', '三界遊歷奇遇', msg);
  return { next, message: msg };
}

export function tryBreakthrough(player: Character): { success: boolean; message: string } {
  if (player.realm.exp < player.realm.maxExp) {
    return { success: false, message: '修為尚未圓滿，無法突破。' };
  }
  player.realm.exp -= player.realm.maxExp;
  if (player.realm.level < 9) {
    player.realm.level += 1;
    player.realm.maxExp += 30;
    return {
      success: true,
      message: `仙力沖關成功！你晉升為【${player.realm.name} ${player.realm.level} 層】。`,
    };
  }
  const idx = REALM_ORDER.indexOf(player.realm.name);
  if (idx < REALM_ORDER.length - 1) {
    const nextStage = REALM_ORDER[idx + 1];
    player.realm = createRealm(1, nextStage);
    player.maxAge += 1500;
    return {
      success: true,
      message: `紫氣東來，天劫安然度過！你正式踏入【${nextStage}】，壽元大增！`,
    };
  }
  return { success: false, message: '你已達九重天至高上神之境！' };
}
