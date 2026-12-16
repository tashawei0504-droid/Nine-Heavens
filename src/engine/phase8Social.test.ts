import { describe, expect, it } from 'vitest';
import { getDirectedEmotion, updateDirectedEmotion } from './phase1Model';
import { createPhase2World } from './phase2Engine';
import { createPhase4OfficeSystem } from './phase4Offices';
import {
  createPhase8SocialSystem,
  hostGathering,
  inviteCohabitant,
  respondToLetter,
  seedInitialLetters,
  stepPhase8SocialMonth,
  triggerLocationEncounter,
} from './phase8Social';

describe('Phase 8 仙居書信、簡單探索與多人互動', () => {
  it('開局預置書信並支援接受／婉拒／忽略回覆與道侶同居', () => {
    const world = createPhase2World(20261216, { coreCount: 10, generalCount: 10 });
    const socialSys = createPhase8SocialSystem();
    seedInitialLetters(socialSys, world);
    expect(socialSys.letters).toHaveLength(1);

    const firstLetter = socialSys.letters[0];
    const beforeAff = getDirectedEmotion(world.registry, firstLetter.fromLifeId, 'life_player').affection;
    const res = respondToLetter(socialSys, world, firstLetter.id, 'accept');
    expect(res.ok).toBe(true);
    expect(firstLetter.status).toBe('已接受');
    expect(getDirectedEmotion(world.registry, firstLetter.fromLifeId, 'life_player').affection).toBeGreaterThan(beforeAff);

    // 道侶共同居住
    expect(inviteCohabitant(socialSys, world, firstLetter.fromLifeId).ok).toBe(true);
    expect(socialSys.cohabitantLifeIds).toContain(firstLetter.fromLifeId);
  });

  it('多人聚會依賓客既有情感自主互動並產出仙友閒談八卦', () => {
    const world = createPhase2World(20261216, { coreCount: 10, generalCount: 10 });
    const socialSys = createPhase8SocialSystem();
    const [g1, g2, g3] = Object.keys(world.registry.lives);

    // 設定 g1 對 g2 有怨恨 -> 聚會應產出暗潮洶湧亮點
    updateDirectedEmotion(world.registry, g1, g2, { resentment: 50 });

    const gathered = hostGathering(socialSys, world, {
      hostLifeId: 'life_player',
      guestLifeIds: [g1, g2, g3],
      type: '清茶雅集',
    });
    expect(gathered.ok).toBe(true);
    if (!gathered.ok) return;
    expect(gathered.record.highlights.some((h) => h.includes('暗潮洶湧'))).toBe(true);
    expect(world.intels.some((i) => i.channel === '仙友閒談')).toBe(true);
  });

  it('六地點探索遭遇與月度書信未讀上限保護（最多 8 封未讀不洗版）', () => {
    const world = createPhase2World(20261216, { coreCount: 10, generalCount: 10 });
    const officeSys = createPhase4OfficeSystem();
    const socialSys = createPhase8SocialSystem();

    const enc = triggerLocationEncounter(socialSys, world, officeSys, 'ghost_market');
    expect(enc.locationId).toBe('ghost_market');
    expect(socialSys.encounters).toHaveLength(1);

    for (let m = 1; m <= 12; m += 1) {
      world.celestialMonth = m;
      stepPhase8SocialMonth(socialSys, world);
    }
    const unread = socialSys.letters.filter((l) => l.status === '未讀').length;
    expect(unread).toBeLessThanOrEqual(8);
  });
});
