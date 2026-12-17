import React, { useEffect, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { AvatarSvg } from './components/AvatarSvg';
import { PaperDollBust } from './components/PaperDollBust';
import { Phase4OfficePanel } from './components/Phase4OfficePanel';
import { COSMETIC_ITEMS, GIFT_ITEMS, HERBS, LOCATIONS, PILL_RECIPES } from './data/worldData';
import { generateAvatar, randInt } from './engine/generator';
import { generateNpcDialogue } from './engine/narrativeProvider';
import { createPhase2World } from './engine/phase2Engine';
import {
  createDefaultViewer,
  createEmptyWatchlist,
  queryVisibleIntels,
  toggleFavoriteIntel,
  toggleWatchLife,
  Watchlist,
} from './engine/phase3Gossip';
import {
  applyEntryOffice,
  assignOffice,
  completeRoutineDuty,
  createPhase4OfficeSystem,
  DEPARTMENTS,
  ensureCareerRecord,
  getCareerPermissions,
  resignOffice,
  transferDepartment,
} from './engine/phase4Offices';
import {
  createPhase8SocialSystem,
  hostGathering,
  inviteCohabitant,
  resolveOrRegisterNpcLifeId,
  respondToLetter,
} from './engine/phase8Social';
import {
  applyOutfitPreset,
  DEFAULT_PAPER_DOLL_PACK_ID,
  listPaperDollAssetPacks,
  OUTFIT_PRESETS,
} from './engine/phase9PaperDoll';
import {
  canConfessToNpc,
  executeSpecialInteraction,
  getAvailableSpecialInteractions,
  tryDutyEncounter,
} from './engine/m24_m31';
import {
  canAutoUploadToCloud,
  CORRUPTED_BACKUP_KEY,
  createSaveEnvelope,
  getSaveSummary,
  loadLocalSave,
  parseAndMigrateSave,
  persistLocalSave,
  shouldAutoAdoptCloudSave,
} from './engine/saveManager';
import {
  addChronicle,
  advanceDays,
  autoAdvanceUntilEvent,
  cancelPendingAction,
  cloneState,
  computeRelationLabel,
  consumeSocialEnergy,
  createInitialGameState,
  exploreLocation,
  resolvePendingEvent,
  resumePendingAction,
  syncPlayerOfficeIdentity,
  tryBreakthrough,
} from './engine/simulation';
import { loadCloudSave, supabase, upsertCloudSave } from './lib/supabase';
import { ChronicleCategory, DAYS_PER_MONTH, GameState, Gender, LocationId } from './types/game';
import { DepartmentId, DepartmentMeta } from './types/phase4';

export default function App() {
  const initialLoad = useRef(loadLocalSave());
  const [corruptedWarning, setCorruptedWarning] = useState<string | null>(
    initialLoad.current.status === 'corrupted' ? initialLoad.current.error : null
  );
  const [localSaveBlocked, setLocalSaveBlocked] = useState<boolean>(
    initialLoad.current.status === 'corrupted'
  );

  const [game, setGame] = useState<GameState>(() => {
    if (initialLoad.current.status === 'ok') {
      return initialLoad.current.state;
    }
    return createInitialGameState();
  });

  const [activeTab, setActiveTab] = useState<'offices' | 'explore' | 'residence' | 'bag' | 'market' | 'settings'>('explore');
  const [bagCategory, setBagCategory] = useState<'herbs' | 'pills' | 'clothes' | 'gifts'>('gifts');
  const [marketCategory, setMarketCategory] = useState<'herbs' | 'pills' | 'clothes' | 'gifts'>('gifts');
  const [autoAdvanceNotice, setAutoAdvanceNotice] = useState<string>('');
  const [currentLocation, setCurrentLocation] = useState<LocationId>('siming');
  const [officeNotice, setOfficeNotice] = useState<string>('');
  const [onboardingDept, setOnboardingDept] = useState<DepartmentId | 'none'>('siming');
  const [showRoster, setShowRoster] = useState<boolean>(false);
  const [rosterCategory, setRosterCategory] = useState<
    'all' | 'watched' | 'race' | 'dept' | 'sect' | 'male' | 'female'
  >('all');
  const [rosterSubFilter, setRosterSubFilter] = useState<string>('all');
  const [showNpcDetailModal, setShowNpcDetailModal] = useState<boolean>(false);
  const [showNpcHistory, setShowNpcHistory] = useState<boolean>(false);
  const [showGiftPickerModal, setShowGiftPickerModal] = useState<boolean>(false);
  const [selectedGiftId, setSelectedGiftId] = useState<string>('');
  const [showBagModal, setShowBagModal] = useState<boolean>(false);
  const [showCustomizeModal, setShowCustomizeModal] = useState<boolean>(false);
  const [draftPlayerName, setDraftPlayerName] = useState<string>(game.player.name);
  const [nameInputError, setNameInputError] = useState<string>('');
  const [exploreMsg, setExploreMsg] = useState<string>('');
  const [giftTargetNpcId, setGiftTargetNpcId] = useState<string>(game.npcs[0]?.id ?? '');
  const [genderFilter, setGenderFilter] = useState<'all' | Gender>('all');
  const [selectedNpcId, setSelectedNpcId] = useState<string | null>(game.npcs[0]?.id ?? null);
  const [lastDialogue, setLastDialogue] = useState<string>('');
  const [logFilter, setLogFilter] = useState<'全部' | ChronicleCategory>('全部');
  const [journalOnlyFav, setJournalOnlyFav] = useState<boolean>(false);
  const [journalOnlyWatched, setJournalOnlyWatched] = useState<boolean>(false);

  // Supabase 雲端帳號與同步狀態（含 P0-1~P0-6 完整防護）
  const [user, setUser] = useState<User | null>(null);
  const [cloudReadyUserId, setCloudReadyUserId] = useState<string | null>(null);
  const [cloudConflict, setCloudConflict] = useState<{
    userId: string;
    sessionSeq: number;
    cloudState: GameState;
    cloudUpdatedAt?: string;
  } | null>(null);
  const [conflictResolving, setConflictResolving] = useState(false);
  const [crossAccountBlocked, setCrossAccountBlocked] = useState(false);
  const conflictResolvingRef = useRef(false);
  const conflictOpSeqRef = useRef(0);
  const importOpSeqRef = useRef(0);
  const crossAccountBlockedRef = useRef(false);
  crossAccountBlockedRef.current = crossAccountBlocked;
  const isolatedDirtyRef = useRef(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authMsg, setAuthMsg] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const [syncErrorMsg, setSyncErrorMsg] = useState<string>('');
  const skipNextCloudPush = useRef(false);
  const hasLocalExistingSave = useRef(initialLoad.current.status === 'ok');
  const hasLocalUserChanges = useRef(false);
  const isFirstRender = useRef(true);
  const localSaveBlockedRef = useRef(localSaveBlocked);
  localSaveBlockedRef.current = localSaveBlocked;
  const gameRef = useRef(game);
  gameRef.current = game;
  const worldOwnerUserIdRef = useRef<string | null>(
    initialLoad.current.status === 'ok' ? initialLoad.current.ownerUserId : null
  );
  const pendingOwnerUserIdRef = useRef<string | null>(null);
  const authSessionSeqRef = useRef(0);

  // 序列化雲端寫入佇列（single-flight + 真實等待每筆結果，取消或被取代絕不回 ok: true）
  type WriteResult = { ok: boolean; error?: string; cancelled?: boolean };
  type WriteJob = {
    userId: string;
    state: GameState;
    sessionSeq: number;
    resolve: (res: WriteResult) => void;
  };
  const writeStateRef = useRef<{
    inFlight: boolean;
    pending: WriteJob | null;
  }>({ inFlight: false, pending: null });

  const cancelPendingWrite = () => {
    const queue = writeStateRef.current;
    if (queue.pending) {
      const dropped = queue.pending;
      queue.pending = null;
      dropped.resolve({ ok: false, cancelled: true, error: '已由新操作取代或取消' });
    }
  };

  const enqueueCloudWrite = (
    targetUserId: string,
    snapshot: GameState,
    sessionSeq: number
  ): Promise<WriteResult> => {
    const queue = writeStateRef.current;
    return new Promise<WriteResult>((resolve) => {
      const newJob: WriteJob = { userId: targetUserId, state: snapshot, sessionSeq, resolve };
      if (queue.inFlight) {
        if (queue.pending) {
          queue.pending.resolve({ ok: false, cancelled: true, error: '已由較新快照取代' });
        }
        queue.pending = newJob;
        return;
      }

      const runLoop = async (initial: WriteJob) => {
        queue.inFlight = true;
        let current: WriteJob | null = initial;

        while (current) {
          const job = current;
          current = null;
          if (authSessionSeqRef.current !== job.sessionSeq) {
            job.resolve({ ok: false, cancelled: true, error: '登入階段已切換' });
          } else {
            setSyncStatus('syncing');
            const res = await upsertCloudSave(job.userId, job.state);
            if (authSessionSeqRef.current === job.sessionSeq) {
              if (res.ok) {
                setSyncStatus('synced');
                setSyncErrorMsg('');
              } else {
                setSyncStatus('error');
                setSyncErrorMsg(res.error ?? '上傳失敗');
              }
            }
            job.resolve(res);
          }

          if (queue.pending) {
            const nextJob = queue.pending;
            queue.pending = null;
            current = nextJob;
          }
        }

        queue.inFlight = false;
      };

      void runLoop(newJob);
    });
  };

  // 監聽 Supabase 登入狀態
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  // 登入後先讀取雲端存檔並處理衝突，完成前絕對禁止自動上傳（僅依賴 user?.id，避免解鎖壞檔時重啟讀取）
  useEffect(() => {
    authSessionSeqRef.current += 1;
    const sessionSeq = authSessionSeqRef.current;
    cancelPendingWrite();

    // 切換帳號或登出時立即清除舊衝突、解鎖衝突操作鎖、取消舊匯入回呼與就緒狀態
    conflictResolvingRef.current = false;
    conflictOpSeqRef.current += 1;
    importOpSeqRef.current += 1;
    setConflictResolving(false);
    setCloudReadyUserId(null);
    setCloudConflict(null);
    setSyncErrorMsg('');

    if (!user) {
      // 若先前處於跨帳號隔離且已有編輯，登出時維持隔離不落盤
      if (!isolatedDirtyRef.current) {
        crossAccountBlockedRef.current = false;
        setCrossAccountBlocked(false);
      }
      setSyncStatus('idle');
      return;
    }

    const targetUserId = user.id;
    // 讀取前先按既有歸屬同步隔離，防止慢讀期間改寫原帳號本機快照（R6 案例 3）
    const preOwnedByOther =
      worldOwnerUserIdRef.current !== null &&
      worldOwnerUserIdRef.current !== targetUserId;
    const prePendingByOther =
      pendingOwnerUserIdRef.current !== null &&
      pendingOwnerUserIdRef.current !== targetUserId;
    if (preOwnedByOther || prePendingByOther) {
      crossAccountBlockedRef.current = true;
      setCrossAccountBlocked(true);
    } else if (!isolatedDirtyRef.current) {
      crossAccountBlockedRef.current = false;
      setCrossAccountBlocked(false);
    }

    let active = true;
    setSyncStatus('syncing');

    (async () => {
      const res = await loadCloudSave(targetUserId);
      if (!active || authSessionSeqRef.current !== sessionSeq) return;

      if (res.status === 'error') {
        setSyncStatus('error');
        setSyncErrorMsg(res.error);
        return;
      }

      if (res.status === 'not_found') {
        // 壞檔鎖定期間禁止將空白新局上傳覆寫雲端
        if (localSaveBlockedRef.current) {
          setSyncStatus('idle');
          return;
        }
        // 禁止跨帳號複製：若目前世界屬於其他帳號、曾由其他帳號發起建檔、或為本機既有檔但歸屬不明，皆暫停自動上傳
        const isOwnedByOther =
          worldOwnerUserIdRef.current !== null &&
          worldOwnerUserIdRef.current !== targetUserId;
        const isPendingByOther =
          pendingOwnerUserIdRef.current !== null &&
          pendingOwnerUserIdRef.current !== targetUserId;
        const isExistingUnowned =
          hasLocalExistingSave.current && worldOwnerUserIdRef.current === null;
        if (
          isOwnedByOther ||
          isPendingByOther ||
          isExistingUnowned ||
          crossAccountBlockedRef.current ||
          isolatedDirtyRef.current
        ) {
          crossAccountBlockedRef.current = true;
          setCrossAccountBlocked(true);
          setSyncStatus('error');
          setSyncErrorMsg('偵測到本機存檔屬於其他帳號或歸屬不明，已暫停本機與雲端自動寫入以防止跨帳號覆寫。');
          return;
        }
        pendingOwnerUserIdRef.current = targetUserId;
        const up = await enqueueCloudWrite(targetUserId, gameRef.current, sessionSeq);
        if (!active || authSessionSeqRef.current !== sessionSeq) return;
        if (up.ok) {
          worldOwnerUserIdRef.current = targetUserId;
          pendingOwnerUserIdRef.current = null;
          persistLocalSave(gameRef.current, targetUserId);
          setCloudReadyUserId(targetUserId);
          setSyncStatus('synced');
        } else {
          setSyncStatus('error');
          setSyncErrorMsg(up.error ?? '首次上傳失敗');
        }
        return;
      }

      if (res.status === 'found') {
        const cloudState = res.envelope.state;
        const isOwnedByOther =
          worldOwnerUserIdRef.current !== null &&
          worldOwnerUserIdRef.current !== targetUserId;
        const canAutoAdopt =
          !isOwnedByOther &&
          shouldAutoAdoptCloudSave(
            hasLocalExistingSave.current,
            hasLocalUserChanges.current
          );

        if (canAutoAdopt && !localSaveBlockedRef.current) {
          skipNextCloudPush.current = true;
          worldOwnerUserIdRef.current = targetUserId;
          setGame(cloudState);
          setSelectedNpcId(cloudState.npcs[0]?.id ?? null);
          setCloudReadyUserId(targetUserId);
          setSyncStatus('synced');
        } else {
          setCloudConflict({
            userId: targetUserId,
            sessionSeq,
            cloudState,
            cloudUpdatedAt: res.updatedAt,
          });
          setSyncStatus('idle');
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [user?.id]);

  // 嚴格僅依賴 [game]：單純切換阻擋／同步旗標絕不觸發編輯邏輯或落盤（R6 案例 1 & 2）
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      if (!localSaveBlockedRef.current && !crossAccountBlockedRef.current) {
        persistLocalSave(game, worldOwnerUserIdRef.current);
      }
      return;
    }

    if (!skipNextCloudPush.current) {
      hasLocalUserChanges.current = true;
      if (crossAccountBlockedRef.current) {
        // 跨帳號隔離期間的編輯不得沿用原帳號歸屬，且禁止落盤蓋掉原帳號本機快照
        isolatedDirtyRef.current = true;
        worldOwnerUserIdRef.current = null;
        if (user?.id) {
          pendingOwnerUserIdRef.current = user.id;
        }
        return;
      }
      if (
        user?.id &&
        worldOwnerUserIdRef.current === null &&
        pendingOwnerUserIdRef.current === null
      ) {
        pendingOwnerUserIdRef.current = user.id;
      }
    }

    if (!localSaveBlockedRef.current && !crossAccountBlockedRef.current) {
      persistLocalSave(game, worldOwnerUserIdRef.current);
    }
  }, [game]);

  // 雲端帳號綁定就緒後序列化防抖同步
  useEffect(() => {
    const currentUserId = user?.id ?? null;
    if (
      !canAutoUploadToCloud({
        localSaveBlocked,
        currentUserId,
        cloudReadyUserId,
        hasConflict: Boolean(cloudConflict),
        worldOwnerUserId: worldOwnerUserIdRef.current,
      })
    ) {
      return;
    }

    if (skipNextCloudPush.current) {
      skipNextCloudPush.current = false;
      return;
    }

    const targetUserId = currentUserId!;
    const sessionSeq = authSessionSeqRef.current;
    const snapshot = game;
    const timer = setTimeout(() => {
      if (authSessionSeqRef.current !== sessionSeq) return;
      void enqueueCloudWrite(targetUserId, snapshot, sessionSeq);
    }, 1000);
    return () => clearTimeout(timer);
  }, [game, user?.id, cloudReadyUserId, localSaveBlocked, cloudConflict]);

  const handleResolveConflict = async (choice: 'use_cloud' | 'use_local') => {
    if (!cloudConflict || !user) return;
    // 同步鎖定：首次送出衝突選擇後，完成前絕不接受相反或重複選擇
    if (conflictResolvingRef.current) return;
    if (
      cloudConflict.userId !== user.id ||
      cloudConflict.sessionSeq !== authSessionSeqRef.current
    ) {
      setCloudConflict(null);
      return;
    }
    const targetUserId = cloudConflict.userId;
    const sessionSeq = cloudConflict.sessionSeq;

    if (choice === 'use_cloud') {
      conflictResolvingRef.current = true;
      setConflictResolving(true);
      skipNextCloudPush.current = true;
      worldOwnerUserIdRef.current = targetUserId;
      pendingOwnerUserIdRef.current = null;
      isolatedDirtyRef.current = false;
      crossAccountBlockedRef.current = false;
      setCrossAccountBlocked(false);
      persistLocalSave(cloudConflict.cloudState, targetUserId);
      setLocalSaveBlocked(false);
      setCorruptedWarning(null);
      setGame(cloudConflict.cloudState);
      setSelectedNpcId(cloudConflict.cloudState.npcs[0]?.id ?? null);
      setCloudConflict(null);
      setCloudReadyUserId(targetUserId);
      setSyncStatus('synced');
      conflictResolvingRef.current = false;
      setConflictResolving(false);
    } else {
      // 壞檔鎖定期間嚴禁將暫時新局覆寫至雲端
      if (localSaveBlocked) return;
      conflictResolvingRef.current = true;
      conflictOpSeqRef.current += 1;
      const opSeq = conflictOpSeqRef.current;
      setConflictResolving(true);

      const up = await enqueueCloudWrite(targetUserId, gameRef.current, sessionSeq);
      if (
        authSessionSeqRef.current !== sessionSeq ||
        conflictOpSeqRef.current !== opSeq
      ) {
        return;
      }

      conflictResolvingRef.current = false;
      setConflictResolving(false);

      if (up.ok) {
        worldOwnerUserIdRef.current = targetUserId;
        pendingOwnerUserIdRef.current = null;
        isolatedDirtyRef.current = false;
        crossAccountBlockedRef.current = false;
        setCrossAccountBlocked(false);
        persistLocalSave(gameRef.current, targetUserId);
        setCloudConflict(null);
        setCloudReadyUserId(targetUserId);
        setSyncStatus('synced');
      } else {
        // 寫入失敗時保留衝突視窗並解鎖按鈕，讓玩家可重試
        setSyncStatus('error');
        setSyncErrorMsg(up.error ?? '覆寫雲端失敗，請重試');
      }
    }
  };

  const handleExportJson = () => {
    const envelope = createSaveEnvelope(game);
    const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nine-heavens-save-y${game.year}m${game.month}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const capturedSessionSeq = authSessionSeqRef.current;
    importOpSeqRef.current += 1;
    const capturedImportSeq = importOpSeqRef.current;

    const reader = new FileReader();
    reader.onload = () => {
      // 核對登入批次與匯入序號：切帳或已有較新匯入時忽略過期回呼
      if (
        authSessionSeqRef.current !== capturedSessionSeq ||
        importOpSeqRef.current !== capturedImportSeq
      ) {
        return;
      }
      const text = String(reader.result ?? '');
      const parsed = parseAndMigrateSave(text);
      if (!parsed.ok) {
        alert(`匯入失敗：${parsed.error}`);
        return;
      }

      // 跨帳號隔離期間禁止直接匯入並沿用舊帳號歸屬覆寫本機快照（R7-P0-2）
      const isCrossAccountNow =
        crossAccountBlockedRef.current ||
        (user?.id &&
          worldOwnerUserIdRef.current !== null &&
          worldOwnerUserIdRef.current !== user.id);
      if (isCrossAccountNow) {
        alert('目前本機仍保留其他帳號之存檔快照，已暫停匯入以防跨帳號覆寫。');
        return;
      }

      // 不單憑匯入檔內 ownerUserId 授權：同帳號維持 user.id，未登入則歸屬設為 null
      worldOwnerUserIdRef.current = user?.id ?? null;
      pendingOwnerUserIdRef.current = null;
      isolatedDirtyRef.current = false;
      crossAccountBlockedRef.current = false;
      setLocalSaveBlocked(false);
      setCrossAccountBlocked(false);
      setCorruptedWarning(null);
      setGame(parsed.envelope.state);
      setSelectedNpcId(parsed.envelope.state.npcs[0]?.id ?? null);
      alert('存檔匯入成功！');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDownloadCorruptedBackup = () => {
    const raw = localStorage.getItem(CORRUPTED_BACKUP_KEY) ?? '';
    const blob = new Blob([raw], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nine-heavens-corrupted-backup.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setAuthLoading(true);
    setAuthMsg('');
    try {
      if (authMode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) {
          setAuthMsg(`登入失敗：${error.message}`);
        } else {
          setShowAuthModal(false);
          setPassword('');
        }
      } else {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) {
          setAuthMsg(`註冊失敗：${error.message}`);
        } else if (data.session) {
          setShowAuthModal(false);
          setPassword('');
        } else {
          setAuthMsg('註冊成功！請前往信箱點擊驗證連結後即可登入。');
        }
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setSyncStatus('idle');
  };

  const visibleNpcs =
    genderFilter === 'all' ? game.npcs : game.npcs.filter((n) => n.gender === genderFilter);

  const selectedNpc =
    visibleNpcs.find((n) => n.id === selectedNpcId) ??
    game.npcs.find((n) => n.id === selectedNpcId) ??
    visibleNpcs[0] ??
    null;

  const consumeAction = (state: GameState): boolean => {
    if (state.actionPoints <= 0) {
      alert('本月行動點已用盡，請點擊「結算下月」推進時間！');
      return false;
    }
    state.actionPoints -= 1;
    return true;
  };

  // 統一世界與存檔狀態存取（向下相容舊存檔）
  const activeWorldV2 = game.worldV2 ?? createPhase2World(20261216, { coreCount: 30, generalCount: 70 });
  const activeWatchlist = game.watchlist ?? createEmptyWatchlist();
  const activeOfficeSystem = game.officeSystem ?? createPhase4OfficeSystem();
  const playerCareerPerms = getCareerPermissions(activeOfficeSystem, 'life_player');
  const activeViewer = {
    ...createDefaultViewer('life_player'),
    canReadSecret: playerCareerPerms.canReadSecret,
    canReadDepartment: playerCareerPerms.canReadDepartment,
    canReadRegion: true,
  };

  const handleChangeWatchlist = (nextWatchlist: Watchlist) => {
    setGame((prev) => {
      const next = cloneState(prev);
      next.watchlist = nextWatchlist;
      return next;
    });
  };

  const handleApplyDepartment = (deptId: DepartmentId) => {
    setGame((prev) => {
      const next = cloneState(prev);
      if (!next.officeSystem) {
        next.officeSystem = createPhase4OfficeSystem();
      }
      const res = transferDepartment(next.officeSystem, 'life_player', deptId);
      if (!res.ok) {
        setOfficeNotice(`⚠️ ${res.error}`);
        return prev;
      }
      const dept = DEPARTMENTS[deptId];
      const updatedCareer = ensureCareerRecord(next.officeSystem, 'life_player');
      setOfficeNotice(`✅ 已入職【${dept.name}】（${updatedCareer.rank}）。`);
      addChronicle(next, '奇遇', '入職任官', `你前往【${dept.name}】報到，任職 ${updatedCareer.rank}。`);
      return next;
    });
  };

  const handleCompleteDuty = () => {
    setGame((prev) => {
      const career = prev.officeSystem?.careers?.life_player;
      if (!career || !career.departmentId) {
        setOfficeNotice('⚠️ 目前尚未任職任何天庭部門，無法執行公務。');
        return prev;
      }
      const adv = advanceDays(prev, 3, { actionType: 'duty', actionLabel: '辦理公務' });
      // CODEX-QA 公務 P1：僅在 3 日全數完成（未中斷）時才結算政績／功德／專精；中斷則等續行完成才結算
      if (adv.interrupted) {
        setOfficeNotice(`⏸️ 辦理公務中途遭遇事件（尚餘 ${adv.remainingDays} 日），請先處置事件後選擇續行或取消。`);
        return adv.next;
      }
      if (!adv.next.officeSystem) {
        adv.next.officeSystem = createPhase4OfficeSystem();
      }
      const res = completeRoutineDuty(adv.next.officeSystem, 'life_player');
      if (!res.ok) {
        setOfficeNotice(`⚠️ ${res.error}`);
        return prev;
      }
      syncPlayerOfficeIdentity(adv.next);
      setOfficeNotice(
        `✅ 完成【${res.departmentName}】公務（耗時 3 日）：政績 +6、功德 +5、${res.expertiseGained}專精 +3。`
      );
      addChronicle(
        adv.next,
        '奇遇',
        `${res.departmentName}公務`,
        `你完成【${res.departmentName}】例行公務（耗時 3 日），政績 +6、功德 +5、${res.expertiseGained}專精 +3。`
      );
      tryDutyEncounter(adv.next, career.departmentId);
      return adv.next;
    });
  };

  const handleResignOffice = () => {
    setGame((prev) => {
      const next = cloneState(prev);
      if (!next.officeSystem) return prev;
      resignOffice(next.officeSystem, 'life_player');
      syncPlayerOfficeIdentity(next);
      next.pendingPromotion = null;
      setOfficeNotice('已辭去現職，回復無品散仙（九項專精與功德政績完整保留）。');
      addChronicle(next, '奇遇', '辭官歸隱', '你辭去仙官現職，暫作無品散仙，既得專精與功德皆完整保留。');
      return next;
    });
  };

  const handleResolvePromotion = (decision: 'accept' | 'decline' | 'defer') => {
    setGame((prev) => {
      const proposal = prev.pendingPromotion;
      if (!proposal) return prev;
      const next = cloneState(prev);
      if (!next.officeSystem) {
        next.officeSystem = createPhase4OfficeSystem();
      }
      if (decision === 'defer') {
        setOfficeNotice('已暫緩此項升遷提案，待日後再行定奪。');
        return prev;
      }
      if (decision === 'decline') {
        next.pendingPromotion = null;
        setOfficeNotice(`已婉拒【${proposal.title}】升遷，留任原職。`);
        addChronicle(next, '奇遇', '婉拒升遷', `你婉拒了【${proposal.title}】的升遷提案，選擇留任原職。`);
        return next;
      }
      const res = assignOffice(next.officeSystem, 'life_player', proposal.targetPositionId);
      if (!res.ok) {
        setOfficeNotice(`⚠️ ${res.error}`);
        return prev;
      }
      syncPlayerOfficeIdentity(next);
      next.pendingPromotion = null;
      setOfficeNotice(`🎉 恭喜晉升【${proposal.title}】（${proposal.rank}）！`);
      addChronicle(next, '奇遇', '仙官晉升', `經月度考評核准，你正式晉升【${proposal.title}】（${proposal.rank}）！`);
      return next;
    });
  };

  const handleCompleteOnboarding = (deptChoice: DepartmentId | 'none') => {
    setGame((prev) => {
      const next = cloneState(prev);
      if (!next.officeSystem) {
        next.officeSystem = createPhase4OfficeSystem();
      }
      if (deptChoice !== 'none') {
        const res = applyEntryOffice(next.officeSystem, 'life_player', deptChoice);
        if (res.ok) {
          const dept = DEPARTMENTS[deptChoice];
          addChronicle(next, '奇遇', '仙籍司登記入職', `你於仙籍司完成飛升登記，並入職【${dept.name}】無品基層仙吏。`);
        }
      } else {
        addChronicle(next, '奇遇', '仙籍司登記', '你於仙籍司完成飛升登記，暫作無品散仙自由觀覽三界。');
      }
      syncPlayerOfficeIdentity(next);
      next.onboardingDone = true;
      return next;
    });
    setActiveTab('explore');
  };

  const handleRerollPlayerAvatar = () => {
    setGame((prev) => {
      const next = cloneState(prev);
      next.player.avatar = generateAvatar('female');
      return next;
    });
  };

  const handleCultivate = () => {
    setGame((prev) => {
      const adv = advanceDays(prev, 5, { actionType: 'cultivate', actionLabel: '靜坐修練' });
      const next = adv.next;
      const gain = Math.round(randInt(18, 28) * next.player.spiritRoot.bonus);
      next.player.realm.exp += gain;
      addChronicle(
        next,
        '修煉',
        '仙居靜坐修練',
        `你在仙居靜室引導九重天靈氣入體五日（${next.player.spiritRoot.type}加成），修為精進 +${gain}。`
      );
      return next;
    });
  };

  const handleSeclude = () => {
    setGame((prev) => {
      const adv = advanceDays(prev, 15, { actionType: 'seclude', actionLabel: '仙居閉關' });
      const next = adv.next;
      const completedDays = 15 - adv.remainingDays;
      // P1-2：依實際完成天數比例結算修為，中斷時不提前發放完整 15 日獎勵
      const gain = Math.max(1, Math.round(completedDays * 4 * next.player.spiritRoot.bonus));
      next.player.realm.exp += gain;
      addChronicle(
        next,
        '修煉',
        adv.interrupted ? '閉關中途驚變' : '仙居閉關苦修',
        adv.interrupted
          ? `你原定閉關十五日，中途因三界變故提前出關（已完成 ${completedDays} 日，尚餘 ${adv.remainingDays} 日），修為精進 +${gain}。`
          : `你於仙居閉關十五日潛心悟道，修為大幅精進 +${gain}。`
      );
      return next;
    });
  };

  const handleBreakthrough = () => {
    setGame((prev) => {
      const next = cloneState(prev);
      const res = tryBreakthrough(next.player);
      addChronicle(next, '修煉', res.success ? '渡劫突破' : '修為未滿', res.message);
      return next;
    });
  };

  const handleAutoAdvance = () => {
    setLastDialogue('');
    setGame((prev) => {
      const res = autoAdvanceUntilEvent(prev);
      setAutoAdvanceNotice(res.message);
      return res.next;
    });
  };

  const handleNpcInteract = async (
    action: 'chat' | 'gift' | 'dual_cultivate' | 'confess',
    pillId?: string
  ) => {
    if (!selectedNpc) return;

    // M30：結為道侶改為 0 精力、0 日，與引擎共用資格判定，資格不足不得扣資源或降好感
    if (action === 'confess') {
      const eligibility = canConfessToNpc(game, selectedNpc.id);
      if (!eligibility.ok) {
        alert(eligibility.reason);
        return;
      }
      const dialogue = await generateNpcDialogue(
        {
          player: game.player,
          npc: selectedNpc,
          allNpcs: game.npcs,
          action: 'confess',
        },
        game.aiSettings
      );
      setLastDialogue(`${selectedNpc.name}：${dialogue}`);
      setGame((prev) => {
        const recheck = canConfessToNpc(prev, selectedNpc.id);
        if (!recheck.ok) return prev;
        const next = cloneState(prev);
        const npc = next.npcs.find((n) => n.id === selectedNpc.id);
        if (!npc) return prev;
        const rel = next.player.relations[npc.id];
        const rev = npc.relations[next.player.id];
        if (!rel || !rev) return prev;
        rel.label = '道侶';
        rev.label = '道侶';
        rel.affection = Math.min(100, rel.affection + 15);
        rev.affection = rel.affection;
        addChronicle(
          next,
          '社交',
          `與${npc.name}結為道侶`,
          `${dialogue}（已結為道侶，0 日 0 精力）`,
          [npc.id]
        );
        return next;
      });
      return;
    }

    // M20：日常交流（閒聊／贈丹）為 0 日消耗 1 精力（立即見效）；月下論道消耗 2 精力並推進 1 日（淨 -1）
    const energyCost = action === 'dual_cultivate' ? 2 : 1;
    const dayCost = action === 'dual_cultivate' ? 1 : 0;
    const energyCheck = consumeSocialEnergy(game, energyCost);
    if (!energyCheck.ok) {
      alert(energyCheck.message ?? '社交精力不足！');
      return;
    }

    const pill = pillId ? PILL_RECIPES.find((p) => p.id === pillId) : undefined;
    if (action === 'gift' && (!pill || (game.pills[pill.id] ?? 0) <= 0)) {
      alert('你身上沒有這顆丹藥，請先到靈圃與丹爐煉製！');
      return;
    }

    const dialogue = await generateNpcDialogue(
      {
        player: game.player,
        npc: selectedNpc,
        allNpcs: game.npcs,
        action,
        extraText: pill?.name,
      },
      game.aiSettings
    );
    setLastDialogue(`${selectedNpc.name}：${dialogue}`);

    setGame((prev) => {
      const deducted = consumeSocialEnergy(prev, energyCost);
      if (!deducted.ok) return prev;
      const next =
        dayCost > 0
          ? advanceDays(deducted.next, dayCost, { allowInterrupt: false }).next
          : deducted.next;
      const npc = next.npcs.find((n) => n.id === selectedNpc.id);
      if (!npc) return prev;
      const rel = next.player.relations[npc.id];
      const rev = npc.relations[next.player.id];

      let affDelta = 0;
      let title = '雲海敘舊';

      if (action === 'chat') {
        affDelta = randInt(4, 9);
        title = `與${npc.name}閒聊`;
      } else if (action === 'gift' && pill) {
        next.pills[pill.id] = (next.pills[pill.id] ?? 1) - 1;
        affDelta = pill.effectType === 'gift' ? pill.effectValue : 12;
        title = `贈丹與${npc.name}`;
      } else if (action === 'dual_cultivate') {
        affDelta = randInt(8, 14);
        const expGain = randInt(16, 26);
        next.player.realm.exp += expGain;
        title = `與${npc.name}月下論道`;
      }

      rel.affection = Math.max(-100, Math.min(100, rel.affection + affDelta));
      rev.affection = rel.affection;
      rel.label = computeRelationLabel(rel.affection, rel.label);
      rev.label = rel.label;

      addChronicle(
        next,
        '社交',
        title,
        `${dialogue}（好感 ${affDelta >= 0 ? `+${affDelta}` : affDelta}，當前關係：${rel.label}）`,
        [npc.id]
      );
      return next;
    });
  };

  const handlePlant = (plotId: number, herbId: string) => {
    setGame((prev) => {
      const next = cloneState(prev);
      const plot = next.plots.find((p) => p.plotId === plotId);
      const herb = HERBS.find((h) => h.id === herbId);
      if (!plot || !herb || plot.herbId) return prev;
      if (next.spiritStones < 10) {
        alert('仙晶不足（播種需 10 仙晶）。');
        return prev;
      }
      next.spiritStones -= 10;
      plot.herbId = herbId;
      plot.progress = 0;
      plot.ready = false;
      addChronicle(next, '丹道', '靈圃播種', `你在第 ${plotId + 1} 畦靈田種下了【${herb.name}】。`);
      return next;
    });
  };

  const handleHarvest = (plotId: number) => {
    setGame((prev) => {
      const next = cloneState(prev);
      const plot = next.plots.find((p) => p.plotId === plotId);
      if (!plot || !plot.herbId || !plot.ready) return prev;
      const herb = HERBS.find((h) => h.id === plot.herbId);
      const yieldCount = randInt(2, 3);
      next.herbs[plot.herbId] = (next.herbs[plot.herbId] ?? 0) + yieldCount;
      plot.herbId = null;
      plot.progress = 0;
      plot.ready = false;
      addChronicle(
        next,
        '丹道',
        '採收仙草',
        `你採收了 ${yieldCount} 株【${herb?.name ?? '仙草'}】，靈香四溢。`
      );
      return next;
    });
  };

  const handleCraftPill = (recipeId: string) => {
    setGame((prev) => {
      const next = cloneState(prev);
      const recipe = PILL_RECIPES.find((r) => r.id === recipeId);
      if (!recipe) return prev;
      if ((next.herbs[recipe.requiredHerbId] ?? 0) < recipe.requiredHerbCount) {
        alert('所需仙草不足！');
        return prev;
      }
      const adv = advanceDays(next, 1, { allowInterrupt: false });
      const refined = adv.next;
      refined.herbs[recipe.requiredHerbId] -= recipe.requiredHerbCount;
      refined.pills[recipe.id] = (refined.pills[recipe.id] ?? 0) + 1;
      refined.player.alchemy = Math.min(100, refined.player.alchemy + 3);
      addChronicle(
        refined,
        '丹道',
        `煉成${recipe.name}`,
        `司命丹爐青煙嫋嫋，你耗時一日成功煉製出 1 顆【${recipe.name}】（丹道 +3）。`
      );
      return refined;
    });
  };

  const handleUsePill = (recipeId: string) => {
    setGame((prev) => {
      const next = cloneState(prev);
      const recipe = PILL_RECIPES.find((r) => r.id === recipeId);
      if (!recipe || (next.pills[recipeId] ?? 0) <= 0) return prev;
      if (recipe.effectType === 'gift') {
        alert('牽絲情丹需前往「紅線譜」贈與心儀的仙君！');
        return prev;
      }
      next.pills[recipeId] -= 1;
      if (recipe.effectType === 'exp' || recipe.effectType === 'breakthrough') {
        next.player.realm.exp += recipe.effectValue;
        addChronicle(next, '修煉', `服用${recipe.name}`, `你服下【${recipe.name}】，修為 +${recipe.effectValue}。`);
      } else if (recipe.effectType === 'charm') {
        next.player.charm = Math.min(100, next.player.charm + recipe.effectValue);
        addChronicle(next, '修煉', `服用${recipe.name}`, `你服下【${recipe.name}】，仙姿更勝往昔（魅力 +${recipe.effectValue}）。`);
      }
      return next;
    });
  };

  const handleMission = (missionId: string) => {
    setGame((prev) => {
      const next = cloneState(prev);
      const m = next.missions.find((item) => item.id === missionId);
      if (!m || m.completed) return prev;
      const adv = advanceDays(next, 2, { allowInterrupt: false });
      const doneState = adv.next;
      const doneMission = doneState.missions.find((item) => item.id === missionId);
      if (!doneMission) return prev;
      doneMission.completed = true;
      doneState.spiritStones += doneMission.rewardStones;
      doneState.player.realm.exp += doneMission.rewardExp;
      doneState.player.alchemy = Math.min(100, doneState.player.alchemy + doneMission.rewardAlchemy);
      addChronicle(
        doneState,
        '宗門',
        `完成差事：${doneMission.title}`,
        `耗時二日完成差事，獲得仙晶 +${doneMission.rewardStones}、修為 +${doneMission.rewardExp}、丹道 +${doneMission.rewardAlchemy}。`
      );
      return doneState;
    });
  };

  // 購買坊市珍寶 / 仙草 / 丹藥
  const handleBuyGift = (giftId: string) => {
    const item = GIFT_ITEMS.find((g) => g.id === giftId);
    if (!item) return;
    setGame((prev) => {
      if (prev.spiritStones < item.price) {
        alert(`仙晶不足！需要 ${item.price} 仙晶。`);
        return prev;
      }
      const next = cloneState(prev);
      next.spiritStones -= item.price;
      next.gifts = next.gifts ?? {};
      next.gifts[item.id] = (next.gifts[item.id] ?? 0) + 1;
      addChronicle(next, '奇遇', `坊市購寶`, `花費 ${item.price} 仙晶於九重天坊市購入【${item.name}】。`);
      return next;
    });
  };

  const handleBuyHerb = (herbId: string) => {
    const herb = HERBS.find((h) => h.id === herbId);
    if (!herb) return;
    setGame((prev) => {
      if (prev.spiritStones < herb.value) {
        alert(`仙晶不足！需要 ${herb.value} 仙晶。`);
        return prev;
      }
      const next = cloneState(prev);
      next.spiritStones -= herb.value;
      next.herbs[herb.id] = (next.herbs[herb.id] ?? 0) + 1;
      addChronicle(next, '丹道', `坊市購藥`, `花費 ${herb.value} 仙晶購入珍稀仙草【${herb.name}】。`);
      return next;
    });
  };

  const handleBuyPill = (pillId: string, price: number) => {
    const pill = PILL_RECIPES.find((p) => p.id === pillId);
    if (!pill) return;
    setGame((prev) => {
      if (prev.spiritStones < price) {
        alert(`仙晶不足！需要 ${price} 仙晶。`);
        return prev;
      }
      const next = cloneState(prev);
      next.spiritStones -= price;
      next.pills[pill.id] = (next.pills[pill.id] ?? 0) + 1;
      addChronicle(next, '丹道', `坊市購丹`, `花費 ${price} 仙晶於寶閣購入現成【${pill.name}】。`);
      return next;
    });
  };

  // 贈送珍寶給選中的 NPC（P1-3：同一次狀態更新扣除社交精力、扣物並推進 1 日，完全移除舊 AP 消耗）
  const handleGiveGiftToNpc = (giftId: string) => {
    if (!selectedNpc) return;
    const item = GIFT_ITEMS.find((g) => g.id === giftId);
    if (!item || ((game.gifts ?? {})[giftId] ?? 0) <= 0) {
      alert('你身上沒有這件珍寶，請先到九重天坊市購買！');
      return;
    }
    const energyPreview = consumeSocialEnergy(game, 1);
    if (!energyPreview.ok) {
      alert(energyPreview.message ?? '社交精力不足！');
      return;
    }
    setGame((prev) => {
      if (((prev.gifts ?? {})[giftId] ?? 0) <= 0) return prev;
      const deducted = consumeSocialEnergy(prev, 1);
      if (!deducted.ok) return prev;
      // M20：贈送珍寶為 0 日交流（扣 1 社交精力與 1 件禮物，立即見效，不扣舊 AP）
      const next = deducted.next;
      next.gifts = next.gifts ?? {};
      next.gifts[giftId] -= 1;
      const npc = next.npcs.find((n) => n.id === selectedNpc.id);
      if (!npc) return prev;
      const isFav = npc.traits.some((t) => item.preferredTraits.includes(t));
      const gain = isFav ? item.bonusAffection : item.baseAffection;
      const rel = next.player.relations[npc.id];
      const rev = npc.relations[next.player.id];
      rel.affection = Math.min(100, rel.affection + gain);
      rev.affection = rel.affection;
      rel.label = computeRelationLabel(rel.affection, rel.label);
      rev.label = rel.label;

      const msg = isFav
        ? `【正中下懷！】${npc.name}見到【${item.name}】眼前一亮，對你傾心不已（好感 +${gain}，關係：${rel.label}）！`
        : `${npc.name}微笑著收下了你贈送的【${item.name}】（好感 +${gain}，關係：${rel.label}）。`;
      setLastDialogue(msg);
      addChronicle(next, '社交', `贈寶與${npc.name}`, msg, [npc.id]);
      return next;
    });
  };

  // 霓裳閣：購買仙袍／額飾
  const handleBuyCosmetic = (cosmeticId: string) => {
    const item = COSMETIC_ITEMS.find((c) => c.id === cosmeticId);
    if (!item) return;
    setGame((prev) => {
      if (prev.spiritStones < item.price) {
        alert(`仙晶不足！需要 ${item.price} 仙晶。`);
        return prev;
      }
      const next = cloneState(prev);
      next.spiritStones -= item.price;
      next.wardrobe = next.wardrobe ?? {};
      next.wardrobe[item.id] = (next.wardrobe[item.id] ?? 0) + 1;
      addChronicle(next, '奇遇', `霓裳閣添衣`, `花費 ${item.price} 仙晶購入【${item.name}】，已收入衣櫃（可自穿或贈與仙君換裝）。`);
      return next;
    });
  };

  // 主角穿戴衣櫃華服（永久加魅力並即時換裝）
  const handleEquipPlayerCosmetic = (cosmeticId: string) => {
    const item = COSMETIC_ITEMS.find((c) => c.id === cosmeticId);
    if (!item || ((game.wardrobe ?? {})[cosmeticId] ?? 0) <= 0) return;
    setGame((prev) => {
      const next = cloneState(prev);
      if (item.type === 'robe' && item.robeColor && item.robeAccent) {
        next.player.avatar.robeColor = item.robeColor;
        next.player.avatar.robeAccent = item.robeAccent;
      } else if (item.type === 'accessory' && item.accessoryId !== undefined) {
        next.player.avatar.accessory = item.accessoryId;
      }
      next.player.charm = Math.min(100, next.player.charm + item.charmBonus);
      addChronicle(next, '修煉', `更衣換裝`, `你換上了【${item.name}】，仙姿更添風華（魅力 +${item.charmBonus}）。`);
      return next;
    });
  };

  // 贈送衣櫃華服給任意 NPC，對方當場自動換上！
  const handleGiftCosmeticToNpc = (cosmeticId: string, targetNpcId: string) => {
    const item = COSMETIC_ITEMS.find((c) => c.id === cosmeticId);
    if (!item || ((game.wardrobe ?? {})[cosmeticId] ?? 0) <= 0) return;
    setGame((prev) => {
      const next = cloneState(prev);
      const npc = next.npcs.find((n) => n.id === targetNpcId);
      if (!npc) return prev;
      next.wardrobe = next.wardrobe ?? {};
      next.wardrobe[cosmeticId] -= 1;

      if (item.type === 'robe' && item.robeColor && item.robeAccent) {
        npc.avatar.robeColor = item.robeColor;
        npc.avatar.robeAccent = item.robeAccent;
      } else if (item.type === 'accessory' && item.accessoryId !== undefined) {
        npc.avatar.accessory = item.accessoryId;
      }
      npc.charm = Math.min(100, npc.charm + item.charmBonus);

      const rel = next.player.relations[npc.id];
      const rev = npc.relations[next.player.id];
      const gain = 20;
      rel.affection = Math.min(100, rel.affection + gain);
      rev.affection = rel.affection;
      rel.label = computeRelationLabel(rel.affection, rel.label);
      rev.label = rel.label;

      addChronicle(
        next,
        '社交',
        `贈衣換裝：${npc.name}`,
        `你將【${item.name}】贈與【${npc.name}】，對方愛不釋手、當場換上新裝！（好感 +${gain}，對方魅力 +${item.charmBonus}）`,
        [npc.id]
      );
      return next;
    });
  };

  const handleResetGame = () => {
    if (!confirm('確定要重開一卷全新的《九重天司命簿》嗎？目前進度將會重置。')) return;
    const fresh = createInitialGameState();
    setGame(fresh);
    setSelectedNpcId(fresh.npcs[0]?.id ?? null);
    setLastDialogue('');
  };

  const filteredLogs =
    logFilter === '全部' ? game.chronicle : game.chronicle.filter((c) => c.category === logFilter);

  const expPct = Math.min(100, Math.round((game.player.realm.exp / game.player.realm.maxExp) * 100));

  return (
    <div className="app-shell">
      {/* 頂部導覽 */}
      <header className="top-bar">
        <div className="brand">
          <div className="seal">司命</div>
          <div>
            <div style={{ fontSize: 18, fontWeight: 700, letterSpacing: 1 }}>九重天司命簿</div>
            <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              三界紅線八卦・渡劫歸位・仙官養成手札
            </div>
          </div>
        </div>

        <div className="top-stats">
          <button
            onClick={() => setShowRoster(true)}
            style={{
              background: 'linear-gradient(135deg, #9e2a2b 0%, #c44545 100%)',
              color: '#fff8ee',
              border: '2px double #f2c97d',
              boxShadow: '0 2px 10px rgba(158, 42, 43, 0.35)',
              fontWeight: 700,
              padding: '6px 14px',
              borderRadius: 20,
              letterSpacing: 0.5,
            }}
          >
            人物名冊（{(game.knownLifeIds ? game.npcs.filter((n) => game.knownLifeIds!.includes(n.id)) : game.npcs).length}）・點擊觀看 ▸
          </button>
          <span className="stat-pill">天元 {game.year} 年 {game.month} 月 {game.day ?? 1} 日</span>
          <span className="stat-pill">社交精力：{game.socialEnergy ?? 10} / {game.maxSocialEnergy ?? 10}</span>
          <span className="stat-pill">仙晶：{game.spiritStones}</span>
          <button className="btn-primary" onClick={handleAutoAdvance}>
            時間自動推進 →
          </button>
          {user ? (
            <button className="btn-jade" onClick={() => setShowAuthModal(true)}>
              雲端：{syncStatus === 'syncing' ? '同步中...' : syncStatus === 'error' ? '同步異常' : cloudConflict ? '待選衝突' : '已同步 ✓'}
            </button>
          ) : (
            <button onClick={() => setShowAuthModal(true)}>存檔與雲端</button>
          )}
          <button onClick={handleResetGame}>重開新局</button>
        </div>
      </header>

      {/* M21：時間自動推進停止原因提示條 */}
      {autoAdvanceNotice && (
        <div
          data-testid="auto-advance-notice"
          style={{
            marginBottom: 14,
            padding: '8px 14px',
            borderRadius: 12,
            background: 'var(--bg-surface-low)',
            border: '1px solid var(--border-strong)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: 13,
          }}
        >
          <span>⏳ {autoAdvanceNotice}</span>
          <button style={{ fontSize: 11, padding: '2px 8px' }} onClick={() => setAutoAdvanceNotice('')}>
            關閉
          </button>
        </div>
      )}

      {/* P1-2：中斷多日行動之續行／取消提示條 */}
      {game.pendingAction && !game.pendingEvent && game.pendingAction.remainingDays > 0 && (
        <div
          data-testid="pending-action-banner"
          style={{
            marginBottom: 14,
            padding: '10px 14px',
            borderRadius: 8,
            background: '#f3f8f4',
            border: '1px solid var(--jade)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
            fontSize: 13,
          }}
        >
          <span>
            <strong>尚有未完成行動：</strong>
            【{game.pendingAction.label}】尚餘 {game.pendingAction.remainingDays} 日
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              className="btn-jade"
              onClick={() => setGame((prev) => resumePendingAction(prev).next)}
            >
              繼續剩餘行動（{game.pendingAction.remainingDays} 日）
            </button>
            <button onClick={() => setGame((prev) => cancelPendingAction(prev))}>
              取消剩餘行動
            </button>
          </div>
        </div>
      )}

      {/* 壞檔保護提示條（P0-3） */}
      {corruptedWarning && (
        <div
          style={{
            marginBottom: 14,
            padding: '10px 14px',
            borderRadius: 8,
            background: '#fdf0ed',
            border: '1px solid var(--vermilion)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
            fontSize: 13,
          }}
        >
          <span>
            <strong>本機存檔異常已暫停自動覆寫：</strong>{corruptedWarning}（原始內容已備份，不會遺失）
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={handleDownloadCorruptedBackup}>下載原始壞檔備份</button>
            <button
              className="btn-primary"
              onClick={() => {
                setLocalSaveBlocked(false);
                setCorruptedWarning(null);
              }}
            >
              確認以新局覆寫並恢復存檔
            </button>
          </div>
        </div>
      )}

      <main className="main-grid">
        {/* 左欄：主角仙官名帖 */}
        <section className="panel">
          <h2 className="panel-title">
            <span>仙官名帖</span>
            <button
              style={{ fontSize: 11, padding: '3px 8px' }}
              onClick={() => {
                setDraftPlayerName(game.player.name);
                setNameInputError('');
                setShowCustomizeModal(true);
              }}
            >
              更名 / 捏臉
            </button>
          </h2>

          <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 12 }}>
            <PaperDollBust
              genes={game.player.avatar}
              gender={game.player.gender}
              size={82}
              packId={game.paperDollPackId ?? DEFAULT_PAPER_DOLL_PACK_ID}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 17, fontWeight: 700 }}>
                {game.player.name} <span style={{ fontSize: 12, color: '#a63434' }}>♀</span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>
                {game.player.sect}・{game.player.title}
              </div>
              <div style={{ marginTop: 4 }}>
                <span className="tag tag-jade">{game.player.spiritRoot.type}</span>
                <span className="tag">{game.player.spiritRoot.elements.join('')}</span>
              </div>
              <div style={{ fontSize: 12, marginTop: 6, lineHeight: 1.5 }}>
                <div>
                  境界：<strong>{game.player.realm.name} {game.player.realm.level} 層</strong>
                </div>
                <div>
                  修為：{game.player.realm.exp} / {game.player.realm.maxExp}
                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: `${expPct}%` }} />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div style={{ fontSize: 13, lineHeight: 1.8 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, marginTop: 6 }}>
              <div>壽元：{game.player.age} / {game.player.maxAge}</div>
              <div>魅力：{game.player.charm}</div>
              <div>心境：{game.player.mood}</div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
            <button className="btn-jade" style={{ flex: 1 }} onClick={() => setShowBagModal(true)}>
              背包（{Object.values(game.gifts ?? {}).reduce((a, b) => a + b, 0) + Object.values(game.pills ?? {}).reduce((a, b) => a + b, 0) + Object.values(game.herbs ?? {}).reduce((a, b) => a + b, 0)}）
            </button>
            <button
              className="btn-primary"
              style={{ flex: 1 }}
              onClick={() => setActiveTab('residence')}
            >
              前往仙居修練
            </button>
          </div>

          {/* 與自己角色相關的個人近況訊息 */}
          <div style={{ marginTop: 16, borderTop: '1px dashed var(--border)', paddingTop: 12 }}>
            <div style={{ fontSize: 13.5, fontWeight: 700, marginBottom: 8 }}>
              我的近況手札
            </div>
            <div style={{ maxHeight: 230, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 7, paddingRight: 2 }}>
              {game.chronicle
                .filter((c) => c.category !== '八卦')
                .slice(0, 15)
                .map((entry) => (
                  <div
                    key={entry.id}
                    style={{
                      fontSize: 12,
                      lineHeight: 1.5,
                      background: '#f6efe2',
                      borderLeft: '3px solid var(--jade)',
                      padding: '6px 8px',
                      borderRadius: '0 6px 6px 0',
                    }}
                  >
                    <div style={{ fontSize: 11, color: 'var(--ink-muted)', display: 'flex', justifyContent: 'space-between' }}>
                      <span>【{entry.category}】{entry.title}</span>
                      <span>{entry.year}年{entry.month}月</span>
                    </div>
                    <div style={{ marginTop: 2 }}>{entry.content}</div>
                  </div>
                ))}
            </div>
          </div>
        </section>

        {/* 中欄：核心互動區（依 Q23 統一 7 大主選單） */}
        <section className="panel">
          {/* 新局導引卡片（可隨時跳過；舊存檔不顯示；不遮蔽頂部列與角色欄） */}
          {game.onboardingDone === false && (
            <div
              data-testid="onboarding-card"
              style={{
                border: '1.5px solid var(--jade)',
                borderRadius: 8,
                padding: 14,
                background: '#f3f9f5',
                marginBottom: 14,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <strong style={{ fontSize: 15, color: 'var(--jade)' }}>
                  ✨ 仙籍司飛升報到・新仙指引
                </strong>
                <button
                  style={{ fontSize: 12 }}
                  onClick={() => handleCompleteOnboarding('none')}
                >
                  跳過引導
                </button>
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--ink)', marginTop: 6, lineHeight: 1.6 }}>
                歡迎飛升九重天！你已於<strong>仙籍司</strong>完成名冊登記。新仙可先擇一仙官部門自「無品基層仙吏」歷練起步，或暫作散仙自由觀覽三界八卦。
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 10 }}>
                <select
                  aria-label="選擇初始任職部門"
                  value={onboardingDept}
                  onChange={(e) => setOnboardingDept(e.target.value as DepartmentId | 'none')}
                  style={{ padding: '5px 8px', borderRadius: 6, border: '1px solid var(--border)', fontSize: 12.5 }}
                >
                  <option value="none">暫不任職（無品散仙）</option>
                  {(Object.values(DEPARTMENTS) as DepartmentMeta[]).map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}・無品基層仙吏（{d.expertise}）
                    </option>
                  ))}
                </select>
                <button
                  className="btn-primary"
                  onClick={() => handleCompleteOnboarding(onboardingDept)}
                >
                  完成報到並進入三界
                </button>
                <button
                  onClick={() => {
                    setDraftPlayerName(game.player.name);
                    setNameInputError('');
                    setShowCustomizeModal(true);
                  }}
                >
                  先更名 / 調整仙姿
                </button>
              </div>
            </div>
          )}

          <div className="tabs" style={{ flexWrap: 'wrap' }}>
            <button
              className={`tab-btn ${activeTab === 'offices' ? 'active' : ''}`}
              onClick={() => setActiveTab('offices')}
            >
              仙官公務{game.pendingPromotion ? ' ●' : ''}
            </button>
            <button
              className={`tab-btn ${activeTab === 'explore' ? 'active' : ''}`}
              onClick={() => setActiveTab('explore')}
            >
              三界探索
            </button>
            <button
              className={`tab-btn ${activeTab === 'residence' ? 'active' : ''}`}
              onClick={() => setActiveTab('residence')}
            >
              我的仙居
            </button>
            <button
              className={`tab-btn ${activeTab === 'bag' ? 'active' : ''}`}
              onClick={() => setActiveTab('bag')}
            >
              行囊
            </button>
            <button
              className={`tab-btn ${activeTab === 'market' ? 'active' : ''}`}
              onClick={() => setActiveTab('market')}
            >
              仙市
            </button>
            <button
              className={`tab-btn ${activeTab === 'settings' ? 'active' : ''}`}
              onClick={() => setActiveTab('settings')}
            >
              設定
            </button>
          </div>

          {activeTab === 'offices' && (
            <Phase4OfficePanel
              playerName={game.player.name}
              officeSystem={activeOfficeSystem}
              actionPoints={game.actionPoints}
              pendingPromotion={game.pendingPromotion ?? null}
              notice={officeNotice}
              onApplyDepartment={handleApplyDepartment}
              onCompleteDuty={handleCompleteDuty}
              onResign={handleResignOffice}
              onResolvePromotion={handleResolvePromotion}
            />
          )}

          {(activeTab === 'explore' || activeTab === 'residence') && (
            <div>
              {/* M09：我的仙居專屬修練靜室（靜坐修練／閉關／神關突破移入仙居） */}
              {activeTab === 'residence' && (
                <div
                  style={{
                    border: '1px solid var(--border)',
                    borderRadius: 8,
                    padding: 12,
                    background: '#faf4e8',
                    marginBottom: 14,
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 6 }}>
                    🧘 仙居修練靜室（不消耗社交精力）
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginBottom: 10 }}>
                    目前境界：{game.player.realm.name} {game.player.realm.level} 層（修為 {game.player.realm.exp} / {game.player.realm.maxExp}）
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button className="btn-jade" onClick={handleCultivate}>
                      靜坐修練（5 日）
                    </button>
                    <button onClick={handleSeclude}>
                      閉關苦修（15 日）
                    </button>
                    <button
                      className="btn-primary"
                      disabled={game.player.realm.exp < game.player.realm.maxExp}
                      onClick={handleBreakthrough}
                    >
                      神關突破
                    </button>
                  </div>
                </div>
              )}
              {/* Phase 8：仙居輕量書信、道侶同居與多人小聚（不增加操作負擔、不做家具養成） */}
              {activeTab === 'residence' && (() => {
                const social = game.socialSystem ?? createPhase8SocialSystem();
                const unreadCount = social.letters.filter((l) => l.status === '未讀').length;
                const spouseNpcs = game.npcs.filter(
                  (n) => game.player.relations[n.id]?.label === '道侶'
                );
                return (
                  <div
                    data-testid="residence-social-panel"
                    style={{
                      border: '1px solid var(--border)',
                      borderRadius: 16,
                      padding: 14,
                      background: 'var(--bg-surface-low)',
                      marginBottom: 14,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 12,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      <div style={{ fontWeight: 700, fontSize: 14 }}>
                        ✉️ 仙居書信與小聚（未讀 {unreadCount}）
                      </div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button
                          className="btn-jade"
                          onClick={() => {
                            const energyCheck = consumeSocialEnergy(game, 2);
                            if (!energyCheck.ok) {
                              alert(energyCheck.message ?? '社交精力不足！');
                              return;
                            }
                            setGame((prev) => {
                              const deducted = consumeSocialEnergy(prev, 2);
                              if (!deducted.ok) return prev;
                              const next = deducted.next;
                              if (!next.worldV2) return prev;
                              if (!next.socialSystem) {
                                next.socialSystem = createPhase8SocialSystem();
                              }
                              const guestIds = Object.keys(next.worldV2.registry.lives).slice(0, 3);
                              const res = hostGathering(next.socialSystem, next.worldV2, {
                                type: '清茶雅集',
                                guestLifeIds: guestIds,
                                hostLifeId: 'life_player',
                              });
                              if (res.ok) {
                                addChronicle(
                                  next,
                                  '社交',
                                  '仙居雅集小聚',
                                  res.record.summary
                                );
                              }
                              return next;
                            });
                          }}
                        >
                          舉辦仙居小聚（-2 精力）
                        </button>
                        {spouseNpcs.map((sp) => {
                          const stableId = sp.id.startsWith('life_') ? sp.id : `life_npc_${sp.id}`;
                          const alreadyCohabiting =
                            social.cohabitantLifeIds.includes(sp.id) ||
                            social.cohabitantLifeIds.includes(stableId);
                          return (
                            <button
                              key={sp.id}
                              disabled={alreadyCohabiting}
                              onClick={() => {
                                let failureReason: string | null = null;
                                setGame((prev) => {
                                  const next = cloneState(prev);
                                  if (!next.worldV2) {
                                    failureReason = '世界資料尚未初始化，暫時無法邀請同住。';
                                    return prev;
                                  }
                                  if (!next.socialSystem) {
                                    next.socialSystem = createPhase8SocialSystem();
                                  }
                                  const partnerLifeId = resolveOrRegisterNpcLifeId(next.worldV2, sp);
                                  const res = inviteCohabitant(next.socialSystem, next.worldV2, partnerLifeId);
                                  if (!res.ok) {
                                    failureReason = res.error;
                                    return prev;
                                  }
                                  addChronicle(next, '社交', '仙居同住', `你邀【${sp.name}】入駐仙居共修。`, [sp.id]);
                                  return next;
                                });
                                if (failureReason) {
                                  alert(failureReason);
                                }
                              }}
                            >
                              {alreadyCohabiting ? `${sp.name}（已同住）` : `邀 ${sp.name} 同住`}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {social.cohabitantLifeIds.length > 0 && (
                      <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                        同住道侶：{social.cohabitantLifeIds.map((id) => game.npcs.find((n) => n.id === id || `life_npc_${n.id}` === id)?.name ?? activeWorldV2.registry.lives[id]?.name ?? id).join('、')}
                      </div>
                    )}

                    {social.letters.length === 0 ? (
                      <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>暫無仙友來信。</div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {social.letters.slice(0, 5).map((letter) => (
                          <div
                            key={letter.id}
                            style={{
                              border: '1px solid var(--border)',
                              borderRadius: 12,
                              padding: 10,
                              background: 'var(--bg-card)',
                              fontSize: 12.5,
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <strong>【{letter.kind}】{letter.title}</strong>
                              <span className="tag">{letter.status}</span>
                            </div>
                            <div style={{ marginTop: 4, color: 'var(--ink-muted)' }}>{letter.content}</div>
                            {letter.status === '未讀' && (
                              <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                                {(
                                  [
                                    ['accept', '接受'],
                                    ['decline', '婉拒'],
                                    ['ignore', '忽略'],
                                  ] as const
                                ).map(([actionKey, label]) => (
                                  <button
                                    key={actionKey}
                                    style={{ fontSize: 11.5, padding: '3px 10px' }}
                                    onClick={() => {
                                      setGame((prev) => {
                                        const next = cloneState(prev);
                                        if (!next.worldV2) return prev;
                                        if (!next.socialSystem) {
                                          next.socialSystem = createPhase8SocialSystem();
                                        }
                                        respondToLetter(next.socialSystem, next.worldV2, letter.id, actionKey);
                                        addChronicle(
                                          next,
                                          '社交',
                                          `回信：${letter.title}`,
                                          `你對來信【${letter.title}】選擇了「${label}」。`
                                        );
                                        return next;
                                      });
                                    }}
                                  >
                                    {label}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}
              {/* 我的仙居訪客區：平常無人作客時保持空白，僅在有 NPC 來作客時顯示 */}
              {activeTab === 'residence' && (() => {
                const visitors = game.npcs.filter((n) => (n.location ?? 'siming') === 'residence');
                if (visitors.length === 0) return null;
                return (
                  <div
                    style={{
                      border: '1px solid var(--border)',
                      borderRadius: 8,
                      padding: 12,
                      background: '#faf5eb',
                    }}
                  >
                    <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>
                      目前在仙居作客的仙君（點擊開啟詳情）：
                    </div>
                    <div className="npc-grid">
                      {visitors.map((npc) => (
                        <div
                          key={npc.id}
                          className={`npc-card ${selectedNpc?.id === npc.id ? 'selected' : ''}`}
                          onClick={() => {
                            setSelectedNpcId(npc.id);
                            setShowNpcHistory(false);
                            setLastDialogue('');
                            setShowNpcDetailModal(true);
                          }}
                        >
                          <AvatarSvg genes={npc.avatar} gender={npc.gender} size={52} />
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontWeight: 700, fontSize: 13.5 }}>
                              {npc.name}{' '}
                              <span style={{ color: npc.gender === 'male' ? '#3a6289' : '#a63434' }}>
                                {npc.gender === 'male' ? '♂' : '♀'}
                              </span>
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                              {npc.sect}・{npc.title}
                            </div>
                            <div style={{ marginTop: 3 }}>
                              <span className="tag tag-red">{npc.immortalStatus}</span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}
              {/* 三界探索地點切換與地點人物（僅於三界探索顯示；我的仙居不顯示重複洞府區與常駐角色卡） */}
              {activeTab === 'explore' && (
                <>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
                    {LOCATIONS.filter((l) => l.id !== 'residence').map((loc) => {
                      const count = game.npcs.filter((n) => (n.location ?? 'siming') === loc.id).length;
                      return (
                        <button
                          key={loc.id}
                          className={currentLocation === loc.id ? 'btn-jade' : ''}
                          onClick={() => {
                            setCurrentLocation(loc.id);
                            setExploreMsg('');
                          }}
                        >
                          📍 {loc.name}（{count}）
                        </button>
                      );
                    })}
                  </div>

                  {(() => {
                    const effectiveLocId: LocationId =
                      currentLocation === 'residence' ? 'siming' : currentLocation;
                    const loc = LOCATIONS.find((l) => l.id === effectiveLocId) ?? LOCATIONS[0];
                    const npcsHere = game.npcs.filter((n) => (n.location ?? 'siming') === loc.id);
                    return (
                      <div
                        style={{
                          border: '1px solid var(--border)',
                          borderRadius: 8,
                          padding: 14,
                          background: '#faf5eb',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                          <div>
                            <div style={{ fontSize: 16, fontWeight: 700 }}>
                              {loc.name}{' '}
                              <span style={{ fontSize: 12, fontWeight: 400, color: 'var(--ink-muted)' }}>
                                {loc.subtitle}
                              </span>
                            </div>
                            <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 3 }}>
                              {loc.desc}
                            </div>
                          </div>

                          <button
                            className="btn-primary"
                            onClick={() => {
                              const res = exploreLocation(game, loc.id);
                              setGame(res.next);
                              setExploreMsg(res.message);
                            }}
                          >
                            四處閒逛・偶遇新面孔（3 日）
                          </button>
                        </div>

                        {exploreMsg && <div className="dialogue-box">{exploreMsg}</div>}

                        <div style={{ marginTop: 14, fontSize: 13, fontWeight: 700 }}>
                          本月在【{loc.name}】出沒的人物（點擊開啟詳情）：
                        </div>
                        {npcsHere.length === 0 ? (
                          <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 8 }}>
                            此地暫時無人駐足，不妨點擊「四處閒逛」碰碰運氣，或等下月輪換！
                          </div>
                        ) : (
                          <div className="npc-grid" style={{ marginTop: 8 }}>
                            {npcsHere.map((npc) => (
                              <div
                                key={npc.id}
                                className={`npc-card ${selectedNpc?.id === npc.id ? 'selected' : ''}`}
                                onClick={() => {
                                  setSelectedNpcId(npc.id);
                                  setShowNpcHistory(false);
                                  setLastDialogue('');
                                  setShowNpcDetailModal(true);
                                }}
                              >
                                <AvatarSvg genes={npc.avatar} gender={npc.gender} size={52} />
                                <div style={{ minWidth: 0, flex: 1 }}>
                                  <div style={{ fontWeight: 700, fontSize: 13.5 }}>
                                    {npc.name}{' '}
                                    <span style={{ color: npc.gender === 'male' ? '#3a6289' : '#a63434' }}>
                                      {npc.gender === 'male' ? '♂' : '♀'}
                                    </span>
                                  </div>
                                  <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                                    {npc.sect}・{npc.title}
                                  </div>
                                  <div style={{ marginTop: 3 }}>
                                    <span className="tag tag-red">{npc.immortalStatus}</span>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </>
              )}
            </div>
          )}

          {/* M19：行囊只顯示實際持有（數量 > 0）物品與仙晶，四分類切換避免長頁 */}
          {activeTab === 'bag' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
                <span className="stat-pill">持有仙晶：{game.spiritStones}</span>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {(
                    [
                      ['herbs', '藥草'],
                      ['pills', '仙丹'],
                      ['clothes', '衣服'],
                      ['gifts', '物品'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      className={bagCategory === key ? 'btn-primary' : ''}
                      onClick={() => setBagCategory(key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {bagCategory === 'herbs' && (() => {
                const owned = HERBS.filter((h) => (game.herbs[h.id] ?? 0) > 0);
                return owned.length === 0 ? (
                  <div style={{ fontSize: 13, color: 'var(--ink-muted)', padding: '12px 0' }}>目前未持有任何藥草。</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {owned.map((h) => (
                      <div key={h.id} style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 10, background: 'var(--bg-surface-low)' }}>
                        <strong>{h.name}</strong>（{h.grade}）<span className="tag">持有 {game.herbs[h.id]}</span>
                        <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>{h.desc}</div>
                      </div>
                    ))}
                  </div>
                );
              })()}

              {bagCategory === 'pills' && (() => {
                const owned = PILL_RECIPES.filter((p) => (game.pills[p.id] ?? 0) > 0);
                return owned.length === 0 ? (
                  <div style={{ fontSize: 13, color: 'var(--ink-muted)', padding: '12px 0' }}>目前未持有任何仙丹。</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {owned.map((p) => (
                      <div key={p.id} style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 10, background: 'var(--bg-surface-low)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <div>
                          <strong>{p.name}</strong> <span className="tag tag-jade">持有 {game.pills[p.id]}</span>
                          <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>{p.desc}</div>
                        </div>
                        <button onClick={() => handleUsePill(p.id)}>服用</button>
                      </div>
                    ))}
                  </div>
                );
              })()}

              {bagCategory === 'clothes' && (() => {
                const owned = COSMETIC_ITEMS.filter((c) => ((game.wardrobe ?? {})[c.id] ?? 0) > 0);
                return owned.length === 0 ? (
                  <div style={{ fontSize: 13, color: 'var(--ink-muted)', padding: '12px 0' }}>目前未持有任何仙袍或額飾。</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {owned.map((c) => (
                      <div key={c.id} style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 10, background: 'var(--bg-surface-low)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <div>
                          <strong>{c.name}</strong> <span className="tag">持有 {(game.wardrobe ?? {})[c.id]}</span>
                          <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>{c.desc}</div>
                        </div>
                        <button className="btn-jade" onClick={() => handleEquipPlayerCosmetic(c.id)}>自己穿上</button>
                      </div>
                    ))}
                  </div>
                );
              })()}

              {bagCategory === 'gifts' && (() => {
                const owned = GIFT_ITEMS.filter((g) => ((game.gifts ?? {})[g.id] ?? 0) > 0);
                return owned.length === 0 ? (
                  <div style={{ fontSize: 13, color: 'var(--ink-muted)', padding: '12px 0' }}>目前未持有任何珍寶物品，可前往「仙市」選購。</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {owned.map((g) => (
                      <div key={g.id} style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 10, background: 'var(--bg-surface-low)' }}>
                        <strong>{g.name}</strong> <span className="tag">持有 {(game.gifts ?? {})[g.id]}</span>
                        <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>{g.desc}</div>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          )}

          {/* M19：獨立商場分頁「仙市」（四分類切換，購買扣仙晶並同步增加行囊持有數） */}
          {activeTab === 'market' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
                <span className="stat-pill">可用仙晶：{game.spiritStones}</span>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {(
                    [
                      ['herbs', '藥草'],
                      ['pills', '仙丹'],
                      ['clothes', '衣服'],
                      ['gifts', '物品'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      className={marketCategory === key ? 'btn-primary' : ''}
                      onClick={() => setMarketCategory(key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {marketCategory === 'herbs' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {HERBS.map((h) => (
                    <div key={h.id} style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 10, background: 'var(--bg-surface-low)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <div>
                        <strong>{h.name}</strong>（{h.grade}）<span className="tag">持有 {game.herbs[h.id] ?? 0}</span>
                        <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>{h.desc}</div>
                      </div>
                      <button className="btn-primary" onClick={() => handleBuyHerb(h.id)}>購買（{h.value} 仙晶）</button>
                    </div>
                  ))}
                </div>
              )}

              {marketCategory === 'pills' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 10, background: 'var(--bg-surface-low)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div><strong>現成・牽絲情丹</strong> <span className="tag">持有 {game.pills['pill_qiansi'] ?? 0}</span></div>
                    <button className="btn-primary" onClick={() => handleBuyPill('pill_qiansi', 50)}>購買（50 仙晶）</button>
                  </div>
                  <div style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 10, background: 'var(--bg-surface-low)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div><strong>現成・破境金丹</strong> <span className="tag">持有 {game.pills['pill_pojing'] ?? 0}</span></div>
                    <button className="btn-primary" onClick={() => handleBuyPill('pill_pojing', 120)}>購買（120 仙晶）</button>
                  </div>
                </div>
              )}

              {marketCategory === 'clothes' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {COSMETIC_ITEMS.map((c) => (
                    <div key={c.id} style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 10, background: 'var(--bg-surface-low)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <div>
                        <strong>{c.name}</strong> <span className="tag">持有 {(game.wardrobe ?? {})[c.id] ?? 0}</span>
                        <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>{c.desc}</div>
                      </div>
                      <button className="btn-primary" onClick={() => handleBuyCosmetic(c.id)}>購買（{c.price} 仙晶）</button>
                    </div>
                  ))}
                </div>
              )}

              {marketCategory === 'gifts' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {GIFT_ITEMS.map((g) => (
                    <div key={g.id} style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 10, background: 'var(--bg-surface-low)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <div>
                        <strong>{g.name}</strong> <span className="tag">持有 {(game.gifts ?? {})[g.id] ?? 0}</span>
                        <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>{g.desc}</div>
                      </div>
                      <button className="btn-primary" onClick={() => handleBuyGift(g.id)}>購買（{g.price} 仙晶）</button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'settings' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 12, background: '#faf5eb' }}>
                <h3 style={{ margin: '0 0 8px', fontSize: 15 }}>存檔與雲端同步設定</h3>
                <div style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginBottom: 10 }}>
                  本機存檔會自動保存進度；您也可以隨時匯出 JSON 備份，或登入雲端帳號跨裝置同步。
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button onClick={handleExportJson}>匯出存檔 JSON</button>
                  <button onClick={() => setShowAuthModal(true)}>
                    {user ? '管理雲端帳號' : '登入 / 註冊雲端存檔'}
                  </button>
                </div>
              </div>
              <div style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 12, background: '#fdfaf4' }}>
                <h3 style={{ margin: '0 0 8px', fontSize: 15 }}>角色外觀與名號</h3>
                <button
                  onClick={() => {
                    setDraftPlayerName(game.player.name);
                    setNameInputError('');
                    setShowCustomizeModal(true);
                  }}
                >
                  更名 / 調整仙姿
                </button>
              </div>
            </div>
          )}
        </section>

        {/* 右欄：吃瓜手札（M25 合併三界動態＋M26 簡化標題＋M28 人名可點擊） */}
        <section className="panel">
          <h2 className="panel-title">
            <span>
              吃瓜手札
              <span style={{ fontSize: 11, fontWeight: 400, color: 'var(--ink-muted)', marginLeft: 8 }}>
                天界第 {activeWorldV2.celestialMonth} 月
              </span>
            </span>
            <select
              value={logFilter}
              onChange={(e) => setLogFilter(e.target.value as '全部' | ChronicleCategory)}
              style={{ fontSize: 12, padding: '2px 6px', borderRadius: 4, border: '1px solid var(--border)' }}
            >
              <option value="全部">全部紀錄</option>
              <option value="八卦">三界八卦</option>
              <option value="社交">紅線社交</option>
              <option value="修煉">修煉突破</option>
              <option value="丹道">靈圃丹道</option>
              <option value="宗門">司命差事</option>
              <option value="奇遇">突發奇遇</option>
            </select>
          </h2>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
            <button
              type="button"
              className={journalOnlyFav ? 'btn-primary' : ''}
              style={{ fontSize: 11, padding: '2px 8px' }}
              onClick={() => setJournalOnlyFav((v) => !v)}
            >
              只看收藏（{activeWatchlist.favoriteIntelIds.length}）
            </button>
            <button
              type="button"
              className={journalOnlyWatched ? 'btn-primary' : ''}
              style={{ fontSize: 11, padding: '2px 8px' }}
              onClick={() => setJournalOnlyWatched((v) => !v)}
            >
              只看關注
            </button>
          </div>

          <div className="chronicle-list">
            {(() => {
              const knownSet = game.knownLifeIds ? new Set(game.knownLifeIds) : null;
              const resolveEntityName = (id: string): string | null => {
                const npc = game.npcs.find((n) => n.id === id);
                if (npc?.name) return npc.name;
                const life = activeWorldV2.registry.lives[id];
                if (life?.name) return life.name;
                return null;
              };
              const getIntelPartyIds = (intel: (typeof activeWorldV2.intels)[number]): string[] => {
                const ev = intel.eventRef
                  ? activeWorldV2.events.find((e) => e.id === intel.eventRef)
                  : undefined;
                const merged = new Set<string>();
                if (ev?.parties) {
                  for (const id of ev.parties) merged.add(id);
                }
                for (const id of intel.knownBy) merged.add(id);
                return Array.from(merged);
              };
              const canSafelyDisplayParties = (partyIds?: string[]): boolean => {
                if (!knownSet || !partyIds || partyIds.length === 0) return true;
                for (const id of partyIds) {
                  if (knownSet.has(id) || id === 'life_player' || id === game.player.id) continue;
                  // 未知參與者若無法查得姓名則無法可靠遮蔽，隱藏該則以防洩漏
                  if (!resolveEntityName(id)) return false;
                }
                return true;
              };
              const renderClickableText = (text: string, involvedIds?: string[]) => {
                // M27 P1：顯示層避免直接揭露關係真值結論，並先遮蔽 involvedIds 中未識人物姓名（保留原檔不改動）
                let sanitizedText = text.split('，已成好友。').join('，相談甚歡。');
                if (!involvedIds || involvedIds.length === 0) return sanitizedText;
                if (knownSet) {
                  for (const id of involvedIds) {
                    if (knownSet.has(id) || id === 'life_player' || id === game.player.id) continue;
                    const unknownName = resolveEntityName(id);
                    if (unknownName) {
                      sanitizedText = sanitizedText.split(unknownName).join('某位陌生仙友');
                    }
                  }
                }
                const targets = involvedIds
                  .map((id) => game.npcs.find((n) => n.id === id))
                  .filter((n): n is NonNullable<typeof n> => Boolean(n) && (!knownSet || knownSet.has(n!.id)));
                if (targets.length === 0) return sanitizedText;

                const parts: Array<string | React.ReactNode> = [sanitizedText];
                for (const npc of targets) {
                  for (let i = 0; i < parts.length; i++) {
                    const chunk = parts[i];
                    if (typeof chunk !== 'string') continue;
                    const idx = chunk.indexOf(npc.name);
                    if (idx === -1) continue;
                    const before = chunk.slice(0, idx);
                    const after = chunk.slice(idx + npc.name.length);
                    parts.splice(
                      i,
                      1,
                      ...(before ? [before] : []),
                      <button
                        key={`${npc.id}_${i}_${idx}`}
                        type="button"
                        data-npc-link={npc.id}
                        style={{
                          display: 'inline',
                          padding: '0 2px',
                          margin: 0,
                          border: 'none',
                          background: 'transparent',
                          color: 'var(--vermilion)',
                          textDecoration: 'underline',
                          cursor: 'pointer',
                          fontWeight: 700,
                          fontSize: 'inherit',
                        }}
                        onClick={() => {
                          setSelectedNpcId(npc.id);
                          setShowNpcHistory(false);
                          setShowNpcDetailModal(true);
                        }}
                      >
                        {npc.name}
                      </button>,
                      ...(after ? [after] : [])
                    );
                    break;
                  }
                }
                return parts;
              };

              const watchedSet = new Set(activeWatchlist.lifeIds);
              const favSet = new Set(activeWatchlist.favoriteIntelIds);

              // M27：過濾未認識人物的八卦紀錄；M25：先套用「只看收藏」「只看關注」再顯示
              const visibleLogs = filteredLogs.filter((entry) => {
                if (
                  entry.category === '八卦' &&
                  knownSet &&
                  entry.involvedIds &&
                  entry.involvedIds.length > 0 &&
                  !entry.involvedIds.some((id) => knownSet.has(id))
                ) {
                  return false;
                }
                if (journalOnlyFav && !favSet.has(entry.id)) return false;
                if (
                  journalOnlyWatched &&
                  (!entry.involvedIds || !entry.involvedIds.some((id) => watchedSet.has(id)))
                ) {
                  return false;
                }
                return true;
              });

              const visibleIntels =
                logFilter === '全部' || logFilter === '八卦'
                  ? queryVisibleIntels(activeWorldV2, activeViewer, activeWatchlist, {
                      knownLifeIds: game.knownLifeIds,
                      onlyFavorites: journalOnlyFav,
                      onlyWatched: journalOnlyWatched,
                    }).filter(
                      (intel) =>
                        !filteredLogs.some((entry) => entry.content.includes(intel.summary)) &&
                        canSafelyDisplayParties(getIntelPartyIds(intel))
                    )
                  : [];

              return (
                <>
                  {visibleLogs.map((entry) => {
                    const isFav = favSet.has(entry.id);
                    return (
                      <div key={entry.id} className={`chronicle-item cat-${entry.category}`}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: 'var(--ink-muted)' }}>
                          <span>【{entry.category}】{renderClickableText(entry.title, entry.involvedIds)}</span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span>天元 {entry.year} 年 {entry.month} 月 {entry.day ?? 1} 日</span>
                            <button
                              type="button"
                              style={{ fontSize: 11, padding: '1px 6px' }}
                              onClick={() =>
                                handleChangeWatchlist(toggleFavoriteIntel(activeWatchlist, entry.id))
                              }
                            >
                              {isFav ? '★ 已收藏' : '☆ 收藏'}
                            </button>
                          </div>
                        </div>
                        <div style={{ marginTop: 3 }}>{renderClickableText(entry.content, entry.involvedIds)}</div>
                      </div>
                    );
                  })}
                  {visibleIntels.slice(0, 12).map((intel) => {
                    const isFav = favSet.has(intel.id);
                    return (
                      <div key={`intel_${intel.id}`} className="chronicle-item cat-八卦">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: 'var(--ink-muted)' }}>
                          <span>【{intel.channel}・{intel.credibility}】</span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span>天界第 {intel.month} 月</span>
                            <button
                              type="button"
                              style={{ fontSize: 11, padding: '1px 6px' }}
                              onClick={() =>
                                handleChangeWatchlist(toggleFavoriteIntel(activeWatchlist, intel.id))
                              }
                            >
                              {isFav ? '★ 已收藏' : '☆ 收藏'}
                            </button>
                          </div>
                        </div>
                        <div style={{ marginTop: 3 }}>
                          {renderClickableText(intel.summary, getIntelPartyIds(intel))}
                        </div>
                      </div>
                    );
                  })}
                </>
              );
            })()}
          </div>
        </section>
      </main>

      {/* 突發事件：「司命干預」抉擇彈窗 */}
      {game.pendingEvent && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <div style={{ fontSize: 12, color: 'var(--vermilion)', fontWeight: 700, marginBottom: 4 }}>
              ✦ 司命簿突發異動 ✦
            </div>
            <h3 style={{ margin: '0 0 10px', fontSize: 18 }}>{game.pendingEvent.title}</h3>
            <p style={{ fontSize: 13.5, lineHeight: 1.7, margin: '0 0 14px' }}>
              {game.pendingEvent.desc}
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {game.pendingEvent.choices.map((c) => (
                <button
                  key={c.effect}
                  style={{ textAlign: 'left', padding: '10px 12px', lineHeight: 1.5 }}
                  onClick={() => setGame((prev) => resolvePendingEvent(prev, c.effect))}
                >
                  <div style={{ fontWeight: 700, fontSize: 14 }}>{c.label}</div>
                  <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{c.desc}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* M10–M12：統一「人物名冊」彈窗（保留原紅線譜人像框視覺、只顯示已認識角色、關注置頂、分類＋次級篩選） */}
      {showRoster && (() => {
        const knownSet = game.knownLifeIds ? new Set(game.knownLifeIds) : null;
        const knownNpcs = knownSet ? game.npcs.filter((n) => knownSet.has(n.id)) : game.npcs;
        const watchedSet = new Set(activeWatchlist.lifeIds);
        const subOptions =
          rosterCategory === 'sect' || rosterCategory === 'dept'
            ? Array.from(new Set(knownNpcs.map((n) => n.sect)))
            : rosterCategory === 'race'
            ? Array.from(new Set(knownNpcs.map((n) => (n.immortalStatus === '在位仙官' ? '天族' : '人族'))))
            : [];
        const filteredNpcs = knownNpcs
          .filter((n) => {
            if (rosterCategory === 'watched') return watchedSet.has(n.id);
            if (rosterCategory === 'male') return n.gender === 'male';
            if (rosterCategory === 'female') return n.gender === 'female';
            if (rosterCategory === 'sect' || rosterCategory === 'dept') {
              return rosterSubFilter === 'all' || n.sect === rosterSubFilter;
            }
            if (rosterCategory === 'race') {
              const raceLabel = n.immortalStatus === '在位仙官' ? '天族' : '人族';
              return rosterSubFilter === 'all' || raceLabel === rosterSubFilter;
            }
            return true;
          })
          .slice()
          .sort((a, b) => (watchedSet.has(b.id) ? 1 : 0) - (watchedSet.has(a.id) ? 1 : 0));

        return (
          <div className="modal-backdrop" onClick={() => setShowRoster(false)}>
            <div
              className="modal-card"
              style={{ width: 'min(760px, 95vw)', maxHeight: '85vh', overflowY: 'auto' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <h3 style={{ margin: 0 }}>人物名冊（已結識 {knownNpcs.length} 位）</h3>
                <button onClick={() => setShowRoster(false)}>關閉 ✕</button>
              </div>

              <div style={{ display: 'flex', gap: 8, marginBottom: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>分類篩選：</span>
                <select
                  aria-label="人物名冊分類"
                  value={rosterCategory}
                  onChange={(e) => {
                    setRosterCategory(e.target.value as typeof rosterCategory);
                    setRosterSubFilter('all');
                  }}
                  style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid var(--border)', fontSize: 12 }}
                >
                  <option value="all">全部（{knownNpcs.length}）</option>
                  <option value="watched">關注</option>
                  <option value="race">種族</option>
                  <option value="dept">部門</option>
                  <option value="sect">門派</option>
                  <option value="male">男</option>
                  <option value="female">女</option>
                </select>
                {subOptions.length > 0 && (
                  <select
                    aria-label="次級分類篩選"
                    value={rosterSubFilter}
                    onChange={(e) => setRosterSubFilter(e.target.value)}
                    style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid var(--border)', fontSize: 12 }}
                  >
                    <option value="all">全部細項</option>
                    {subOptions.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="npc-grid">
                {filteredNpcs.map((npc) => {
                  const rel = game.player.relations[npc.id];
                  const isWatched = watchedSet.has(npc.id);
                  const isSel = selectedNpc?.id === npc.id;
                  return (
                    <div
                      key={npc.id}
                      className={`npc-card ${isSel ? 'selected' : ''}`}
                      style={{ position: 'relative' }}
                      onClick={() => {
                        setSelectedNpcId(npc.id);
                        setShowNpcHistory(false);
                        setLastDialogue('');
                        setShowNpcDetailModal(true);
                      }}
                    >
                      <button
                        type="button"
                        aria-label={`關注 ${npc.name}`}
                        style={{
                          position: 'absolute',
                          top: 6,
                          right: 6,
                          fontSize: 14,
                          padding: '1px 6px',
                          background: isWatched ? '#f2c97d' : 'transparent',
                          border: '1px solid var(--border)',
                          borderRadius: 6,
                          cursor: 'pointer',
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleChangeWatchlist(toggleWatchLife(activeWorldV2, activeWatchlist, npc.id));
                        }}
                      >
                        {isWatched ? '★' : '☆'}
                      </button>
                      <AvatarSvg genes={npc.avatar} gender={npc.gender} size={54} />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontWeight: 700, fontSize: 14 }}>
                          {npc.name}{' '}
                          <span style={{ fontSize: 12, color: npc.gender === 'male' ? '#3a6289' : '#a63434' }}>
                            {npc.gender === 'male' ? '♂' : '♀'}
                          </span>
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                          {npc.sect}・{npc.title}
                        </div>
                        <div style={{ marginTop: 4, display: 'flex', flexWrap: 'wrap', gap: 2 }}>
                          <span className="tag tag-red">{rel?.label ?? '點頭之交'}</span>
                          <span className="tag">
                            📍{LOCATIONS.find((l) => l.id === (npc.location ?? 'siming'))?.name ?? '司命閣'}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
                {filteredNpcs.length === 0 && (
                  <div style={{ fontSize: 12, color: 'var(--ink-muted)', padding: 12 }}>
                    目前尚無符合條件的已結識人物。
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* M13–M15：可關閉之角色詳情彈窗（無司命簿窺探、履歷預設收折、贈禮開啟背包選擇器） */}
      {showNpcDetailModal && selectedNpc && (
        <div className="modal-backdrop" onClick={() => setShowNpcDetailModal(false)}>
          <div
            className="modal-card"
            style={{ width: 'min(560px, 94vw)', maxHeight: '85vh', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h3 style={{ margin: 0 }}>{selectedNpc.name}・人物詳情</h3>
              <button onClick={() => setShowNpcDetailModal(false)}>關閉 ✕</button>
            </div>
            <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
              <AvatarSvg genes={selectedNpc.avatar} gender={selectedNpc.gender} size={74} />
              <div style={{ flex: 1, fontSize: 12.5 }}>
                <div style={{ fontWeight: 700, fontSize: 15 }}>
                  {selectedNpc.name}（{selectedNpc.sect}・{selectedNpc.title}）
                </div>
                <div style={{ color: 'var(--ink-muted)', marginTop: 4 }}>
                  狀態：{selectedNpc.immortalStatus} ｜ 境界：{selectedNpc.realm.name} {selectedNpc.realm.level} 層
                </div>
                <div style={{ marginTop: 6 }}>{selectedNpc.bio}</div>
              </div>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
              <button onClick={() => handleNpcInteract('chat')}>閒聊敘舊（-1 精力）</button>
              <button onClick={() => handleNpcInteract('dual_cultivate')}>月下論道（-2 精力・1 日，淨 -1）</button>
              <button
                onClick={() => {
                  const firstOwned = GIFT_ITEMS.find((g) => ((game.gifts ?? {})[g.id] ?? 0) > 0);
                  setSelectedGiftId(firstOwned?.id ?? '');
                  setShowGiftPickerModal(true);
                }}
              >
                贈送珍寶（-1 精力）
              </button>
              {(() => {
                const confessCheck = canConfessToNpc(game, selectedNpc.id);
                return (
                  <button
                    className="btn-primary"
                    disabled={!confessCheck.ok}
                    title={confessCheck.ok ? '0 日 0 精力結為道侶' : confessCheck.reason}
                    onClick={() => handleNpcInteract('confess')}
                  >
                    結為道侶
                  </button>
                );
              })()}
            </div>
            {/* M31：依好感／關係開放差異互動 */}
            {(() => {
              const specials = getAvailableSpecialInteractions(game, selectedNpc.id);
              if (specials.length === 0) return null;
              return (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                  {specials.map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => {
                        const res = executeSpecialInteraction(game, selectedNpc.id, sp.id);
                        if (!res.ok) {
                          alert(res.error);
                          return;
                        }
                        setLastDialogue(res.summary);
                        setGame(res.next);
                      }}
                    >
                      {sp.label}（-{sp.energyCost} 精力・{sp.dayCost} 日）
                    </button>
                  ))}
                </div>
              );
            })()}
            {lastDialogue && <div className="dialogue-box" style={{ marginTop: 10 }}>{lastDialogue}</div>}
            <div style={{ marginTop: 12, fontSize: 12 }}>
              <button
                type="button"
                onClick={() => setShowNpcHistory((v) => !v)}
                style={{ background: 'transparent', border: 'none', padding: 0, fontWeight: 700, cursor: 'pointer', color: 'var(--ink)' }}
              >
                {showNpcHistory ? '▾' : '▸'} 【個人生平履歷】（點擊{showNpcHistory ? '收合' : '展開'}）
              </button>
              {showNpcHistory && (
                <div style={{ marginTop: 6, maxHeight: 140, overflowY: 'auto', background: '#f3eadb', padding: '6px 10px', borderRadius: 6, lineHeight: 1.65 }}>
                  {selectedNpc.lifeHistory.map((item, idx) => (
                    <div key={idx}>• {item}</div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* M16：贈送珍寶背包選擇器（確認始扣物與社交精力，取消不扣） */}
      {showGiftPickerModal && selectedNpc && (() => {
        const ownedGifts = GIFT_ITEMS.filter((g) => ((game.gifts ?? {})[g.id] ?? 0) > 0);
        return (
          <div className="modal-backdrop" onClick={() => setShowGiftPickerModal(false)}>
            <div
              className="modal-card"
              style={{ width: 'min(420px, 92vw)' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <h3 style={{ margin: 0 }}>贈送珍寶予 {selectedNpc.name}</h3>
                <button onClick={() => setShowGiftPickerModal(false)}>取消</button>
              </div>
              {ownedGifts.length === 0 ? (
                <div style={{ fontSize: 13, color: 'var(--ink-muted)', padding: '8px 0' }}>
                  背包目前無可贈送之珍寶，可前往坊市購置。
                </div>
              ) : (
                <>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
                    {ownedGifts.map((g) => (
                      <label
                        key={g.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          padding: 8,
                          border: '1px solid var(--border)',
                          borderRadius: 6,
                          cursor: 'pointer',
                        }}
                      >
                        <input
                          type="radio"
                          name="giftPicker"
                          checked={selectedGiftId === g.id}
                          onChange={() => setSelectedGiftId(g.id)}
                        />
                        <span>
                          <strong>{g.name}</strong>（背包餘 {(game.gifts ?? {})[g.id]}）— {g.desc}
                        </span>
                      </label>
                    ))}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                    <button onClick={() => setShowGiftPickerModal(false)}>取消</button>
                    <button
                      className="btn-primary"
                      disabled={!selectedGiftId}
                      onClick={() => {
                        const energyRes = consumeSocialEnergy(game, 1);
                        if (!energyRes.ok) {
                          alert(energyRes.message ?? '社交精力不足！');
                          return;
                        }
                        handleGiveGiftToNpc(selectedGiftId);
                        setShowGiftPickerModal(false);
                      }}
                    >
                      確認贈送（消耗 1 精力）
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        );
      })()}

      {/* M17：左側「背包」彈窗 */}
      {showBagModal && (
        <div className="modal-backdrop" onClick={() => setShowBagModal(false)}>
          <div
            className="modal-card"
            style={{ width: 'min(480px, 92vw)', maxHeight: '80vh', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h3 style={{ margin: 0 }}>我的背包（仙晶：{game.spiritStones}）</h3>
              <button onClick={() => setShowBagModal(false)}>關閉 ✕</button>
            </div>
            <div style={{ fontSize: 13, lineHeight: 1.8 }}>
              <div><strong>可贈珍寶：</strong></div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                {GIFT_ITEMS.filter((g) => ((game.gifts ?? {})[g.id] ?? 0) > 0).map((g) => (
                  <span key={g.id} className="tag">{g.name} × {(game.gifts ?? {})[g.id]}</span>
                ))}
                {GIFT_ITEMS.every((g) => ((game.gifts ?? {})[g.id] ?? 0) === 0) && (
                  <span style={{ color: 'var(--ink-muted)' }}>暫無珍寶</span>
                )}
              </div>
              <div><strong>丹藥：</strong></div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                {PILL_RECIPES.filter((p) => (game.pills[p.id] ?? 0) > 0).map((p) => (
                  <span key={p.id} className="tag tag-jade">{p.name} × {game.pills[p.id]}</span>
                ))}
                {PILL_RECIPES.every((p) => (game.pills[p.id] ?? 0) === 0) && (
                  <span style={{ color: 'var(--ink-muted)' }}>暫無丹藥</span>
                )}
              </div>
              <div><strong>靈草：</strong></div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {HERBS.filter((h) => (game.herbs[h.id] ?? 0) > 0).map((h) => (
                  <span key={h.id} className="tag">{h.name} × {game.herbs[h.id]}</span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 主角更名與捏臉彈窗 */}
      {showCustomizeModal && (
        <div className="modal-backdrop" onClick={() => setShowCustomizeModal(false)}>
          <div className="modal-card" style={{ width: 'min(540px, 94vw)' }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>更名與仙姿捏臉</h3>
            <div style={{ display: 'flex', gap: 16, alignItems: 'center', marginBottom: 14, flexWrap: 'wrap' }}>
              <PaperDollBust
                genes={game.player.avatar}
                gender={game.player.gender}
                size={108}
                packId={game.paperDollPackId ?? DEFAULT_PAPER_DOLL_PACK_ID}
              />
              <div style={{ flex: 1, minWidth: 180 }}>
                <div style={{ fontSize: 12 }}>玩家道號（名字）</div>
                <input
                  className="input-field"
                  maxLength={10}
                  value={draftPlayerName}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDraftPlayerName(val);
                    const trimmed = val.trim();
                    if (!trimmed) {
                      setNameInputError('道號不可為空白，已保留原本有效名稱。');
                      return;
                    }
                    setNameInputError('');
                    setGame((prev) => {
                      const next = cloneState(prev);
                      next.player.name = trimmed;
                      return next;
                    });
                  }}
                />
                {nameInputError && (
                  <div style={{ fontSize: 11, color: 'var(--vermilion)', marginBottom: 8 }}>
                    {nameInputError}
                  </div>
                )}
                <button onClick={handleRerollPlayerAvatar}>隨機重骰整套仙姿</button>
              </div>
            </div>

            {/* Phase 9：胸像紙娃娃素材包切換與 0 日換裝仙袍預設（不耗日數、不扣精力、舊角色不變） */}
            <div
              data-testid="paper-doll-controls"
              style={{
                border: '1px solid var(--border)',
                borderRadius: 10,
                padding: 10,
                marginBottom: 12,
                background: 'var(--bg-surface-low)',
                fontSize: 12,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
                <strong>胸像紙娃娃素材包</strong>
                <select
                  aria-label="選擇紙娃娃素材包"
                  className="input-field"
                  style={{ width: 'auto', minWidth: 180, margin: 0 }}
                  value={game.paperDollPackId ?? DEFAULT_PAPER_DOLL_PACK_ID}
                  onChange={(e) => {
                    const packId = e.target.value;
                    setGame((prev) => {
                      const next = cloneState(prev);
                      next.paperDollPackId = packId;
                      return next;
                    });
                  }}
                >
                  {listPaperDollAssetPacks().map((pack) => (
                    <option key={pack.packId} value={pack.packId}>
                      {pack.name}
                    </option>
                  ))}
                </select>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                <span style={{ color: 'var(--ink-muted)' }}>0 日換裝仙袍：</span>
                {OUTFIT_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setGame((prev) => {
                        const next = cloneState(prev);
                        next.player.avatar = applyOutfitPreset(next.player.avatar, preset.id);
                        return next;
                      });
                    }}
                  >
                    {preset.name}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: 12 }}>
              <div>
                <div>臉型</div>
                <select
                  className="input-field"
                  value={game.player.avatar.faceShape}
                  onChange={(e) =>
                    setGame((prev) => {
                      const next = cloneState(prev);
                      next.player.avatar.faceShape = Number(e.target.value);
                      return next;
                    })
                  }
                >
                  <option value={0}>鵝蛋臉</option>
                  <option value={1}>瓜子臉</option>
                  <option value={2}>圓潤臉</option>
                  <option value={3}>清秀長臉</option>
                </select>
              </div>

              <div>
                <div>髮型</div>
                <select
                  className="input-field"
                  value={game.player.avatar.hairStyle}
                  onChange={(e) =>
                    setGame((prev) => {
                      const next = cloneState(prev);
                      next.player.avatar.hairStyle = Number(e.target.value);
                      return next;
                    })
                  }
                >
                  <option value={0}>長直披髮</option>
                  <option value={1}>雙環髻＋步搖</option>
                  <option value={2}>仙氣半束＋金簪</option>
                  <option value={4}>溫婉低盤</option>
                </select>
              </div>

              <div>
                <div>眼型</div>
                <select
                  className="input-field"
                  value={game.player.avatar.eyeShape}
                  onChange={(e) =>
                    setGame((prev) => {
                      const next = cloneState(prev);
                      next.player.avatar.eyeShape = Number(e.target.value);
                      return next;
                    })
                  }
                >
                  <option value={0}>丹鳳眼</option>
                  <option value={1}>杏眼</option>
                  <option value={2}>桃花眼</option>
                </select>
              </div>

              <div>
                <div>額飾</div>
                <select
                  className="input-field"
                  value={game.player.avatar.accessory}
                  onChange={(e) =>
                    setGame((prev) => {
                      const next = cloneState(prev);
                      next.player.avatar.accessory = Number(e.target.value);
                      return next;
                    })
                  }
                >
                  <option value={0}>無額飾</option>
                  <option value={1}>額間花鈿</option>
                  <option value={2}>雲紋抹額</option>
                  <option value={3}>眼尾淚痣</option>
                  <option value={4}>硃砂眉心點</option>
                </select>
              </div>

              <div>
                <div>髮色</div>
                <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                  {['#1f1c1d', '#3b2b23', '#4b3b47', '#cfd6df', '#23313d', '#5c2d3a'].map((c) => (
                    <button
                      key={c}
                      style={{
                        width: 22,
                        height: 22,
                        padding: 0,
                        borderRadius: '50%',
                        background: c,
                        border: game.player.avatar.hairColor === c ? '2px solid var(--vermilion)' : '1px solid #999',
                      }}
                      onClick={() =>
                        setGame((prev) => {
                          const next = cloneState(prev);
                          next.player.avatar.hairColor = c;
                          return next;
                        })
                      }
                    />
                  ))}
                </div>
              </div>

              <div>
                <div>瞳色</div>
                <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                  {['#2b211e', '#2c4c5c', '#5a3a5e', '#3c5e42', '#8a3333', '#b8860b'].map((c) => (
                    <button
                      key={c}
                      style={{
                        width: 22,
                        height: 22,
                        padding: 0,
                        borderRadius: '50%',
                        background: c,
                        border: game.player.avatar.eyeColor === c ? '2px solid var(--vermilion)' : '1px solid #999',
                      }}
                      onClick={() =>
                        setGame((prev) => {
                          const next = cloneState(prev);
                          next.player.avatar.eyeColor = c;
                          return next;
                        })
                      }
                    />
                  ))}
                </div>
              </div>
            </div>

            <div style={{ textAlign: 'right', marginTop: 14 }}>
              <button className="btn-primary" onClick={() => setShowCustomizeModal(false)}>
                完成設定
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 雲端帳號登入／同步彈窗 */}
      {showAuthModal && (
        <div className="modal-backdrop" onClick={() => setShowAuthModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>九重天雲端存檔（Supabase）</h3>
            {user ? (
              <div style={{ fontSize: 13, lineHeight: 1.7 }}>
                <div>目前登入帳號：<strong>{user.email}</strong></div>
                <div style={{ color: 'var(--ink-muted)', marginTop: 4 }}>
                  狀態：{syncStatus === 'syncing' ? '正在上傳至雲端...' : syncStatus === 'error' ? '同步失敗，請稍後再試' : '已與雲端資料庫即時同步'}
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 14, justifyContent: 'flex-end' }}>
                  <button
                    className="btn-jade"
                    disabled={
                      !canAutoUploadToCloud({
                        localSaveBlocked,
                        currentUserId: user.id,
                        cloudReadyUserId,
                        hasConflict: Boolean(cloudConflict),
                        worldOwnerUserId: worldOwnerUserIdRef.current,
                      })
                    }
                    onClick={async () => {
                      if (
                        !canAutoUploadToCloud({
                          localSaveBlocked,
                          currentUserId: user.id,
                          cloudReadyUserId,
                          hasConflict: Boolean(cloudConflict),
                          worldOwnerUserId: worldOwnerUserIdRef.current,
                        })
                      ) {
                        return;
                      }
                      await enqueueCloudWrite(user.id, game, authSessionSeqRef.current);
                    }}
                  >
                    立即手動上傳
                  </button>
                  <button onClick={handleLogout}>登出帳號</button>
                  <button className="btn-primary" onClick={() => setShowAuthModal(false)}>關閉</button>
                </div>
                {syncErrorMsg && (
                  <div style={{ fontSize: 12, color: 'var(--vermilion)', marginTop: 8 }}>
                    錯誤詳情：{syncErrorMsg}
                  </div>
                )}
              </div>
            ) : (
              <form onSubmit={handleAuthSubmit}>
                <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                  <button
                    type="button"
                    className={authMode === 'login' ? 'btn-jade' : ''}
                    onClick={() => { setAuthMode('login'); setAuthMsg(''); }}
                  >
                    登入帳號
                  </button>
                  <button
                    type="button"
                    className={authMode === 'signup' ? 'btn-jade' : ''}
                    onClick={() => { setAuthMode('signup'); setAuthMsg(''); }}
                  >
                    註冊新帳號
                  </button>
                </div>
                <div style={{ fontSize: 12 }}>Email 信箱</div>
                <input
                  className="input-field"
                  type="email"
                  required
                  placeholder="your@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <div style={{ fontSize: 12 }}>密碼（至少 6 碼）</div>
                <input
                  className="input-field"
                  type="password"
                  required
                  minLength={6}
                  placeholder="請輸入密碼"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                {authMsg && (
                  <div style={{ fontSize: 12, color: 'var(--vermilion)', marginBottom: 10 }}>
                    {authMsg}
                  </div>
                )}
                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                  <button type="button" onClick={() => setShowAuthModal(false)}>取消</button>
                  <button type="submit" className="btn-primary" disabled={authLoading}>
                    {authLoading ? '處理中...' : authMode === 'login' ? '登入並同步' : '註冊帳號'}
                  </button>
                </div>
              </form>
            )}

            {/* 本機 JSON 匯出／匯入（Q25） */}
            <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px dashed var(--border)', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>本機 JSON 備份：</span>
              <button type="button" onClick={handleExportJson}>匯出存檔 JSON</button>
              <label style={{ fontSize: 12, cursor: 'pointer', padding: '6px 12px', border: '1px solid var(--border)', borderRadius: 6, background: 'var(--bg-card)' }}>
                匯入存檔 JSON
                <input type="file" accept=".json" style={{ display: 'none' }} onChange={handleImportJson} />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* 雲端存檔衝突選擇彈窗（P0-1 & Q25） */}
      {cloudConflict && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ width: 'min(500px, 94vw)' }}>
            <h3 style={{ marginTop: 0, color: 'var(--vermilion)' }}>偵測到本機與雲端存檔差異</h3>
            <p style={{ fontSize: 13, lineHeight: 1.6, marginTop: 0 }}>
              為避免覆蓋你的遊戲進度，請選擇要保留哪一份存檔：
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ padding: 10, borderRadius: 8, background: '#f6efe2', border: '1px solid var(--border)', fontSize: 12.5 }}>
                <strong>☁️ 雲端存檔</strong>
                {cloudConflict.cloudUpdatedAt && (
                  <span style={{ color: 'var(--ink-muted)', marginLeft: 6 }}>
                    ({new Date(cloudConflict.cloudUpdatedAt).toLocaleString()})
                  </span>
                )}
                <div style={{ marginTop: 4 }}>{getSaveSummary(cloudConflict.cloudState)}</div>
              </div>
              <div style={{ padding: 10, borderRadius: 8, background: '#f6efe2', border: '1px solid var(--border)', fontSize: 12.5 }}>
                <strong>💻 本機存檔</strong>
                <div style={{ marginTop: 4 }}>{getSaveSummary(game)}</div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 10, marginTop: 16, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <button
                className="btn-jade"
                disabled={conflictResolving}
                onClick={() => handleResolveConflict('use_cloud')}
              >
                {conflictResolving ? '處理中...' : '使用雲端存檔'}
              </button>
              <button
                className="btn-primary"
                disabled={localSaveBlocked || conflictResolving}
                onClick={() => handleResolveConflict('use_local')}
              >
                {localSaveBlocked
                  ? '本機壞檔鎖定（不可覆寫雲端）'
                  : conflictResolving
                  ? '上傳中...'
                  : '保留本機並覆寫雲端'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
