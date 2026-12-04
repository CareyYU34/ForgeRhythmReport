# ForgeRhythm 打擊紀錄

收 ForgeRhythm App（Mediapipe 專案）節奏循環模式上傳的每一擊，並提供報表頁。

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
