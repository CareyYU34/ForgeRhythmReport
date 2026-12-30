# ForgeRhythm 打擊紀錄

收 ForgeRhythm App（Mediapipe 專案）上傳的每一擊（App 0.7.0 起節奏循環、對應打法、歌曲都記，用 mode 事件標出每段是什麼功能），並提供報表頁。

## 線上版（GitHub Pages）

https://careyyu34.github.io/ForgeRhythmReport/

只有報表頁，沒有伺服器：按「載入檔案」選 `data.jsonl`，資料只在瀏覽器裡讀，不會上傳。

讀學校資料：第一次用 `https://careyyu34.github.io/ForgeRhythmReport/#key=<密鑰>` 開，或按「讀取學校資料」輸入密鑰。
密鑰只存在那台電腦的瀏覽器，之後打開就自動讀。**密鑰不要寫進 repo**（repo 是公開的，資料裡有人臉截圖）。
需要學校後端對 `https://careyyu34.github.io` 開放跨網域讀取（CORS），否則會顯示「讀不到學校資料」。

App 開在哪裡、資料在哪裡：

| App 開在 | 資料存在 | 報表怎麼讀 |
|---|---|---|
| 本機 localhost | 本機 `data/`（`node server.js`） | 開 http://localhost:8787 自動讀 |
| 學校 imuse.ncnu.edu.tw | 學校 `data.jsonl` | 線上版自動讀（要密鑰） |
| GitHub Pages（careyyu34.github.io/ForgeRhythm/） | 玩家那台電腦的瀏覽器 | App 設定面板「匯出打擊紀錄」→ 報表「載入檔案」 |

「載入檔案」是加在自動讀到的資料上（可一次選多個），不會取代；同一個檔重複載入只算一次。

## 防止密鑰、玩家資料進 repo

repo 是公開的。`.githooks/` 會擋下含密鑰（`.git/forbidden-secrets` 裡的值、`key=…`、`X-Forge-Key`）或玩家資料（`data/`、`.jsonl`、截圖）的 commit。
新 clone 的電腦要啟用一次，並自己建 `.git/forbidden-secrets`（一行一個密鑰，這個檔不會被 commit）：

```
git config core.hooksPath .githooks
```

## 本地執行

```
node server.js
```

- 報表頁：http://localhost:8787
- 資料存在 `data/data.jsonl`（一行一個事件，伺服器加上 `time`）
- 截圖存在 `data/snapshots/`（有人臉，別隨便分享出去）
- 改埠號：`PORT=9000 node server.js`，App 端 `src/grooveMode/hitReporter.js` 的 `REPORT_TUNING.URL` 也要一起改
- 預設只聽本機（127.0.0.1）；要讓區網其他裝置連，設 `HOST=0.0.0.0`

## 路由

| 方法 | 路徑 | 說明 |
|---|---|---|
| GET | `/` | 報表頁 |
| GET | `/api/data` | 全部紀錄（`?download` 下載成檔案） |
| POST | `/api/ingest` | App 上傳，純文字、一行一個 JSON 事件 |
| POST | `/api/snapshot` | App 上傳截圖（第一擊、歸零後、log 結束各一張），存到 `data/snapshots/` |
| GET | `/snapshots/<檔名>` | 截圖檔 |

事件格式見報表頁最下方「資料格式」。

## 打擊偵測資料（App 0.4.28 起）

除了打在譜上的每一擊（`hits`），App 也記「每一下打擊的過程」，用來之後調 poseEngine 的動態門檻：

- `strikes`：每一下往大腿打（手）或膝蓋明顯下落（膝），有響、沒響都記。附當時的動態門檻（PF_HIT、判定線、速度門檻、膝蓋 windowDropHit…）、沒響的原因、以及 PF／手速（膝：下落量）的過程軌跡。App 0.7.2 起軌跡逐幀帶下擊段峰值手速、速度門檻與各觸發條件有沒有達標（PF 到線／手速夠／不在冷卻／已武裝），報表有可縮放的各部位時間軸（逐幀曲線依卡點上色、逐幀的當下判定線；沒有逐幀資料的 log 不畫），點開單一下擊看曲線依卡點上色與逐幀數值表。App 0.7.3 起膝蓋觸發關著時也記膝蓋（off: true，模擬「開著會不會響」）。
- `adapt`：adaptiveMonitor 與校準調整門檻時的訊息與調整後的門檻。
- `frames`（App 0.4.29 起）：每一幀的原始量（手的 PF、手速、判定線、是否武裝／觸發，膝蓋下落量；App 0.7.2 起加速度門檻與各條件逐項達標），不切段、不過濾，小幅度晃動也看得到。報表的各部位時間軸用它畫曲線，「下載分析資料」也有。

報表「單筆 log」點一列展開細項（再點一次，或在細項裡連點兩下收合），最下方的「打擊偵測與動態門檻」：各部位響率與沒響原因、逐幀 PF 對當下判定線的時間軸（點一下看那一下的完整過程）、門檻調整紀錄。

**下載分析資料**（頂列按鈕）：整理成一個 log 一個物件的 JSON（打擊、打擊過程、門檻調整、逐幀原始量），**不含已刪除的 log，也不含截圖**，可以直接拿去分析。

⚠ 學校後端（`/forge-api/data`）若只收特定事件，要加上 `strikes`、`adapt`、`frames` 三種，否則這些資料會被擋掉。

## 看學校伺服器上的資料

App 放在學校伺服器（例如 https://imuse.ncnu.edu.tw/ForgeRhythm/）時，會自動改送到同網站的 `/forge-api/data`，截圖直接內嵌在 `data.jsonl` 裡（每張約 27KB）。

1. 用 FileZilla 下載 `/home/hychen/forge-api/logs/data.jsonl`
2. 二選一：
   - 開報表頁（`node server.js` 或直接開 `index.html`），按「載入檔案」選它
   - 或放到這裡的 `data/data.jsonl`（先備份本機的），再 `node server.js`
