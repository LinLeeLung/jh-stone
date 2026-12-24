import { test } from "node:test";
import assert from "node:assert/strict";
import { getLeaveWeekRange, filterLeaveWeek } from "./leaveWeek.js";

test("uses Monday through Sunday across month and year boundaries", () => {
  assert.deepEqual(getLeaveWeekRange(new Date(2027, 0, 3)), {
    start: "2026-12-28",
    end: "2027-01-03",
  });
  assert.deepEqual(getLeaveWeekRange(new Date(2027, 0, 4)), {
    start: "2027-01-04",
    end: "2027-01-10",
  });
});

test("includes overlapping leaves and sorts by start date then name", () => {
  const records = [
    { name: "B", startDate: "2026-12-30", endDate: "2027-01-04" },
    { name: "A", startDate: "2026-12-30", endDate: "2026-12-30" },
    { name: "C", startDate: "2026-12-25", endDate: "2026-12-28" },
    { name: "D", startDate: "2026-12-27", endDate: "2026-12-27" },
    { name: "E", startDate: "2027-01-04", endDate: "2027-01-04" },
  ];
  assert.deepEqual(
    filterLeaveWeek(records, { start: "2026-12-28", end: "2027-01-03" }).map(
      (r) => r.name,
    ),
    ["C", "A", "B"],
  );
  assert.equal(records.length, 5);
});
