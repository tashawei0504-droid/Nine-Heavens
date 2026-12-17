// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createSaveEnvelope,
  parseAndMigrateSave,
  PRE_MIGRATION_BACKUP_KEY,
  STORAGE_KEY,
} from './engine/saveManager';
import {
  registerPaperDollAssetPack,
  unregisterPaperDollAssetPack,
} from './engine/phase9PaperDoll';
import { createInitialGameState } from './engine/simulation';

type AuthCallback = (event: string, session: { user: { id: string; email: string } } | null) => void;

const loadCloudSaveMock = vi.fn();
const upsertCloudSaveMock = vi.fn();
let authListeners: AuthCallback[] = [];

vi.mock('./lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
      onAuthStateChange: vi.fn((cb: AuthCallback) => {
        authListeners.push(cb);
        return {
          data: {
            subscription: {
              unsubscribe: vi.fn(() => {
                authListeners = authListeners.filter((fn) => fn !== cb);
              }),
            },
          },
        };
      }),
      signInWithPassword: vi.fn(),
      signUp: vi.fn(),
      signOut: vi.fn(),
    },
  },
  loadCloudSave: (...args: unknown[]) => loadCloudSaveMock(...args),
  upsertCloudSave: (...args: unknown[]) => upsertCloudSaveMock(...args),
}));

import App from './App';

function emitAuth(user: { id: string; email: string } | null) {
  authListeners.forEach((cb) => cb(user ? 'SIGNED_IN' : 'SIGNED_OUT', user ? { user } : null));
}

function findButtonByText(container: HTMLElement, text: string): HTMLButtonElement | undefined {
  return Array.from(container.querySelectorAll('button')).find((b) =>
    b.textContent?.includes(text)
  );
}

describe('App.tsx 實際掛載整合測試（jsdom・mock Supabase）', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    localStorage.clear();
    authListeners = [];
    loadCloudSaveMock.mockReset();
    upsertCloudSaveMock.mockReset();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.useRealTimers();
  });

  it('[P0-1] A 載入雲端 QA_A → 登出 → B 查無列，禁止把 QA_A 複製上傳給 B', async () => {
    const stateA = createInitialGameState('QA_A');
    loadCloudSaveMock.mockResolvedValueOnce({
      status: 'found',
      envelope: createSaveEnvelope(stateA),
    });

    await act(async () => {
      root.render(<App />);
    });

    // A 登入並自動採納雲端 QA_A
    await act(async () => {
      emitAuth({ id: 'user-A', email: 'a@test.com' });
    });
    expect(container.textContent).toContain('QA_A');

    // A 登出
    await act(async () => {
      emitAuth(null);
    });

    // B 登入且查無雲端列
    loadCloudSaveMock.mockResolvedValueOnce({ status: 'not_found' });
    await act(async () => {
      emitAuth({ id: 'user-B', email: 'b@test.com' });
    });

    expect(upsertCloudSaveMock).not.toHaveBeenCalled();
  });

  it('[P0-2] A 衝突未決時直接切換至 B，舊衝突視窗立即清除', async () => {
    const localState = createInitialGameState('本機進度');
    localStorage.setItem(STORAGE_KEY, JSON.stringify(createSaveEnvelope(localState)));

    const cloudA = createInitialGameState('QA_A');
    loadCloudSaveMock.mockResolvedValueOnce({
      status: 'found',
      envelope: createSaveEnvelope(cloudA),
    });

    await act(async () => {
      root.render(<App />);
    });

    await act(async () => {
      emitAuth({ id: 'user-A', email: 'a@test.com' });
    });
    expect(container.textContent).toContain('偵測到本機與雲端存檔差異');

    // B 的讀取掛起中，切換帳號時應立刻清掉 A 的衝突視窗
    loadCloudSaveMock.mockImplementationOnce(() => new Promise(() => {}));
    await act(async () => {
      emitAuth({ id: 'user-B', email: 'b@test.com' });
    });
    expect(container.textContent).not.toContain('偵測到本機與雲端存檔差異');
  });

  it('[P0-3 & P1-4] 本機壞檔遇有效雲端：禁止保留本機覆寫雲端；選用雲端只讀一次且不再重複彈衝突', async () => {
    localStorage.setItem(STORAGE_KEY, '{');
    const cloudValid = createInitialGameState('雲端救回仙官');
    loadCloudSaveMock.mockResolvedValue({
      status: 'found',
      envelope: createSaveEnvelope(cloudValid),
    });

    await act(async () => {
      root.render(<App />);
    });

    await act(async () => {
      emitAuth({ id: 'user-A', email: 'a@test.com' });
    });

    expect(container.textContent).toContain('偵測到本機與雲端存檔差異');
    const keepLocalBtn = findButtonByText(container, '本機壞檔鎖定');
    expect(keepLocalBtn).toBeDefined();
    expect(keepLocalBtn?.disabled).toBe(true);
    expect(upsertCloudSaveMock).not.toHaveBeenCalled();

    // 改選「使用雲端存檔」
    const useCloudBtn = findButtonByText(container, '使用雲端存檔');
    expect(useCloudBtn).toBeDefined();
    await act(async () => {
      useCloudBtn!.click();
    });

    expect(container.textContent).toContain('雲端救回仙官');
    expect(container.textContent).not.toContain('偵測到本機與雲端存檔差異');
    // 確認沒有因為解鎖 localSaveBlocked 而重啟第二次讀取
    expect(loadCloudSaveMock).toHaveBeenCalledTimes(1);
  });

  it('[P0-6] 查詢回 error 時自動與「立即手動上傳」皆被禁止', async () => {
    loadCloudSaveMock.mockResolvedValueOnce({ status: 'error', error: 'RLS denied' });

    await act(async () => {
      root.render(<App />);
    });

    await act(async () => {
      emitAuth({ id: 'user-A', email: 'a@test.com' });
    });

    const cloudBtn = findButtonByText(container, '雲端：');
    await act(async () => {
      cloudBtn!.click();
    });

    const manualBtn = findButtonByText(container, '立即手動上傳');
    expect(manualBtn).toBeDefined();
    expect(manualBtn?.disabled).toBe(true);
    await act(async () => {
      manualBtn!.click();
    });

    expect(upsertCloudSaveMock).not.toHaveBeenCalled();
  });

  it('[P0-5] 寫入佇列序列化：第一筆寫入未完成前不會並發第二筆，放行後自動送出最新快照', async () => {
    vi.useFakeTimers();
    const firstDeferred: { resolve?: (v: { ok: boolean }) => void } = {};
    const writtenNames: string[] = [];

    loadCloudSaveMock.mockResolvedValueOnce({ status: 'not_found' });
    upsertCloudSaveMock.mockResolvedValueOnce({ ok: true }); // 首次建檔

    await act(async () => {
      root.render(<App />);
    });

    await act(async () => {
      emitAuth({ id: 'user-A', email: 'a@test.com' });
    });
    expect(upsertCloudSaveMock).toHaveBeenCalledTimes(1);

    // 接下來第一筆寫入暫停，第二筆直接成功
    upsertCloudSaveMock.mockImplementationOnce((_uid: string, st: { player: { name: string } }) => {
      writtenNames.push(st.player.name);
      return new Promise((resolve) => {
        firstDeferred.resolve = resolve;
      });
    });
    upsertCloudSaveMock.mockImplementationOnce((_uid: string, st: { player: { name: string } }) => {
      writtenNames.push(st.player.name);
      return Promise.resolve({ ok: true });
    });

    // 打開更名彈窗改名 QA1 -> 等 1100ms 觸發第一筆寫入
    const customizeBtn = findButtonByText(container, '更名 / 捏臉');
    await act(async () => {
      customizeBtn!.click();
    });
    const nameInput = container.querySelector('input[maxlength="10"]') as HTMLInputElement;
    const setNativeValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;

    await act(async () => {
      setNativeValue.call(nameInput, 'QA1');
      nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      vi.advanceTimersByTime(1100);
    });
    expect(writtenNames).toEqual(['QA1']);

    // 第一筆尚未完成時再改名 QA2 -> 等 1100ms，此時應排隊不並發
    await act(async () => {
      setNativeValue.call(nameInput, 'QA2');
      nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      vi.advanceTimersByTime(1100);
    });
    expect(writtenNames).toEqual(['QA1']);

    // 放行第一筆寫入 -> 佇列自動接續送出 QA2，最終順序必為 QA1 -> QA2
    await act(async () => {
      firstDeferred.resolve!({ ok: true });
    });
    expect(writtenNames).toEqual(['QA1', 'QA2']);
  });

  it('[R2-P0-1] 重新掛載後跨帳號上傳防護：A 選用雲端 QA_A → 登出 → 卸載重掛 → B 查無列，禁止上傳 QA_A', async () => {
    const stateA = createInitialGameState('QA_A');
    loadCloudSaveMock.mockResolvedValueOnce({
      status: 'found',
      envelope: createSaveEnvelope(stateA, 'user-A'),
    });

    await act(async () => {
      root.render(<App />);
    });

    await act(async () => {
      emitAuth({ id: 'user-A', email: 'a@test.com' });
    });
    expect(container.textContent).toContain('QA_A');

    // A 登出並卸載重掛（保留 localStorage）
    await act(async () => {
      emitAuth(null);
    });
    await act(async () => {
      root.unmount();
    });

    root = createRoot(container);
    loadCloudSaveMock.mockResolvedValueOnce({ status: 'not_found' });
    await act(async () => {
      root.render(<App />);
    });
    await act(async () => {
      emitAuth({ id: 'user-B', email: 'b@test.com' });
    });

    expect(upsertCloudSaveMock).not.toHaveBeenCalled();
  });

  it('[R2-P0-2] 同一衝突不可提交相反選擇：點保留本機延遲中即禁用兩按鈕，再點使用雲端無效', async () => {
    const localState = createInitialGameState('QA_L');
    localStorage.setItem(STORAGE_KEY, JSON.stringify(createSaveEnvelope(localState, 'user-A')));

    const cloudState = createInitialGameState('QA_A');
    loadCloudSaveMock.mockResolvedValueOnce({
      status: 'found',
      envelope: createSaveEnvelope(cloudState, 'user-A'),
    });

    const deferred: { resolve?: (v: { ok: boolean }) => void } = {};
    const writtenNames: string[] = [];
    upsertCloudSaveMock.mockImplementationOnce((_uid: string, st: { player: { name: string } }) => {
      writtenNames.push(st.player.name);
      return new Promise((resolve) => {
        deferred.resolve = resolve;
      });
    });

    await act(async () => {
      root.render(<App />);
    });
    await act(async () => {
      emitAuth({ id: 'user-A', email: 'a@test.com' });
    });
    expect(container.textContent).toContain('偵測到本機與雲端存檔差異');

    const keepLocalBtn = findButtonByText(container, '保留本機並覆寫雲端');
    const useCloudBtn = findButtonByText(container, '使用雲端存檔');
    expect(keepLocalBtn).toBeDefined();
    expect(useCloudBtn).toBeDefined();

    // 點「保留本機並覆寫雲端」，upsert 尚在延遲中
    await act(async () => {
      keepLocalBtn!.click();
    });

    // 兩個按鈕應立即禁用，再點「使用雲端存檔」無效
    expect(useCloudBtn?.disabled).toBe(true);
    expect(keepLocalBtn?.disabled).toBe(true);
    await act(async () => {
      useCloudBtn!.click();
    });

    // 放行 upsert 成功 -> 本機與雲端皆保持 QA_L
    await act(async () => {
      deferred.resolve!({ ok: true });
    });
    expect(writtenNames).toEqual(['QA_L']);
    expect(container.textContent).toContain('QA_L');
    expect(container.textContent).not.toContain('QA_A');
  });

  it('[R3-P0-1] 首次建檔延遲期間改名並切換至空帳號 B，禁止將 A 的修改自動寫入 B', async () => {
    const firstDeferred: { resolve?: (v: { ok: boolean }) => void } = {};
    const calls: Array<[string, string]> = [];

    loadCloudSaveMock.mockResolvedValueOnce({ status: 'not_found' });
    upsertCloudSaveMock.mockImplementationOnce((uid: string, st: { player: { name: string } }) => {
      calls.push([uid, st.player.name]);
      return new Promise((resolve) => {
        firstDeferred.resolve = resolve;
      });
    });

    await act(async () => {
      root.render(<App />);
    });
    await act(async () => {
      emitAuth({ id: 'user-A', email: 'a@test.com' });
    });
    expect(calls).toHaveLength(1);
    expect(calls[0][0]).toBe('user-A');

    // A 首次上傳延遲中，改名 QA_A_EDIT 後登出並登入同樣無列的 B
    const customizeBtn = findButtonByText(container, '更名 / 捏臉');
    await act(async () => {
      customizeBtn!.click();
    });
    const nameInput = container.querySelector('input[maxlength="10"]') as HTMLInputElement;
    const setNativeValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    await act(async () => {
      setNativeValue.call(nameInput, 'QA_A_EDIT');
      nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    });

    await act(async () => {
      emitAuth(null);
    });
    loadCloudSaveMock.mockResolvedValueOnce({ status: 'not_found' });
    await act(async () => {
      emitAuth({ id: 'user-B', email: 'b@test.com' });
    });

    // 放行 A 的延遲請求 -> 確認絕沒有對 user-B 送出第二筆 upsert
    await act(async () => {
      firstDeferred.resolve!({ ok: true });
    });
    expect(calls).toHaveLength(1);
  });

  it('[R3-P0-2] 排隊覆寫必須等待真實結果：A 延遲寫入時切 B 選保留本機且 B 失敗，不提前寫歸屬並保留衝突重試', async () => {
    const localState = createInitialGameState('QA_L');
    localStorage.setItem(STORAGE_KEY, JSON.stringify(createSaveEnvelope(localState, null)));

    const cloudA = createInitialGameState('QA_A');
    const cloudB = createInitialGameState('QA_B');
    const deferredA: { resolve?: (v: { ok: boolean }) => void } = {};

    loadCloudSaveMock.mockResolvedValueOnce({
      status: 'found',
      envelope: createSaveEnvelope(cloudA, 'user-A'),
    });
    upsertCloudSaveMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          deferredA.resolve = resolve;
        })
    );

    await act(async () => {
      root.render(<App />);
    });
    await act(async () => {
      emitAuth({ id: 'user-A', email: 'a@test.com' });
    });
    const keepLocalA = findButtonByText(container, '保留本機並覆寫雲端');
    await act(async () => {
      keepLocalA!.click();
    });

    // A 寫入尚在延遲中，切 B 並收到 B 衝突，點保留本機（讓 B 回失敗）
    loadCloudSaveMock.mockResolvedValueOnce({
      status: 'found',
      envelope: createSaveEnvelope(cloudB, 'user-B'),
    });
    upsertCloudSaveMock.mockResolvedValueOnce({ ok: false, error: 'B write failed' });

    await act(async () => {
      emitAuth({ id: 'user-B', email: 'b@test.com' });
    });
    const keepLocalB = findButtonByText(container, '保留本機並覆寫雲端');
    await act(async () => {
      keepLocalB!.click();
    });

    // 放行 A -> B 真正執行並失敗 -> 衝突視窗應仍保留且可重試，且本機 ownerUserId 不得被提早改成 user-B
    await act(async () => {
      deferredA.resolve!({ ok: true });
    });

    expect(container.textContent).toContain('偵測到本機與雲端存檔差異');
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    expect(saved.ownerUserId).not.toBe('user-B');
  });

  it('[R4-P0-1] 慢讀期間 A 改名後登出切至空帳號 B，禁止將 A 的修改上傳給 B', async () => {
    vi.useFakeTimers();
    const deferredLoadA: { resolve?: (v: { status: 'not_found' }) => void } = {};
    loadCloudSaveMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          deferredLoadA.resolve = resolve;
        })
    );

    await act(async () => {
      root.render(<App />);
    });
    await act(async () => {
      emitAuth({ id: 'user-A', email: 'a@test.com' });
    });

    // A 讀取尚未完成時改名 QA_A_EDIT
    const customizeBtn = findButtonByText(container, '更名 / 捏臉');
    await act(async () => {
      customizeBtn!.click();
    });
    const nameInput = container.querySelector('input[maxlength="10"]') as HTMLInputElement;
    const setNativeValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    await act(async () => {
      setNativeValue.call(nameInput, 'QA_A_EDIT');
      nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    });

    // A 登出並切至查無列的 B
    await act(async () => {
      emitAuth(null);
    });
    loadCloudSaveMock.mockResolvedValueOnce({ status: 'not_found' });
    await act(async () => {
      emitAuth({ id: 'user-B', email: 'b@test.com' });
    });

    // 放行 A 的慢讀回應並推進 1100ms
    await act(async () => {
      deferredLoadA.resolve!({ status: 'not_found' });
    });
    await act(async () => {
      vi.advanceTimersByTime(1100);
    });

    expect(upsertCloudSaveMock).not.toHaveBeenCalled();
  });

  it('[R4-P0-2] 更名清空或純空白不可寫出無效存檔，保留有效進度且重新輸入有效名稱可正常同步', async () => {
    vi.useFakeTimers();
    loadCloudSaveMock.mockResolvedValueOnce({ status: 'not_found' });
    upsertCloudSaveMock.mockResolvedValue({ ok: true });

    await act(async () => {
      root.render(<App />);
    });
    await act(async () => {
      emitAuth({ id: 'user-A', email: 'a@test.com' });
    });
    await act(async () => {
      vi.advanceTimersByTime(1100);
    });
    const callsBeforeEmpty = upsertCloudSaveMock.mock.calls.length;
    expect(callsBeforeEmpty).toBeGreaterThanOrEqual(1);

    const customizeBtn = findButtonByText(container, '更名 / 捏臉');
    await act(async () => {
      customizeBtn!.click();
    });
    const nameInput = container.querySelector('input[maxlength="10"]') as HTMLInputElement;
    const setNativeValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;

    // 清空姓名與輸入純空白
    await act(async () => {
      setNativeValue.call(nameInput, '');
      nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      setNativeValue.call(nameInput, '   ');
      nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      vi.advanceTimersByTime(1100);
    });

    // 本機存檔必須仍可被 parseAndMigrateSave 正常讀回，且未送出空白名 upsert
    const parsedLocal = parseAndMigrateSave(localStorage.getItem(STORAGE_KEY) ?? '');
    expect(parsedLocal.ok).toBe(true);
    expect(upsertCloudSaveMock).toHaveBeenCalledTimes(callsBeforeEmpty);

    // 重新輸入有效名稱 -> 正常同步
    await act(async () => {
      setNativeValue.call(nameInput, '新仙號');
      nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      vi.advanceTimersByTime(1100);
    });
    expect(upsertCloudSaveMock).toHaveBeenCalledTimes(callsBeforeEmpty + 1);
    expect(upsertCloudSaveMock.mock.calls[callsBeforeEmpty][1].player.name).toBe('新仙號');
  });

  it('[R5-P0-1] 舊帳號 JSON 匯入回呼在切帳後必須被忽略，不可覆寫新帳號 B', async () => {
    vi.useFakeTimers();
    const readers: Array<{ onload: (() => void) | null; result: string }> = [];
    const OriginalFileReader = globalThis.FileReader;
    class MockFileReader {
      onload: (() => void) | null = null;
      result = '';
      readAsText() {
        readers.push(this);
      }
    }
    vi.stubGlobal('FileReader', MockFileReader);
    vi.stubGlobal('alert', vi.fn());

    try {
      const stateA = createInitialGameState('QA_A');
      const stateB = createInitialGameState('QA_B');
      const fileA = createSaveEnvelope(createInitialGameState('QA_A_FILE'), 'user-A');

      loadCloudSaveMock.mockResolvedValueOnce({
        status: 'found',
        envelope: createSaveEnvelope(stateA, 'user-A'),
      });
      upsertCloudSaveMock.mockResolvedValue({ ok: true });

      await act(async () => {
        root.render(<App />);
      });
      await act(async () => {
        emitAuth({ id: 'user-A', email: 'a@test.com' });
      });

      // A 打開存檔視窗並觸發 JSON 匯入（暫停 FileReader）
      const cloudBtn = findButtonByText(container, '雲端：');
      await act(async () => {
        cloudBtn!.click();
      });
      const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
      const fakeFile = new File([JSON.stringify(fileA)], 'a.json', { type: 'application/json' });
      Object.defineProperty(fileInput, 'files', { value: [fakeFile], configurable: true });
      await act(async () => {
        fileInput.dispatchEvent(new Event('change', { bubbles: true }));
      });
      expect(readers).toHaveLength(1);

      // 登出切至 B 並選用雲端 QA_B
      await act(async () => {
        emitAuth(null);
      });
      loadCloudSaveMock.mockResolvedValueOnce({
        status: 'found',
        envelope: createSaveEnvelope(stateB, 'user-B'),
      });
      await act(async () => {
        emitAuth({ id: 'user-B', email: 'b@test.com' });
      });
      const useCloudB = findButtonByText(container, '使用雲端存檔');
      await act(async () => {
        useCloudB!.click();
      });
      expect(container.textContent).toContain('QA_B');

      // 放行 A 的過期 FileReader.onload 並推進 1100ms
      readers[0].result = JSON.stringify(fileA);
      await act(async () => {
        readers[0].onload?.();
      });
      await act(async () => {
        vi.advanceTimersByTime(1100);
      });

      expect(container.textContent).toContain('QA_B');
      expect(container.textContent).not.toContain('QA_A_FILE');
      expect(upsertCloudSaveMock).not.toHaveBeenCalled();
    } finally {
      vi.stubGlobal('FileReader', OriginalFileReader);
    }
  });

  it('[R5-P0-2] B 跨帳號停寫期間更名不可改寫 A 的本機快照，且切回空 A 不得沿用原歸屬上傳', async () => {
    vi.useFakeTimers();
    const stateA = createInitialGameState('QA_A');
    loadCloudSaveMock.mockResolvedValueOnce({
      status: 'found',
      envelope: createSaveEnvelope(stateA, 'user-A'),
    });

    await act(async () => {
      root.render(<App />);
    });
    await act(async () => {
      emitAuth({ id: 'user-A', email: 'a@test.com' });
    });
    expect(container.textContent).toContain('QA_A');

    // A 登出，登入查無列的 B（觸發跨帳號停寫與本機隔離）
    await act(async () => {
      emitAuth(null);
    });
    loadCloudSaveMock.mockResolvedValueOnce({ status: 'not_found' });
    await act(async () => {
      emitAuth({ id: 'user-B', email: 'b@test.com' });
    });

    // B 嘗試改名為 QA_B_EDIT
    const customizeBtn = findButtonByText(container, '更名 / 捏臉');
    await act(async () => {
      customizeBtn!.click();
    });
    const nameInput = container.querySelector('input[maxlength="10"]') as HTMLInputElement;
    const setNativeValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    await act(async () => {
      setNativeValue.call(nameInput, 'QA_B_EDIT');
      nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    });

    // 本機 localStorage 必須仍完整保留 A 的原始快照 QA_A
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    expect(saved.ownerUserId).toBe('user-A');
    expect(saved.state.player.name).toBe('QA_A');

    // 切回 A 且模擬 A 查無列 -> 絕不可把 QA_B_EDIT 以 A 的名義上傳
    loadCloudSaveMock.mockResolvedValueOnce({ status: 'not_found' });
    await act(async () => {
      emitAuth({ id: 'user-A', email: 'a@test.com' });
    });
    await act(async () => {
      vi.advanceTimersByTime(1100);
    });
    expect(upsertCloudSaveMock).not.toHaveBeenCalled();
  });

  it('[R6-P0-1] B 登入空雲端不做任何編輯 → 登出 → B 再次登入，絕不將 A 的存檔上傳給 B', async () => {
    vi.useFakeTimers();
    const stateA = createInitialGameState('QA_A');
    loadCloudSaveMock.mockResolvedValueOnce({
      status: 'found',
      envelope: createSaveEnvelope(stateA, 'user-A'),
    });

    await act(async () => {
      root.render(<App />);
    });
    await act(async () => {
      emitAuth({ id: 'user-A', email: 'a@test.com' });
    });
    await act(async () => {
      emitAuth(null);
    });

    // B 第一次登入（查無列）-> 不做編輯 -> 登出 -> B 第二次登入（查無列）
    loadCloudSaveMock.mockResolvedValueOnce({ status: 'not_found' });
    await act(async () => {
      emitAuth({ id: 'user-B', email: 'b@test.com' });
    });
    await act(async () => {
      emitAuth(null);
    });
    loadCloudSaveMock.mockResolvedValueOnce({ status: 'not_found' });
    await act(async () => {
      emitAuth({ id: 'user-B', email: 'b@test.com' });
    });
    await act(async () => {
      vi.advanceTimersByTime(1100);
    });

    expect(upsertCloudSaveMock).not.toHaveBeenCalled();
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    expect(saved.ownerUserId).toBe('user-A');
    expect(saved.state.player.name).toBe('QA_A');
  });

  it('[R6-P0-2] B 被阻擋後改名 QA_B 再登出，不可把隔離畫面落盤蓋掉 A 的快照', async () => {
    const stateA = createInitialGameState('QA_A');
    loadCloudSaveMock.mockResolvedValueOnce({
      status: 'found',
      envelope: createSaveEnvelope(stateA, 'user-A'),
    });

    await act(async () => {
      root.render(<App />);
    });
    await act(async () => {
      emitAuth({ id: 'user-A', email: 'a@test.com' });
    });
    await act(async () => {
      emitAuth(null);
    });

    loadCloudSaveMock.mockResolvedValueOnce({ status: 'not_found' });
    await act(async () => {
      emitAuth({ id: 'user-B', email: 'b@test.com' });
    });

    const customizeBtn = findButtonByText(container, '更名 / 捏臉');
    await act(async () => {
      customizeBtn!.click();
    });
    const nameInput = container.querySelector('input[maxlength="10"]') as HTMLInputElement;
    const setNativeValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    await act(async () => {
      setNativeValue.call(nameInput, 'QA_B');
      nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    });

    // B 登出 -> 本機快照必須仍為 [user-A, QA_A]
    await act(async () => {
      emitAuth(null);
    });

    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    expect(saved.ownerUserId).toBe('user-A');
    expect(saved.state.player.name).toBe('QA_A');
    expect(upsertCloudSaveMock).not.toHaveBeenCalled();
  });

  it('[R6-P0-3] B 讀取延遲期間改名 QA_B，讀取前即已隔離，不可改寫 A 的本機快照', async () => {
    const stateA = createInitialGameState('QA_A');
    loadCloudSaveMock.mockResolvedValueOnce({
      status: 'found',
      envelope: createSaveEnvelope(stateA, 'user-A'),
    });

    await act(async () => {
      root.render(<App />);
    });
    await act(async () => {
      emitAuth({ id: 'user-A', email: 'a@test.com' });
    });
    await act(async () => {
      emitAuth(null);
    });

    // B 登入但 loadCloudSave 延遲中
    const deferredLoadB: { resolve?: (v: { status: 'not_found' }) => void } = {};
    loadCloudSaveMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          deferredLoadB.resolve = resolve;
        })
    );
    await act(async () => {
      emitAuth({ id: 'user-B', email: 'b@test.com' });
    });

    const customizeBtn = findButtonByText(container, '更名 / 捏臉');
    await act(async () => {
      customizeBtn!.click();
    });
    const nameInput = container.querySelector('input[maxlength="10"]') as HTMLInputElement;
    const setNativeValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    await act(async () => {
      setNativeValue.call(nameInput, 'QA_B');
      nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    });

    // 放行 B 的無列回應
    await act(async () => {
      deferredLoadB.resolve!({ status: 'not_found' });
    });

    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    expect(saved.ownerUserId).toBe('user-A');
    expect(saved.state.player.name).toBe('QA_A');
    expect(upsertCloudSaveMock).not.toHaveBeenCalled();
  });

  it('[R7-P0-1] B 選「保留本機並覆寫雲端」成功後，後續更名 QA_NEW 必須同時保存於本機與雲端', async () => {
    vi.useFakeTimers();
    const stateA = createInitialGameState('QA_A');
    const stateB = createInitialGameState('QA_B');

    loadCloudSaveMock.mockResolvedValueOnce({
      status: 'found',
      envelope: createSaveEnvelope(stateA, 'user-A'),
    });
    upsertCloudSaveMock.mockResolvedValue({ ok: true });

    await act(async () => {
      root.render(<App />);
    });
    await act(async () => {
      emitAuth({ id: 'user-A', email: 'a@test.com' });
    });
    await act(async () => {
      emitAuth(null);
    });

    // B 登入收到雲端 QA_B 衝突 -> 選「保留本機並覆寫雲端」成功
    loadCloudSaveMock.mockResolvedValueOnce({
      status: 'found',
      envelope: createSaveEnvelope(stateB, 'user-B'),
    });
    await act(async () => {
      emitAuth({ id: 'user-B', email: 'b@test.com' });
    });
    const keepLocalB = findButtonByText(container, '保留本機並覆寫雲端');
    await act(async () => {
      keepLocalB!.click();
    });
    await act(async () => {
      vi.advanceTimersByTime(1100);
    });

    // 更名為 QA_NEW 並推進 1100ms -> 本機與雲端皆必須更新為 QA_NEW
    const customizeBtn = findButtonByText(container, '更名 / 捏臉');
    await act(async () => {
      customizeBtn!.click();
    });
    const nameInput = container.querySelector('input[maxlength="10"]') as HTMLInputElement;
    const setNativeValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    await act(async () => {
      setNativeValue.call(nameInput, 'QA_NEW');
      nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      vi.advanceTimersByTime(1100);
    });

    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    expect(saved.ownerUserId).toBe('user-B');
    expect(saved.state.player.name).toBe('QA_NEW');
    const lastCall = upsertCloudSaveMock.mock.calls[upsertCloudSaveMock.mock.calls.length - 1];
    expect(lastCall[0]).toBe('user-B');
    expect(lastCall[1].player.name).toBe('QA_NEW');
  });

  it('[R7-P0-2] B 跨帳號隔離中匯入 JSON，禁止沿用 A 歸屬覆寫本機快照', async () => {
    const readers: Array<{ onload: (() => void) | null; result: string }> = [];
    const OriginalFileReader = globalThis.FileReader;
    class MockFileReader {
      onload: (() => void) | null = null;
      result = '';
      readAsText() {
        readers.push(this);
      }
    }
    vi.stubGlobal('FileReader', MockFileReader);
    vi.stubGlobal('alert', vi.fn());

    try {
      const stateA = createInitialGameState('QA_A');
      const fileB = createSaveEnvelope(createInitialGameState('QA_B_FILE'), 'user-B');

      loadCloudSaveMock.mockResolvedValueOnce({
        status: 'found',
        envelope: createSaveEnvelope(stateA, 'user-A'),
      });
      await act(async () => {
        root.render(<App />);
      });
      await act(async () => {
        emitAuth({ id: 'user-A', email: 'a@test.com' });
      });
      await act(async () => {
        emitAuth(null);
      });

      // B 登入查無列進入跨帳號隔離
      loadCloudSaveMock.mockResolvedValueOnce({ status: 'not_found' });
      await act(async () => {
        emitAuth({ id: 'user-B', email: 'b@test.com' });
      });

      const cloudBtn = findButtonByText(container, '雲端：');
      await act(async () => {
        cloudBtn!.click();
      });
      const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
      const fakeFile = new File([JSON.stringify(fileB)], 'b.json', { type: 'application/json' });
      Object.defineProperty(fileInput, 'files', { value: [fakeFile], configurable: true });
      await act(async () => {
        fileInput.dispatchEvent(new Event('change', { bubbles: true }));
      });
      readers[0].result = JSON.stringify(fileB);
      await act(async () => {
        readers[0].onload?.();
      });

      // 本機必須仍完整保留 A 的快照 [user-A, QA_A]，絕不可寫成 [user-A, QA_B_FILE]
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
      expect(saved.ownerUserId).toBe('user-A');
      expect(saved.state.player.name).toBe('QA_A');
      expect(upsertCloudSaveMock).not.toHaveBeenCalled();
    } finally {
      vi.stubGlobal('FileReader', OriginalFileReader);
    }
  });

  it('[UX-1] 新局顯示可跳過之仙籍司導引，完成後入職無品基層仙吏；舊存檔不強制重跑導引', async () => {
    await act(async () => {
      root.render(<App />);
    });
    expect(container.querySelector('[data-testid="onboarding-card"]')).not.toBeNull();

    const finishBtn = findButtonByText(container, '完成報到並進入三界');
    expect(finishBtn).toBeDefined();
    await act(async () => {
      finishBtn!.click();
    });
    expect(container.querySelector('[data-testid="onboarding-card"]')).toBeNull();

    // 重新掛載（模擬舊存檔載入）不應再次強制顯示導引
    await act(async () => {
      root.unmount();
    });
    root = createRoot(container);
    await act(async () => {
      root.render(<App />);
    });
    expect(container.querySelector('[data-testid="onboarding-card"]')).toBeNull();
  });

  it('[UX-2/3] 仙官公務消耗行動點且禁止直接晉升主官，切換分頁保留狀態且無獨立時間推進按鈕', async () => {
    await act(async () => {
      root.render(<App />);
    });
    // 完成新局報到（預設入職司命閣無品基層仙吏）
    const finishBtn = findButtonByText(container, '完成報到並進入三界');
    await act(async () => {
      finishBtn!.click();
    });

    // 三界動態不應有獨立的「推進 1 月 / 推進 1 季」按鈕
    expect(findButtonByText(container, '推進 1 月')).toBeUndefined();
    expect(findButtonByText(container, '推進 1 季')).toBeUndefined();

    // 切換至「仙官公務」分頁
    const officeTab = findButtonByText(container, '仙官公務');
    await act(async () => {
      officeTab!.click();
    });
    // 不可有直接「晉升主官」按鈕
    expect(findButtonByText(container, '晉升主官')).toBeUndefined();

    // M03–M04：辦理公務改為消耗 3 日（不消耗社交精力，無舊 AP 阻擋）；固定 random 避開隨機中斷
    const origRand = Math.random;
    Math.random = () => 0.99;
    try {
      expect(container.textContent).toContain('天元 1 年 1 月 1 日');
      expect(container.textContent).toContain('社交精力：10 / 10');
      const dutyBtn = findButtonByText(container, '辦理公務：');
      expect(dutyBtn).toBeDefined();
      await act(async () => {
        dutyBtn!.click();
      });
      expect(container.textContent).toContain('天元 1 年 1 月 4 日');
      expect(container.textContent).toContain('社交精力：10 / 10');
      expect(container.textContent).toContain('政績：6');
    } finally {
      Math.random = origRand;
    }

    // 切去「三界探索」再切回「仙官公務」，政績與官職必須完整保留
    const exploreTab = findButtonByText(container, '三界探索');
    await act(async () => {
      exploreTab!.click();
    });
    await act(async () => {
      officeTab!.click();
    });
    expect(container.textContent).toContain('政績：6');
  });

  it('[UX-4] 舊版 v1（天元 1 年 8 月且缺新欄位）載入前備份原文、略過導引，且主曆與三界曆同步 8→9', async () => {
    const legacyState = createInitialGameState('舊檔仙君');
    legacyState.year = 1;
    legacyState.month = 8;
    const legacyRecord = { ...legacyState } as Record<string, unknown>;
    delete legacyRecord.worldV2;
    delete legacyRecord.watchlist;
    delete legacyRecord.officeSystem;
    delete legacyRecord.onboardingDone;
    delete legacyRecord.pendingPromotion;

    const rawLegacyEnvelope = JSON.stringify({
      schemaVersion: 1,
      savedAt: '2026-12-15T00:00:00.000Z',
      ownerUserId: null,
      state: legacyRecord,
    });
    localStorage.setItem(STORAGE_KEY, rawLegacyEnvelope);

    await act(async () => {
      root.render(<App />);
    });

    // 舊檔不顯示新局導引、遷移前原文必須備份至 PRE_MIGRATION_BACKUP_KEY
    expect(container.querySelector('[data-testid="onboarding-card"]')).toBeNull();
    expect(localStorage.getItem(PRE_MIGRATION_BACKUP_KEY)).toBe(rawLegacyEnvelope);
    // 主曆與三界曆皆為第 8 月
    expect(container.textContent).toContain('天元 1 年 8 月');
    expect(container.textContent).toContain('天界第 8 月');

    // 透過單一「時間自動推進」跨月後兩曆同步推進為 9
    const origRand = Math.random;
    Math.random = () => 0.99;
    try {
      const autoBtn = findButtonByText(container, '時間自動推進');
      expect(autoBtn).toBeDefined();
      await act(async () => {
        autoBtn!.click();
      });
      expect(container.textContent).toContain('天元 1 年 9 月');
      expect(container.textContent).toContain('天界第 9 月');
    } finally {
      Math.random = origRand;
    }
  });

  it('[UX-5] 舊版 27 職位空 careers v1 存檔載入前備份原文、補齊 90 職位與一次性 NPC 任職，結算三個月觸發 NPC 官職異動八卦', async () => {
    const legacyV1 = createInitialGameState('舊編制仙君');
    legacyV1.onboardingDone = true;
    // 合成前版 27 職位編制（僅含各部 _clerk/_junior/_chief，空 incumbents 與空 careers，無 npcSeeded）
    const legacyPositions: Record<string, unknown> = {};
    Object.entries(legacyV1.officeSystem!.positions).forEach(([k, v]) => {
      if (k.endsWith('_clerk') || k.endsWith('_junior') || k.endsWith('_chief')) {
        legacyPositions[k] = { ...v, incumbents: [] };
      }
    });
    expect(Object.keys(legacyPositions)).toHaveLength(27);
    legacyV1.officeSystem = {
      positions: legacyPositions as NonNullable<typeof legacyV1.officeSystem>['positions'],
      careers: {},
    };

    const rawLegacy27 = JSON.stringify({
      schemaVersion: 1,
      savedAt: '2026-12-16T06:51:00.000Z',
      ownerUserId: null,
      state: legacyV1,
    });
    localStorage.setItem(STORAGE_KEY, rawLegacy27);

    await act(async () => {
      root.render(<App />);
    });

    // 遷移前原文必須備份
    expect(localStorage.getItem(PRE_MIGRATION_BACKUP_KEY)).toBe(rawLegacy27);
    // 補齊 90 職位且已一次性初始化 NPC 任職
    const migratedSaved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    expect(Object.keys(migratedSaved.state.officeSystem.positions)).toHaveLength(90);
    expect(migratedSaved.state.officeSystem.npcSeeded).toBe(true);
    const npcCareerIds = Object.keys(migratedSaved.state.officeSystem.careers).filter(
      (id) => id !== 'life_player'
    );
    // M01 初期小人口下仍會為所有初期核心 NPC 預先任職
    expect(npcCareerIds.length).toBeGreaterThanOrEqual(4);

    // 結算 6 個月（固定 random 避開日常事件直接逐月推進），滿足任期後三界動態應出現 NPC 官職異動天庭公報
    const origRand = Math.random;
    Math.random = () => 0.99;
    try {
      const autoBtn = findButtonByText(container, '時間自動推進');
      for (let i = 0; i < 6; i += 1) {
        const modalChoice = container.querySelector('.modal-card button') as HTMLButtonElement | null;
        if (modalChoice) {
          await act(async () => {
            modalChoice.click();
          });
        }
        await act(async () => {
          autoBtn!.click();
        });
      }
      expect(container.textContent).toContain('【仙官異動】');
    } finally {
      Math.random = origRand;
    }
  });

  it('[UX-6] 舊檔缺 governanceSystem（spiritStones=350）遷移備份原文，錢包與仙晶結算後同步為 335 並重掛保留', async () => {
    const legacyV1 = createInitialGameState('富貴散仙');
    legacyV1.onboardingDone = true;
    legacyV1.spiritStones = 350;
    const rec = { ...legacyV1 } as Record<string, unknown>;
    delete rec.governanceSystem;

    const rawLegacy = JSON.stringify({
      schemaVersion: 1,
      savedAt: '2026-12-16T10:23:00.000Z',
      ownerUserId: null,
      state: rec,
    });
    localStorage.setItem(STORAGE_KEY, rawLegacy);

    await act(async () => {
      root.render(<App />);
    });

    // 原文備份且錢包沿用 350
    expect(localStorage.getItem(PRE_MIGRATION_BACKUP_KEY)).toBe(rawLegacy);
    const afterLoad = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    expect(afterLoad.state.spiritStones).toBe(350);
    expect(afterLoad.state.governanceSystem.wallet.仙晶).toBe(350);

    // 透過「時間自動推進」跨月（1 月 -> 2 月，未任職常規扣 15）-> 兩者皆必須為 335
    const origRand = Math.random;
    Math.random = () => 0.99;
    try {
      const autoBtn = findButtonByText(container, '時間自動推進');
      await act(async () => {
        autoBtn!.click();
      });
      const afterSettle = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
      expect(afterSettle.state.spiritStones).toBe(335);
      expect(afterSettle.state.governanceSystem.wallet.仙晶).toBe(335);
    } finally {
      Math.random = origRand;
    }
  });

  it('[M19-M23 & 公務 P1] 單一時間自動推進、行囊/仙市分離、0 日交流精力 10→9、公務中斷不提前領獎、結為道侶', async () => {
    const state = createInitialGameState('全項驗證');
    state.onboardingDone = true;
    state.gifts = {};
    state.spiritStones = 200;
    const targetNpc = state.npcs[0];
    targetNpc.immortalStatus = '在位仙官';
    state.player.relations[targetNpc.id] = {
      targetId: targetNpc.id,
      affection: 100,
      label: '情愫暗生',
      memory: ['相知'],
    };
    targetNpc.relations[state.player.id] = {
      targetId: state.player.id,
      affection: 100,
      label: '情愫暗生',
      memory: [],
    };
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        schemaVersion: 1,
        savedAt: '2026-12-16T16:45:00.000Z',
        ownerUserId: null,
        state,
      })
    );

    await act(async () => {
      root.render(<App />);
    });

    // M21：上方僅有單一「時間自動推進」按鈕，無「推進 1 日」「結算下月」
    expect(findButtonByText(container, '時間自動推進')).toBeDefined();
    expect(findButtonByText(container, '推進 1 日')).toBeUndefined();
    expect(findButtonByText(container, '結算下月')).toBeUndefined();

    // M19：行囊（物品分類）無未持有商品；前往仙市購買後同步扣仙晶並出現於行囊
    const bagTab = findButtonByText(container, '行囊');
    await act(async () => {
      bagTab!.click();
    });
    expect(container.textContent).toContain('目前未持有任何珍寶物品');
    const marketTab = findButtonByText(container, '仙市');
    await act(async () => {
      marketTab!.click();
    });
    const buyBtn = findButtonByText(container, '購買（');
    expect(buyBtn).toBeDefined();
    await act(async () => {
      buyBtn!.click();
    });
    await act(async () => {
      bagTab!.click();
    });
    expect(container.textContent).toContain('持有 1');

    // M20 & M30：開啟人物名冊 → 點人物開詳情 → 0 日閒聊扣 1 精力（10→9）；結為道侶改為 0 精力 0 日
    const rosterBtn = findButtonByText(container, '人物名冊');
    await act(async () => {
      rosterBtn!.click();
    });
    const card = container.querySelector('.npc-card') as HTMLElement | null;
    await act(async () => {
      card!.click();
    });
    const chatBtn = findButtonByText(container, '閒聊敘舊');
    expect(chatBtn).toBeDefined();
    await act(async () => {
      chatBtn!.click();
    });
    expect(container.textContent).toContain('社交精力：9 / 10');

    const confessBtn = findButtonByText(container, '結為道侶');
    expect(confessBtn).toBeDefined();
    await act(async () => {
      confessBtn!.click();
    });
    // M30：結為道侶為 0 精力，仍維持 9 / 10
    expect(container.textContent).toContain('社交精力：9 / 10');
    const savedAfterConfess = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    expect(savedAfterConfess.state.player.relations[targetNpc.id].label).toBe('道侶');
  });

  it('[Phase 8 UI] 舊檔缺 socialSystem 遷移備份原文，於「我的仙居」可檢視／回覆來信並舉辦多人小聚', async () => {
    const legacy = createInitialGameState('仙居主人');
    legacy.onboardingDone = true;
    const rec = { ...legacy } as Record<string, unknown>;
    delete rec.socialSystem;

    const rawLegacy = JSON.stringify({
      schemaVersion: 1,
      savedAt: '2026-12-16T17:45:00.000Z',
      ownerUserId: null,
      state: rec,
    });
    localStorage.setItem(STORAGE_KEY, rawLegacy);

    await act(async () => {
      root.render(<App />);
    });

    // 原文備份且已自動補齊初始來信
    expect(localStorage.getItem(PRE_MIGRATION_BACKUP_KEY)).toBe(rawLegacy);
    const savedAfterLoad = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    const firstLetterTitle: string = savedAfterLoad.state.socialSystem.letters[0].title;
    expect(firstLetterTitle.length).toBeGreaterThan(0);

    // 點擊「我的仙居」，畫面必須呈現該封來信標題，並可點擊「接受」回覆
    const residenceTab = findButtonByText(container, '我的仙居');
    await act(async () => {
      residenceTab!.click();
    });
    expect(container.textContent).toContain(firstLetterTitle);
    const acceptBtn = findButtonByText(container, '接受');
    expect(acceptBtn).toBeDefined();
    await act(async () => {
      acceptBtn!.click();
    });
    expect(container.textContent).toContain('已接受');

    // 點擊「舉辦仙居小聚（-2 精力）」，精力 10 -> 8 且手札寫入仙居雅集
    const gatherBtn = findButtonByText(container, '舉辦仙居小聚');
    expect(gatherBtn).toBeDefined();
    await act(async () => {
      gatherBtn!.click();
    });
    expect(container.textContent).toContain('社交精力：8 / 10');
    expect(container.textContent).toContain('仙居雅集小聚');
  });

  it('[Phase 8 UI - P1] 人物名冊結侶 → 我的仙居邀同住 → 存檔保存穩定 lifeId 且重載確認為同一人', async () => {
    const state = createInitialGameState('同住測試仙官');
    state.onboardingDone = true;
    const targetNpc = state.npcs[0];
    targetNpc.immortalStatus = '在位仙官';
    targetNpc.immortalStatus = '在位仙官';
    // 雙向好感 100、尚未結侶
    state.player.relations[targetNpc.id] = {
      targetId: targetNpc.id,
      affection: 100,
      label: '情愫暗生',
      memory: [],
    };
    targetNpc.relations[state.player.id] = {
      targetId: state.player.id,
      affection: 100,
      label: '情愫暗生',
      memory: [],
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(createSaveEnvelope(state, null)));

    await act(async () => {
      root.render(<App />);
    });

    // 人物名冊點角色 → 結為道侶 → 關閉詳情
    const rosterBtn = findButtonByText(container, '人物名冊');
    await act(async () => {
      rosterBtn!.click();
    });
    const npcCard = container.querySelector('.modal-card .npc-card') as HTMLElement | null;
    expect(npcCard).not.toBeNull();
    await act(async () => {
      npcCard!.click();
    });
    const confessBtn = findButtonByText(container, '結為道侶');
    expect(confessBtn).toBeDefined();
    await act(async () => {
      confessBtn!.click();
    });
    const closeModalBtn = findButtonByText(container, '關閉');
    await act(async () => {
      closeModalBtn!.click();
    });

    // 切換至「我的仙居」→ 邀該角色同住
    const residenceTab = findButtonByText(container, '我的仙居');
    await act(async () => {
      residenceTab!.click();
    });
    const inviteBtn = findButtonByText(container, `邀 ${targetNpc.name} 同住`);
    expect(inviteBtn).toBeDefined();
    await act(async () => {
      inviteBtn!.click();
    });

    // 畫面顯示同住道侶且存檔 cohabitantLifeIds 非空並對應同一人的穩定 lifeId
    expect(container.textContent).toContain(`同住道侶：${targetNpc.name}`);
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    const cohabIds: string[] = saved.state.socialSystem.cohabitantLifeIds;
    expect(cohabIds.length).toBe(1);
    const expectedLifeId = targetNpc.id.startsWith('life_')
      ? targetNpc.id
      : `life_npc_${targetNpc.id}`;
    expect(cohabIds[0]).toBe(expectedLifeId);
    expect(saved.state.worldV2.registry.lives[expectedLifeId]?.name).toBe(targetNpc.name);

    // 卸載重掛，確認重載後仍顯示同一同住道侶且按鈕標示已同住
    await act(async () => {
      root.unmount();
    });
    root = createRoot(container);
    await act(async () => {
      root.render(<App />);
    });
    const residenceTabAfterReload = findButtonByText(container, '我的仙居');
    await act(async () => {
      residenceTabAfterReload!.click();
    });
    expect(container.textContent).toContain(`同住道侶：${targetNpc.name}`);
    expect(container.textContent).toContain(`${targetNpc.name}（已同住）`);
  });

  it('[Phase 9 PaperDoll] 舊存檔相容預設素材包，捏臉彈窗支援胸像紙娃娃預覽與 0 日換裝且重載保留', async () => {
    const legacy = createInitialGameState('換裝仙官');
    legacy.onboardingDone = true;
    const origFaceShape = legacy.player.avatar.faceShape;
    const origHairStyle = legacy.player.avatar.hairStyle;
    delete legacy.paperDollPackId;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(createSaveEnvelope(legacy, null)));

    await act(async () => {
      root.render(<App />);
    });

    const customizeBtn = findButtonByText(container, '更名 / 捏臉');
    expect(customizeBtn).toBeDefined();
    await act(async () => {
      customizeBtn!.click();
    });

    const bust = container.querySelector('[data-testid="paper-doll-bust"]');
    expect(bust).not.toBeNull();
    expect(bust?.getAttribute('data-pack-id')).toBe('default-svg-procedural');

    // 點擊 0 日換裝預設「瑤池月白衫」
    const outfitBtn = findButtonByText(container, '瑤池月白衫');
    expect(outfitBtn).toBeDefined();
    await act(async () => {
      outfitBtn!.click();
    });

    // 驗證 0 日換裝不耗日數、不扣社交精力，且只改服飾配色不改動五官基因
    expect(container.textContent).toContain('天元 1 年 1 月 1 日');
    expect(container.textContent).toContain('社交精力：10 / 10');
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    expect(saved.state.player.avatar.robeColor).toBe('#e8e4dc');
    expect(saved.state.player.avatar.robeAccent).toBe('#7c9a82');
    expect(saved.state.player.avatar.faceShape).toBe(origFaceShape);
    expect(saved.state.player.avatar.hairStyle).toBe(origHairStyle);

    // 真正卸載重掛，確認重載後仍保留換裝結果與原五官基因
    await act(async () => {
      root.unmount();
    });
    root = createRoot(container);
    await act(async () => {
      root.render(<App />);
    });
    const savedReloaded = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    expect(savedReloaded.state.player.avatar.robeColor).toBe('#e8e4dc');
    expect(savedReloaded.state.player.avatar.faceShape).toBe(origFaceShape);
    expect(savedReloaded.state.player.avatar.hairStyle).toBe(origHairStyle);
  });

  it('[Phase 9 PaperDoll - P1] 切換自訂素材包真正替換原圖層（非疊加）並依 12 層順序渲染，切回預設恢復原圖層', async () => {
    const customPackId = 'qa-custom-eye-pack';
    registerPaperDollAssetPack({
      packId: customPackId,
      name: 'QA 閉眼測試素材包',
      version: '1.0.0',
      layers: {
        eyes: {
          eye_0: {
            slotId: 'eye_0',
            label: '自訂閉眼',
            assetUrl: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg"/>',
          },
        },
        backHair: {
          female_hair_2: {
            slotId: 'female_hair_2',
            label: '自訂後髮',
            assetUrl: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg"/>',
          },
        },
      },
    });

    try {
      const state = createInitialGameState('替換仙官');
      state.onboardingDone = true;
      state.player.gender = 'female';
      state.player.avatar.eyeShape = 0;
      state.player.avatar.eyeColor = '#123456';
      state.player.avatar.hairStyle = 2;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(createSaveEnvelope(state, null)));

      await act(async () => {
        root.render(<App />);
      });

      // 預設狀態：玩家名帖應有 2 個 #123456 眼珠圓形
      const initialBust = container.querySelector('[data-testid="paper-doll-bust"]');
      expect(initialBust?.querySelectorAll('circle[fill="#123456"]').length).toBe(2);

      // 開啟更名 / 捏臉並切換至自訂素材包
      const customizeBtn = findButtonByText(container, '更名 / 捏臉');
      await act(async () => {
        customizeBtn!.click();
      });
      const packSelect = container.querySelector('select[aria-label="選擇紙娃娃素材包"]') as HTMLSelectElement;
      expect(packSelect).not.toBeNull();
      await act(async () => {
        packSelect.value = customPackId;
        packSelect.dispatchEvent(new Event('change', { bubbles: true }));
      });

      // 玩家名帖與捏臉預覽皆應切換至 customPackId，且原眼珠 circle[fill="#123456"] 必須完全被取代（數量 = 0）
      const allBusts = Array.from(container.querySelectorAll('[data-testid="paper-doll-bust"]'));
      expect(allBusts.length).toBeGreaterThanOrEqual(2);
      for (const bust of allBusts) {
        expect(bust.getAttribute('data-pack-id')).toBe(customPackId);
        expect(bust.querySelectorAll('image[data-layer="eyes"]').length).toBe(1);
        expect(bust.querySelectorAll('circle[fill="#123456"]').length).toBe(0);
        // 確認 backHair 確實排在 face 之前
        const orderedLayers = Array.from(bust.querySelectorAll('[data-layer]')).map((el) =>
          el.getAttribute('data-layer')
        );
        expect(orderedLayers.indexOf('backHair')).toBeGreaterThanOrEqual(0);
        expect(orderedLayers.indexOf('face')).toBeGreaterThan(orderedLayers.indexOf('backHair'));
      }

      // 切回預設素材包：自訂 eyes 圖層消失，原眼珠 circle[fill="#123456"] 恢復為 2 個
      await act(async () => {
        packSelect.value = 'default-svg-procedural';
        packSelect.dispatchEvent(new Event('change', { bubbles: true }));
      });
      const bustsAfterRevert = Array.from(container.querySelectorAll('[data-testid="paper-doll-bust"]'));
      for (const bust of bustsAfterRevert) {
        expect(bust.getAttribute('data-pack-id')).toBe('default-svg-procedural');
        expect(bust.querySelectorAll('image[data-layer="eyes"]').length).toBe(0);
        expect(bust.querySelectorAll('circle[fill="#123456"]').length).toBe(2);
      }

      // P1-R2：僅替換 headwear.female_headwear_2 時，保留後髮、移除舊金簪端點 circle[cx="68"][cy="21"]，切回預設恢復
      const headwearPackId = 'qa-headwear-only-pack';
      registerPaperDollAssetPack({
        packId: headwearPackId,
        name: 'QA 獨立頭飾測試包',
        version: '1.0.0',
        layers: {
          headwear: {
            female_headwear_2: {
              slotId: 'female_headwear_2',
              label: '自訂玉簪',
              assetUrl: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg"/>',
            },
          },
        },
      });
      try {
        // 先確認預設狀態有舊金簪端點
        const bustBeforeHw = container.querySelector('[data-testid="paper-doll-bust"]');
        expect(bustBeforeHw?.querySelectorAll('circle[cx="68"][cy="21"]').length).toBe(1);

        // 重開彈窗以載入新註冊素材包選項並切換
        await act(async () => {
          root.unmount();
        });
        root = createRoot(container);
        await act(async () => {
          root.render(<App />);
        });
        const customizeBtn2 = findButtonByText(container, '更名 / 捏臉');
        await act(async () => {
          customizeBtn2!.click();
        });
        const packSelect2 = container.querySelector('select[aria-label="選擇紙娃娃素材包"]') as HTMLSelectElement;
        await act(async () => {
          packSelect2.value = headwearPackId;
          packSelect2.dispatchEvent(new Event('change', { bubbles: true }));
        });
        const bustsWithHw = Array.from(container.querySelectorAll('[data-testid="paper-doll-bust"]'));
        for (const bust of bustsWithHw) {
          expect(bust.querySelectorAll('image[data-layer="headwear"]').length).toBe(1);
          expect(bust.querySelectorAll('g[data-layer="backHair"]').length).toBe(1);
          expect(bust.querySelectorAll('circle[cx="68"][cy="21"]').length).toBe(0);
        }

        // 切回預設，舊金簪端點恢復為 1
        await act(async () => {
          packSelect2.value = 'default-svg-procedural';
          packSelect2.dispatchEvent(new Event('change', { bubbles: true }));
        });
        const bustsRevertHw = Array.from(container.querySelectorAll('[data-testid="paper-doll-bust"]'));
        for (const bust of bustsRevertHw) {
          expect(bust.querySelectorAll('image[data-layer="headwear"]').length).toBe(0);
          expect(bust.querySelectorAll('circle[cx="68"][cy="21"]').length).toBe(1);
        }
      } finally {
        unregisterPaperDollAssetPack(headwearPackId);
      }
    } finally {
      unregisterPaperDollAssetPack(customPackId);
    }
  });

  it('[M25-M31 UI] 移除三界動態、標題改為「吃瓜手札」、手札人名可點擊開詳情、M30 結侶 0 精力與資格禁用', async () => {
    const state = createInitialGameState('試玩仙官');
    state.onboardingDone = true;
    state.socialEnergy = 0;
    const npcA = state.npcs[0];
    npcA.immortalStatus = '在位仙官';
    state.player.relations[npcA.id].affection = 50; // 未達 70
    state.chronicle.unshift({
      id: 'log_m28_click',
      year: 1,
      month: 1,
      day: 2,
      category: '八卦',
      title: `雲階偶遇・${npcA.name}`,
      content: `有人看見【${npcA.name}】在雲海亭獨坐品茶。`,
      involvedIds: [npcA.id],
    });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(createSaveEnvelope(state, null)));

    await act(async () => {
      root.render(<App />);
    });

    // M25：不應再有獨立「三界動態」分頁按鈕
    expect(findButtonByText(container, '三界動態')).toBeUndefined();
    // M26：標題為「吃瓜手札」，不含「《司命簿》吃瓜手札」
    expect(container.textContent).toContain('吃瓜手札');
    expect(container.textContent).not.toContain('《司命簿》吃瓜手札');

    // M28：點擊手札中已知 NPC 人名按鈕，直接開啟共用人物詳情彈窗（0 日 0 精力）
    const npcLinkBtn = container.querySelector(`button[data-npc-link="${npcA.id}"]`) as HTMLButtonElement | null;
    expect(npcLinkBtn).not.toBeNull();
    await act(async () => {
      npcLinkBtn!.click();
    });
    expect(container.textContent).toContain(`${npcA.name}・人物詳情`);

    // M30：好感 50 未達 70 時「結為道侶」必須為 disabled
    const confessBtn = findButtonByText(container, '結為道侶') as HTMLButtonElement | undefined;
    expect(confessBtn).toBeDefined();
    expect(confessBtn?.disabled).toBe(true);
    expect(confessBtn?.textContent).not.toContain('-1 精力');
  });

  it('[CODEX-QA P1-R3] 合併情報（worldV2.intels）遮蔽未識參與者姓名且不揭露關係真值，只看收藏亦適用', async () => {
    const state = createInitialGameState('情報遮蔽驗證');
    state.onboardingDone = true;
    const knownNpc = state.npcs[0];
    const unknownLifeId = 'life_unknown_b';
    state.knownLifeIds = [knownNpc.id];
    if (state.worldV2) {
      const templateLife = Object.values(state.worldV2.registry.lives)[0];
      state.worldV2.registry.lives[unknownLifeId] = {
        ...templateLife,
        lifeId: unknownLifeId,
        soulId: 'soul_unknown_b',
        name: '未識乙（凡世）',
      };
      state.worldV2.events.push({
        id: 'evt_r3_mixed',
        month: 2,
        templateId: 'evt_social_bond',
        parties: [knownNpc.id, unknownLifeId],
        severity: '日常',
        visibility: '公開',
        outcome: '結交同道',
        summary: `${knownNpc.name}與未識乙（凡世）飲茶。`,
      });
      state.worldV2.intels.push({
        id: 'intel_r3_mixed',
        month: 2,
        eventRef: 'evt_r3_mixed',
        channel: '仙友閒談',
        credibility: '已證實',
        heat: 30,
        scope: '公開',
        knownBy: [knownNpc.id],
        summary: `${knownNpc.name}與未識乙（凡世）近來往來密切，已成好友。`,
      });
      state.watchlist = {
        lifeIds: [],
        pairKeys: [],
        trackedEventIds: [],
        favoriteIntelIds: ['intel_r3_mixed'],
      };
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(createSaveEnvelope(state, null)));

    await act(async () => {
      root.render(<App />);
    });

    // 一般顯示不曝光未識人物姓名與「已成好友」
    expect(container.textContent).not.toContain('未識乙（凡世）');
    expect(container.textContent).not.toContain('已成好友');
    expect(container.textContent).toContain('某位陌生仙友');

    // 點擊「只看收藏」後同樣遮蔽
    const favFilterBtn = findButtonByText(container, '只看收藏');
    expect(favFilterBtn).toBeDefined();
    await act(async () => {
      favFilterBtn!.click();
    });
    expect(container.textContent).not.toContain('未識乙（凡世）');
    expect(container.textContent).toContain('某位陌生仙友');
  });
});
