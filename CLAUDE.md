# CLAUDE.md

## 專案概述

**Flower Shop E-Commerce** — 花店電商後端，使用 Node.js + Express + SQLite 構建，提供完整的商品瀏覽、購物車、訂單管理與管理員後台 API，並附 EJS 伺服器端渲染前端頁面。

## 常用指令

```bash
# 開發（僅啟動伺服器，不編譯 CSS）
npm run dev:server

# 開發（監聽 CSS 變動，需另開終端）
npm run dev:css

# 生產啟動（先編譯 CSS 再啟動）
npm start

# 執行測試（所有測試依序執行）
npm test

# 產生 OpenAPI 規格檔
npm run openapi

# 單獨編譯 CSS（minified）
npm run css:build
```

## 關鍵規則

- **統一回應格式**：所有 API 回應必須符合 `{ data, error, message }` 結構，不可直接回傳裸資料物件。
- **購物車雙模式認證**：`/api/cart` 使用 `dualAuth` 函式，先嘗試 Bearer Token，若無則退回 `X-Session-Id` header（guest 模式）；若 Bearer Token 存在但無效，直接回傳 401，不退回 guest 模式。
- **訂單建立為原子事務**：建立訂單時，insert order → insert order_items → 扣庫存 → 清空購物車，四個操作包在同一個 `better-sqlite3` transaction 內，任一失敗整體 rollback。
- **price 欄位單位為整數**：資料庫 `products.price` 與 `order_items.product_price` 儲存整數（例如 1680 代表 NT$1,680），前端顯示時直接使用，無需換算。
- **功能開發使用 docs/plans/ 記錄計畫；完成後移至 docs/plans/archive/**。

## 詳細文件

- [./docs/README.md](./docs/README.md) — 項目介紹、快速開始、技術棧
- [./docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — 架構、目錄結構、資料流
- [./docs/DEVELOPMENT.md](./docs/DEVELOPMENT.md) — 開發規範、命名規則、計畫歸檔流程
- [./docs/FEATURES.md](./docs/FEATURES.md) — 功能列表與完成狀態
- [./docs/TESTING.md](./docs/TESTING.md) — 測試規範與指南
- [./docs/CHANGELOG.md](./docs/CHANGELOG.md) — 更新日誌
