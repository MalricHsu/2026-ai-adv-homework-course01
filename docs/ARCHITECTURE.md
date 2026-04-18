# 架構文件 (ARCHITECTURE.md)

## 目錄結構

```
2026-ai-adv-homework-course01-main/
├── app.js                          # Express 應用主設定：middleware、路由掛載、錯誤處理
├── server.js                       # HTTP 伺服器啟動，設定 port
├── database.sqlite                 # SQLite 資料庫檔（執行時自動建立）
├── swagger-config.js               # swagger-jsdoc 設定，定義 OpenAPI info 與 securitySchemes
├── generate-openapi.js             # 執行後輸出 openapi.json
├── vitest.config.js                # 測試執行順序與 hook timeout 設定
├── .env / .env.example             # 環境變數（secrets 在 .env，不進版控）
│
├── src/
│   ├── database.js                 # 初始化 SQLite、建表、種子資料，匯出 db 實例
│   ├── middleware/
│   │   ├── authMiddleware.js       # 驗證 Bearer JWT，掛 req.user
│   │   ├── adminMiddleware.js      # 確認 req.user.role === 'admin'
│   │   ├── sessionMiddleware.js    # 從 X-Session-Id header 掛 req.sessionId
│   │   └── errorHandler.js        # 全域錯誤攔截，回傳安全的 JSON 錯誤訊息
│   ├── routes/
│   │   ├── authRoutes.js           # POST /register, POST /login, GET /profile
│   │   ├── productRoutes.js        # GET /products, GET /products/:id（公開）
│   │   ├── adminProductRoutes.js   # 管理員 CRUD /admin/products
│   │   ├── cartRoutes.js           # 購物車 CRUD，含雙模式認證（dualAuth）
│   │   ├── orderRoutes.js          # 使用者建立、查詢訂單（保留模擬付款供測試）
│   │   ├── adminOrderRoutes.js     # 管理員查詢所有訂單
│   │   ├── paymentRoutes.js        # 綠界 AIO 金流：取得表單參數、接收付款結果、主動查詢
│   │   └── pageRoutes.js           # EJS 頁面路由（前台 + 後台）
│   └── services/
│       └── ecpayService.js         # ECPay 加密（CheckMacValue SHA256）、建立付款參數、QueryTradeInfo
│
├── views/
│   ├── layouts/
│   │   ├── front.ejs               # 前台共用 layout（含 head、header、footer）
│   │   └── admin.ejs               # 後台共用 layout（含 sidebar）
│   ├── partials/
│   │   ├── head.ejs                # <head> 標籤，引入 CSS
│   │   ├── header.ejs              # 前台頂部導覽列
│   │   ├── admin-header.ejs        # 後台頂部列
│   │   ├── admin-sidebar.ejs       # 後台左側導覽
│   │   ├── footer.ejs              # 前台頁尾
│   │   └── notification.ejs        # Toast 通知 HTML 結構
│   └── pages/
│       ├── index.ejs               # 首頁（商品列表）
│       ├── product-detail.ejs      # 商品詳情
│       ├── cart.ejs                # 購物車
│       ├── checkout.ejs            # 結帳表單
│       ├── login.ejs               # 登入 / 註冊
│       ├── orders.ejs              # 訂單歷史
│       ├── order-detail.ejs        # 訂單詳情（「前往付款」按鈕跳轉綠界）
│       ├── payment-result.ejs      # 付款結果頁（成功 / ATM 待繳 / CVS 待繳 / 失敗）
│       ├── 404.ejs                 # 404 錯誤頁
│       └── admin/
│           ├── products.ejs        # 後台商品管理
│           └── orders.ejs          # 後台訂單管理
│
├── public/
│   ├── css/
│   │   ├── input.css               # Tailwind CSS 入口
│   │   └── output.css              # 編譯後 CSS（gitignored）
│   ├── stylesheets/
│   │   └── style.css               # 額外自訂樣式
│   └── js/
│       ├── api.js                  # 封裝 fetch 呼叫 API 的通用函式
│       ├── auth.js                 # 讀寫 localStorage token、登出
│       ├── notification.js         # Toast 通知顯示邏輯
│       ├── header-init.js          # 頂部導覽列初始化（購物車數量等）
│       └── pages/
│           ├── index.js            # 首頁：分頁載入商品
│           ├── product-detail.js   # 商品詳情：加入購物車
│           ├── cart.js             # 購物車：更新數量、移除
│           ├── checkout.js         # 結帳：送出訂單
│           ├── login.js            # 登入 / 註冊表單處理
│           ├── orders.js           # 訂單列表載入
│           ├── order-detail.js     # 訂單詳情：呼叫 /payment/params 取得參數後動態 submit form
│           ├── admin-products.js   # 後台商品 CRUD 操作
│           └── admin-orders.js     # 後台訂單查詢
│
└── tests/
    ├── setup.js                    # 共用工具：getAdminToken()、registerUser()
    ├── auth.test.js
    ├── products.test.js
    ├── cart.test.js
    ├── orders.test.js
    ├── adminProducts.test.js
    └── adminOrders.test.js
```

---

## 啟動流程

```
node server.js
  └─ require('./app')
       ├─ dotenv.config()            ← 載入 .env
       ├─ require('./src/database')  ← 建立 / 開啟 database.sqlite
       │    ├─ CREATE TABLE IF NOT EXISTS（5 張表）
       │    ├─ seedAdminUser()        ← 若 admin 不存在則 INSERT
       │    ├─ seedProducts()         ← 若 products 為空則 INSERT 8 筆
       │    └─ migrateDatabase()      ← ALTER TABLE 補欄位（try-catch 跳過已存在）
       ├─ 全域 middleware
       │    ├─ cors({ origin: FRONTEND_URL })
       │    ├─ express.json()
       │    ├─ express.urlencoded()
       │    └─ sessionMiddleware      ← 從 X-Session-Id header 掛 req.sessionId
       ├─ API 路由掛載（順序重要）
       │    ├─ /api/auth
       │    ├─ /api/admin/products    ← 必須在 /api/products 之前，避免 /admin 被吃掉
       │    ├─ /api/admin/orders
       │    ├─ /api/products
       │    ├─ /api/cart
       │    ├─ /api/orders
       │    └─ /payment               ← ECPay 付款路由（含 OrderResultURL，無 auth）
       ├─ 頁面路由 /
       ├─ 404 handler
       └─ errorHandler               ← 全域錯誤中介層（必須放最後）
  └─ app.listen(PORT)
```

---

## API 路由總覽表

### 認證路由 `/api/auth`

| 方法 | 路徑 | 認證 | 說明 |
|------|------|------|------|
| POST | `/api/auth/register` | 無 | 使用者註冊 |
| POST | `/api/auth/login` | 無 | 使用者登入，回傳 JWT |
| GET | `/api/auth/profile` | Bearer JWT | 取得目前登入使用者資料 |

### 商品路由 `/api/products`

| 方法 | 路徑 | 認證 | 說明 |
|------|------|------|------|
| GET | `/api/products` | 無 | 商品列表（支援分頁） |
| GET | `/api/products/:id` | 無 | 單一商品詳情 |

### 管理員商品路由 `/api/admin/products`

| 方法 | 路徑 | 認證 | 說明 |
|------|------|------|------|
| GET | `/api/admin/products` | Bearer + admin | 管理員商品列表 |
| POST | `/api/admin/products` | Bearer + admin | 新增商品 |
| PUT | `/api/admin/products/:id` | Bearer + admin | 更新商品（部分欄位） |
| DELETE | `/api/admin/products/:id` | Bearer + admin | 刪除商品（有 pending 訂單時回 409） |

### 購物車路由 `/api/cart`

| 方法 | 路徑 | 認證 | 說明 |
|------|------|------|------|
| GET | `/api/cart` | Bearer 或 X-Session-Id | 查看購物車 |
| POST | `/api/cart` | Bearer 或 X-Session-Id | 加入商品（重複商品累加數量） |
| PATCH | `/api/cart/:itemId` | Bearer 或 X-Session-Id | 更新商品數量 |
| DELETE | `/api/cart/:itemId` | Bearer 或 X-Session-Id | 移除購物車項目 |

### 訂單路由 `/api/orders`

| 方法 | 路徑 | 認證 | 說明 |
|------|------|------|------|
| POST | `/api/orders` | Bearer JWT | 從購物車建立訂單（原子事務） |
| GET | `/api/orders` | Bearer JWT | 查詢自己的訂單列表 |
| GET | `/api/orders/:id` | Bearer JWT | 查詢單筆訂單詳情（只能看自己的） |
| PATCH | `/api/orders/:id/pay` | Bearer JWT | 模擬付款（success → paid / fail → failed） |

### 管理員訂單路由 `/api/admin/orders`

| 方法 | 路徑 | 認證 | 說明 |
|------|------|------|------|
| GET | `/api/admin/orders` | Bearer + admin | 查詢所有訂單（支援 status 篩選） |
| GET | `/api/admin/orders/:id` | Bearer + admin | 查詢單筆訂單（含使用者資訊） |

### 金流路由 `/payment`

| 方法 | 路徑 | 認證 | 說明 |
|------|------|------|------|
| GET | `/payment/params/:orderId` | Bearer JWT | 回傳 ECPay AIO 表單參數（JSON），供前端動態 submit |
| POST | `/payment/result` | 無 | OrderResultURL：ECPay 付款結果瀏覽器重導向，驗證並更新訂單狀態 |
| POST | `/payment/notify` | 無 | ReturnURL stub：直接回應 `1\|OK`（localhost 無法接收 S2S） |
| GET | `/payment/query/:orderId` | Bearer JWT | 主動呼叫 QueryTradeInfo 確認付款狀態（ATM/CVS 用） |

### 頁面路由 `/`

| 路徑 | EJS 模板 | 說明 |
|------|----------|------|
| GET `/` | `pages/index.ejs` | 首頁（商品列表） |
| GET `/products/:id` | `pages/product-detail.ejs` | 商品詳情 |
| GET `/cart` | `pages/cart.ejs` | 購物車 |
| GET `/checkout` | `pages/checkout.ejs` | 結帳 |
| GET `/login` | `pages/login.ejs` | 登入 / 註冊 |
| GET `/orders` | `pages/orders.ejs` | 訂單歷史 |
| GET `/orders/:id` | `pages/order-detail.ejs` | 訂單詳情 |
| GET `/admin/products` | `pages/admin/products.ejs` | 後台商品管理 |
| GET `/admin/orders` | `pages/admin/orders.ejs` | 後台訂單管理 |

---

## 統一回應格式

所有 `/api/*` 路由必須回傳以下結構：

```json
{
  "data": {},
  "error": null,
  "message": "成功"
}
```

- **成功**：`data` 為實際資料，`error` 為 `null`
- **失敗**：`data` 為 `null`，`error` 為錯誤代碼字串，`message` 為中文說明

錯誤代碼範例：

| error 代碼 | HTTP 狀態碼 | 情境 |
|-----------|-------------|------|
| `UNAUTHORIZED` | 401 | 未登入或 token 無效 |
| `FORBIDDEN` | 403 | 權限不足（非 admin） |
| `NOT_FOUND` | 404 | 資源不存在 |
| `VALIDATION_ERROR` | 400 | 欄位格式或必填欄位缺失 |
| `CONFLICT` | 409 | 資源衝突（email 重複、商品有訂單） |
| `STOCK_INSUFFICIENT` | 400 | 庫存不足 |
| `CART_EMPTY` | 400 | 購物車為空時下訂單 |
| `INVALID_STATUS` | 400 | 訂單狀態不允許付款 |

---

## 認證與授權機制

### JWT 認證（authMiddleware.js）

- **傳輸方式**：`Authorization: Bearer <token>` HTTP header
- **簽名演算法**：HS256
- **密鑰**：`process.env.JWT_SECRET`
- **有效期**：7 天（`expiresIn: '7d'`，在 authRoutes.js 的 login 中設定）
- **Payload 欄位**：`{ userId, email, role }`
- **行為**：
  1. 解析 header，取出 token
  2. `jwt.verify(token, secret, { algorithms: ['HS256'] })`
  3. 從 DB 確認 userId 仍存在（防止帳號已刪除的 token 被使用）
  4. 掛載 `req.user = { userId, email, role }`
  5. 任何步驟失敗 → 回傳 401

### 管理員授權（adminMiddleware.js）

- 必須在 `authMiddleware` 之後使用
- 檢查 `req.user.role === 'admin'`
- 不符合 → 回傳 403

### 購物車雙模式認證（cartRoutes.js `dualAuth`）

```
請求進入
  ├─ 有 Authorization: Bearer <token>？
  │    ├─ token 有效 → req.user 掛載，繼續
  │    └─ token 無效 → 直接回 401（不退回 guest 模式）
  └─ 無 Bearer header
       ├─ 有 X-Session-Id（req.sessionId 存在）→ guest 模式，繼續
       └─ 無 → 回 401
```

`getOwnerCondition(req)` 依據 `req.user` 是否存在，決定 SQL WHERE 條件使用 `user_id` 還是 `session_id`。

### Session Middleware（sessionMiddleware.js）

- 在所有路由之前執行（全域掛載）
- 讀取 `X-Session-Id` header，賦值給 `req.sessionId`
- 若 header 不存在，`req.sessionId` 為 `undefined`
- 不做任何驗證（stateless，信任前端傳入的 session ID）

---

## 資料庫 Schema

資料庫引擎：SQLite，使用 `better-sqlite3` 同步 driver。  
WAL 模式啟用（`PRAGMA journal_mode = WAL`），外鍵約束啟用（`PRAGMA foreign_keys = ON`）。

### users 表

| 欄位 | 型別 | 約束 | 說明 |
|------|------|------|------|
| id | TEXT | PRIMARY KEY | UUID v4 |
| email | TEXT | UNIQUE NOT NULL | 使用者信箱 |
| password_hash | TEXT | NOT NULL | bcrypt 雜湊（10 rounds，測試環境用 1 round） |
| name | TEXT | NOT NULL | 顯示名稱 |
| role | TEXT | NOT NULL, CHECK IN ('user','admin') | 預設 'user' |
| created_at | TEXT | NOT NULL | ISO 8601 datetime，DB 預設 `datetime('now')` |

### products 表

| 欄位 | 型別 | 約束 | 說明 |
|------|------|------|------|
| id | TEXT | PRIMARY KEY | UUID v4 |
| name | TEXT | NOT NULL | 商品名稱 |
| description | TEXT | — | 商品描述 |
| price | INTEGER | NOT NULL, CHECK > 0 | 單價（整數，例如 1680） |
| stock | INTEGER | NOT NULL, CHECK >= 0 | 庫存數量，預設 0 |
| image_url | TEXT | — | 商品圖片 URL |
| created_at | TEXT | NOT NULL | 建立時間 |
| updated_at | TEXT | NOT NULL | 更新時間（需手動 UPDATE，DB 不自動更新） |

> **注意**：`updated_at` 無 DB 層觸發器，需在 UPDATE 語句中明確設定 `updated_at = datetime('now')`。

### cart_items 表

| 欄位 | 型別 | 約束 | 說明 |
|------|------|------|------|
| id | TEXT | PRIMARY KEY | UUID v4 |
| session_id | TEXT | — | Guest 模式使用（來自 X-Session-Id） |
| user_id | TEXT | FK → users(id) | 登入模式使用 |
| product_id | TEXT | NOT NULL, FK → products(id) | 關聯商品 |
| quantity | INTEGER | NOT NULL, CHECK > 0 | 數量，預設 1 |

> `session_id` 與 `user_id` 互斥，但 DB 層無強制約束，由應用層邏輯控制。

### orders 表

| 欄位 | 型別 | 約束 | 說明 |
|------|------|------|------|
| id | TEXT | PRIMARY KEY | UUID v4 |
| order_no | TEXT | UNIQUE NOT NULL | `ORD-YYYYMMDD-XXXXX` 格式 |
| user_id | TEXT | NOT NULL, FK → users(id) | 下訂使用者 |
| recipient_name | TEXT | NOT NULL | 收件人姓名 |
| recipient_email | TEXT | NOT NULL | 收件人信箱 |
| recipient_address | TEXT | NOT NULL | 收件地址 |
| total_amount | INTEGER | NOT NULL | 訂單總金額 |
| status | TEXT | NOT NULL, CHECK IN ('pending','paid','failed') | 預設 'pending' |
| ecpay_trade_no | TEXT | — | 綠界交易編號，付款成功後由 QueryTradeInfo 回填 |
| payment_type | TEXT | — | 付款方式（如 `Credit_CreditCard`），付款成功後回填 |
| created_at | TEXT | NOT NULL | 建立時間 |

> `ecpay_trade_no` 與 `payment_type` 為後續 migration 新增欄位（`migrateDatabase()` 以 try-catch ALTER TABLE 補入）。

### order_items 表

| 欄位 | 型別 | 約束 | 說明 |
|------|------|------|------|
| id | TEXT | PRIMARY KEY | UUID v4 |
| order_id | TEXT | NOT NULL, FK → orders(id) | 關聯訂單 |
| product_id | TEXT | NOT NULL, FK → products(id) | 關聯商品（保留參照，允許商品刪除後仍查詢） |
| product_name | TEXT | NOT NULL | 下訂時商品名稱快照 |
| product_price | INTEGER | NOT NULL | 下訂時商品單價快照 |
| quantity | INTEGER | NOT NULL | 購買數量 |

> `product_name` 和 `product_price` 是快照設計：即使日後商品改價或刪除，訂單記錄仍保有原始數據。

---

## 資料流

### 下訂單流程

```
前端 POST /api/orders
  └─ authMiddleware          ← 驗證 Bearer JWT
  └─ orderRoutes POST /
       ├─ 驗證必填欄位（recipientName, recipientEmail, recipientAddress）
       ├─ 驗證 email 格式（/^[^\s@]+@[^\s@]+\.[^\s@]+$/）
       ├─ SELECT cart_items JOIN products WHERE user_id = ?
       ├─ 若購物車為空 → 400 CART_EMPTY
       ├─ 篩選 quantity > product.stock 的項目 → 400 STOCK_INSUFFICIENT
       ├─ 計算 totalAmount = Σ(price × quantity)
       ├─ 產生 orderId（UUID）、orderNo（ORD-YYYYMMDD-5碼隨機大寫）
       └─ db.transaction()
            ├─ INSERT INTO orders
            ├─ for each cartItem:
            │    ├─ INSERT INTO order_items（含 name/price 快照）
            │    └─ UPDATE products SET stock = stock - quantity
            └─ DELETE FROM cart_items WHERE user_id = ?
  └─ 回傳 201 { id, order_no, total_amount, status:'pending', items, created_at }
```

### 購物車加入商品流程

```
前端 POST /api/cart
  └─ dualAuth（Bearer 或 X-Session-Id）
  └─ cartRoutes POST /
       ├─ 驗證 productId、quantity（正整數）
       ├─ SELECT product WHERE id = productId
       ├─ 若商品不存在 → 404
       ├─ getOwnerCondition → { field: 'user_id'|'session_id', value }
       ├─ SELECT cart_items WHERE product_id = ? AND {owner}
       ├─ 若已存在：
       │    ├─ newQty = existingQty + qty
       │    ├─ 若 newQty > stock → 400 STOCK_INSUFFICIENT
       │    └─ UPDATE cart_items SET quantity = newQty
       └─ 若不存在：
            ├─ 若 qty > stock → 400 STOCK_INSUFFICIENT
            └─ INSERT INTO cart_items
```

---

## 第三方整合

### ECPay 綠界金流

已串接綠界 AIO 全方位金流（測試環境）。不依賴官方 SDK，由 `src/services/ecpayService.js` 自行實作加密與 API 呼叫。

**環境變數（`.env`）：**

```
ECPAY_MERCHANT_ID=3002607
ECPAY_HASH_KEY=pwFHCqoQZGmho4w6
ECPAY_HASH_IV=EkRm7iFT261dpevs
ECPAY_ENV=staging
BASE_URL=http://localhost:3001
```

**付款流程：**

```
用戶點「前往付款」
  └─ 前端 GET /payment/params/:orderId（Bearer token）
       └─ 回傳 { checkoutUrl, formParams }（含 CheckMacValue SHA256）
  └─ 前端動態建立 <form method="POST" action=checkoutUrl>，submit 跳轉綠界
  └─ 綠界處理付款後，瀏覽器重導向 POST /payment/result（OrderResultURL）
       ├─ verifyCheckMacValue（timing-safe 比對）
       ├─ RtnCode='1'（信用卡）→ QueryTradeInfo 二次驗證 → 更新 status=paid/failed
       ├─ RtnCode='2'（ATM取號）→ 顯示虛擬帳號資訊，status 維持 pending
       ├─ RtnCode='10100073'（CVS取號）→ 顯示超商代碼，status 維持 pending
       └─ 其他 → 更新 status=failed
```

**核心實作（`src/services/ecpayService.js`）：**

- `ecpayUrlEncode(str)` — CMV 專用 URL encode（`encodeURIComponent` → `%20`→`+` → `toLowerCase` → .NET 字元還原）
- `buildCheckMacValue(params)` — SHA256，結果轉大寫
- `verifyCheckMacValue(params)` — `crypto.timingSafeEqual` 防 timing attack
- `getMerchantTradeNo(orderNo)` — 去除連字號，截至 20 字（`ORD-20260419-ABCDE` → `ORD20260419ABCDE`）
- `getMerchantTradeDate()` — UTC+8 格式 `YYYY/MM/DD HH:mm:ss`
- `buildAioFormParams(order, items)` — 組合 AIO 必填參數（`ChoosePayment=ALL`，`ItemName` 以 `#` 串接並截至 390 字元）
- `queryTradeInfo(merchantTradeNo)` — POST 至 ECPay QueryTradeInfo V5，解析 URL-encoded 回應

**localhost 限制說明：**

ReturnURL（S2S 回傳）在 localhost 無法被綠界伺服器呼叫，因此：
- `POST /payment/notify` 僅作為 stub，固定回應 `1|OK`
- 付款狀態以 `POST /payment/result`（OrderResultURL，瀏覽器重導向）為主要確認管道
- ATM/CVS 付款後需用戶手動點「查詢付款狀態」觸發 `GET /payment/query/:orderId`
