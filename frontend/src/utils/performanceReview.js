export const PERFORMANCE_REVIEW_CRITERIA = [
  { key: "teamAwareness", label: "團隊意識" },
  { key: "problemSolving", label: "獨立解決問題的能力" },
  { key: "crisisManagement", label: "危機處理能力" },
  { key: "workEfficiency", label: "工作效率" },
  { key: "workQuality", label: "工作品質" },
];

export function getPreviousQuarterPeriod(date = new Date()) {
  const currentQuarter = Math.floor(date.getMonth() / 3) + 1;
  const quarter = currentQuarter === 1 ? 4 : currentQuarter - 1;
  const year = currentQuarter === 1 ? date.getFullYear() - 1 : date.getFullYear();
  const startMonth = (quarter - 1) * 3;
  const start = new Date(year, startMonth, 1);
  const end = new Date(year, startMonth + 3, 0);

  return {
    key: `${year}-Q${quarter}`,
    year,
    quarter,
    label: `${year} 年第 ${quarter} 季`,
    startDate: formatLocalDate(start),
    endDate: formatLocalDate(end),
  };
}

export function countWorkdaysBetween(
  submittedAt,
  leaveStartDate,
  { publicHolidays = [], makeupWorkdays = [], typhoonLeaveDates = [] } = {},
) {
  const submittedDate = toLocalDateString(submittedAt);
  const leaveDate = toLocalDateString(leaveStartDate);
  if (!submittedDate || !leaveDate) return null;
  if (submittedDate >= leaveDate) return 0;

  const publicHolidaySet = new Set(publicHolidays);
  const makeupWorkdaySet = new Set(makeupWorkdays);
  const typhoonLeaveDateSet = new Set(typhoonLeaveDates);
  const date = new Date(`${submittedDate}T12:00:00`);
  let workdays = 0;

  date.setDate(date.getDate() + 1);
  while (formatLocalDate(date) < leaveDate) {
    const dateString = formatLocalDate(date);
    const weekday = date.getDay();
    const isWeekend = weekday === 0 || weekday === 6;
    const isWorkday = (!isWeekend || makeupWorkdaySet.has(dateString)) &&
      !typhoonLeaveDateSet.has(dateString) &&
      !publicHolidaySet.has(dateString);

    if (isWorkday) workdays += 1;
    date.setDate(date.getDate() + 1);
  }

  return workdays;
}

export function getApprovedWorkImpact(record) {
  return ["approved1", "approved2"].includes(record.status) &&
    typeof record.workImpact === "boolean"
    ? record.workImpact
    : null;
}

export function summarizeWorkImpact(records) {
  return records.reduce(
    (counts, record) => {
      if (record.workImpact === true) counts.affected += 1;
      else if (record.workImpact === false) counts.unaffected += 1;
      else counts.unassessed += 1;
      return counts;
    },
    { affected: 0, unaffected: 0, unassessed: 0 },
  );
}

function toLocalDateString(value) {
  if (!value) return "";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value;
  }

  const date = value instanceof Date
    ? value
    : typeof value.toDate === "function"
      ? value.toDate()
      : new Date(value);
  return Number.isNaN(date.getTime()) ? "" : formatLocalDate(date);
}

function formatLocalDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
