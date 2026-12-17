import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openPaymentCheckout } from './razorpayCheckout.js';

test('netbanking opens gateway checkout with only the netbanking payment block', async () => {
  const previous = globalThis.window;
  let configuration;
  globalThis.window = { Razorpay: class {
    constructor(options) { configuration = options; }
    open() { configuration.handler({ razorpay_payment_id: 'pay_fixture' }); }
  } };
  try {
    const order = { keyId: 'rzp_test_fixture', orderId: 'order_fixture', amount: 2500, currency: 'INR' };
    await openPaymentCheckout(order, 'netbanking');
    assert.deepEqual(configuration.config.display.blocks.banks.instruments, [{ method: 'netbanking' }]);
    assert.equal(configuration.config.display.preferences.show_default_blocks, false);
    assert.equal(configuration.order_id, order.orderId); assert.equal(configuration.amount, 2500);
    await openPaymentCheckout(order, 'card');
    assert.deepEqual(configuration.config.display.blocks.banks.instruments, [{ method: 'card' }]);
    await openPaymentCheckout(order);
    assert.equal(configuration.config, undefined);
  } finally { if (previous === undefined) delete globalThis.window; else globalThis.window = previous; }
});
