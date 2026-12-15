import { Character, GameState } from '../types/game';
import { pick } from './generator';

export interface DialogueContext {
  player: Character;
  npc: Character;
  allNpcs?: Character[];
  action: 'chat' | 'gift' | 'dual_cultivate' | 'confess';
  extraText?: string;
}

/**
 * 文字與對話產生接口：
 * 預設走純本地規則與詞庫模板（零成本、零延遲）；
 * 若未來玩家在設定中啟用 AI 接口，則可呼叫外部 OpenAI-compatible API。
 */
export async function generateNpcDialogue(
  ctx: DialogueContext,
  aiSettings: GameState['aiSettings']
): Promise<string> {
  if (aiSettings.enabled && aiSettings.endpoint && aiSettings.apiKey) {
    try {
      const prompt = `你是《九重天司命簿》中的角色「${ctx.npc.name}」，身分是${ctx.npc.sect}${ctx.npc.title}，性格為${ctx.npc.traits.join('、')}。玩家「${ctx.player.name}」剛對你進行了「${ctx.action}」互動${ctx.extraText ? `（${ctx.extraText}）` : ''}。請用繁體中文、古風仙俠口吻回覆 1～2 句簡短對話。`;
      const res = await fetch(aiSettings.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${aiSettings.apiKey}`,
        },
        body: JSON.stringify({
          model: aiSettings.model || 'gpt-4o-mini',
          messages: [{ role: 'user', content: prompt }],
          max_tokens: 120,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const text = data?.choices?.[0]?.message?.content?.trim();
        if (text) return text;
      }
    } catch {
      // 失敗時自動無縫退回本地規則引擎
    }
  }

  return generateLocalDialogue(ctx);
}

export function generateLocalDialogue(ctx: DialogueContext): string {
  const { npc, player, action, extraText } = ctx;
  const primaryTrait = npc.traits[0];
  const rel = player.relations[npc.id];
  const aff = rel?.affection ?? 0;

  if (action === 'confess') {
    if (aff >= 70) {
      const lines: Record<string, string> = {
        清冷: `「三界雲煙過眼，唯獨你的名字，我記在心尖上許久了。」${npc.name}輕輕執起你的手。`,
        傲嬌: `「哼，算你識相！既已牽了紅線，往後九重天上不許再多看旁人一眼。」`,
        病嬌: `「太好了……從今往後，你的命格與紅線，都只屬於我一個人了。」`,
        溫潤: `「能與你共結連理，便是我修行千載最美的因果。」`,
      };
      return lines[primaryTrait] ?? `「既蒙你不棄，願與你同登大道，不負此生。」${npc.name}含笑應允。`;
    }
    return `「${player.name}，你我緣分尚淺，此事……還是容我再思量些時日吧。」${npc.name}微微避開了你的視線。`;
  }

  if (action === 'gift') {
    const giftName = extraText || '仙禮';
    if (primaryTrait === '傲嬌') {
      return `「區區${giftName}……罷了，看在你費心的份上，我便勉強收下。」${npc.name}耳尖微紅。`;
    }
    if (primaryTrait === '清冷') {
      return `「多謝。這份${giftName}甚合我意，他日必有所報。」${npc.name}頷首致意。`;
    }
    if (primaryTrait === '腹黑') {
      return `「司命閣的${giftName}向來難得，你這般大方，可是有所圖謀？」${npc.name}似笑非笑地看著你。`;
    }
    return `「這${giftName}靈氣盎然，你真是太有心了。」${npc.name}欣然收下，眉眼柔和了幾分。`;
  }

  if (action === 'dual_cultivate') {
    return pick([
      `你們在雲霧繚繞的亭台共論大道，仙力交融間，彼此對紅塵因果又多了一層體悟。`,
      `月色如水，${npc.name}與你對坐品茗論道，不知不覺間已過半宿，氣氛微妙升溫。`,
    ]);
  }

  // chat：優先依據 NPC 之間的恩怨糾葛，說別人壞話或表達想念／在意！
  const others = (ctx.allNpcs ?? []).filter((n) => n.id !== npc.id);
  const npcRels = Object.values(npc.relations).filter((r) => r.targetId !== 'player');
  const rivals = npcRels.filter((r) => r.affection <= -10 || r.label === '情敵' || r.label === '仇敵');
  const crushes = npcRels.filter((r) => r.affection >= 55 || r.label === '情愫暗生' || r.label === '道侶');

  if (rivals.length > 0 && Math.random() < 0.55) {
    const rivalRel = pick(rivals);
    const target = others.find((n) => n.id === rivalRel.targetId);
    if (target) {
      const badmouthByTrait: Record<string, string[]> = {
        清冷: [
          `「提誰不好，偏偏撞見${target.name}。表面光鮮，背地裡小動作倒是一套一套的，令人作嘔。」`,
          `「勸你少與${target.name}走太近，那人心術不正，遲早連累旁人。」`,
        ],
        傲嬌: [
          `「哼！別在我面前提${target.name}那個討厭鬼！上次搶我靈草的帳我還沒跟他算呢！」`,
          `「${target.name}也配稱仙君？真不知天庭怎麼會收這種眼高於頂的傢伙！」`,
        ],
        腹黑: [
          `「呵呵，聽說${target.name}近來運勢不太順呢……你說，會不會是得罪太多人遭了報應？」`,
          `「${target.name}那點微末道行，也就騙騙剛飛升的小仙罷了，你可別被他那副皮囊給唬住了。」`,
        ],
        病嬌: [
          `「${target.name}總是礙手礙腳的……下次再讓我撞見他，我可不保證他還能完好無損回殿裡。」`,
        ],
      };
      const pool = badmouthByTrait[primaryTrait] ?? [
        `「說起來就晦氣，前幾日又撞見${target.name}，那人虛偽至極，見了就心煩！」`,
        `「${target.name}那傢伙真是陰魂不散，真希望他早日被罰下凡間吃點苦頭。」`,
      ];
      return pick(pool);
    }
  }

  if (crushes.length > 0 && Math.random() < 0.55) {
    const crushRel = pick(crushes);
    const target = others.find((n) => n.id === crushRel.targetId);
    if (target) {
      if (target.immortalStatus === '下凡歷劫') {
        return pick([
          `「聽說${target.name}下凡歷劫去了……凡間苦寒，也不知他如今過得好不好，真教人放不下心。」${npc.name}望向雲海下方，神色滿是在意。`,
          `「你掌管司命簿，能否偷偷告訴我……${target.name}在凡間的劫數，可有性命之憂？」${npc.name}語氣難得透出幾分焦急。`,
        ]);
      }
      const missingByTrait: Record<string, string[]> = {
        清冷: [
          `「……沒什麼，只是方才見了雲海月色，忽然想起${target.name}了。」${npc.name}微垂眼睫，耳尖泛起一抹極淡的紅。`,
        ],
        傲嬌: [
          `「我、我才沒有在想${target.name}！只是他好幾天沒露面，順口問問罷了！」`,
        ],
        溫潤: [
          `「前日得了一壺好茶，本想邀${target.name}同飲，卻不知他近來忙些什麼，怪讓人牽掛的。」`,
        ],
        癡情: [
          `「九重天歲月漫長，若能日日見到${target.name}，便是再守個千年我也心甘情願。」`,
        ],
      };
      const pool = missingByTrait[primaryTrait] ?? [
        `「不知${target.name}近來可還安好？有陣子沒見著他，心裡竟有些空落落的。」`,
        `「方才路過瑤池，總覺得處處都是${target.name}的影子……唉，真是魔怔了。」`,
      ];
      return pick(pool);
    }
  }

  if (aff >= 55) {
    return pick([
      `「你今日氣色不錯，可是又在司命簿裡偷看了哪位仙君的八卦？」${npc.name}眼底帶著幾分寵溺。`,
      `「方才在雲海見了一株奇花，第一時間便想著要折來送你。」${npc.name}語氣輕柔。`,
      `「若司命閣差事太累，隨時來我這兒歇歇，茶水一直為你溫著。」`,
    ]);
  }

  const traitChats: Record<string, string[]> = {
    清冷: [`「修行貴在守心，莫要被紅塵雜念所擾。」`, `「司命閣近來清閒麼？竟有空來尋我。」`],
    溫潤: [`「今日雲海風和，正好適合泡一壺靈茶，同飲一杯？」`, `「聽聞你近來丹道精進不少，真是可喜。」`],
    腹黑: [`「聽說有人在姻緣簿上動了手腳……不會是你吧？」`, `「九重天上看似平靜，實則暗潮洶湧呢。」`],
    傲嬌: [`「我可不是特意在等你，只是剛好路過這片雲頭罷了。」`, `「少拿那副眼神看我，有話快說！」`],
    病嬌: [`「剛才看見你和別人說笑……那人是誰呀？」`, `「你身上沾了別處的仙草香，我不太喜歡呢。」`],
    風流: [`「美人來訪，真是蓬蓽生輝，今晚月色正好，不如小酌幾杯？」`],
  };

  const pool = traitChats[primaryTrait] ?? [
    `「九重天上歲月漫長，能有個說得上話的同道實屬難得。」`,
    `「聽聞近來下界又有奇人飛升，不知會分到哪一殿。」`,
  ];
  return pick(pool);
}
