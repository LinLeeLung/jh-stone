import { test } from "node:test";
import assert from "node:assert/strict";
import { calculateFirstPaymentLeaveDetails } from "./firstPaymentLeave.js";

test("uses the insured salary for each fifth-day leave deduction", () => {
  const details = [
    { type: "事假", unit: "天", days: 2, deduction: 2860 },
    { type: "事假", unit: "天", days: 1, deduction: 1430 },
    { type: "事假", unit: "天", days: 1, deduction: 1430 },
  ];
  const result = calculateFirstPaymentLeaveDetails(details, 30300 / 240, 42900 / 240, "月薪");
  assert.deepEqual(result.map((leave) => leave.deduction), [2020, 1010, 1010]);
  assert.equal(30300 - result.reduce((sum, leave) => sum + leave.deduction, 0) - 758 - 470 - 200, 24832);
  assert.equal(details[0].deduction, 2860);
});

test("handles partial, paid, and hourly-worker leave with per-entry rounding", () => {
  const details = [
    { type: "病假", unit: "小時", hours: 3 },
    { type: "生理假", unit: "天", days: 1 },
    { type: "特休", unit: "天", days: 1 },
  ];
  const result = calculateFirstPaymentLeaveDetails(details, 30300 / 240, 100, "月薪");
  assert.deepEqual(result.map((leave) => leave.deduction), [189, 505, 0]);
  assert.deepEqual(
    calculateFirstPaymentLeaveDetails(details, 30300 / 240, 100, "時薪").map(
      (leave) => leave.deduction,
    ),
    [0, 0, 0],
  );
});

test("uses exact day-based leave hours instead of rounded day counts", () => {
  const details = [{ type: "事假", unit: "天", days: 0.01, firstPaymentHours: 0.1 }];
  const result = calculateFirstPaymentLeaveDetails(details, 30300 / 240, 100, "月薪");
  assert.equal(result[0].deduction, 13);
});

test("rescales legacy hourly leave when its duration is unavailable", () => {
  const details = [{ type: "事假", unit: "小時", deduction: 1430 }];
  const result = calculateFirstPaymentLeaveDetails(details, 30300 / 240, 42900 / 240, "月薪");
  assert.equal(result[0].deduction, 1010);
});
