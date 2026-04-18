# 開發規範 (DEVELOPMENT.md)

## 命名規則對照表

| 類別 | 規則 | 範例 |
|------|------|------|
| 檔案名稱（路由） | camelCase + 功能後綴 | `authRoutes.js`, `adminProductRoutes.js` |
| 檔案名稱（middleware） | camelCase + Middleware | `authMiddleware.js`, `errorHandler.js` |
| 變數 / 函式 | camelCase | `getAdminToken`, `cartItems`, `totalAmount` |
| SQL 欄位 | snake_case | `user_id`, `order_no`, `product_price` |
| 回傳 JSON key（來自 DB） | snake_case | `{ order_no, total_amount, created_at }` |
| 回傳 JSON key（非 DB 直接欄位） | camelCase | 無特例，目前均為 snake_case |
| 環境變數 | UPPER_SNAKE_CASE | `JWT_SECRET`, `ADMIN_EMAIL` |
| 常數 | camelCase（無特別大寫慣例） | `actionMap`, `emailRegex` |
| EJS 模板 | kebab-case | `product-detail.ejs`, `order-detail.ejs` |
| 客戶端 JS | kebab-case | `admin-products.js`, `header-init.js` |

---

## 模組系統

本專案使用 **CommonJS（CJS）** 模組系統（`require` / `module.exports`），**除了** `vitest.config.js` 使用 ESM（`import` / `export default`）。

- `app.js` / 所有 `src/` 檔案：`require` / `module.exports`
- `vitest.config.js`：`import { defineConfig } from 'vitest/config'`

測試檔案（`tests/*.test.js`）使用 `require`（Vitest 會自動處理混用）。

---

## 環境變數表

| 變數 | 用途 | 必要性 | 預設值 |
|------|------|--------|--------|
| `JWT_SECRET` | JWT 簽名密鑰 | **必要** | 無（undefined 會導致所有 token 無效） |
| `BASE_URL` | 伺服器本身的 base URL | 選填 | 無（目前未使用） |
| `FRONTEND_URL` | CORS 允許的前端來源 | 選填 | `http://localhost:3001` |
| `ADMIN_EMAIL` | 種子管理員信箱 | 選填 | `admin@hexschool.com` |
| `ADMIN_PASSWORD` | 種子管理員密碼 | 選填 | `12345678` |
| `ECPAY_MERCHANT_ID` | 綠界商店代號 | 選填（未接） | `3002607` |
| `ECPAY_HASH_KEY` | 綠界 Hash Key | 選填（未接） | — |
| `ECPAY_HASH_IV` | 綠界 Hash IV | 選填（未接） | — |
| `ECPAY_ENV` | 綠界環境（staging/production） | 選填（未接） | `staging` |
| `NODE_ENV` | 執行環境 | 選填 | — |

> `NODE_ENV=test` 時，`bcrypt.hashSync` 使用 salt rounds = 1（加速測試）。

---

## 新增 API 路由步驟

1. **建立路由檔**（若新功能獨立模組）：
   ```bash
   # 範例：新增評論功能
   touch src/routes/reviewRoutes.js
   ```

2. **撰寫路由，包含 OpenAPI JSDoc**：
   ```js
   const express = require('express');
   const db = require('../database');
   const authMiddleware = require('../middleware/authMiddleware');
   const router = express.Router();

   /**
    * @openapi
    * /api/reviews:
    *   post:
    *     summary: 新增評論
    *     tags: [Reviews]
    *     ...
    */
   router.post('/', authMiddleware, (req, res) => {
     // ...
     res.status(201).json({ data: result, error: null, message: '評論已新增' });
   });

   module.exports = router;
   ```

3. **在 `app.js` 掛載路由**（注意順序，admin 路由要在一般路由前）：
   ```js
   app.use('/api/reviews', require('./src/routes/reviewRoutes'));
   ```

4. **更新 `docs/FEATURES.md`** 的功能列表。

5. **撰寫測試檔** `tests/reviews.test.js`，並更新 `vitest.config.js` 的 `sequence.files`。

---

## 新增 Middleware 步驟

1. 在 `src/middleware/` 建立新檔案，函式簽名必須符合 `(req, res, next)` 或 `(err, req, res, next)`（錯誤處理用）。

2. 全域 middleware 在 `app.js` 使用 `app.use(middlewareFn)`；路由層 middleware 直接在路由定義中傳入。

3. **中介層執行順序**（app.js）：
   ```
   cors → express.json() → express.urlencoded() → sessionMiddleware → [路由] → 404 handler → errorHandler
   ```

---

## 新增資料庫欄位步驟

由於使用 SQLite + `CREATE TABLE IF NOT EXISTS`（無遷移系統），修改 schema 的步驟：

1. 修改 `src/database.js` 中的 `CREATE TABLE` SQL。
2. **刪除 `database.sqlite`** 並重新啟動伺服器，DB 會重建（開發環境）。
3. 若要在不刪除 DB 的情況下修改，需手動執行 `ALTER TABLE` SQL，或使用 DB GUI 工具操作 `database.sqlite`。

> 生產環境建議在引入需求前先評估是否需要引入遷移工具（如 `better-sqlite3-migrations`）。

---

## JSDoc 格式說明（OpenAPI 標註）

所有 API 端點使用 `swagger-jsdoc` 讀取 JSDoc 生成 OpenAPI 3.0 規格，格式範例：

```js
/**
 * @openapi
 * /api/products:
 *   get:
 *     summary: 商品列表
 *     tags: [Products]
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 10
 *           maximum: 100
 *     responses:
 *       200:
 *         description: 成功
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: object
 *                   properties:
 *                     products:
 *                       type: array
 *                     pagination:
 *                       type: object
 *                 error:
 *                   type: string
 *                   nullable: true
 *                 message:
 *                   type: string
 */
```

執行 `npm run openapi` 後，輸出 `openapi.json`，可用 Swagger UI 或 Postman 匯入。

---

## 計畫歸檔流程

1. **計畫檔案命名格式**：`YYYY-MM-DD-<feature-name>.md`
   - 範例：`2026-04-19-payment-integration.md`

2. **計畫文件結構**：
   ```markdown
   # Feature Name

   ## User Story
   身為 [角色]，我希望 [功能]，以便 [目的]。

   ## Spec（規格）
   - 端點：POST /api/...
   - 請求欄位：...
   - 回應格式：...
   - 業務邏輯：...
   - 錯誤情境：...

   ## Tasks
   - [ ] 建立路由檔
   - [ ] 撰寫業務邏輯
   - [ ] 撰寫測試
   - [ ] 更新文件
   ```

3. **進行中計畫**：存放於 `docs/plans/`

4. **功能完成後**：
   - 移動計畫檔至 `docs/plans/archive/`
   - 更新 `docs/FEATURES.md` 的完成狀態
   - 在 `docs/CHANGELOG.md` 新增版本記錄

---

## 錯誤處理規範

所有錯誤必須透過以下其中一種方式回傳：

1. **直接回傳 JSON**（已知、可預期的錯誤）：
   ```js
   return res.status(400).json({
     data: null,
     error: 'VALIDATION_ERROR',
     message: '欄位格式不正確'
   });
   ```

2. **throw 給 errorHandler**（非預期錯誤）：
   ```js
   // 不要 try/catch 然後回傳 500，讓 errorHandler 統一處理
   next(err);
   ```

`errorHandler.js` 會攔截所有 `next(err)` 呼叫，對外只回傳安全的中文訊息，不洩漏 stack trace。
