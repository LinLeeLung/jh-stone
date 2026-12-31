import { collection, doc, getDoc, getDocs, query, where } from "firebase/firestore";
import {
  canManagePerformanceReviews,
  getReviewerEmployees,
  getReviewEmployees,
  matchesReviewEmployeeNumber,
} from "./performanceReviewAccess";

export async function loadReviewAssignments(db, reviewerUid, department) {
  const [userSnapshot, staffSnapshot, assignmentSnapshot, reviewSnapshot] = await Promise.all([
    getDocs(query(collection(db, "Users"), where("dept", "==", department))),
    getDocs(query(collection(db, "staff"), where("dept", "==", department))),
    getDocs(query(collection(db, "performanceReviewAssignments"), where("managerUid", "==", reviewerUid))),
    getDocs(query(collection(db, "employeeEvaluations"), where("managerUid", "==", reviewerUid))),
  ]);
  const users = userSnapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
  const staff = staffSnapshot.docs.map((item) => item.data());
  const employees = getReviewerEmployees(staff, users, department, reviewerUid);

  const assigned = await Promise.all(assignmentSnapshot.docs.map(async (assignment) => {
    const data = assignment.data();
    const [user, staffDoc] = await Promise.all([
      getDoc(doc(db, "Users", data.employeeUid)),
      getDoc(doc(db, "staff", assignment.id)),
    ]);
    if (!user.exists() || !staffDoc.exists()) {
      throw new Error("主管考評指派的員工資料不存在，請聯絡管理者。");
    }
    const userData = { id: user.id, ...user.data() };
    const staffData = staffDoc.data();
    if (!matchesReviewEmployeeNumber(userData.empNo, assignment.id) ||
        String(userData.dept) !== String(staffData.dept) ||
        !canManagePerformanceReviews(userData) ||
        (userData.staffRole === "主管" && staffData.staffRole !== "主管")) {
      throw new Error("主管考評指派與員工資料不一致，請聯絡管理者。");
    }
    return getReviewEmployees([staffData], [userData], staffData.dept, reviewerUid)[0] || null;
  }));
  const byUid = new Map(employees.map((employee) => [employee.id, employee]));
  assigned.filter(Boolean).forEach((employee) => byUid.set(employee.id, employee));
  return {
    employees: [...byUid.values()],
    reviews: reviewSnapshot.docs.map((item) => ({ id: item.id, ...item.data() })),
  };
}
