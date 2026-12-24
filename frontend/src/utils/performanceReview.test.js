import assert from "node:assert/strict";
import test from "node:test";
import {
  countWorkdaysBetween,
  getPreviousQuarterPeriod,
} from "./performanceReview.js";
import {
  canManagePerformanceReviews,
  getReviewEmployees,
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
