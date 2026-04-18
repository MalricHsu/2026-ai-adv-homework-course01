# Flower Shop E-Commerce — 項目介紹

花店電商平台後端，提供完整的商品瀏覽、購物車、訂單管理功能，以及管理員後台。同時包含 EJS 伺服器端渲染的前端頁面。

## 技術棧

| 類別 | 技術 | 版本 |
|------|------|------|
| 執行環境 | Node.js | ≥ 18 |
| Web 框架 | Express | ~4.16.1 |
| 資料庫 | SQLite (better-sqlite3) | ^12.8.0 |
| 認證 | JSON Web Token (jsonwebtoken) | ^9.0.2 |
| 密碼雜湊 | bcrypt | ^6.0.0 |
| 模板引擎 | EJS | ^5.0.1 |
| CSS 框架 | Tailwind CSS | ^4.2.2 |
| 測試框架 | Vitest + supertest | ^2.1.9 / ^7.2.2 |
| API 文件 | swagger-jsdoc (OpenAPI 3.0) | ^6.2.8 |
| 其他 | cors、dotenv、uuid | — |

## 快速開始

```bash
# 1. 複製環境變數範本
cp .env.example .env

# 2. 編輯 .env，至少填入 JWT_SECRET
#    ADMIN_EMAIL / ADMIN_PASSWORD 為種子資料的管理員帳號
vim .env

# 3. 安裝依賴
npm install

# 4a. 開發模式（伺服器 + CSS 需分兩個終端）
npm run dev:server   # 終端 1：啟動 Express
npm run dev:css      # 終端 2：監聽 Tailwind CSS 變動

# 4b. 生產模式（先建 CSS 再啟動）
npm start

# 5. 執行測試
npm test

# 6. 產生 OpenAPI 規格（輸出 openapi.json）
npm run openapi
```

伺服器預設監聽 `http://localhost:3001`（可在 `server.js` 修改 port）。

## 常用指令表

| 指令 | 說明 |
|------|------|
| `npm start` | 編譯 CSS 後啟動生產伺服器 |
| `npm run dev:server` | 啟動開發伺服器（不編譯 CSS） |
| `npm run dev:css` | 監聽 CSS 變動（需另開終端） |
| `npm run css:build` | 一次性編譯並壓縮 Tailwind CSS |
| `npm test` | 執行所有測試（依序） |
| `npm run openapi` | 輸出 `openapi.json` API 規格檔 |

## 預設帳號

資料庫初始化時自動建立管理員帳號（來自 `.env`）：

| 欄位 | 預設值 |
|------|--------|
| Email | `admin@hexschool.com` |
| Password | `12345678` |
| 角色 | `admin` |

## 文件索引

| 文件 | 說明 |
|------|------|
| [ARCHITECTURE.md](./ARCHITECTURE.md) | 架構、目錄結構、API 路由表、資料庫 schema |
| [DEVELOPMENT.md](./DEVELOPMENT.md) | 開發規範、命名規則、新增功能流程 |
| [FEATURES.md](./FEATURES.md) | 功能清單與完成狀態、行為描述 |
| [TESTING.md](./TESTING.md) | 測試規範、執行順序、撰寫新測試指南 |
| [CHANGELOG.md](./CHANGELOG.md) | 版本更新日誌 |
| [plans/](./plans/) | 進行中的開發計畫 |
| [plans/archive/](./plans/archive/) | 已完成計畫歸檔 |
