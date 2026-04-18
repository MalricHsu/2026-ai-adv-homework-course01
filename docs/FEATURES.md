# 功能清單與完成狀態 (FEATURES.md)

## 功能狀態總覽

| 功能模組 | 狀態 |
|----------|------|
| 使用者認證（註冊 / 登入 / 個人資料） | ✅ 完成 |
| 公開商品瀏覽（列表 / 詳情） | ✅ 完成 |
| 管理員商品管理（CRUD） | ✅ 完成 |
| 購物車（訪客 + 登入雙模式） | ✅ 完成 |
| 訂單管理（建立 / 查詢） | ✅ 完成 |
| 管理員訂單查詢 | ✅ 完成 |
| 前台 EJS 頁面 | ✅ 完成 |
| 後台 EJS 頁面 | ✅ 完成 |
| OpenAPI / Swagger 文件 | ✅ 完成 |
| 測試覆蓋（Vitest + supertest） | ✅ 完成 |
| 綠界金流（ECPay）AIO 真實串接 | ✅ 完成 |

---

## 1. 使用者認證

**狀態**：✅ 完成  
**路由檔**：`src/routes/authRoutes.js`

### 行為描述

#### POST `/api/auth/register` — 使用者註冊

**請求 Body**：

| 欄位 | 型別 | 必填 | 說明 |
|------|------|------|------|
| email | string | ✅ | 信箱，必須符合格式且唯一 |
| password | string | ✅ | 至少 6 字元 |
| name | string | ✅ | 顯示名稱 |

**業務邏輯**：
1. 驗證三個欄位都存在
2. 驗證 email 格式（正則 `/^[^\s@]+@[^\s@]+\.[^\s@]+$/`）
3. 驗證 password 長度 ≥ 6
4. 查詢是否有重複 email
5. `bcrypt.hashSync(password, 10)`（測試環境 saltRounds=1）
6. INSERT users，role 預設 'user'
7. 簽發 7 天 JWT

**回應**（201）：`{ user: { id, email, name, role }, token }`

**錯誤情境**：
- 缺少必填欄位 → 400 `VALIDATION_ERROR`
- email 格式錯誤 → 400 `VALIDATION_ERROR`
- 密碼少於 6 字元 → 400 `VALIDATION_ERROR`
- email 已存在 → 409 `CONFLICT`

---

#### POST `/api/auth/login` — 使用者登入

**請求 Body**：

| 欄位 | 型別 | 必填 |
|------|------|------|
| email | string | ✅ |
| password | string | ✅ |

**業務邏輯**：
1. 以 email 查詢使用者
2. `bcrypt.compareSync(password, password_hash)`
3. 任一步驟失敗 → 401（不分辨是 email 不存在還是密碼錯誤，統一錯誤訊息防資料洩漏）
4. 簽發 7 天 JWT（Payload：`{ userId, email, role }`）

**回應**（200）：`{ user: { id, email, name, role }, token }`

---

#### GET `/api/auth/profile` — 取得個人資料

**認證**：Bearer JWT 必要

**業務邏輯**：以 `req.user.userId` 查詢，若使用者已被刪除（token 仍有效但 DB 無記錄）→ 401

**回應**（200）：`{ id, email, name, role, created_at }`

---

## 2. 商品瀏覽（公開）

**狀態**：✅ 完成  
**路由檔**：`src/routes/productRoutes.js`

### 行為描述

#### GET `/api/products` — 商品列表

**查詢參數**：

| 參數 | 型別 | 預設值 | 限制 |
|------|------|--------|------|
| page | integer | 1 | — |
| limit | integer | 10 | 最大 100 |

**業務邏輯**：
- `OFFSET = (page - 1) * limit`
- 回傳 `{ products, pagination: { total, page, limit, totalPages } }`
- 不需認證

#### GET `/api/products/:id` — 商品詳情

**回應**（200）：單一商品物件（id, name, description, price, stock, image_url, created_at, updated_at）  
若 id 不存在 → 404 `NOT_FOUND`

---

## 3. 管理員商品管理

**狀態**：✅ 完成  
**路由檔**：`src/routes/adminProductRoutes.js`  
**認證**：Bearer JWT + admin 角色（authMiddleware + adminMiddleware）

### 行為描述

#### GET `/api/admin/products` — 管理員商品列表

與公開列表相同，但支援 `page`、`limit` 查詢參數，回傳含分頁資訊。

#### POST `/api/admin/products` — 新增商品

**請求 Body**：

| 欄位 | 型別 | 必填 | 說明 |
|------|------|------|------|
| name | string | ✅ | — |
| description | string | 選填 | — |
| price | integer | ✅ | 必須 > 0 |
| stock | integer | ✅ | 必須 >= 0 |
| image_url | string | 選填 | — |

**業務邏輯**：INSERT，`created_at` 和 `updated_at` 均設為 `datetime('now')`  
**回應**（201）：新建的商品物件（含 id, created_at, updated_at）

**錯誤**：name/price/stock 任一缺失 → 400；price ≤ 0 → 400；stock < 0 → 400

#### PUT `/api/admin/products/:id` — 更新商品

**請求 Body**：所有欄位均為選填（部分更新），同 POST 規則  
**業務邏輯**：以傳入欄位 patch，`updated_at` 更新為 `datetime('now')`  
**錯誤**：商品不存在 → 404；欄位驗證失敗 → 400

#### DELETE `/api/admin/products/:id` — 刪除商品

**業務邏輯**：
1. 查詢是否有 `status = 'pending'` 的訂單中含此商品（JOIN order_items + orders）
2. 若有 → 409 `CONFLICT`（訊息：「此商品有未完成的訂單，無法刪除」）
3. 若無 → DELETE

---

## 4. 購物車（雙模式）

**狀態**：✅ 完成  
**路由檔**：`src/routes/cartRoutes.js`  
**認證**：Bearer JWT 或 X-Session-Id（雙模式，見 ARCHITECTURE.md）

### 行為描述

#### GET `/api/cart` — 查看購物車

**回應**（200）：
```json
{
  "data": {
    "items": [
      {
        "id": "uuid",
        "product_id": "uuid",
        "quantity": 2,
        "product": { "name": "粉色玫瑰花束", "price": 1680, "stock": 28, "image_url": "..." }
      }
    ],
    "total": 3360
  }
}
```

`total` 為所有項目 `price × quantity` 的加總。

#### POST `/api/cart` — 加入商品

**請求 Body**：

| 欄位 | 型別 | 必填 | 說明 |
|------|------|------|------|
| productId | string | ✅ | 商品 UUID |
| quantity | integer | 選填（預設 1） | 必須 ≥ 1 |

**業務邏輯（重要）**：若此商品已在購物車中，**累加**數量（不是覆蓋）：
- `newQty = existingQty + quantity`
- 若 `newQty > product.stock` → 400 `STOCK_INSUFFICIENT`
- 若是新商品，檢查 `quantity > stock` → 400

**回應**（200）：`{ id, product_id, quantity }`（回傳最終數量，非增量）

#### PATCH `/api/cart/:itemId` — 更新數量

**請求 Body**：`{ quantity: integer }`（必填，≥ 1）  
**業務邏輯**：直接設定為新數量（非累加），驗證 `quantity ≤ product.stock`  
**錯誤**：項目不屬於當前使用者/session → 404

#### DELETE `/api/cart/:itemId` — 移除項目

**業務邏輯**：確認項目屬於當前使用者/session 後刪除  
**錯誤**：項目不屬於當前使用者/session → 404

---

## 5. 訂單管理

**狀態**：✅ 完成  
**路由檔**：`src/routes/orderRoutes.js`  
**認證**：Bearer JWT（僅限登入使用者，不支援 guest）

### 行為描述

#### POST `/api/orders` — 建立訂單

**請求 Body**：

| 欄位 | 型別 | 必填 |
|------|------|------|
| recipientName | string | ✅ |
| recipientEmail | string | ✅（需符合 email 格式） |
| recipientAddress | string | ✅ |

**業務邏輯（原子事務）**：
1. 驗證三個必填欄位
2. 驗證 recipientEmail 格式
3. 查詢使用者的購物車（僅 `user_id` 模式，不含 session 購物車）
4. 購物車為空 → 400 `CART_EMPTY`
5. 逐一檢查庫存（`quantity > product.stock`）→ 400 `STOCK_INSUFFICIENT`（錯誤訊息含商品名稱清單）
6. 計算 `totalAmount`
7. 產生 `orderNo`：`ORD-YYYYMMDD-XXXXX`（5 碼隨機大寫英數字，來自 UUID 前 5 碼）
8. **db.transaction()**：
   - INSERT orders（status='pending'）
   - INSERT order_items（含快照欄位 product_name, product_price）
   - UPDATE products stock（逐一扣除）
   - DELETE cart_items WHERE user_id = ?
9. 回傳 201：`{ id, order_no, total_amount, status:'pending', items, created_at }`

**注意**：庫存在建立訂單時立即扣除，即使後續付款失敗也不自動歸還。

#### GET `/api/orders` — 訂單列表

**業務邏輯**：只回傳當前使用者的訂單，按 `created_at DESC` 排序  
**回應**（200）：`{ orders: [{ id, order_no, total_amount, status, created_at }] }`

#### GET `/api/orders/:id` — 訂單詳情

**業務邏輯**：WHERE `id = ? AND user_id = ?`，確保只能看自己的訂單  
**回應**（200）：完整訂單物件 + `items` 陣列（含所有 order_items 欄位）  
**錯誤**：訂單不存在或不屬於當前使用者 → 404（兩種情況統一回 404，不分辨）

#### PATCH `/api/orders/:id/pay` — 模擬付款（僅供測試）

**請求 Body**：`{ action: 'success' | 'fail' }`

**業務邏輯**：
- `action` 不在 `['success', 'fail']` → 400 `VALIDATION_ERROR`
- 訂單不存在或不屬於當前使用者 → 404
- 訂單 `status !== 'pending'` → 400 `INVALID_STATUS`（已付款或已失敗的訂單不能再操作）
- `success` → 更新 status 為 `'paid'`
- `fail` → 更新 status 為 `'failed'`

**回應**（200）：更新後的完整訂單 + items

> **注意**：此端點為開發測試保留，實際付款流程已由綠界 AIO 金流取代（見第 10 節）。訂單詳情頁的付款按鈕已改為呼叫 `GET /payment/params/:orderId` 跳轉至綠界。

---

## 6. 管理員訂單查詢

**狀態**：✅ 完成  
**路由檔**：`src/routes/adminOrderRoutes.js`  
**認證**：Bearer JWT + admin 角色

### 行為描述

#### GET `/api/admin/orders` — 所有訂單列表

**查詢參數**：

| 參數 | 型別 | 說明 |
|------|------|------|
| page | integer | 預設 1 |
| limit | integer | 預設 10 |
| status | string | 選填，`'pending'`、`'paid'`、`'failed'` 之一 |

**業務邏輯**：若有 `status` 參數，加入 `WHERE status = ?` 條件，否則查詢全部  
**回應**（200）：`{ orders: [], pagination: { total, page, limit, totalPages } }`

#### GET `/api/admin/orders/:id` — 訂單詳情（含使用者資訊）

**回應**（200）：完整訂單物件 + `items` 陣列 + `user: { name, email }`  
**錯誤**：訂單不存在 → 404

---

## 7. 前台 EJS 頁面

**狀態**：✅ 完成  
**路由檔**：`src/routes/pageRoutes.js`

頁面採用「渲染 partial → 注入 layout」的兩段式渲染模式：

```js
res.render('pages/index', {}, function (err, body) {
  res.render('layouts/front', { body, title: '首頁', pageScript: '/js/pages/index.js' });
});
```

`pageScript` 欄位讓 layout 動態載入各頁面專屬的 JS 檔案。

| 頁面路徑 | 模板 | 專屬 JS |
|----------|------|---------|
| `/` | `pages/index.ejs` | `/js/pages/index.js` |
| `/products/:id` | `pages/product-detail.ejs` | `/js/pages/product-detail.js` |
| `/cart` | `pages/cart.ejs` | `/js/pages/cart.js` |
| `/checkout` | `pages/checkout.ejs` | `/js/pages/checkout.js` |
| `/login` | `pages/login.ejs` | `/js/pages/login.js` |
| `/orders` | `pages/orders.ejs` | `/js/pages/orders.js` |
| `/orders/:id` | `pages/order-detail.ejs` | `/js/pages/order-detail.js` |

---

## 8. 後台 EJS 頁面

**狀態**：✅ 完成  
**Layout**：`layouts/admin.ejs`（含 sidebar 導覽）

| 頁面路徑 | 模板 | 功能 |
|----------|------|------|
| `/admin/products` | `pages/admin/products.ejs` | 商品 CRUD（新增、編輯、刪除） |
| `/admin/orders` | `pages/admin/orders.ejs` | 訂單列表（含狀態篩選） |

---

## 9. 種子資料（商品）

**狀態**：✅ 完成（8 筆花卉商品，DB 初始化時自動建立）

| 商品名稱 | 單價 | 庫存 |
|----------|------|------|
| 粉色玫瑰花束 | 1680 | 30 |
| 白色百合花禮盒 | 1280 | 25 |
| 繽紛向日葵花束 | 980 | 40 |
| 紫色鬱金香盆栽 | 750 | 50 |
| 乾燥花藝術花圈 | 1450 | 20 |
| 迷你多肉組合盆 | 580 | 60 |
| 經典紅玫瑰花束（99 朵） | 3980 | 15 |
| 季節鮮花訂閱（月配） | 890 | 100 |

---

## 10. 綠界金流（ECPay AIO）

**狀態**：✅ 完成  
**路由檔**：`src/routes/paymentRoutes.js`  
**服務層**：`src/services/ecpayService.js`（無外部 SDK，手動實作加密與 API 呼叫）

### 背景與限制

本專案運行於 localhost，綠界 S2S `ReturnURL` 無法被外部伺服器觸達。因此付款結果確認流程設計如下：

- `POST /payment/notify`（ReturnURL）只提供佔位 handler，回應 `1|OK` 確保綠界不持續重試
- 付款結果改由前端跳回的 `POST /payment/result`（OrderResultURL）接收，並主動呼叫 QueryTradeInfo API 二次驗證

### 付款流程說明

```
使用者點擊「前往付款」
  └─► GET /payment/params/:orderId（Bearer JWT）
        │  回傳 checkoutUrl 與所有 AIO form 參數（含 CheckMacValue）
        │
  └─► 前端 JS 動態建立 <form> 並 submit 至綠界
        │
        ├─ 信用卡付款完成
        │    └─► 綠界將瀏覽器 POST 至 POST /payment/result（OrderResultURL）
        │          ├─ 驗證 CheckMacValue（timing-safe 比對）
        │          ├─ 呼叫 QueryTradeInfo V5（主動查詢，二次驗證）
        │          ├─ TradeStatus=1 → orders.status = 'paid'，記錄 ecpay_trade_no、payment_type
        │          └─ 渲染 payment-result.ejs（付款成功頁）
        │
        ├─ ATM 取號成功（RtnCode='2'）
        │    └─► POST /payment/result 渲染取號成功頁（顯示 BankCode、虛擬帳號、繳費期限）
        │          └─ 提供「查詢付款狀態」按鈕，呼叫 GET /payment/query/:orderId
        │
        └─ 超商代碼取號（RtnCode='10100073'）
             └─► POST /payment/result 渲染取號成功頁（顯示 PaymentNo、繳費期限）
```

### 路由行為描述

#### GET `/payment/params/:orderId` — 取得 ECPay AIO 付款參數

**認證**：Bearer JWT 必要（確保只有訂單擁有者能發起付款）

**業務邏輯**：
1. 驗證訂單屬於當前使用者且 `status === 'pending'`
2. 查詢 `order_items` 組合 `ItemName`（商品名 × 數量以 `#` 串接，截至 200 字元防截斷掉單）
3. 產生 `MerchantTradeNo`：去除 `order_no` 中的連字號，例如 `ORD-20260419-ABCDE` → `ORD20260419ABCDE`（≤ 20 字元，符合 ECPay 英數字限制）
4. 產生 `MerchantTradeDate`：以 UTC+8 時間格式化為 `yyyy/MM/dd HH:mm:ss`
5. 計算 CheckMacValue（SHA256）：排序所有參數 → 組合字串 → `ecpayUrlEncode` → SHA256 → 大寫十六進位
6. 回傳 `{ checkoutUrl, formParams }` JSON

**回應**（200）：
```json
{
  "data": {
    "checkoutUrl": "https://payment-stage.ecpay.com.tw/Cashier/AioCheckOut/V5",
    "formParams": { "MerchantID": "...", "CheckMacValue": "...", ... }
  }
}
```

**錯誤情境**：
- 訂單不存在或不屬於當前使用者 → 404 `NOT_FOUND`
- 訂單狀態非 `pending` → 400 `INVALID_STATUS`

---

#### POST `/payment/result` — OrderResultURL（付款結果接收）

**認證**：不需要（綠界瀏覽器重導向無 token）  
**Content-Type**：`application/x-www-form-urlencoded`（綠界 Form POST）

**業務邏輯**：
1. 驗證 `CheckMacValue`（timing-safe 比對），失敗 → 渲染付款失敗頁
2. 以 `replace(order_no, '-', '') = MerchantTradeNo` 查詢訂單
3. 判斷 `RtnCode`（**字串型別**，AIO CMV 協定）：

| RtnCode | 含義 | 處理 |
|---------|------|------|
| `'1'` | 信用卡付款成功 | 呼叫 QueryTradeInfo 驗證，TradeStatus=1 → `paid`；否則 → `failed` |
| `'2'` | ATM 取號成功 | 顯示虛擬帳號資訊，訂單保持 `pending` |
| `'10100073'` | 超商代碼取號成功 | 顯示繳費代碼資訊，訂單保持 `pending` |
| 其他 | 付款失敗 | 訂單 → `failed`，渲染失敗頁 |

4. 更新成功時一併寫入 `orders.ecpay_trade_no` 和 `orders.payment_type`

> **重要**：`RtnCode` 在 AIO Form POST 中為字串，需用 `=== '1'` 比對，不可用整數比對。

---

#### POST `/payment/notify` — ReturnURL stub

**認證**：不需要  
**行為**：無論輸入為何，直接回應純文字 `1|OK`（HTTP 200）。

綠界的 S2S ReturnURL 在 localhost 環境下無法觸達，此端點僅確保綠界收到正確回應不再重試（每日最多重試 4 次）。

---

#### GET `/payment/query/:orderId` — 主動查詢付款狀態

**認證**：Bearer JWT 必要  
**用途**：供 ATM/超商用戶繳費後手動觸發確認，或前端定期輪詢

**業務邏輯**：
1. 驗證訂單屬於當前使用者
2. 呼叫 QueryTradeInfo V5（每次呼叫前重新產生 `TimeStamp`，有效期 3 分鐘）
3. 若 `TradeStatus === '1'` 且訂單仍為 `pending` → 更新為 `paid`，寫入 `ecpay_trade_no`、`payment_type`

**回應**（200）：`{ id, order_no, status, trade_status, payment_type }`

---

### CheckMacValue 實作說明（`src/services/ecpayService.js`）

不依賴官方 PHP SDK，完全手動實作，對應 ECPay `UrlService::ecpayUrlEncode()` 邏輯：

1. `encodeURIComponent()` — Node.js 空格輸出 `%20`，需替換為 `+`
2. `~` → `%7e`，`'` → `%27`（`encodeURIComponent` 不編碼這兩個字元）
3. `.toLowerCase()`
4. `.NET` 特殊字元還原：`%2d→-`、`%5f→_`、`%2e→.`、`%21→!`、`%2a→*`、`%28→(`、`%29→)`
5. SHA256 雜湊 → 大寫十六進位

CheckMacValue 驗證使用 `crypto.timingSafeEqual()` 防止 timing attack。
