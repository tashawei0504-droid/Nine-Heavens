# 任務清單
- [x] Q01–Q26 設計問答確認。
- [x] 專案 npm 名稱修正為 nine-heavens。
- [x] 整理共用開發文件（PR #1 `docs/game-design-v1` 已快進合併至 `main`）。
- [x] Phase 0：Antigravity 盤點本機狀態、執行 `npm test` 與 `npm run build` 基準驗證。
- [x] Phase 0：驗證 Supabase `public.game_saves` RLS 權限（4 條 `authenticated` policy 皆限定 `auth.uid() = user_id`），確認僅使用前端 publishable key。
- [x] Phase 0：修正 `PHASE0_AUDIT.md` 全部 P0 存檔安全問題（登入讀取／上傳競態鎖定、`loadCloudSave` 錯誤區分、雲端衝突選擇彈窗、本機壞檔原始備份保護、JSON 匯出／匯入、存檔版本號與 v0→v1 遷移、強制淨化 `aiSettings.apiKey` 並依 Q20 移除外部 AI API 入口）。
- [ ] Phase 0 殘餘線上人工驗證：於部署網站 https://nine-heavens.vercel.app/ 以測試帳號實測雲端衝突選擇與重新整理流程。
- [ ] Phase 1：依 `ROADMAP.md` 拆小任務，建立人物（靈魂ID／人生ID）、六維單向情感、十二維人格與多重客觀關係基礎結構。
- [ ] 後續階段依 ROADMAP.md，不同 AI 不得同時修改同一核心檔案而不協調。
