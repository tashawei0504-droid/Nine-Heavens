# Phase 0 現況盤點
盤點基準：main 95032ddd2172ce93615b5c69355f871097633456。已直接閱讀 package.json、game.ts、generator.ts、simulation.ts、narrativeProvider.ts、App.tsx 的存檔與介面入口、supabase.ts、.gitignore。此為靜態原始碼審查，不是執行測試。
## 可保留
- Vite/React/TypeScript、SVG 外觀基因、六地點探索入口、人物名冊基礎、每月推進、八卦紀錄與本地對話模板。
- Supabase 未設定時 client 為 null，本機存檔不依賴登入。
## 優先缺口
|項目|現況|後續|
|---|---|---|
|開局|司命閣小仙官、3 AP、12 NPC|新飛升無品；10 AP 與100 NPC 待測|
|情感|單好感＋單標籤|六維單向、多重客觀關係|
|歷劫|每月隨機下凡／歸位，未見獨立人生|靈魂／人生／歷劫ID、連續節點|
|歷史|八卦最多150則、人物生平20則|重要歷史永久保存、日常摘要|
|世界種子|Math.random、Date.now|可重現 RNG 與穩定識別|
|任務|通用靈圃、煉丹、宗門|改為部門業務|
|敘事|本地模板及可選外部 API|首版取消外部 API 路徑與設定入口|
|存檔|單一 localStorage key，直接 JSON.parse cast|驗證、版本、備份、遷移|
|雲端|單用戶單檔 upsert|讀取錯誤與無資料區分、衝突選擇|
## P0 存檔安全問題
1. App.tsx 登入讀取與防抖上傳效果可同時啟動；若讀取較慢，可能先上傳本機舊資料。必須先完成讀取及衝突處理，再開放上傳。
2. loadCloudSave 在查詢錯誤與無存檔時皆回 null，App 可能將讀取失敗當成無存檔並寫入。改為明確結果型別。
3. 本機解析失敗時直接初始化，隨後自動儲存可能覆寫原始壞檔。先保留原始內容並提示。
4. aiSettings.apiKey 屬於 GameState，現行本機 JSON 與雲端 save_data 可能含使用者填入的金鑰；後續移除該欄位的持久化與外部呼叫。若曾填入金鑰，需檢查既有存檔並考慮輪替，不得將金鑰輸出至日誌。
5. Supabase RLS、資料表及部署環境尚未驗證。只能使用前端 publishable key，不能將 service role key 置入 VITE_ 變數。核對登入者只能讀寫自己的存檔。
## 待驗收
- Antigravity 本機先確認 git status，備份代表性存檔（不提交私人資料），執行 npm ci、npm run build。package.json 尚無 test script；新增測試需另規劃。
- 驗證 Vercel 公開頁、重新整理、本機存檔、未登入流程；雲端同步需在測試帳號與測試資料中驗證。
- 暫不改 App.tsx 或遊戲資料，先落實存檔防護再進入 Phase 1。
- 未確認本機未提交修改、實際建置、Vercel 狀態與 Supabase RLS；不得標為通過。
