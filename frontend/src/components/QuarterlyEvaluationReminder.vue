<template>
  <router-link
    v-if="pendingCount > 0"
    to="/performance-reviews"
    class="evaluation-reminder"
  >
    <span>
      上一季（{{ period.label }}）尚有
      <b>{{ pendingCount }}</b> 位員工未完成考評，請主管前往處理。
    </span>
    <span class="reminder-link">前往考評 →</span>
  </router-link>
  <p v-else-if="errorMessage" class="evaluation-reminder-error">
    考評提醒讀取失敗：{{ errorMessage }}
  </p>
</template>

<script setup>
import { onMounted, ref } from "vue";
import { auth, authReadyPromise, db, getUserByUid } from "../firebase";
import {
  getPreviousQuarterPeriod,
} from "../utils/performanceReview";
import {
  canManagePerformanceReviews,
  getOwnQuarterReviews,
} from "../utils/performanceReviewAccess";
import { loadReviewAssignments } from "../utils/performanceReviewData";

const period = getPreviousQuarterPeriod();
const pendingCount = ref(0);
const errorMessage = ref("");

onMounted(loadReminder);

async function loadReminder() {
  await authReadyPromise;
  const authUser = auth.currentUser;
  if (!authUser) return;

  try {
    const manager = await getUserByUid(authUser.uid);
    if (!canManagePerformanceReviews(manager)) return;

    const department = manager?.dept;
    if (department === undefined || department === null || department === "") {
      throw new Error("主管尚未設定部門");
    }

    const { employees, reviews } = await loadReviewAssignments(db, authUser.uid, department);
    const publishedUids = new Set(
      getOwnQuarterReviews(reviews, authUser.uid, period.key)
        .filter((review) => review.status === "published")
        .map((review) => review.employeeUid),
    );

    pendingCount.value = employees.filter(
      (employee) => !publishedUids.has(employee.id),
    ).length;
  } catch (error) {
    console.error("載入季度考評提醒失敗:", error);
    errorMessage.value = error.message || "請稍後再試";
  }
}
</script>

<style scoped>
.evaluation-reminder {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin: 0 0 16px;
  padding: 12px 16px;
  border: 1px solid #f59e0b;
  border-radius: 10px;
  background: #fffbeb;
  color: #78350f;
  text-decoration: none;
}

.evaluation-reminder b {
  font-size: 1.08em;
}

.reminder-link {
  flex: 0 0 auto;
  font-weight: 700;
}

.evaluation-reminder-error {
  margin: 0 0 16px;
  color: #b91c1c;
}
</style>
