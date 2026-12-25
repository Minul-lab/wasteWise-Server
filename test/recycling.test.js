import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import RecyclingRecord from "../src/modules/recycling/recycling.model.js";
import { validateRecyclingWeights, canCompletePickup, prepareRecyclingRecord } from "../src/modules/recycling/recycling.service.js";

const id = new mongoose.Types.ObjectId();
const category = new mongoose.Types.ObjectId();
const second = new mongoose.Types.ObjectId();
const pickup = {
  _id: id, status: "PAID",
  items: [{ category, actualWeightKg: 3 }, { category: second, actualWeightKg: 2 }],
};
const input = { category, actualWeightKg: 3, recyclableWeightKg: 2, nonRecyclableWeightKg: 1 };

test("validates collected and split weights", () => {
  assert.equal(validateRecyclingWeights(pickup, input).actualWeightKg, 3);
  assert.throws(() => validateRecyclingWeights(pickup, { ...input, actualWeightKg: 4 }), { status: 400 });
  assert.throws(() => validateRecyclingWeights(pickup, { ...input, recyclableWeightKg: 1 }), { status: 400 });
  for (const value of [-1, NaN, Infinity]) {
    assert.throws(() => validateRecyclingWeights(pickup, { ...input, recyclableWeightKg: value }), { status: 400 });
  }
});

test("requires a paid pickup and a category belonging to it", () => {
  assert.throws(() => validateRecyclingWeights({ ...pickup, status: "AWAITING_PAYMENT" }, input), { status: 409 });
  assert.throws(() => validateRecyclingWeights(pickup, { ...input, category: new mongoose.Types.ObjectId() }), { status: 400 });
});

test("declares a unique pickup/category index", () => {
  assert.ok(RecyclingRecord.schema.indexes().some(([keys, options]) =>
    keys.pickupRequest === 1 && keys.category === 1 && options.unique));
});

test("completes only when all categories have processed records for this pickup", () => {
  const first = { pickupRequest: id, category, status: "PROCESSED" };
  const last = { pickupRequest: id, category: second, status: "PROCESSED" };
  assert.equal(canCompletePickup(pickup, [first]), false);
  assert.equal(canCompletePickup(pickup, [first, { ...last, status: "PENDING" }]), false);
  assert.equal(canCompletePickup(pickup, [first, { ...last, pickupRequest: new mongoose.Types.ObjectId() }]), false);
  assert.equal(canCompletePickup(pickup, [first, last]), true);
});

test("prepares records from collected weights and validates optional fields", () => {
  const record = prepareRecyclingRecord(pickup, { ...input, notes: " Sorted ", recyclingCenter: " Center " }, "PROCESSED");
  assert.equal(String(record.pickupRequest), String(id));
  assert.equal(record.notes, "Sorted");
  assert.equal(record.recyclingCenter, "Center");
  assert.equal(record.status, "PROCESSED");
  assert.throws(() => prepareRecyclingRecord(pickup, { ...input, notes: 42 }), { status: 400 });
  assert.throws(() => prepareRecyclingRecord(pickup, input, "INVALID"), { status: 400 });
});

