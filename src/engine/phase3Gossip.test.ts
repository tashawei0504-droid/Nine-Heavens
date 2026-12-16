import { describe, expect, it } from 'vitest';
import { addRelationship } from './phase1Model';
import { advanceMonths, createPhase2World } from './phase2Engine';
import {
  createDefaultViewer,
  createEmptyWatchlist,
  queryRoster,
  queryVisibleIntels,
  queryVisibleRelationships,
  toggleFavoriteIntel,
  toggleWatchLife,
  toggleWatchPair,
} from './phase3Gossip';

describe('Phase 3 八卦、名冊、關注、追蹤與資訊權限', () => {
  it('資訊權限：未解鎖秘密在名冊、關係查詢與八卦中皆嚴格不可見，解鎖後才可見', () => {
    const world = createPhase2World(101, { coreCount: 6, generalCount: 4 });
    const ids = Object.keys(world.registry.lives);
    const [a, b] = ids;

    // 新增一條「秘密」伴侶關係與一條「秘密」情報
    addRelationship(world.registry, {
      id: 'rel_secret_1',
      partyA: a,
      partyB: b,
      type: '秘密伴侶',
      startMonth: 1,
      visibility: '秘密',
    });
    world.intels.push({
      id: 'intel_secret_1',
      eventRef: 'evt_secret_1',
      month: 2,
      channel: '鬼市密報',
      credibility: '已證實',
      heat: 95,
      scope: '秘密',
      knownBy: [a, b],
      summary: '兩人私下訂立秘密伴侶契約。',
    });

    const restrictedViewer = createDefaultViewer('viewer_outsider');
    const wl = createEmptyWatchlist();

    // 未解鎖權限：三處均不可見
    expect(queryVisibleRelationships(world, a, b, restrictedViewer)).toHaveLength(0);
    expect(queryVisibleIntels(world, restrictedViewer, wl)).toHaveLength(0);
    expect(queryRoster(world, 'romance', restrictedViewer, wl).romancePairs).toHaveLength(0);

    // 解鎖秘密權限後：三處皆可見
    const privilegedViewer = { ...restrictedViewer, canReadSecret: true };
    expect(queryVisibleRelationships(world, a, b, privilegedViewer)).toHaveLength(1);
    expect(queryVisibleIntels(world, privilegedViewer, wl)).toHaveLength(1);
    expect(queryRoster(world, 'romance', privilegedViewer, wl).romancePairs).toHaveLength(1);
  });

  it('名冊關注置頂與四分頁（all / watched / romance / tribulation）正確運作', () => {
    const world = createPhase2World(202, { coreCount: 4, generalCount: 6 });
    const ids = Object.keys(world.registry.lives);
    const generalId = ids.find((id) => world.tiers[id] === 'general')!;
    const viewer = createDefaultViewer(null);

    let wl = createEmptyWatchlist();
    wl = toggleWatchLife(world, wl, generalId);

    // all 分頁中，關注者必須置頂
    const allRoster = queryRoster(world, 'all', viewer, wl);
    expect(allRoster.lives[0].lifeId).toBe(generalId);

    // watched 分頁僅含關注者
    const watchedRoster = queryRoster(world, 'watched', viewer, wl);
    expect(watchedRoster.lives.map((l) => l.lifeId)).toEqual([generalId]);

    // tribulation 分頁僅含歷劫中人物
    world.registry.lives[ids[0]].status = '歷劫中';
    const tribRoster = queryRoster(world, 'tribulation', viewer, wl);
    expect(tribRoster.lives.map((l) => l.lifeId)).toEqual([ids[0]]);
  });

  it('CP 關注絕不改變世界 RNG 狀態與情感演進機率', () => {
    const w1 = createPhase2World(303, { coreCount: 10, generalCount: 10 });
    const w2 = createPhase2World(303, { coreCount: 10, generalCount: 10 });
    const ids = Object.keys(w1.registry.lives);

    let wl = createEmptyWatchlist();
    wl = toggleWatchPair(wl, ids[0], ids[1]);
    expect(wl.pairKeys).toHaveLength(1);

    advanceMonths(w1, 6);
    advanceMonths(w2, 6);

    expect(w1.rngState).toBe(w2.rngState);
    expect(w1.registry.emotions).toEqual(w2.registry.emotions);
    expect(w1.events).toEqual(w2.events);
  });

  it('八卦收藏與只看收藏篩選正確運作', () => {
    const world = createPhase2World(404, { coreCount: 10, generalCount: 5 });
    advanceMonths(world, 3);
    const viewer = createDefaultViewer(null);
    let wl = createEmptyWatchlist();

    const allIntels = queryVisibleIntels(world, viewer, wl);
    expect(allIntels.length).toBeGreaterThan(0);

    const targetId = allIntels[0].id;
    wl = toggleFavoriteIntel(wl, targetId);
    const favOnly = queryVisibleIntels(world, viewer, wl, { onlyFavorites: true });
    expect(favOnly.map((i) => i.id)).toEqual([targetId]);
  });
});
