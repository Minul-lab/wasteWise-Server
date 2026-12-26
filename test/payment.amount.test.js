import test from "node:test";
import assert from "node:assert/strict";
import PaymentTransaction from "../src/modules/payment/paymentTransaction.model.js";
import { getUsdAmountMinor } from "../src/modules/payment/payment.service.js";

test("converts USD fees to minor units", () => {
  assert.equal(getUsdAmountMinor(12.34), 1234);
  assert.equal(getUsdAmountMinor(100), 10000);
  assert.equal(getUsdAmountMinor(0.01), 1);
});

test("rejects invalid or non-representable fees", () => {
  for (const fee of [0, -1, NaN, Infinity, "12", 1.001, Number.MAX_SAFE_INTEGER]) {
    assert.throws(() => getUsdAmountMinor(fee), RangeError);
  }
});


test("accepts USD transactions", async () => {
  for (const currency of ["usd"]) {
    const transaction = new PaymentTransaction({
      pickupRequest: "507f1f77bcf86cd799439011",
      customerId: "test-customer",
      amountMinor: 1234,
      currency,
    });
    await transaction.validate();
    assert.equal(transaction.currency, currency);
  }
});

