# CHANGELOG

本檔案記錄專案的版本更新歷程，格式參考 [Keep a Changelog](https://keepachangelog.com/zh-TW/1.0.0/)。

---

## [1.1.0] — 2026-04-19

### 新增

- **ECPay AIO 金流串接**：整合綠界全方位金流（測試環境），支援信用卡、ATM、超商代碼/條碼三種付款方式
- **金流路由模組**（`src/routes/paymentRoutes.js`）：
  - `GET /payment/params/:orderId` — 回傳 AIO 表單參數 JSON，供前端動態 submit form 跳轉綠界
  - `POST /payment/result` — OrderResultURL handler，驗證 CheckMacValue 並依 RtnCode 更新訂單狀態
  - `POST /payment/notify` — ReturnURL stub（localhost 無法接收 S2S，固定回應 `1|OK`）
  - `GET /payment/query/:orderId` — 主動呼叫 QueryTradeInfo V5，供 ATM/CVS 用戶手動確認付款狀態
- **ECPay 服務層**（`src/services/ecpayService.js`）：CheckMacValue SHA256 計算與 timing-safe 驗證、MerchantTradeNo 轉換（去連字號）、UTC+8 日期格式化、QueryTradeInfo API 呼叫
- **付款結果頁**（`views/pages/payment-result.ejs`）：支援成功、ATM 待繳、CVS 待繳、失敗四種狀態；ATM/CVS 狀態含「查詢付款狀態」按鈕
- **資料庫 migration**：`orders` 表新增 `ecpay_trade_no`、`payment_type` 欄位（`migrateDatabase()` 以 try-catch ALTER TABLE 補入）

### 修改

- **訂單詳情頁**（`views/pages/order-detail.ejs` + `public/js/pages/order-detail.js`）：移除模擬付款按鈕，改為「前往付款」按鈕，呼叫 `/payment/params/:orderId` 取得參數後動態建立 form 並 submit 跳轉綠界
- **`app.js`**：掛載 `/payment` 路由（位於 `/api/orders` 之後、頁面路由之前）
- **`src/database.js`**：`initializeDatabase()` 末尾呼叫 `migrateDatabase()` 補充欄位

---

## [1.0.0] — 2026-04-19

### 新增

- **使用者認證模組**：註冊（`POST /api/auth/register`）、登入（`POST /api/auth/login`）、個人資料（`GET /api/auth/profile`）
- **JWT 認證機制**：HS256 算法，7 天有效期，Payload 含 `{ userId, email, role }`
- **商品公開 API**：列表（支援 `page` / `limit` 分頁）、單一詳情
- **管理員商品 CRUD**：新增、更新、刪除（含 pending 訂單保護）
- **購物車雙模式**：支援 Bearer JWT（登入用戶）與 X-Session-Id（訪客）兩種認證模式，購物車操作包含加入（重複商品累加）、更新數量、刪除
- **訂單管理**：建立訂單（原子事務：建立 → 快照 → 扣庫存 → 清購物車）、列表查詢、詳情查詢、模擬付款（success/fail）
- **管理員訂單查詢**：全訂單列表（支援 status 篩選）、詳情（含使用者資訊）
- **前台 EJS 頁面**：首頁、商品詳情、購物車、結帳、登入、訂單歷史、訂單詳情
- **後台 EJS 頁面**：商品管理、訂單管理
- **SQLite 資料庫**：5 張表（users, products, cart_items, orders, order_items），WAL 模式，外鍵約束
- **種子資料**：1 位管理員、8 款花卉商品
- **Tailwind CSS**：前台樣式框架
- **OpenAPI 文件**：swagger-jsdoc 整合，`npm run openapi` 輸出 `openapi.json`
- **Vitest 測試套件**：6 個測試檔案，覆蓋所有 API 端點的主要情境與錯誤情境
- **全域錯誤處理**：統一 `{ data, error, message }` 回應格式，中文錯誤訊息
- **環境變數**：預留 ECPay 綠界金流設定（尚未串接）

---

## 未來計畫

- [ ] 商品搜尋 / 分類功能
- [ ] 訂單取消機制（庫存歸還）
- [ ] 使用者評論功能
- [ ] 電子郵件通知（訂單確認、付款成功）
- [ ] 資料庫遷移工具引入
