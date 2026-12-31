const EMPLOYEE_ROLES = new Set([
  "員工",
  "行動",
  "會計",
  "價格",
  "管理者",
  "admin",
]);

export function normalizeReviewDepartment(value) {
  const raw = String(value || "").trim();
  const namedDepartments = {
    辦公室: "1",
    安裝: "2",
    廠內: "3",
    外勞: "4",
  };
  return namedDepartments[raw] || raw;
}

export function canManagePerformanceReviews(user = {}) {
  const roles = new Set([
    ...(Array.isArray(user.roles) ? user.roles : []),
    user.role,
  ]);
  return user.staffRole === "主管" || roles.has("管理者") || roles.has("admin");
}

export function isPerformanceReviewEmployee(user = {}) {
  return EMPLOYEE_ROLES.has(user.role);
}

export function matchesReviewEmployeeNumber(value, employeeNumber) {
  return value !== undefined && value !== null && String(value) === employeeNumber;
}

export function getReviewEmployees(staffRows, users, department, excludeUid = "") {
  const byEmpNo = new Map();
  const byEmail = new Map();
  for (const user of users) {
    if (user.empNo) byEmpNo.set(String(user.empNo).trim(), user);
    if (user.email) byEmail.set(String(user.email).trim().toLowerCase(), user);
  }

  const seenUids = new Set();
  return staffRows
    .filter(
      (staff) =>
        String(staff.dept) === String(department) && staff.status !== "離職",
    )
    .map((staff) => {
      const user =
        byEmpNo.get(String(staff.empNo || "").trim()) ||
        byEmail.get(String(staff.email || "").trim().toLowerCase());
      if (
        !user ||
        user.id === excludeUid ||
        seenUids.has(user.id) ||
        !isPerformanceReviewEmployee(user)
      ) {
        return null;
      }
      seenUids.add(user.id);
      return {
        ...user,
        staffRole: staff.staffRole || user.staffRole || "",
        name: staff.name || user.name || "",
        displayName: user.displayName || staff.name || user.name || "",
        empNo: staff.empNo || user.empNo || "",
      };
    })
    .filter(Boolean);
}

export function getReviewerEmployees(staffRows, users, department, reviewerUid) {
  return getReviewEmployees(staffRows, users, department, reviewerUid)
    .filter((employee) => !canManagePerformanceReviews(employee));
}

export function getOwnQuarterReviews(reviews, reviewerUid, periodKey) {
  return reviews.filter(
    (review) => review.managerUid === reviewerUid && review.periodKey === periodKey,
  );
}

export function getReviewDocumentId(periodKey, employeeUid, reviewerUid, existingReview) {
  return existingReview?.id || `${periodKey}_${employeeUid}_${reviewerUid}`;
}
