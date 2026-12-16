import { InfoVisibility, Life, Relationship } from '../types/phase1';
import { IntelChannel, IntelRecord, Phase2World } from '../types/phase2';
import { getRelationshipsBetween } from './phase1Model';
import { promoteToWatched } from './phase2Engine';

export interface Watchlist {
  lifeIds: string[];
  pairKeys: string[]; // 規範化 CP key: `${minId}|${maxId}`
  favoriteIntelIds: string[];
  trackedEventIds: string[];
}

export interface ViewerPermissions {
  viewerLifeId: string | null;
  canReadSecret: boolean;
  canReadDepartment: boolean;
  canReadRegion: boolean;
}

export type RosterTab = 'all' | 'watched' | 'romance' | 'tribulation';

export function createEmptyWatchlist(): Watchlist {
  return {
    lifeIds: [],
    pairKeys: [],
    favoriteIntelIds: [],
    trackedEventIds: [],
  };
}

export function createDefaultViewer(viewerLifeId: string | null = null): ViewerPermissions {
  return {
    viewerLifeId,
    canReadSecret: false,
    canReadDepartment: false,
    canReadRegion: true,
  };
}

export function normalizePairKey(lifeA: string, lifeB: string): string {
  return lifeA < lifeB ? `${lifeA}|${lifeB}` : `${lifeB}|${lifeA}`;
}

/**
 * 統一資訊權限檢查（Q04 / DATA_SCHEMA / TEST_PLAN）：
 * 所有秘密與受限資訊必須在查詢層過濾，UI 絕不直接展示未解鎖秘密。
 */
export function canViewVisibility(
  visibility: InfoVisibility,
  viewer: ViewerPermissions,
  knownBy: string[] = []
): boolean {
  if (visibility === '公開' || visibility === '傳聞') return true;
  if (viewer.viewerLifeId && knownBy.includes(viewer.viewerLifeId)) return true;
  if (visibility === '地區') return viewer.canReadRegion;
  if (visibility === '部門') return viewer.canReadDepartment;
  if (visibility === '私人' || visibility === '秘密') return viewer.canReadSecret;
  return false;
}

/**
 * 關注／取消關注人物（關注時提升至 core 模擬層級，不改變情感機率）
 */
export function toggleWatchLife(
  world: Phase2World,
  watchlist: Watchlist,
  lifeId: string
): Watchlist {
  const exists = watchlist.lifeIds.includes(lifeId);
  if (exists) {
    return {
      ...watchlist,
      lifeIds: watchlist.lifeIds.filter((id) => id !== lifeId),
    };
  }
  promoteToWatched(world, lifeId);
  return {
    ...watchlist,
    lifeIds: [...watchlist.lifeIds, lifeId],
  };
}

/**
 * CP 關注（純追蹤檢視，絕不修改 world.rngState 或情感機率）
 */
export function toggleWatchPair(
  watchlist: Watchlist,
  lifeA: string,
  lifeB: string
): Watchlist {
  const key = normalizePairKey(lifeA, lifeB);
  const exists = watchlist.pairKeys.includes(key);
  return {
    ...watchlist,
    pairKeys: exists
      ? watchlist.pairKeys.filter((k) => k !== key)
      : [...watchlist.pairKeys, key],
  };
}

export function toggleFavoriteIntel(watchlist: Watchlist, intelId: string): Watchlist {
  const exists = watchlist.favoriteIntelIds.includes(intelId);
  return {
    ...watchlist,
    favoriteIntelIds: exists
      ? watchlist.favoriteIntelIds.filter((id) => id !== intelId)
      : [...watchlist.favoriteIntelIds, intelId],
  };
}

export interface IntelQueryFilter {
  channel?: IntelChannel | 'ALL';
  onlyFavorites?: boolean;
  onlyWatched?: boolean;
  keyword?: string;
  /** M02：若提供已認識名單，則八卦須涉及至少一名已認識角色（完全陌生人私密八卦予以隱藏） */
  knownLifeIds?: string[];
}

/**
 * 查詢可見八卦情報（受權限控管，支援收藏、關注人物／CP、管道與關鍵字篩選）
 */
export function queryVisibleIntels(
  world: Phase2World,
  viewer: ViewerPermissions,
  watchlist: Watchlist,
  filter: IntelQueryFilter = {}
): IntelRecord[] {
  const kw = filter.keyword?.trim().toLowerCase() ?? '';
  const watchedSet = new Set(watchlist.lifeIds);
  const pairSet = new Set(watchlist.pairKeys);
  const favSet = new Set(watchlist.favoriteIntelIds);
  const knownSet = filter.knownLifeIds ? new Set(filter.knownLifeIds) : null;

  return world.intels
    .filter((intel) => {
      if (!canViewVisibility(intel.scope, viewer, intel.knownBy)) return false;
      if (filter.channel && filter.channel !== 'ALL' && intel.channel !== filter.channel) {
        return false;
      }
      if (filter.onlyFavorites && !favSet.has(intel.id)) return false;
      const evt = world.events.find((e) => e.id === intel.eventRef);
      const parties = evt?.parties ?? intel.knownBy;
      if (knownSet) {
        const involvesKnown =
          parties.some((id) => knownSet.has(id)) ||
          intel.knownBy.some((id) => knownSet.has(id));
        if (!involvesKnown) return false;
      }
      if (filter.onlyWatched) {
        const hitLife = parties.some((id) => watchedSet.has(id));
        const hitPair =
          parties.length >= 2 && pairSet.has(normalizePairKey(parties[0], parties[1]));
        if (!hitLife && !hitPair) return false;
      }
      if (kw && !intel.summary.toLowerCase().includes(kw)) return false;
      return true;
    })
    .slice()
    .sort((a, b) => b.month - a.month || b.heat - a.heat);
}

/**
 * 查詢兩人之間的可見關係（未解鎖秘密關係嚴格隱藏）
 */
export function queryVisibleRelationships(
  world: Phase2World,
  lifeA: string,
  lifeB: string,
  viewer: ViewerPermissions,
  activeOnly = true
): Relationship[] {
  return getRelationshipsBetween(world.registry, lifeA, lifeB, activeOnly).filter((rel) =>
    canViewVisibility(rel.visibility, viewer, rel.parties)
  );
}

export interface RomancePairCard {
  pairKey: string;
  partyA: Life;
  partyB: Life;
  relationship: Relationship;
  watchedPair: boolean;
}

/**
 * 查詢名冊（Q23 四分頁：all 關注置頂 / watched / romance 雙人卡 / tribulation 歷劫卡）
 */
export function queryRoster(
  world: Phase2World,
  tab: RosterTab,
  viewer: ViewerPermissions,
  watchlist: Watchlist
): { lives: Life[]; romancePairs: RomancePairCard[] } {
  const watchedSet = new Set(watchlist.lifeIds);
  const allLives = Object.values(world.registry.lives);

  if (tab === 'watched') {
    return {
      lives: allLives.filter((l) => watchedSet.has(l.lifeId)),
      romancePairs: [],
    };
  }

  if (tab === 'tribulation') {
    return {
      lives: allLives.filter((l) => l.status === '歷劫中'),
      romancePairs: [],
    };
  }

  if (tab === 'romance') {
    const romanceTypes = new Set(['凡間婚姻', '天界道侶', '聯姻', '秘密伴侶', '姻緣契約']);
    const pairSet = new Set(watchlist.pairKeys);
    const romancePairs: RomancePairCard[] = [];

    for (const rel of Object.values(world.registry.relationships)) {
      if (!rel.active || !romanceTypes.has(rel.type)) continue;
      if (!canViewVisibility(rel.visibility, viewer, rel.parties)) continue;
      const a = world.registry.lives[rel.parties[0]];
      const b = world.registry.lives[rel.parties[1]];
      if (!a || !b) continue;
      const pk = normalizePairKey(a.lifeId, b.lifeId);
      romancePairs.push({
        pairKey: pk,
        partyA: a,
        partyB: b,
        relationship: rel,
        watchedPair: pairSet.has(pk),
      });
    }
    return { lives: [], romancePairs };
  }

  // tab === 'all'：關注人物置頂，其餘依 tier（core 優先）排列
  const sorted = allLives.slice().sort((a, b) => {
    const aw = watchedSet.has(a.lifeId) ? 1 : 0;
    const bw = watchedSet.has(b.lifeId) ? 1 : 0;
    if (aw !== bw) return bw - aw;
    const at = world.tiers[a.lifeId] === 'core' ? 1 : 0;
    const bt = world.tiers[b.lifeId] === 'core' ? 1 : 0;
    return bt - at;
  });
  return { lives: sorted, romancePairs: [] };
}
