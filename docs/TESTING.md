# 測試規範與指南 (TESTING.md)

## 技術棧

| 工具 | 版本 | 用途 |
|------|------|------|
| Vitest | ^2.1.9 | 測試框架（執行、assertion） |
| supertest | ^7.2.2 | HTTP 請求模擬（對 Express app 發送請求） |

---

## 測試檔案總覽

| 測試檔案 | 測試目標 | 主要情境 |
|----------|----------|----------|
| `tests/auth.test.js` | 認證 API | 註冊、登入、取得個人資料 |
| `tests/products.test.js` | 商品公開 API | 列表分頁、單一詳情、404 |
| `tests/cart.test.js` | 購物車 API | 雙模式認證、加入/更新/刪除 |
| `tests/orders.test.js` | 訂單 API | 建立、列表、詳情、模擬付款 |
| `tests/adminProducts.test.js` | 管理員商品 CRUD | CRUD 操作、403 / 401 驗證 |
| `tests/adminOrders.test.js` | 管理員訂單查詢 | 列表、狀態篩選、詳情 |
| `tests/setup.js` | 共用工具 | `getAdminToken()`, `registerUser()` |

---

## 執行方式

```bash
# 執行全部測試（依序）
npm test

# 監聽模式（不支援 --watch，需手動）
npx vitest run
```

---

## 執行順序與依賴關係

測試檔案**必須依序執行**（`vitest.config.js` 中 `fileParallelism: false`），因為所有測試共用同一個 `database.sqlite`，執行順序如下：

```
1. tests/auth.test.js        ← 建立測試使用者（後續測試依賴）
2. tests/products.test.js    ← 依賴種子商品資料
3. tests/cart.test.js        ← 依賴商品資料、可選依賴 auth
4. tests/orders.test.js      ← 依賴購物車、商品、使用者認證
5. tests/adminProducts.test.js ← 依賴 admin token
6. tests/adminOrders.test.js ← 依賴已存在的訂單（orders.test.js 建立）
```

> **重要**：若調整執行順序，可能導致測試失敗（例如 adminOrders 依賴 orders 測試建立的訂單）。

---

## 共用輔助函式（tests/setup.js）

```js
const { app, request, getAdminToken, registerUser } = require('./setup');
```

### `getAdminToken()`

```js
async function getAdminToken()
// 回傳：string（JWT token）
```

以種子帳號（`admin@hexschool.com` / `12345678`）呼叫 `/api/auth/login`，取得 admin JWT token。

### `registerUser(overrides)`

```js
async function registerUser(overrides = {})
// 回傳：{ token: string, user: { id, email, name, role } }
```

建立隨機使用者（`test-{timestamp}-{random}@example.com`），可傳入 `overrides` 覆蓋 email、password、name。  
每次呼叫都建立新使用者，不會清理，適合多次建立不同使用者的測試。

### `request`

supertest 的 HTTP 請求物件，掛載在 `app` 上：

```js
const res = await request(app).get('/api/products');
```

---

## 撰寫新測試步驟

### 1. 建立測試檔案

```bash
touch tests/reviews.test.js
```

### 2. 基本結構

```js
const { app, request, getAdminToken, registerUser } = require('./setup');

describe('Reviews API', () => {
  let token;
  let productId;

  beforeAll(async () => {
    // 取得認證 token
    const { token: t } = await registerUser();
    token = t;

    // 取得測試用商品 ID
    const res = await request(app).get('/api/products');
    productId = res.body.data.products[0].id;
  });

  it('should create a review (201)', async () => {
    const res = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId, rating: 5, comment: '很棒的花束！' });

    expect(res.status).toBe(201);
    expect(res.body.data).toHaveProperty('id');
    expect(res.body.error).toBeNull();
  });

  it('should return 401 without token', async () => {
    const res = await request(app)
      .post('/api/reviews')
      .send({ productId, rating: 5 });

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('UNAUTHORIZED');
  });
});
```

### 3. 更新 vitest.config.js 執行順序

```js
sequence: {
  files: [
    'tests/auth.test.js',
    'tests/products.test.js',
    'tests/cart.test.js',
    'tests/orders.test.js',
    'tests/adminProducts.test.js',
    'tests/adminOrders.test.js',
    'tests/reviews.test.js',  // ← 新增在適當位置
  ],
},
```

---

## 認證 header 設定方式

```js
// JWT 認證
.set('Authorization', `Bearer ${token}`)

// Guest session 認證
.set('X-Session-Id', 'test-session-abc123')
```

---

## 常見陷阱

### 1. 資料庫狀態殘留

所有測試共用同一個 `database.sqlite`（不是記憶體 DB），測試之間資料會殘留。

**影響**：如果某個測試預期「購物車為空」，但前一個測試加入了商品，會失敗。

**解法**：在需要乾淨狀態的測試中，先手動清理資料；或在 `beforeAll` / `beforeEach` 中建立全新使用者（新使用者的購物車和訂單一定是空的）。

### 2. 訂單建立後庫存減少

`orders.test.js` 建立訂單時會扣庫存，影響後續對同一商品的庫存測試。

**建議**：測試中使用 `stock` 數量多的商品（例如種子資料中庫存 60 的多肉植物）。

### 3. bcrypt salt rounds

測試環境（`NODE_ENV=test`）bcrypt 使用 `saltRounds=1`，加速密碼雜湊。若測試中直接操作 DB 建立使用者，需確認 hash 方式。

`registerUser()` 透過 API 建立使用者，會自動套用測試環境的設定。

### 4. hookTimeout

`vitest.config.js` 設定 `hookTimeout: 10000`（10 秒），避免 `beforeAll` 中的非同步操作超時。若新增較慢的前置操作，注意不要超過此限制。

### 5. supertest 回應結構

所有 API 回傳 `{ data, error, message }`，測試斷言時需存取 `res.body.data`：

```js
// 正確
expect(res.body.data.products).toHaveLength(10);
expect(res.body.error).toBeNull();

// 錯誤（直接取 res.body.products 會是 undefined）
expect(res.body.products).toHaveLength(10);
```

---

## 測試覆蓋的情境清單

### auth.test.js
- 正常註冊 → 201，回傳 token 與 user 資料
- 重複 email 註冊 → 409
- 正常登入 → 200，回傳 token
- 錯誤密碼登入 → 401
- 有效 token 取得 profile → 200
- 無 token 取得 profile → 401

### products.test.js
- 取得商品列表 → 200，含分頁資訊
- 取得單一商品 → 200
- 不存在的商品 ID → 404

### cart.test.js
- Guest 模式（X-Session-Id）加入購物車 → 200
- 取得 Guest 購物車 → 200，含商品資訊與 total
- 更新購物車數量 → 200
- 刪除購物車項目 → 200
- 登入模式（Bearer）加入購物車 → 200
- 加入不存在商品 → 404

### orders.test.js
- 建立訂單（含購物車商品）→ 201，status='pending'
- 空購物車建立訂單 → 400 CART_EMPTY
- 未登入建立訂單 → 401
- 取得訂單列表 → 200
- 取得訂單詳情 → 200
- 不存在訂單詳情 → 404

### adminProducts.test.js
- admin 取得商品列表 → 200
- admin 新增商品 → 201
- admin 更新商品 → 200
- admin 刪除商品 → 200
- 一般使用者操作 admin 路由 → 403
- 未登入操作 admin 路由 → 401

### adminOrders.test.js
- admin 取得所有訂單 → 200
- admin 以 status 篩選訂單 → 200
- admin 取得訂單詳情（含 user 資訊）→ 200
- 一般使用者操作 admin 訂單路由 → 403
