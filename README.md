# ForgeRhythm 打擊紀錄

收 ForgeRhythm App（Mediapipe 專案）節奏循環模式上傳的每一擊，並提供報表頁。

## 線上版（GitHub Pages）

https://careyyu34.github.io/ForgeRhythmReport/

只有報表頁，沒有伺服器：按「載入檔案」選 `data.jsonl`，資料只在瀏覽器裡讀，不會上傳。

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

## 看學校伺服器上的資料

App 放在學校伺服器（例如 https://imuse.ncnu.edu.tw/ForgeRhythm/）時，會自動改送到同網站的 `/forge-api/data`，截圖直接內嵌在 `data.jsonl` 裡（每張約 27KB）。

1. 用 FileZilla 下載 `/home/hychen/forge-api/data.jsonl`
2. 二選一：
   - 開報表頁（`node server.js` 或直接開 `index.html`），按「載入檔案」選它
   - 或放到這裡的 `data/data.jsonl`（先備份本機的），再 `node server.js`
