import React, { useEffect, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { AvatarSvg } from './components/AvatarSvg';
import { Phase3GossipPanel } from './components/Phase3GossipPanel';
import { Phase4OfficePanel } from './components/Phase4OfficePanel';
import { COSMETIC_ITEMS, GIFT_ITEMS, HERBS, LOCATIONS, PILL_RECIPES } from './data/worldData';
import { generateAvatar, randInt } from './engine/generator';
import { generateNpcDialogue } from './engine/narrativeProvider';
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
  advanceMonth,
  cloneState,
  computeRelationLabel,
  createInitialGameState,
  exploreLocation,
  resolvePendingEvent,
  tryBreakthrough,
} from './engine/simulation';
import { loadCloudSave, supabase, upsertCloudSave } from './lib/supabase';
import { ChronicleCategory, GameState, Gender, LocationId } from './types/game';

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

  const [activeTab, setActiveTab] = useState<'travel' | 'gossip' | 'offices' | 'garden' | 'market' | 'wardrobe' | 'missions'>('travel');
  const [currentLocation, setCurrentLocation] = useState<LocationId>('residence');
  const [showRoster, setShowRoster] = useState<boolean>(false);
  const [showCustomizeModal, setShowCustomizeModal] = useState<boolean>(false);
  const [draftPlayerName, setDraftPlayerName] = useState<string>(game.player.name);
  const [nameInputError, setNameInputError] = useState<string>('');
  const [exploreMsg, setExploreMsg] = useState<string>('');
  const [giftTargetNpcId, setGiftTargetNpcId] = useState<string>(game.npcs[0]?.id ?? '');
  const [genderFilter, setGenderFilter] = useState<'all' | Gender>('all');
  const [selectedNpcId, setSelectedNpcId] = useState<string | null>(game.npcs[0]?.id ?? null);
  const [lastDialogue, setLastDialogue] = useState<string>('');
  const [logFilter, setLogFilter] = useState<'全部' | ChronicleCategory>('全部');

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

  const handleRerollPlayerAvatar = () => {
    setGame((prev) => {
      const next = cloneState(prev);
      next.player.avatar = generateAvatar('female');
      return next;
    });
  };

  const handleCultivate = () => {
    setGame((prev) => {
      const next = cloneState(prev);
      if (!consumeAction(next)) return prev;
      const gain = Math.round(randInt(18, 28) * next.player.spiritRoot.bonus);
      next.player.realm.exp += gain;
      addChronicle(
        next,
        '修煉',
        '雲海吐納',
        `你在司命閣靜室引導九重天靈氣入體（${next.player.spiritRoot.type}加成），修為精進 +${gain}。`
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

  const handleNextMonth = () => {
    setLastDialogue('');
    setGame((prev) => advanceMonth(prev));
  };

  const handleNpcInteract = async (
    action: 'chat' | 'gift' | 'dual_cultivate' | 'confess',
    pillId?: string
  ) => {
    if (!selectedNpc) return;
    if (game.actionPoints <= 0) {
      alert('本月行動點已用盡，請點擊「結算下月」！');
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
      const next = cloneState(prev);
      if (!consumeAction(next)) return prev;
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
      } else if (action === 'confess') {
        if (rel.affection >= 70) {
          rel.label = '道侶';
          rev.label = '道侶';
          affDelta = 15;
          title = `與${npc.name}結為道侶`;
        } else {
          affDelta = -5;
          title = `向${npc.name}傾訴心意`;
        }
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
      if (!consumeAction(next)) return prev;
      next.herbs[recipe.requiredHerbId] -= recipe.requiredHerbCount;
      next.pills[recipe.id] = (next.pills[recipe.id] ?? 0) + 1;
      next.player.alchemy = Math.min(100, next.player.alchemy + 3);
      addChronicle(
        next,
        '丹道',
        `煉成${recipe.name}`,
        `司命丹爐青煙嫋嫋，你成功煉製出 1 顆【${recipe.name}】（丹道 +3）。`
      );
      return next;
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
      if (!consumeAction(next)) return prev;
      m.completed = true;
      next.spiritStones += m.rewardStones;
      next.player.realm.exp += m.rewardExp;
      next.player.alchemy = Math.min(100, next.player.alchemy + m.rewardAlchemy);
      addChronicle(
        next,
        '宗門',
        `完成差事：${m.title}`,
        `獲得仙晶 +${m.rewardStones}、修為 +${m.rewardExp}、丹道 +${m.rewardAlchemy}。`
      );
      return next;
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

  // 贈送珍寶給選中的 NPC（含性格偏好暴擊）
  const handleGiveGiftToNpc = (giftId: string) => {
    if (!selectedNpc) return;
    const item = GIFT_ITEMS.find((g) => g.id === giftId);
    if (!item || ((game.gifts ?? {})[giftId] ?? 0) <= 0) {
      alert('你身上沒有這件珍寶，請先到九重天坊市購買！');
      return;
    }
    setGame((prev) => {
      const next = cloneState(prev);
      if (!consumeAction(next)) return prev;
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
            紅線譜（{game.npcs.length}）・點擊觀看 ▸
          </button>
          <span className="stat-pill">天元 {game.year} 年 {game.month} 月</span>
          <span className="stat-pill">行動點：{game.actionPoints} / {game.maxActionPoints}</span>
          <span className="stat-pill">仙晶：{game.spiritStones}</span>
          <button className="btn-primary" onClick={handleNextMonth}>
            結算下月 →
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
            <AvatarSvg genes={game.player.avatar} gender="female" size={82} />
            <div>
              <div style={{ fontSize: 17, fontWeight: 700 }}>
                {game.player.name} <span style={{ fontSize: 12, color: '#a63434' }}>♀</span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>
                {game.player.sect}・{game.player.title}
              </div>
              <div style={{ marginTop: 6 }}>
                <span className="tag tag-jade">{game.player.spiritRoot.type}</span>
                <span className="tag">{game.player.spiritRoot.elements.join('')}</span>
              </div>
            </div>
          </div>

          <div style={{ fontSize: 13, lineHeight: 1.8 }}>
            <div>
              境界：<strong>{game.player.realm.name} {game.player.realm.level} 層</strong>
            </div>
            <div>
              修為：{game.player.realm.exp} / {game.player.realm.maxExp}
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${expPct}%` }} />
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginTop: 10 }}>
              <div>壽元：{game.player.age} / {game.player.maxAge}</div>
              <div>魅力：{game.player.charm}</div>
              <div>丹道：{game.player.alchemy}</div>
              <div>心境：{game.player.mood}</div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
            <button className="btn-jade" style={{ flex: 1 }} onClick={handleCultivate}>
              靜坐修煉 (-1)
            </button>
            <button
              className="btn-primary"
              style={{ flex: 1 }}
              disabled={game.player.realm.exp < game.player.realm.maxExp}
              onClick={handleBreakthrough}
            >
              沖關突破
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

        {/* 中欄：核心互動區 */}
        <section className="panel">
          <div className="tabs" style={{ flexWrap: 'wrap' }}>
            <button
              className={`tab-btn ${activeTab === 'travel' ? 'active' : ''}`}
              onClick={() => setActiveTab('travel')}
            >
              三界遊歷與仙居
            </button>
            <button
              className={`tab-btn ${activeTab === 'gossip' ? 'active' : ''}`}
              onClick={() => setActiveTab('gossip')}
            >
              三界吃瓜（100人）
            </button>
            <button
              className={`tab-btn ${activeTab === 'offices' ? 'active' : ''}`}
              onClick={() => setActiveTab('offices')}
            >
              九部門公務
            </button>
            <button
              className={`tab-btn ${activeTab === 'garden' ? 'active' : ''}`}
              onClick={() => setActiveTab('garden')}
            >
              靈圃丹爐
            </button>
            <button
              className={`tab-btn ${activeTab === 'market' ? 'active' : ''}`}
              onClick={() => setActiveTab('market')}
            >
              九重天坊市
            </button>
            <button
              className={`tab-btn ${activeTab === 'wardrobe' ? 'active' : ''}`}
              onClick={() => setActiveTab('wardrobe')}
            >
              霓裳閣
            </button>
            <button
              className={`tab-btn ${activeTab === 'missions' ? 'active' : ''}`}
              onClick={() => setActiveTab('missions')}
            >
              司命差事
            </button>
          </div>

          {activeTab === 'travel' && (
            <div>
              {/* 6 大地點切換（含我的仙居） */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
                {LOCATIONS.map((loc) => {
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
                      {loc.id === 'residence' ? '🏡 ' : '📍 '}
                      {loc.name}
                      {loc.id !== 'residence' ? `（${count}）` : ''}
                    </button>
                  );
                })}
              </div>

              {(() => {
                const loc = LOCATIONS.find((l) => l.id === currentLocation) ?? LOCATIONS[0];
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

                      {loc.id === 'residence' ? (
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <button className="btn-jade" onClick={handleCultivate}>
                            洞府靜坐修煉 (-1)
                          </button>
                          <button
                            onClick={() => {
                              setDraftPlayerName(game.player.name);
                              setNameInputError('');
                              setShowCustomizeModal(true);
                            }}
                          >
                            對鏡梳妝 / 更名
                          </button>
                        </div>
                      ) : (
                        <button
                          className="btn-primary"
                          onClick={() => {
                            const res = exploreLocation(game, loc.id);
                            setGame(res.next);
                            setExploreMsg(res.message);
                          }}
                        >
                          四處閒逛・偶遇新面孔 (-1)
                        </button>
                      )}
                    </div>

                    {exploreMsg && <div className="dialogue-box">{exploreMsg}</div>}

                    <div style={{ marginTop: 14, fontSize: 13, fontWeight: 700 }}>
                      {loc.id === 'residence'
                        ? '目前在你的仙居作客的仙君：'
                        : `本月在【${loc.name}】出沒的人物（點擊下方展開互動）：`}
                    </div>
                    {npcsHere.length === 0 ? (
                      <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 8 }}>
                        {loc.id === 'residence'
                          ? '仙居清幽寧靜，暫無訪客。你可以安心修煉，或前往其他地點結交三界仙魔！'
                          : '此地暫時無人駐足，不妨點擊「四處閒逛」碰碰運氣，或等下月輪換！'}
                      </div>
                    ) : (
                      <div className="npc-grid" style={{ marginTop: 8 }}>
                        {npcsHere.map((npc) => (
                          <div
                            key={npc.id}
                            className={`npc-card ${selectedNpc?.id === npc.id ? 'selected' : ''}`}
                            onClick={() => {
                              setSelectedNpcId(npc.id);
                              setLastDialogue('');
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

              {/* 選中 NPC 的詳細互動面板 */}
              {selectedNpc && (
                <div
                  style={{
                    marginTop: 14,
                    padding: 14,
                    border: '1px solid var(--border)',
                    borderRadius: 8,
                    background: '#faf4e8',
                  }}
                >
                  <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                    <AvatarSvg genes={selectedNpc.avatar} gender={selectedNpc.gender} size={84} />
                    <div style={{ flex: 1, minWidth: 220 }}>
                      <div style={{ fontSize: 17, fontWeight: 700 }}>
                        {selectedNpc.name}{' '}
                        <span style={{ fontSize: 13, color: selectedNpc.gender === 'male' ? '#3a6289' : '#a63434' }}>
                          {selectedNpc.gender === 'male' ? '♂ 男仙' : '♀ 女仙'}
                        </span>
                        <span className="tag tag-jade" style={{ marginLeft: 8 }}>
                          {selectedNpc.immortalStatus}・歷劫 {selectedNpc.tribulationCount} 次
                        </span>
                      </div>
                      <div style={{ fontSize: 12, marginTop: 5 }}>
                        <strong>{selectedNpc.sect}・{selectedNpc.title}</strong> ｜ 性格：{selectedNpc.traits.join('、')} ｜ 境界：{selectedNpc.realm.name} {selectedNpc.realm.level} 層 ｜ 魅力：{selectedNpc.charm}
                      </div>
                      <div style={{ fontSize: 12, marginTop: 6, color: 'var(--ink)' }}>
                        <strong>出身來歷：</strong>{selectedNpc.origin}
                      </div>
                      <div style={{ fontSize: 12, marginTop: 3, color: 'var(--ink-muted)' }}>
                        <strong>仙姿評語：</strong>{selectedNpc.appearanceDesc}
                      </div>
                    </div>
                  </div>

                  {/* 互動按鈕 */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
                    <button onClick={() => handleNpcInteract('chat')}>閒聊敘舊 (-1)</button>
                    <button onClick={() => handleNpcInteract('dual_cultivate')}>月下論道 (-1)</button>
                    <button onClick={() => handleNpcInteract('gift', 'pill_qiansi')}>
                      贈牽絲情丹（餘 {game.pills['pill_qiansi'] ?? 0}）
                    </button>
                    <button className="btn-primary" onClick={() => handleNpcInteract('confess')}>
                      結為道侶（需好感 ≥ 70）
                    </button>
                  </div>

                  {/* 贈送坊市珍寶 */}
                  {GIFT_ITEMS.some((g) => ((game.gifts ?? {})[g.id] ?? 0) > 0) && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8, alignItems: 'center' }}>
                      <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>贈送珍寶(-1)：</span>
                      {GIFT_ITEMS.filter((g) => ((game.gifts ?? {})[g.id] ?? 0) > 0).map((g) => (
                        <button
                          key={g.id}
                          style={{ fontSize: 12, padding: '4px 8px' }}
                          onClick={() => handleGiveGiftToNpc(g.id)}
                        >
                          {g.name}（餘 {(game.gifts ?? {})[g.id]}）
                        </button>
                      ))}
                    </div>
                  )}

                  {lastDialogue && <div className="dialogue-box">{lastDialogue}</div>}

                  {/* 偷看該 NPC 的紅線八卦關係網 */}
                  <div style={{ marginTop: 12, fontSize: 12 }}>
                    <strong>【司命簿窺探】{selectedNpc.name} 的三界人際：</strong>
                    <div style={{ marginTop: 6, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {Object.values(selectedNpc.relations)
                        .filter((r) => r.targetId !== 'player')
                        .map((r) => {
                          const target = game.npcs.find((n) => n.id === r.targetId);
                          if (!target) return null;
                          return (
                            <span key={r.targetId} className="tag">
                              {target.name}（{r.label} {r.affection}）
                            </span>
                          );
                        })}
                      {Object.values(selectedNpc.relations).filter((r) => r.targetId !== 'player')
                        .length === 0 && <span style={{ color: 'var(--ink-muted)' }}>目前尚無紅線糾葛。</span>}
                    </div>
                  </div>

                  {/* 個人生平大事件履歷 */}
                  <div style={{ marginTop: 12, fontSize: 12 }}>
                    <strong>【個人生平履歷】</strong>
                    <div
                      style={{
                        marginTop: 5,
                        maxHeight: 110,
                        overflowY: 'auto',
                        background: '#f3eadb',
                        padding: '6px 10px',
                        borderRadius: 6,
                        lineHeight: 1.65,
                      }}
                    >
                      {selectedNpc.lifeHistory.map((item, idx) => (
                        <div key={idx}>• {item}</div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'gossip' && <Phase3GossipPanel />}

          {activeTab === 'offices' && <Phase4OfficePanel playerName={game.player.name} />}

          {activeTab === 'garden' && (
            <div>
              <h3 style={{ margin: '0 0 10px', fontSize: 15 }}>瑤池靈圃（播種需 10 仙晶）</h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 16 }}>
                {game.plots.map((plot) => {
                  const herb = HERBS.find((h) => h.id === plot.herbId);
                  return (
                    <div
                      key={plot.plotId}
                      style={{
                        border: '1px solid var(--border)',
                        borderRadius: 8,
                        padding: 10,
                        background: '#faf5eb',
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: 13 }}>第 {plot.plotId + 1} 畦靈田</div>
                      {herb ? (
                        <div style={{ marginTop: 6, fontSize: 12 }}>
                          <div>{herb.name}（{herb.grade}）</div>
                          <div style={{ color: 'var(--ink-muted)', margin: '4px 0 8px' }}>
                            進度：{plot.progress} / {herb.growMonths} 月
                          </div>
                          <button
                            className="btn-jade"
                            disabled={!plot.ready}
                            onClick={() => handleHarvest(plot.plotId)}
                          >
                            {plot.ready ? '採收仙草' : '生長中...'}
                          </button>
                        </div>
                      ) : (
                        <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 4 }}>
                          {HERBS.map((h) => (
                            <button
                              key={h.id}
                              style={{ fontSize: 11, padding: '4px 6px' }}
                              onClick={() => handlePlant(plot.plotId, h.id)}
                            >
                              種 {h.name}（{h.growMonths}月）
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <h3 style={{ margin: '0 0 8px', fontSize: 15 }}>庫存仙草與司命丹爐</h3>
              <div style={{ marginBottom: 12, fontSize: 12 }}>
                {HERBS.map((h) => (
                  <span key={h.id} className="tag" style={{ fontSize: 12, padding: '3px 8px' }}>
                    {h.name}：{game.herbs[h.id] ?? 0}
                  </span>
                ))}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {PILL_RECIPES.map((r) => {
                  const herb = HERBS.find((h) => h.id === r.requiredHerbId);
                  const owned = game.pills[r.id] ?? 0;
                  return (
                    <div
                      key={r.id}
                      style={{
                        border: '1px solid var(--border)',
                        borderRadius: 8,
                        padding: 10,
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 10,
                        background: '#fdfaf4',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 14 }}>
                          {r.name} <span className="tag">持有 {owned}</span>
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                          材料：{herb?.name} ×{r.requiredHerbCount} ｜ {r.desc}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button onClick={() => handleCraftPill(r.id)}>煉丹 (-1)</button>
                        {r.effectType !== 'gift' && (
                          <button
                            className="btn-jade"
                            disabled={owned <= 0}
                            onClick={() => handleUsePill(r.id)}
                          >
                            服用
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'market' && (
            <div>
              <h3 style={{ margin: '0 0 10px', fontSize: 15 }}>性格偏好珍寶（送對性格好感暴漲！）</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
                {GIFT_ITEMS.map((g) => (
                  <div
                    key={g.id}
                    style={{
                      border: '1px solid var(--border)',
                      borderRadius: 8,
                      padding: 10,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                      background: '#fdfaf4',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 14 }}>
                        {g.name} <span className="tag">持有 {(game.gifts ?? {})[g.id] ?? 0}</span>
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>{g.desc}</div>
                    </div>
                    <button className="btn-primary" onClick={() => handleBuyGift(g.id)}>
                      購買（{g.price} 仙晶）
                    </button>
                  </div>
                ))}
              </div>

              <h3 style={{ margin: '0 0 10px', fontSize: 15 }}>稀有仙草與現成高階丹藥</h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 8 }}>
                {HERBS.filter((h) => h.grade !== '凡品').map((h) => (
                  <div
                    key={h.id}
                    style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 10, background: '#faf5eb' }}
                  >
                    <div style={{ fontWeight: 700, fontSize: 13 }}>{h.name}（{h.grade}）</div>
                    <div style={{ fontSize: 11, color: 'var(--ink-muted)', margin: '4px 0 8px' }}>
                      庫存：{game.herbs[h.id] ?? 0}
                    </div>
                    <button onClick={() => handleBuyHerb(h.id)}>買 1 株（{h.value} 仙晶）</button>
                  </div>
                ))}
                <div style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 10, background: '#faf5eb' }}>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>現成・牽絲情丹</div>
                  <div style={{ fontSize: 11, color: 'var(--ink-muted)', margin: '4px 0 8px' }}>
                    庫存：{game.pills['pill_qiansi'] ?? 0}
                  </div>
                  <button onClick={() => handleBuyPill('pill_qiansi', 50)}>買 1 顆（50 仙晶）</button>
                </div>
                <div style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 10, background: '#faf5eb' }}>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>現成・破境金丹</div>
                  <div style={{ fontSize: 11, color: 'var(--ink-muted)', margin: '4px 0 8px' }}>
                    庫存：{game.pills['pill_pojing'] ?? 0}
                  </div>
                  <button onClick={() => handleBuyPill('pill_pojing', 120)}>買 1 顆（120 仙晶）</button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'wardrobe' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
                <h3 style={{ margin: 0, fontSize: 15 }}>霓裳閣（自穿加魅力，或贈與 NPC 當場換裝！）</h3>
                <div style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span>贈衣對象：</span>
                  <select
                    value={giftTargetNpcId || game.npcs[0]?.id || ''}
                    onChange={(e) => setGiftTargetNpcId(e.target.value)}
                    style={{ padding: '4px 8px', borderRadius: 4, border: '1px solid var(--border)' }}
                  >
                    {game.npcs.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.name}（{n.gender === 'male' ? '♂' : '♀'} {n.sect}）
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {COSMETIC_ITEMS.map((c) => {
                  const owned = (game.wardrobe ?? {})[c.id] ?? 0;
                  const targetId = giftTargetNpcId || game.npcs[0]?.id || '';
                  return (
                    <div
                      key={c.id}
                      style={{
                        border: '1px solid var(--border)',
                        borderRadius: 8,
                        padding: 10,
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 10,
                        flexWrap: 'wrap',
                        background: '#fdfaf4',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        {c.type === 'robe' ? (
                          <div
                            style={{
                              width: 32,
                              height: 32,
                              borderRadius: 6,
                              background: c.robeColor,
                              border: `3px solid ${c.robeAccent}`,
                            }}
                          />
                        ) : (
                          <div
                            style={{
                              width: 32,
                              height: 32,
                              borderRadius: 6,
                              background: '#f3e7d3',
                              display: 'grid',
                              placeItems: 'center',
                              fontSize: 16,
                            }}
                          >
                            ✦
                          </div>
                        )}
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 14 }}>
                            {c.name} <span className="tag">衣櫃持有 {owned}</span>
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{c.desc}</div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button className="btn-primary" onClick={() => handleBuyCosmetic(c.id)}>
                          購買（{c.price} 仙晶）
                        </button>
                        <button
                          className="btn-jade"
                          disabled={owned <= 0}
                          onClick={() => handleEquipPlayerCosmetic(c.id)}
                        >
                          自己穿上
                        </button>
                        <button
                          disabled={owned <= 0 || !targetId}
                          onClick={() => handleGiftCosmeticToNpc(c.id, targetId)}
                        >
                          贈與換裝
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'missions' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {game.missions.map((m) => (
                <div
                  key={m.id}
                  style={{
                    border: '1px solid var(--border)',
                    borderRadius: 8,
                    padding: 12,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    background: m.completed ? '#efe8db' : '#fdfaf4',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>{m.title}</div>
                    <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 3 }}>{m.desc}</div>
                    <div style={{ fontSize: 12, marginTop: 5 }}>
                      獎勵：仙晶 +{m.rewardStones}、修為 +{m.rewardExp}、丹道 +{m.rewardAlchemy}
                    </div>
                  </div>
                  <button
                    className="btn-primary"
                    disabled={m.completed}
                    onClick={() => handleMission(m.id)}
                  >
                    {m.completed ? '已辦妥' : '承接 (-1)'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 右欄：司命簿手札流 */}
        <section className="panel">
          <h2 className="panel-title">
            <span>《司命簿》吃瓜手札</span>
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

          <div className="chronicle-list">
            {filteredLogs.map((entry) => (
              <div key={entry.id} className={`chronicle-item cat-${entry.category}`}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--ink-muted)' }}>
                  <span>【{entry.category}】{entry.title}</span>
                  <span>天元 {entry.year} 年 {entry.month} 月</span>
                </div>
                <div style={{ marginTop: 3 }}>{entry.content}</div>
              </div>
            ))}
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

      {/* 紅線譜總名錄彈窗 */}
      {showRoster && (
        <div className="modal-backdrop" onClick={() => setShowRoster(false)}>
          <div
            className="modal-card"
            style={{ width: 'min(760px, 95vw)', maxHeight: '85vh', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h3 style={{ margin: 0 }}>紅線譜總名錄（共 {game.npcs.length} 位三界仙魔）</h3>
              <button onClick={() => setShowRoster(false)}>關閉 ✕</button>
            </div>

            <div style={{ display: 'flex', gap: 8, marginBottom: 12, alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>篩選：</span>
              <button
                className={genderFilter === 'all' ? 'btn-jade' : ''}
                style={{ fontSize: 12, padding: '4px 10px' }}
                onClick={() => setGenderFilter('all')}
              >
                全部（{game.npcs.length}）
              </button>
              <button
                className={genderFilter === 'male' ? 'btn-jade' : ''}
                style={{ fontSize: 12, padding: '4px 10px' }}
                onClick={() => setGenderFilter('male')}
              >
                ♂ 男仙（{game.npcs.filter((n) => n.gender === 'male').length}）
              </button>
              <button
                className={genderFilter === 'female' ? 'btn-jade' : ''}
                style={{ fontSize: 12, padding: '4px 10px' }}
                onClick={() => setGenderFilter('female')}
              >
                ♀ 女仙（{game.npcs.filter((n) => n.gender === 'female').length}）
              </button>
            </div>

            <div className="npc-grid">
              {visibleNpcs.map((npc) => {
                const rel = game.player.relations[npc.id];
                const isSel = selectedNpc?.id === npc.id;
                return (
                  <div
                    key={npc.id}
                    className={`npc-card ${isSel ? 'selected' : ''}`}
                    onClick={() => {
                      setSelectedNpcId(npc.id);
                      setActiveTab('travel');
                      setLastDialogue('');
                      setShowRoster(false);
                    }}
                  >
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
                        <span className="tag tag-red">{rel?.label ?? '陌生'} {rel?.affection ?? 0}</span>
                        <span className="tag">
                          📍{LOCATIONS.find((l) => l.id === (npc.location ?? 'siming'))?.name ?? '司命閣'}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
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
              <AvatarSvg genes={game.player.avatar} gender="female" size={108} />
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
