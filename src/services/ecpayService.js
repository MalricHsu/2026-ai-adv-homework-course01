const crypto = require('crypto');

const MERCHANT_ID = process.env.ECPAY_MERCHANT_ID;
const HASH_KEY = process.env.ECPAY_HASH_KEY;
const HASH_IV = process.env.ECPAY_HASH_IV;
const IS_STAGING = (process.env.ECPAY_ENV || 'staging') !== 'production';

const CHECKOUT_URL = IS_STAGING
  ? 'https://payment-stage.ecpay.com.tw/Cashier/AioCheckOut/V5'
  : 'https://payment.ecpay.com.tw/Cashier/AioCheckOut/V5';

const QUERY_URL = IS_STAGING
  ? 'https://payment-stage.ecpay.com.tw/Cashier/QueryTradeInfo/V5'
  : 'https://payment.ecpay.com.tw/Cashier/QueryTradeInfo/V5';

// Source: guides/13-checkmacvalue.md §Node.js
// Node.js: encodeURIComponent 空格→%20, ~ 和 ' 不編碼，需補替換
function ecpayUrlEncode(source) {
  let encoded = encodeURIComponent(source)
    .replace(/%20/g, '+')
    .replace(/~/g, '%7e')
    .replace(/'/g, '%27');
  encoded = encoded.toLowerCase();
  const replacements = {
    '%2d': '-', '%5f': '_', '%2e': '.', '%21': '!',
    '%2a': '*', '%28': '(', '%29': ')',
  };
  for (const [old, char] of Object.entries(replacements)) {
    encoded = encoded.split(old).join(char);
  }
  return encoded;
}

function generateCheckMacValue(params) {
  const filtered = Object.fromEntries(
    Object.entries(params).filter(([k]) => k !== 'CheckMacValue')
  );
  const sorted = Object.keys(filtered)
    .sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
  const paramStr = sorted.map(k => `${k}=${filtered[k]}`).join('&');
  const raw = `HashKey=${HASH_KEY}&${paramStr}&HashIV=${HASH_IV}`;
  const encoded = ecpayUrlEncode(raw);
  return crypto.createHash('sha256').update(encoded, 'utf8').digest('hex').toUpperCase();
}

function verifyCheckMacValue(params) {
  const received = params.CheckMacValue || '';
  const calculated = generateCheckMacValue(params);
  const a = Buffer.from(received);
  const b = Buffer.from(calculated);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// ECPay MerchantTradeNo: 英數字, max 20 chars
function getMerchantTradeNo(orderNo) {
  return orderNo.replace(/-/g, '').slice(0, 20);
}

// UTC+8 格式: yyyy/MM/dd HH:mm:ss
function getMerchantTradeDate() {
  const now = new Date(Date.now() + 8 * 60 * 60 * 1000);
  const pad = n => String(n).padStart(2, '0');
  return `${now.getUTCFullYear()}/${pad(now.getUTCMonth() + 1)}/${pad(now.getUTCDate())} ` +
    `${pad(now.getUTCHours())}:${pad(now.getUTCMinutes())}:${pad(now.getUTCSeconds())}`;
}

function buildAioFormParams(order, items) {
  const baseUrl = process.env.BASE_URL || 'http://localhost:3001';

  // ItemName: 以 # 串接，建議不超過 200 字元，避免截斷造成 CMV 不符
  const rawItemName = items.map(i => `${i.product_name} x${i.quantity}`).join('#');
  const itemName = rawItemName.slice(0, 200);

  const params = {
    MerchantID: MERCHANT_ID,
    MerchantTradeNo: getMerchantTradeNo(order.order_no),
    MerchantTradeDate: getMerchantTradeDate(),
    PaymentType: 'aio',
    TotalAmount: String(order.total_amount),
    TradeDesc: '花店線上訂購',
    ItemName: itemName,
    ReturnURL: `${baseUrl}/payment/notify`,
    ChoosePayment: 'ALL',
    EncryptType: '1',
    OrderResultURL: `${baseUrl}/payment/result`,
    ClientBackURL: `${baseUrl}/orders`,
    PaymentInfoURL: `${baseUrl}/payment/notify`,
  };

  params.CheckMacValue = generateCheckMacValue(params);
  return params;
}

// QueryTradeInfo V5 — 主動查詢付款狀態
// ⚠️ TimeStamp 有效期僅 3 分鐘，每次呼叫前重新產生
async function queryTradeInfo(merchantTradeNo) {
  const params = {
    MerchantID: MERCHANT_ID,
    MerchantTradeNo: merchantTradeNo,
    TimeStamp: String(Math.floor(Date.now() / 1000)),
  };
  params.CheckMacValue = generateCheckMacValue(params);

  const body = new URLSearchParams(params).toString();
  const response = await fetch(QUERY_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });

  const text = await response.text();
  const result = Object.fromEntries(new URLSearchParams(text));
  return result;
}

module.exports = {
  CHECKOUT_URL,
  generateCheckMacValue,
  verifyCheckMacValue,
  getMerchantTradeNo,
  buildAioFormParams,
  queryTradeInfo,
};
