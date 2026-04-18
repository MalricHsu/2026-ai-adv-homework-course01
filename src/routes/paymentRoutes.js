const express = require('express');
const db = require('../database');
const authMiddleware = require('../middleware/authMiddleware');
const {
  CHECKOUT_URL,
  verifyCheckMacValue,
  getMerchantTradeNo,
  buildAioFormParams,
  queryTradeInfo,
} = require('../services/ecpayService');

const router = express.Router();

function renderFront(res, page, locals = {}) {
  res.render('pages/' + page, { layout: 'front', ...locals }, function (err, body) {
    if (err) return res.status(500).send(err.message);
    res.render('layouts/front', { body, pageScript: '', ...locals });
  });
}

// GET /payment/params/:orderId — 回傳 ECPay AIO form 參數（JSON，供前端 JS 動態建表單）
// 前端以 Bearer token 呼叫，取得參數後自行 submit form 到 ECPay
router.get('/params/:orderId', authMiddleware, (req, res) => {
  const order = db.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?')
    .get(req.params.orderId, req.user.userId);

  if (!order) {
    return res.status(404).json({ data: null, error: 'NOT_FOUND', message: '訂單不存在' });
  }
  if (order.status !== 'pending') {
    return res.status(400).json({ data: null, error: 'INVALID_STATUS', message: '此訂單無法付款' });
  }

  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id);
  const formParams = buildAioFormParams(order, items);

  res.json({
    data: { checkoutUrl: CHECKOUT_URL, formParams },
    error: null,
    message: '成功',
  });
});

// POST /payment/result — OrderResultURL（瀏覽器從綠界重導回來）
// ⚠️ 不需 auth，ECPay browser redirect 無 token
router.post('/result', (req, res) => {
  const params = req.body;

  // 1. 驗證 CheckMacValue
  if (!verifyCheckMacValue(params)) {
    return renderFront(res, 'payment-result', {
      title: '付款結果',
      resultType: 'failed',
      message: '付款驗證失敗',
      order: null,
      paymentInfo: null,
    });
  }

  const merchantTradeNo = params.MerchantTradeNo;
  const rtnCode = params.RtnCode; // AIO callback: 字串型別

  // 2. 查詢訂單
  const order = db.prepare(
    "SELECT * FROM orders WHERE replace(order_no, '-', '') = ?"
  ).get(merchantTradeNo);

  if (!order) {
    return renderFront(res, 'payment-result', {
      title: '付款結果',
      resultType: 'failed',
      message: '找不到對應訂單',
      order: null,
      paymentInfo: null,
    });
  }

  // 3. 判斷 RtnCode (AIO 為字串)
  // '1' = 付款成功；'2' = ATM取號；'10100073' = CVS取號；其他 = 失敗
  if (rtnCode === '1') {
    // 信用卡付款成功，QueryTradeInfo 二次驗證後更新
    queryTradeInfo(merchantTradeNo)
      .then(tradeResult => {
        const isPaid = tradeResult.TradeStatus === '1';
        if (isPaid && order.status === 'pending') {
          db.prepare(
            'UPDATE orders SET status = ?, ecpay_trade_no = ?, payment_type = ? WHERE id = ?'
          ).run('paid', tradeResult.TradeNo || '', tradeResult.PaymentType || '', order.id);
        } else if (!isPaid && order.status === 'pending') {
          db.prepare('UPDATE orders SET status = ? WHERE id = ?').run('failed', order.id);
        }
        const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id);
        renderFront(res, 'payment-result', {
          title: '付款結果',
          resultType: updated.status === 'paid' ? 'success' : 'failed',
          message: updated.status === 'paid' ? '付款成功！' : '付款失敗，請重新嘗試',
          order: updated,
          paymentInfo: null,
        });
      })
      .catch(() => {
        // QueryTradeInfo 失敗時以 RtnCode=1 為準更新
        if (order.status === 'pending') {
          db.prepare('UPDATE orders SET status = ? WHERE id = ?').run('paid', order.id);
        }
        const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id);
        renderFront(res, 'payment-result', {
          title: '付款結果',
          resultType: 'success',
          message: '付款成功！',
          order: updated,
          paymentInfo: null,
        });
      });
  } else if (rtnCode === '2') {
    // ATM 取號成功，顯示繳費資訊
    renderFront(res, 'payment-result', {
      title: '付款結果',
      resultType: 'atm',
      message: 'ATM 轉帳取號成功，請依下方資訊完成繳費',
      order,
      paymentInfo: {
        bankCode: params.BankCode || '',
        vAccount: params.vAccount || '',
        expireDate: params.ExpireDate || '',
      },
    });
  } else if (rtnCode === '10100073') {
    // CVS 超商代碼取號成功
    renderFront(res, 'payment-result', {
      title: '付款結果',
      resultType: 'cvs',
      message: '超商代碼取號成功，請至指定超商繳費',
      order,
      paymentInfo: {
        paymentNo: params.PaymentNo || '',
        expireDate: params.ExpireDate || '',
      },
    });
  } else {
    // 付款失敗
    if (order.status === 'pending') {
      db.prepare('UPDATE orders SET status = ? WHERE id = ?').run('failed', order.id);
    }
    const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id);
    renderFront(res, 'payment-result', {
      title: '付款結果',
      resultType: 'failed',
      message: params.RtnMsg || '付款失敗，請重新嘗試',
      order: updated,
      paymentInfo: null,
    });
  }
});

// POST /payment/notify — ReturnURL stub（綠界 S2S，localhost 無法接收但需提供）
// ⚠️ 必須回應精確 `1|OK`（無引號、HTTP 200）
router.post('/notify', (req, res) => {
  res.set('Content-Type', 'text/plain');
  res.send('1|OK');
});

// GET /payment/query/:orderId — 主動查詢付款狀態（ATM/CVS 用戶手動確認用）
router.get('/query/:orderId', authMiddleware, async (req, res) => {
  const order = db.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?')
    .get(req.params.orderId, req.user.userId);

  if (!order) {
    return res.status(404).json({ data: null, error: 'NOT_FOUND', message: '訂單不存在' });
  }

  try {
    const merchantTradeNo = getMerchantTradeNo(order.order_no);
    const tradeResult = await queryTradeInfo(merchantTradeNo);

    if (tradeResult.TradeStatus === '1' && order.status === 'pending') {
      db.prepare(
        'UPDATE orders SET status = ?, ecpay_trade_no = ?, payment_type = ? WHERE id = ?'
      ).run('paid', tradeResult.TradeNo || '', tradeResult.PaymentType || '', order.id);
    }

    const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id);
    res.json({
      data: {
        id: updated.id,
        order_no: updated.order_no,
        status: updated.status,
        trade_status: tradeResult.TradeStatus,
        payment_type: updated.payment_type,
      },
      error: null,
      message: updated.status === 'paid' ? '付款已確認' : '尚未付款',
    });
  } catch (err) {
    res.status(500).json({ data: null, error: 'QUERY_FAILED', message: '查詢失敗，請稍後再試' });
  }
});

module.exports = router;
