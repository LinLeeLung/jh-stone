import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveAccountChangeUsers, summarizeAccountRecords } from "./accountChangePreview.js";

test("finds the primary account by staff email and retains linked old accounts", () => {
  const users = [
    { uid: "old", empNo: "23", email: "old@example.com" },
    { uid: "new", email: " NEW@example.com " },
    { uid: "other", empNo: "24", email: "other@example.com" },
  ];
  const result = resolveAccountChangeUsers({ empNo: "23", email: "new@example.com" }, users);
  assert.equal(result.primary.uid, "new");
  assert.deepEqual(result.linked.map((user) => user.uid), ["old", "new"]);
});

test("refuses ambiguous or conflicting primary account identities", () => {
  const staff = { empNo: "23", email: "new@example.com" };
  assert.throws(() => resolveAccountChangeUsers(staff, []), /找不到/);
  assert.throws(() => resolveAccountChangeUsers(staff, [
    { uid: "a", email: "new@example.com" },
    { uid: "b", email: "new@example.com" },
  ]), /多個帳號/);
  assert.throws(() => resolveAccountChangeUsers(staff, [
    { uid: "a", email: "new@example.com", empNo: "24" },
  ]), /其他工號/);
});

test("reports same-day and same-month records only across different accounts", () => {
  const records = (attendance, payroll) => ({ attendance, payroll });
  const summary = summarizeAccountRecords([
    { uid: "old", records: records([{ date: "2026-03-01" }, { date: "2026-03-01" }], [{ yyyyMM: "202603" }]) },
    { uid: "new", records: records([{ date: "2026-03-01" }, { date: "2026-03-02" }], [{ yyyyMM: "202603" }, { yyyyMM: "202604" }]) },
  ]);
  assert.deepEqual(summary, { attendanceDates: ["2026-03-01"], payrollMonths: ["202603"] });
});
