import assert from "node:assert/strict";
import test from "node:test";
import {
  countWorkdaysBetween,
  getPreviousQuarterPeriod,
  getApprovedWorkImpact,
  summarizeWorkImpact,
} from "./performanceReview.js";
import {
  canManagePerformanceReviews,
  getReviewEmployees,
  getReviewerEmployees,
  getOwnQuarterReviews,
  getReviewDocumentId,
  matchesReviewEmployeeNumber,
  isPerformanceReviewEmployee,
  normalizeReviewDepartment,
} from "./performanceReviewAccess.js";

test("previous quarter spans the previous calendar quarter across a year boundary", () => {
  const period = getPreviousQuarterPeriod(new Date(2026, 0, 1));

  assert.deepEqual(
    {
      key: period.key,
      startDate: period.startDate,
      endDate: period.endDate,
    },
    {
      key: "2025-Q4",
      startDate: "2025-10-01",
      endDate: "2025-12-31",
    },
  );
});

test("counts weekdays strictly between submission and leave start", () => {
  assert.equal(countWorkdaysBetween("2026-06-01", "2026-06-05"), 3);
  assert.equal(countWorkdaysBetween("2026-06-02", "2026-06-05"), 2);
  assert.equal(countWorkdaysBetween(null, "2026-06-05"), null);
});

test("applies holidays, typhoon leave dates, and makeup workdays", () => {
  assert.equal(
    countWorkdaysBetween("2026-06-01", "2026-06-06", {
      publicHolidays: ["2026-06-03"],
      makeupWorkdays: ["2026-06-06"],
    }),
    3,
  );
  assert.equal(
    countWorkdaysBetween("2026-06-01", "2026-06-05", {
      typhoonLeaveDates: ["2026-06-03"],
    }),
    2,
  );
});

test("work impact distinguishes unchecked, checked and historical records", () => {
  assert.deepEqual(summarizeWorkImpact([
    { workImpact: true },
    { workImpact: false },
    {},
    { workImpact: null },
  ]), { affected: 1, unaffected: 1, unassessed: 2 });
});

test("only supervisor-approved leave retains an assessment in review statistics", () => {
  assert.equal(getApprovedWorkImpact({ status: "approved1", workImpact: true }), true);
  assert.equal(getApprovedWorkImpact({ status: "approved2", workImpact: false }), false);
  assert.equal(getApprovedWorkImpact({ status: "approved2" }), null);
  assert.equal(getApprovedWorkImpact({ status: "pending", workImpact: true }), null);
  assert.equal(getApprovedWorkImpact({ status: "rejected", workImpact: true }), null);
});

test("limits review editing to supervisors and management roles", () => {
  assert.equal(canManagePerformanceReviews({ staffRole: "主管" }), true);
  assert.equal(canManagePerformanceReviews({ role: "管理者" }), true);
  assert.equal(canManagePerformanceReviews({ staffRole: "HR", role: "員工" }), false);
});

test("supports employee review access and department aliases", () => {
  assert.equal(isPerformanceReviewEmployee({ role: "會計" }), true);
  assert.equal(isPerformanceReviewEmployee({ role: "客戶" }), false);
  assert.equal(normalizeReviewDepartment("安裝"), "2");
});

test("uses active same-department staff with employee accounts for review tasks", () => {
  const employees = getReviewEmployees(
    [
      { empNo: "10", name: "在職", dept: "2", status: "在職" },
      { empNo: "11", name: "離職", dept: "2", status: "離職" },
      { empNo: "12", name: "其他部門", dept: "1", status: "在職" },
    ],
    [
      { id: "uid-10", empNo: "10", role: "員工" },
      { id: "uid-11", empNo: "11", role: "員工" },
      { id: "uid-12", empNo: "12", role: "員工" },
    ],
    "2",
  );

  assert.deepEqual(
    employees.map((employee) => employee.id),
    ["uid-10"],
  );
});

test("normal department assignments exclude supervisors and the reviewer", () => {
  const staff = [
    { empNo: "1", dept: "1", staffRole: "員工" },
    { empNo: "2", dept: "1", staffRole: "主管" },
    { empNo: "3", dept: "1", staffRole: "主管" },
    { empNo: "4", dept: "1", staffRole: "員工" },
    { empNo: "5", dept: "1", staffRole: "主管" },
  ];
  const users = [
    { id: "worker", empNo: "1", role: "員工" },
    { id: "head", empNo: "2", role: "員工", staffRole: "主管" },
    { id: "self", empNo: "3", role: "員工", staffRole: "主管" },
    { id: "manager", empNo: "4", role: "管理者", staffRole: "員工" },
    { id: "unsynced", empNo: "5", role: "員工", staffRole: "員工" },
  ];
  assert.deepEqual(getReviewerEmployees(staff, users, "1", "self").map((x) => x.id), ["worker"]);
});

test("separates reviews by reviewer while preserving an author's legacy review id", () => {
  const reviews = [
    { id: "legacy", employeeUid: "e", managerUid: "a", periodKey: "2026-Q3" },
    { id: "new", employeeUid: "e", managerUid: "b", periodKey: "2026-Q3" },
  ];
  assert.deepEqual(getOwnQuarterReviews(reviews, "a", "2026-Q3").map((x) => x.id), ["legacy"]);
  assert.equal(getReviewDocumentId("2026-Q3", "e", "a", reviews[0]), "legacy");
  assert.equal(getReviewDocumentId("2026-Q3", "e", "b"), "2026-Q3_e_b");
});

test("matches stored numeric and string employee numbers to assignment ids", () => {
  assert.equal(matchesReviewEmployeeNumber(21, "21"), true);
  assert.equal(matchesReviewEmployeeNumber("21", "21"), true);
  assert.equal(matchesReviewEmployeeNumber(null, "21"), false);
  assert.equal(matchesReviewEmployeeNumber(22, "21"), false);
});
