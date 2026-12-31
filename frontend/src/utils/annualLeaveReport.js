function normalizeIdentity(value) {
  return String(value || "").trim().toLowerCase();
}

export function createLeaveEmployeeResolver(staff, users, identityRecords = []) {
  const empNosByEmail = new Map();
  const empNosByUid = new Map();
  const add = (map, key, empNo) => {
    if (!key || !empNo) return;
    if (!map.has(key)) map.set(key, new Set());
    map.get(key).add(String(empNo).trim());
  };
  for (const person of staff) {
    add(empNosByEmail, normalizeIdentity(person.email), person.empNo);
    add(empNosByUid, String(person.uid || "").trim(), person.empNo);
  }
  const usersByUid = new Map();
  for (const user of users) {
    const uid = String(user.uid || "").trim();
    usersByUid.set(uid, user);
    add(empNosByUid, uid, user.empNo || user.employeeNo || user.staffNo);
  }
  for (const record of identityRecords) {
    const uid = String(record.uid || record.userId || record.staffUid || "").trim();
    add(empNosByUid, uid, record.empNo || record.employeeNo || record.staffNo || record.staffCode);
  }
  const unique = (values) => values?.size === 1 ? values.values().next().value : "";
  return (leave) => {
    const direct = String(leave.empNo || leave.employeeNo || leave.staffNo || leave.staffCode || "").trim();
    if (direct) return direct;
    const uid = String(leave.uid || leave.userId || leave.staffUid || "").trim();
    const byUid = unique(empNosByUid.get(uid));
    if (byUid) return byUid;
    if (empNosByUid.get(uid)?.size > 1) return "";
    const emails = new Set([
      normalizeIdentity(leave.email),
      normalizeIdentity(usersByUid.get(uid)?.email),
    ].filter(Boolean));
    const matches = new Set();
    for (const email of emails) {
      for (const empNo of empNosByEmail.get(email) || []) matches.add(empNo);
    }
    return unique(matches);
  };
}

export function annualLeaveByMonth(leave, isWorkday, today) {
  const start = leave.startDate;
  const end = leave.endDate;
  if (!start || !end || end < start || start > today) return {};

  const hours = Number(leave.hours);
  const days = Number(leave.days);
  const total = leave.unit === "小時" && hours > 0
    ? hours / 8
    : days > 0
      ? days
      : leave.halfDay ? 0.5 : null;
  if (start === end && total != null) {
    return { [start.slice(0, 7).replace("-", "")]: total };
  }

  const dates = [];
  const cursor = new Date(`${start}T00:00:00`);
  const last = new Date(`${end}T00:00:00`);
  while (cursor <= last) {
    const date = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-${String(cursor.getDate()).padStart(2, "0")}`;
    if (isWorkday(date)) dates.push(date);
    cursor.setDate(cursor.getDate() + 1);
  }
  if (!dates.length) return {};

  const result = {};
  for (const date of dates) {
    if (date > today) continue;
    const month = date.slice(0, 7).replace("-", "");
    result[month] = (result[month] || 0) + (total ?? dates.length) / dates.length;
  }
  return result;
}

export function roundLeaveDays(value) {
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

function accountLastUsed(user) {
  const toMillis = (value) => {
    if (!value) return null;
    const time = typeof value.toMillis === "function"
      ? value.toMillis()
      : value instanceof Date
        ? value.getTime()
        : typeof value === "number" ? value : Date.parse(value);
    return Number.isFinite(time) && time > 0 ? time : null;
  };
  const times = [toMillis(user?.lastSeen), toMillis(user?.lastLogin)].filter((time) => time != null);
  return times.length ? Math.max(...times) : null;
}

export function primaryAccountUids(staff, users) {
  const employeesByEmail = new Map();
  const uidsByEmail = new Map();
  const add = (map, key, value) => {
    if (!key || !value) return;
    if (!map.has(key)) map.set(key, new Set());
    map.get(key).add(String(value).trim());
  };
  for (const employee of staff) {
    add(employeesByEmail, normalizeIdentity(employee.email), employee.empNo);
  }
  for (const user of users) {
    add(uidsByEmail, normalizeIdentity(user.email), user.uid);
  }
  const uidsByEmployee = new Map();
  for (const [email, employees] of employeesByEmail) {
    const uids = uidsByEmail.get(email);
    if (employees.size === 1 && uids?.size === 1) {
      add(uidsByEmployee, employees.values().next().value, uids.values().next().value);
    }
  }
  const result = new Map();
  for (const [empNo, uids] of uidsByEmployee) {
    if (uids.size === 1) result.set(empNo, uids.values().next().value);
  }
  return result;
}

export function buildAnnualLeaveBalances(quotas, resolveEmployee, users = [], staff = []) {
  const balances = new Map();
  const quotasByEmp = new Map();
  const usersByEmp = new Map();
  const primaryUids = primaryAccountUids(staff, users);
  const issues = [];
  for (const user of users) {
    const empNo = resolveEmployee(user);
    const uid = String(user.uid || "").trim();
    if (!empNo || !uid) continue;
    if (!usersByEmp.has(empNo)) usersByEmp.set(empNo, new Map());
    usersByEmp.get(empNo).set(uid, user);
  }
  for (const quota of quotas) {
    const empNo = resolveEmployee(quota);
    if (!empNo) {
      issues.push({ id: quota.id, empNo: "", reason: "無法對應員工", affectsTotal: true });
      continue;
    }
    if (!quotasByEmp.has(empNo)) quotasByEmp.set(empNo, []);
    quotasByEmp.get(empNo).push(quota);
  }
  for (const [empNo, records] of quotasByEmp) {
    const candidates = new Map(usersByEmp.get(empNo) || []);
    for (const quota of records) {
      if (!candidates.has(quota.uid)) candidates.set(quota.uid, null);
    }
    const primaryUid = primaryUids.get(empNo);
    let selected = records.find((quota) => primaryUid && quota.uid === primaryUid)
      || (records.length === 1 ? records[0] : null);
    if (!selected && records.length > 1) {
      const activity = records.map((quota) => ({
        quota,
        time: accountLastUsed(candidates.get(quota.uid)),
      }));
      if (activity.every((account) => account.time != null)) {
        activity.sort((a, b) => b.time - a.time);
        if (activity[0].time > activity[1].time) selected = activity[0].quota;
      }
    }
    if (!selected) {
      for (const quota of records) {
        issues.push({ id: quota.id, empNo, reason: "配額重複，無法確認哪個有配額的帳號最後使用", affectsTotal: true });
      }
      balances.set(empNo, null);
      continue;
    }
    if (primaryUid && primaryUid !== selected.uid) {
      issues.push({
        id: selected.id,
        empNo,
        reason: "員工資料的主要帳號沒有配額，暫用最近有配額的帳號，餘額僅供參考",
        affectsTotal: false,
      });
    } else if (!primaryUid && candidates.size > 1) {
      const activity = [...candidates.entries()].map(([uid, user]) => ({
        uid,
        time: accountLastUsed(user),
      }));
      const hasUnknown = activity.some((account) => account.time == null);
      activity.sort((a, b) => (b.time ?? 0) - (a.time ?? 0));
      const tied = activity[0].time != null && activity[0].time === activity[1].time;
      if (hasUnknown || tied || activity[0].uid !== selected.uid) {
        const reason = hasUnknown || tied
          ? "部分帳號的最後使用時間無法確認，暫用最近有配額的帳號，餘額僅供參考"
          : "最後使用的帳號沒有配額，暫用最近有配額的帳號，餘額僅供參考";
        issues.push({ id: selected.id, empNo, reason, affectsTotal: false });
      }
    }
    const annual = selected.annual;
    const total = Number(annual?.total ?? 0);
    const used = Number(annual?.used ?? 0);
    const balance = annual && Number.isFinite(total) && Number.isFinite(used)
      ? roundLeaveDays(Math.max(0, total - used))
      : null;
    balances.set(empNo, balance);
  }
  return { balances, issues };
}

export function sumAnnualLeaveBalances(values) {
  if (values.some((value) => value == null)) return null;
  return roundLeaveDays(values.reduce((sum, value) => sum + value, 0));
}
