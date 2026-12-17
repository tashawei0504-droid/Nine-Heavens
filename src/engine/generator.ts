import {
  AvatarGenes,
  Character,
  ElementType,
  Gender,
  ImmortalStatus,
  LocationId,
  PersonalityTrait,
  RealmInfo,
  RelationLabel,
  SpiritRoot,
} from '../types/game';

const SURNAMES = [
  '雲', '沈', '謝', '陸', '蕭', '楚', '白', '溫', '慕', '江',
  '秦', '洛', '南宮', '上官', '墨', '君', '容', '祁', '鳳', '玄',
];

const FEMALE_NAMES = [
  '清秋', '挽月', '如煙', '靈溪', '青禾', '疏影', '知微', '錦書',
  '采薇', '凝霜', '拂雪', '若蘭', '雲舒', '黛青', '初見', '長安',
  '朝露', '瑤光',
];

const MALE_NAMES = [
  '無塵', '清晏', '長風', '景行', '辭鏡', '墨白', '懷瑾', '星河',
  '玄策', '扶蘇', '青崖', '子規', '燼雪', '昭明', '寒山', '歸鴻',
  '重華', '臨淵',
];

const MALE_TITLES_BY_SECT: Record<string, string[]> = {
  司命閣: ['司命星君', '命格錄執事', '紅線閣仙君'],
  凌霄戰殿: ['鎮岳神將', '天河副帥', '巡天劍君'],
  瑤池仙宮: ['丹霞仙君', '瑤池護法'],
  九幽魔域: ['幽冥少君', '忘川魔君', '紅蓮魔尊'],
  東海龍宮: ['東海龍子', '滄溟龍君'],
};

const FEMALE_TITLES_BY_SECT: Record<string, string[]> = {
  司命閣: ['姻緣司仙子', '命格執筆女官', '紅線掌使'],
  凌霄戰殿: ['凌霄女戰神', '巡天劍仙子'],
  瑤池仙宮: ['瑤池仙娥', '百花神女', '丹霞仙子'],
  九幽魔域: ['幽冥聖女', '紅蓮魔女'],
  東海龍宮: ['東海龍女', '碧波神女'],
};

const MALE_ORIGINS = [
  '凡間前朝廢太子，斬斷紅塵後帶劍飛升',
  '上古劍靈化形，曾鎮守南天門三百年',
  '東海龍宮庶出龍子，因厭倦龍宮爭權而入天庭',
  '百年修仙世家天驕，於雷劫中一朝頓悟成仙',
  '九幽忘川畔誕生的異魂，卻意外修得正果',
];

const FEMALE_ORIGINS = [
  '瑤池一株千年青蓮化形，天生帶異香',
  '凡間護國女將軍，戰死沙場後受天帝點化封神',
  '青丘九尾狐族遺孤，為尋舊愛而踏上九重天',
  '人間江南才女，因寫盡眾生悲歡被召入司命閣',
  '東海明珠凝聚靈氣所化，眉目間自帶滄海微光',
];

const MALE_APPEARANCES = [
  '劍眉星目，玉冠束髮，舉手投足間自帶幾分清貴疏離。',
  '身姿挺拔如松，眼尾微挑，笑時風流倜儻，冷臉時卻令人望而生畏。',
  '面如冠玉，唇色淡薄，一襲雲紋長袍襯得整個人溫潤如玉。',
  '輪廓深邃冷峻，眉宇間藏著一抹桀驁，彷彿隨時能拔劍斬斷三界紅塵。',
];

const FEMALE_APPEARANCES = [
  '眉如遠山，眸似秋水，步搖輕晃間自有一股清冷出塵的仙姿。',
  '唇紅齒白，笑靨如花，眼角微勾時彷彿能勾動三界仙君的心弦。',
  '冰肌玉骨，青絲如瀑，額間一抹花鈿更添幾分明豔動人。',
  '氣質溫婉柔靜，宛若雲海初綻的白蓮，卻在眼底藏著一絲狡黠。',
];

const ALL_TRAITS: PersonalityTrait[] = [
  '清冷', '溫潤', '腹黑', '傲嬌', '病嬌', '豪爽', '癡情', '風流', '淡泊', '偏執',
];

const ELEMENTS: ElementType[] = ['金', '木', '水', '火', '土'];

const SKIN_COLORS = ['#fce7d6', '#f8dcc4', '#f2cfb2', '#ffeede'];
const HAIR_COLORS = ['#1f1c1d', '#2d2424', '#3b2b23', '#4b3b47', '#cfd6df', '#23313d', '#5c2d3a'];
const EYE_COLORS = ['#2b211e', '#4c3526', '#2c4c5c', '#5a3a5e', '#3c5e42', '#8a3333', '#b8860b'];
const LIP_COLORS = ['#d47b7b', '#c96268', '#b86c6c', '#dc8c85'];
const ROBE_COLORS = ['#3b5e54', '#4d6480', '#7a4956', '#5e5078', '#8c6b4f', '#2f3e46', '#6b8068', '#8b3a3a'];
const ROBE_ACCENTS = ['#e6d2aa', '#f2e8d5', '#c8a870', '#d99b9b', '#a8c6c2'];

export function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function generateAvatar(gender: Gender): AvatarGenes {
  return {
    faceShape: randInt(0, 3),
    skinColor: pick(SKIN_COLORS),
    hairStyle: gender === 'female' ? pick([0, 1, 2, 4]) : pick([0, 2, 3]),
    hairColor: pick(HAIR_COLORS),
    eyeShape: randInt(0, 2),
    eyeColor: pick(EYE_COLORS),
    browShape: gender === 'female' ? pick([0, 2]) : 1,
    noseShape: randInt(0, 2),
    mouthShape: randInt(0, 3),
    lipColor: pick(LIP_COLORS),
    robeColor: pick(ROBE_COLORS),
    robeAccent: pick(ROBE_ACCENTS),
    accessory: gender === 'female' ? pick([0, 1, 2, 3, 4]) : pick([0, 0, 2, 3]),
  };
}

export function generateSpiritRoot(): SpiritRoot {
  const roll = Math.random();
  const shuffled = [...ELEMENTS].sort(() => Math.random() - 0.5);
  if (roll < 0.15) {
    return { type: '天靈根', elements: [shuffled[0]], bonus: 1.8 };
  }
  if (roll < 0.45) {
    return { type: '雙靈根', elements: shuffled.slice(0, 2), bonus: 1.4 };
  }
  if (roll < 0.8) {
    return { type: '三靈根', elements: shuffled.slice(0, 3), bonus: 1.1 };
  }
  return { type: '雜靈根', elements: shuffled.slice(0, 4), bonus: 0.85 };
}

export function assignNpcLocation(sect: string, status: ImmortalStatus): LocationId {
  if (status === '下凡歷劫') return 'mortal_realm';
  if (sect.includes('凡間') || sect === '青雲劍宗' || sect === '人間散修') return 'mortal_realm';
  if (sect === '九幽魔域') return Math.random() < 0.65 ? 'ghost_market' : pick(['nantian', 'mortal_realm']);
  if (sect === '司命閣') return Math.random() < 0.55 ? 'siming' : pick(['yaochi', 'nantian']);
  return pick(['siming', 'yaochi', 'nantian', 'ghost_market', 'mortal_realm']);
}

export function generateMortalCultivatorNpc(index: number): Character {
  const gender: Gender = Math.random() < 0.5 ? 'male' : 'female';
  const name = pick(SURNAMES) + pick(gender === 'female' ? FEMALE_NAMES : MALE_NAMES);
  const sect = pick(['青雲劍宗', '人間散修', '凡間丹閣']);
  const title =
    sect === '青雲劍宗'
      ? gender === 'male' ? '劍峰少俠' : '青雲女劍修'
      : sect === '凡間丹閣'
      ? gender === 'male' ? '少年丹師' : '百草女修'
      : gender === 'male' ? '雲遊散修' : '紅塵女修';
  const traits = [...ALL_TRAITS].sort(() => Math.random() - 0.5).slice(0, 2);
  const origin = pick(gender === 'male' ? MALE_ORIGINS : FEMALE_ORIGINS);
  const appearanceDesc = pick(gender === 'male' ? MALE_APPEARANCES : FEMALE_APPEARANCES);

  return {
    id: `mortal_${Date.now()}_${index}_${randInt(100, 999)}`,
    name,
    gender,
    age: randInt(18, 42),
    maxAge: 260,
    title,
    sect,
    location: 'mortal_realm',
    immortalStatus: '凡間修士',
    tribulationCount: 0,
    origin: `人界修真者・尚未飛升・${origin}`,
    appearanceDesc,
    lifeHistory: [`【人界初遇】於人界紅塵修行，尚未飛升九重天，卻已與司命仙官結緣。`],
    realm: createRealm(randInt(1, 5), pick(['練氣期', '築基期', '金丹期'])),
    spiritRoot: generateSpiritRoot(),
    traits,
    charm: randInt(56, 95),
    alchemy: sect === '凡間丹閣' ? randInt(30, 75) : randInt(5, 30),
    mood: randInt(65, 95),
    avatar: generateAvatar(gender),
    bio: `人界${sect}${title}，性情${traits.join('、')}。`,
    relations: {},
  };
}
export function createRealm(level = 1, stage: RealmInfo['name'] = '散仙境'): RealmInfo {
  const baseMax =
    stage === '散仙境' ? 100 :
    stage === '靈官境' ? 240 :
    stage === '地仙境' ? 480 :
    stage === '天仙境' ? 880 : 1500;
  return {
    name: stage,
    level,
    exp: randInt(10, Math.floor(baseMax * 0.5)),
    maxExp: baseMax + level * 25,
  };
}

export function generateRandomNpc(index: number): Character {
  const gender: Gender = index % 2 === 0 ? 'male' : 'female';
  const name = pick(SURNAMES) + pick(gender === 'female' ? FEMALE_NAMES : MALE_NAMES);
  const sect = Math.random() < 0.35 ? '司命閣' : pick(['凌霄戰殿', '瑤池仙宮', '九幽魔域', '東海龍宮']);
  const title = pick(gender === 'male' ? MALE_TITLES_BY_SECT[sect] : FEMALE_TITLES_BY_SECT[sect]);
  const traits = [...ALL_TRAITS].sort(() => Math.random() - 0.5).slice(0, 2);
  const stageRoll = Math.random();
  const realm =
    stageRoll < 0.55
      ? createRealm(randInt(1, 7), '散仙境')
      : stageRoll < 0.85
      ? createRealm(randInt(1, 5), '靈官境')
      : createRealm(randInt(1, 3), '地仙境');

  const age = realm.name === '散仙境' ? randInt(120, 320) : realm.name === '靈官境' ? randInt(300, 900) : randInt(800, 2400);
  const maxAge = realm.name === '散仙境' ? 1000 : realm.name === '靈官境' ? 3000 : 8000;

  const statusRoll = Math.random();
  const immortalStatus: ImmortalStatus =
    statusRoll < 0.7 ? '在位仙官' : statusRoll < 0.88 ? '下凡歷劫' : '渡劫歸位';
  const tribulationCount = immortalStatus === '渡劫歸位' ? randInt(2, 5) : randInt(0, 3);
  const origin = pick(gender === 'male' ? MALE_ORIGINS : FEMALE_ORIGINS);
  const appearanceDesc = pick(gender === 'male' ? MALE_APPEARANCES : FEMALE_APPEARANCES);

  const lifeHistory: string[] = [
    `【出身】${origin}。`,
    immortalStatus === '下凡歷劫'
      ? `【近況】奉天帝諭旨下凡歷劫，目前肉身仍在人間紅塵之中。`
      : immortalStatus === '渡劫歸位'
      ? `【歸位】甫於不久前度過情劫重歸仙位，九重天上議論紛紛。`
      : `【入殿】現任${sect}${title}，常於雲海仙會露面。`,
  ];

  return {
    id: `npc_${Date.now()}_${index}_${randInt(100, 999)}`,
    name,
    gender,
    age,
    maxAge,
    title,
    sect,
    location: assignNpcLocation(sect, immortalStatus),
    immortalStatus,
    tribulationCount,
    origin,
    appearanceDesc,
    lifeHistory,
    realm,
    spiritRoot: generateSpiritRoot(),
    traits,
    charm: randInt(55, 98),
    alchemy: sect === '司命閣' || sect === '瑤池仙宮' ? randInt(25, 80) : randInt(8, 40),
    mood: randInt(60, 95),
    avatar: generateAvatar(gender),
    bio: `${sect}${title}，性情${traits.join('、')}。`,
    relations: {},
  };
}

export function seedInitialRelations(player: Character, npcs: Character[]) {
  npcs.forEach((npc) => {
    const initialAffection = npc.sect === '司命閣' ? randInt(8, 25) : randInt(-5, 15);
    const label: RelationLabel = initialAffection >= 15 ? '點頭之交' : '陌生';
    player.relations[npc.id] = {
      targetId: npc.id,
      affection: initialAffection,
      label,
      memory: [npc.sect === '司命閣' ? '同在司命閣當值，偶爾共理紅線簿。' : '曾在雲海仙會上遙遙見過一面。'],
    };
    npc.relations[player.id] = {
      targetId: player.id,
      affection: initialAffection,
      label,
      memory: [],
    };
  });

  // 隨機建立 NPC 之間的初始人際網（好友、情愫、情敵）
  for (let i = 0; i < npcs.length; i++) {
    for (let j = i + 1; j < npcs.length; j++) {
      if (Math.random() < 0.35) {
        const a = npcs[i];
        const b = npcs[j];
        const roll = Math.random();
        let aff = randInt(15, 55);
        let label: RelationLabel = '同門好友';
        if (roll < 0.28) {
          aff = randInt(55, 78);
          label = '情愫暗生';
        } else if (roll < 0.45) {
          aff = randInt(-45, -15);
          label = '情敵';
        }
        a.relations[b.id] = { targetId: b.id, affection: aff, label, memory: [] };
        b.relations[a.id] = { targetId: a.id, affection: aff, label, memory: [] };
      }
    }
  }
}
