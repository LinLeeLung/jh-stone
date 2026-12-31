import { test } from "node:test";
import assert from "node:assert/strict";
import {
  annualLeaveByMonth,
  buildAnnualLeaveBalances,
  createLeaveEmployeeResolver,
  roundLeaveDays,
  sumAnnualLeaveBalances,
} from "./annualLeaveReport.js";

const isWorkday = (date) => {
  const day = new Date(`${date}T00:00:00`).getDay();
  return day !== 0 && day !== 6 && date !== "2026-01-01";
};

test("resolves missing leave employee numbers using unique staff email and uid", () => {
  const resolve = createLeaveEmployeeResolver([
    { empNo: "12", email: "Staff@Example.com", uid: "staff-uid" },
    { empNo: "13", email: "other@example.com" },
  ], [
    { uid: "user-uid", email: "staff@example.com" },
    { uid: "number-uid", empNo: "13" },
  ]);
  assert.equal(resolve({ uid: "user-uid" }), "12");
  assert.equal(resolve({ email: " STAFF@example.com " }), "12");
  assert.equal(resolve({ uid: "staff-uid" }), "12");
  assert.equal(resolve({ uid: "number-uid" }), "13");
  assert.equal(resolve({ empNo: "14", uid: "user-uid" }), "14");
  assert.equal(resolve({ uid: "unknown" }), "");
});

test("does not guess when employee matches are ambiguous", () => {
  const resolve = createLeaveEmployeeResolver([
    { empNo: "12", email: "same@example.com" },
    { empNo: "13", email: "same@example.com" },
    { empNo: "14", email: "different@example.com" },
  ], [{ uid: "user-uid", email: "different@example.com" }]);
  assert.equal(resolve({ email: "same@example.com" }), "");
  assert.equal(resolve({ uid: "user-uid", email: "same@example.com" }), "");
});

test("resolves legacy leave using matching payroll or quota uid without guessing on conflict", () => {
  const resolve = createLeaveEmployeeResolver([], [
    { uid: "from-payroll", email: "staff@example.com" },
  ], [
    { uid: "from-payroll", empNo: "12" },
    { uid: "from-quota", empNo: "13" },
    { uid: "conflict", empNo: "14" },
    { uid: "conflict", empNo: "15" },
  ]);
  assert.equal(resolve({ uid: "from-payroll" }), "12");
  assert.equal(resolve({ uid: "from-quota" }), "13");
  assert.equal(resolve({ uid: "conflict" }), "");
});

test("reads current balances from quota and distinguishes zero from unavailable", () => {
  const resolve = createLeaveEmployeeResolver([], [
    { uid: "u1", empNo: "1" },
    { uid: "u2", empNo: "2" },
    { uid: "u3", empNo: "3" },
  ]);
  const { balances, issues } = buildAnnualLeaveBalances([
    { id: "u1", uid: "u1", annual: { total: 10, used: 2.5 } },
    { id: "u2", uid: "u2", annual: { total: 3, used: 4 } },
    { id: "u3", uid: "u3" },
    { id: "unknown", uid: "unknown", annual: { total: 5, used: 1 } },
  ], resolve);
  assert.equal(balances.get("1"), 7.5);
  assert.equal(balances.get("2"), 0);
  assert.equal(balances.get("3"), null);
  assert.deepEqual(issues.map((issue) => issue.id), ["unknown"]);
  assert.equal(issues[0].reason, "無法對應員工");
  assert.equal(sumAnnualLeaveBalances([7.5, 0]), 7.5);
  assert.equal(sumAnnualLeaveBalances([7.5, null]), null);
});

test("does not add duplicate quota records for the same employee", () => {
  const { balances, issues } = buildAnnualLeaveBalances([
    { id: "a", empNo: "1", annual: { total: 10, used: 2 } },
    { id: "b", empNo: "1", annual: { total: 10, used: 3 } },
    { id: "c", empNo: "1", annual: { total: 10, used: 4 } },
  ], createLeaveEmployeeResolver([], []));
  assert.equal(balances.get("1"), null);
  assert.deepEqual(issues.map((issue) => issue.id), ["a", "b", "c"]);
  assert.ok(issues.every((issue) => issue.affectsTotal));
});

test("uses the most recently used account when no primary staff account is available", () => {
  const staff = [{ empNo: "1", email: "old@example.com" }];
  const users = [
    { uid: "current", empNo: "1", lastSeen: { toMillis: () => 2000 } },
    { uid: "old", email: "old@example.com", lastSeen: { toMillis: () => 1000 } },
  ];
  const resolve = createLeaveEmployeeResolver(staff, users);
  const { balances, issues } = buildAnnualLeaveBalances([
    { id: "current", uid: "current", annual: { total: 10, used: 2 } },
    { id: "old", uid: "old", annual: { total: 10, used: 5 } },
  ], resolve, users);
  assert.equal(balances.get("1"), 8);
  assert.deepEqual(issues, []);
});

test("prefers the staff email account over a more recently used account", () => {
  const staff = [{ empNo: "1", email: "worker@example.com" }];
  const users = [
    { uid: "main", email: "WORKER@example.com", lastSeen: 1000 },
    { uid: "old", empNo: "1", lastSeen: 2000 },
  ];
  const { balances, issues } = buildAnnualLeaveBalances([
    { id: "main", uid: "main", annual: { total: 10, used: 2 } },
    { id: "old", uid: "old", annual: { total: 10, used: 5 } },
  ], createLeaveEmployeeResolver(staff, users), users, staff);
  assert.equal(balances.get("1"), 8);
  assert.deepEqual(issues, []);
});

test("warns when the staff email account has no quota", () => {
  const staff = [{ empNo: "1", email: "worker@example.com" }];
  const users = [
    { uid: "main", email: "worker@example.com", lastSeen: 1000 },
    { uid: "old", empNo: "1", lastSeen: 2000 },
  ];
  const { balances, issues } = buildAnnualLeaveBalances([
    { id: "old", uid: "old", annual: { total: 10, used: 5 } },
  ], createLeaveEmployeeResolver(staff, users), users, staff);
  assert.equal(balances.get("1"), 5);
  assert.match(issues[0].reason, /主要帳號沒有配額/);
});

test("uses lastLogin when it is later than lastSeen", () => {
  const users = [
    { uid: "a", empNo: "1", lastSeen: new Date(1000), lastLogin: new Date(3000) },
    { uid: "b", empNo: "1", lastSeen: new Date(2000) },
  ];
  const { balances, issues } = buildAnnualLeaveBalances([
    { id: "a", uid: "a", annual: { total: 10, used: 2 } },
    { id: "b", uid: "b", annual: { total: 10, used: 3 } },
  ], createLeaveEmployeeResolver([], users), users);
  assert.equal(balances.get("1"), 8);
  assert.deepEqual(issues, []);
});

test("does not guess when account activity is missing or tied", () => {
  for (const secondTime of [null, 1000]) {
    const users = [
      { uid: "a", empNo: "1", lastSeen: 1000 },
      { uid: "b", empNo: "1", lastSeen: secondTime },
    ];
    const { balances, issues } = buildAnnualLeaveBalances([
      { id: "a", uid: "a", annual: { total: 10, used: 2 } },
      { id: "b", uid: "b", annual: { total: 10, used: 3 } },
    ], createLeaveEmployeeResolver([], users), users);
    assert.equal(balances.get("1"), null);
    assert.ok(issues.every((issue) => issue.affectsTotal));
  }
});

test("uses the latest available quota with a warning if the latest account has none", () => {
  const users = [
    { uid: "a", empNo: "1", lastSeen: 1000 },
    { uid: "b", empNo: "1", lastSeen: 2000 },
    { uid: "c", empNo: "1", lastSeen: 3000 },
  ];
  const { balances, issues } = buildAnnualLeaveBalances([
    { id: "a", uid: "a", annual: { total: 10, used: 2 } },
    { id: "b", uid: "b", annual: { total: 10, used: 3 } },
  ], createLeaveEmployeeResolver([], users), users);
  assert.equal(balances.get("1"), 7);
  assert.equal(issues[0].id, "b");
  assert.equal(issues[0].affectsTotal, false);
  assert.match(issues[0].reason, /僅供參考/);
});

test("warns when an account without a quota has no activity timestamp", () => {
  const users = [
    { uid: "a", empNo: "1", lastSeen: 1000 },
    { uid: "b", empNo: "1", lastSeen: 2000 },
    { uid: "c", empNo: "1" },
  ];
  const { balances, issues } = buildAnnualLeaveBalances([
    { id: "a", uid: "a", annual: { total: 10, used: 2 } },
    { id: "b", uid: "b", annual: { total: 10, used: 3 } },
  ], createLeaveEmployeeResolver([], users), users);
  assert.equal(balances.get("1"), 7);
  assert.match(issues[0].reason, /時間無法確認/);
  assert.equal(issues[0].affectsTotal, false);
});

test("counts approved single-day and hourly leave using recorded duration", () => {
  assert.deepEqual(annualLeaveByMonth({
    startDate: "2026-01-01", endDate: "2026-01-01", days: 0.5,
  }, isWorkday, "2026-01-01"), { 202601: 0.5 });
  assert.deepEqual(annualLeaveByMonth({
    startDate: "2026-02-02", endDate: "2026-02-02",
    unit: "小時", hours: 3, days: 0.38,
  }, isWorkday, "2026-02-02"), { 202602: 0.375 });
});

test("splits cross-year leave by workday and excludes future dates", () => {
  const leave = {
    startDate: "2025-12-31", endDate: "2026-01-05", days: 3,
  };
  assert.deepEqual(annualLeaveByMonth(leave, isWorkday, "2026-01-02"), {
    202512: 1, 202601: 1,
  });
  assert.deepEqual(annualLeaveByMonth(leave, isWorkday, "2026-01-05"), {
    202512: 1, 202601: 2,
  });
  assert.deepEqual(annualLeaveByMonth(leave, isWorkday, "2025-12-30"), {});
});

test("splits recorded duration proportionally and rounds report values", () => {
  const months = annualLeaveByMonth({
    startDate: "2026-01-30", endDate: "2026-02-02", days: 1,
  }, isWorkday, "2026-02-02");
  assert.deepEqual(months, { 202601: 0.5, 202602: 0.5 });
  assert.equal(roundLeaveDays(0.1 + 0.2), 0.3);
});
