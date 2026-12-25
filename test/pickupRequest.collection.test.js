import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import PickupRequest from "../src/modules/pickupRequest/pickupRequest.model.js";
import { calculateCollectionResult } from "../src/modules/pickupRequest/pickupRequest.service.js";

const category = new mongoose.Types.ObjectId();
const secondCategory = new mongoose.Types.ObjectId();
const items = [
  { category, categoryName: "Plastic", estimatedWeightKg: 3, unitPrice: 5 },
  { category: secondCategory, categoryName: "Paper", estimatedWeightKg: 2, unitPrice: 4 },
];

test("calculates final fee using saved prices", () => {
  const result = calculateCollectionResult(items, [
    { category: secondCategory, actualWeightKg: 1, unitPrice: 999 },
    { category, actualWeightKg: 2 },
  ]);
  assert.equal(result.finalFee, 14);
  assert.equal(result.items[0].actualWeightKg, 2);
  assert.equal(result.items[1].unitPrice, 4);
});

test("accepts zero actual weight", () => {
  const result = calculateCollectionResult([items[0]], [{ category, actualWeightKg: 0 }]);
  assert.equal(result.finalFee, 0);
});

test("rejects missing, duplicate and invalid weights", () => {
  assert.throws(() => calculateCollectionResult(items, []), { status: 400 });
  assert.throws(() => calculateCollectionResult(items, [
    { category, actualWeightKg: 1 }, { category, actualWeightKg: 2 },
  ]), { status: 400 });
  for (const actualWeightKg of [-1, Infinity, NaN]) {
    assert.throws(() => calculateCollectionResult([items[0]], [{ category, actualWeightKg }]), { status: 400 });
  }
});

test("schema accepts schedule and collection fields", async () => {
  const doc = new PickupRequest({
    requestNumber: "TEST-1", customerId: "customer",
    serviceArea: new mongoose.Types.ObjectId(),
    serviceAreaSnapshot: { name: "North", city: "City", district: "District" },
    items: [{ ...items[0], actualWeightKg: 2 }],
    pickupAddress: "Test address", preferredPickupDate: new Date(),
    preferredTimeSlot: "Morning", confirmedPickupDate: new Date(),
    confirmedTimeSlot: "Morning", collectedAt: new Date(), finalFee: 10,
    estimatedFee: 15,
  });
  await doc.validate();
  doc.finalFee = -1;
  await assert.rejects(doc.validate());
});
