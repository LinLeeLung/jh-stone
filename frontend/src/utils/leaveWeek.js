function localDateString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getLeaveWeekRange(date) {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const sunday = new Date(monday);
  sunday.setDate(sunday.getDate() + 6);
  return { start: localDateString(monday), end: localDateString(sunday) };
}

export function filterLeaveWeek(records, { start, end }) {
  return records
    .filter((r) => r.startDate <= end && r.endDate >= start)
    .sort(
      (a, b) =>
        a.startDate.localeCompare(b.startDate) ||
        (a.name || "").localeCompare(b.name || "", "zh-Hant"),
    );
}
