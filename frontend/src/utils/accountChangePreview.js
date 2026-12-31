function normalizeText(value) {
  return String(value ?? "").trim();
}

function normalizeEmail(value) {
  return normalizeText(value).toLowerCase();
}

export function resolveAccountChangeUsers(staff, users) {
  const empNo = normalizeText(staff.empNo);
  const email = normalizeEmail(staff.email);
  if (!empNo) throw new Error("員工資料沒有工號，無法檢查");
  if (!email) throw new Error("請先在員工資料填寫主要帳號電子郵件");

  const primaryMatches = users.filter((user) => normalizeEmail(user.email) === email);
  if (primaryMatches.length !== 1) {
    throw new Error(
      primaryMatches.length ? "員工電子郵件對應多個帳號，請先確認" : "找不到員工電子郵件對應的帳號，請先讓新帳號登入",
    );
  }
  const primary = primaryMatches[0];
  const primaryEmpNo = normalizeText(primary.empNo);
  if (primaryEmpNo && primaryEmpNo !== empNo) {
    throw new Error("員工電子郵件對應的帳號已綁定其他工號，請先確認");
  }
  const linked = users.filter((user) =>
    normalizeText(user.empNo) === empNo || user.uid === primary.uid,
  );
  return { primary, linked };
}

export function summarizeAccountRecords(accounts) {
  const conflicts = (kind, key) => {
    const accountsByKey = new Map();
    for (const account of accounts) {
      for (const record of account.records[kind]) {
        const value = normalizeText(record[key]);
        if (!value) continue;
        if (!accountsByKey.has(value)) accountsByKey.set(value, new Set());
        accountsByKey.get(value).add(account.uid);
      }
    }
    return [...accountsByKey.entries()]
      .filter(([, uids]) => uids.size > 1)
      .map(([value]) => value)
      .sort();
  };
  return {
    attendanceDates: conflicts("attendance", "date"),
    payrollMonths: conflicts("payroll", "yyyyMM"),
  };
}
