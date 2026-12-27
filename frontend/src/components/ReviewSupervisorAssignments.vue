<template>
  <section class="assignments">
    <h2>主管考評上級設定</h2>
    <p>由管理者為每位主管指定考評上級；上級可跨部門。</p>
    <p v-if="error" class="error">{{ error }}</p>
    <p v-if="loading">讀取中…</p>
    <p v-else-if="!supervisors.length">沒有可設定的在職主管帳號。</p>
    <div v-for="supervisor in supervisors" :key="supervisor.id" class="assignment">
      <span>{{ supervisor.name }}（{{ supervisor.empNo }}）</span>
      <select v-model="selected[supervisor.empNo]" :disabled="saving === supervisor.empNo">
        <option value="">尚未指定</option>
        <option v-for="reviewer in reviewers.filter((item) => item.id !== supervisor.id)" :key="reviewer.id" :value="reviewer.id">
          {{ reviewer.displayName || reviewer.name || reviewer.email || reviewer.id }}
        </option>
      </select>
      <button type="button" :disabled="saving === supervisor.empNo" @click="save(supervisor)">
        {{ saving === supervisor.empNo ? "儲存中…" : "儲存" }}
      </button>
    </div>
    <p v-if="unmatched">有 {{ unmatched }} 位在職主管缺少符合員編的使用者帳號，請先完善員工資料。</p>
  </section>
</template>

<script setup>
import { onMounted, reactive, ref } from "vue";
import { collection, deleteDoc, doc, getDocs, setDoc } from "firebase/firestore";
import { db } from "../firebase";
import { canManagePerformanceReviews } from "../utils/performanceReviewAccess";

const loading = ref(true);
const error = ref("");
const supervisors = ref([]);
const reviewers = ref([]);
const unmatched = ref(0);
const saving = ref("");
const selected = reactive({});
const emit = defineEmits(["saved"]);

onMounted(async () => {
  try {
    const [staffSnapshot, userSnapshot, assignmentSnapshot] = await Promise.all([
      getDocs(collection(db, "staff")),
      getDocs(collection(db, "Users")),
      getDocs(collection(db, "performanceReviewAssignments")),
    ]);
    const users = userSnapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
    const usersByEmpNo = new Map(users.filter((user) => user.empNo).map((user) => [String(user.empNo), user]));
    reviewers.value = users.filter((user) =>
      canManagePerformanceReviews(user) && user.dept !== undefined && user.dept !== null && user.dept !== "",
    );
    for (const item of staffSnapshot.docs) {
      const staff = item.data();
      if (staff.status === "離職") continue;
      const user = usersByEmpNo.get(item.id);
      if (!user) {
        if (staff.staffRole === "主管") unmatched.value += 1;
        continue;
      }
      if (!canManagePerformanceReviews(user)) {
        if (staff.staffRole === "主管") unmatched.value += 1;
        continue;
      }
      if (String(staff.empNo || "") !== item.id ||
          (user.staffRole === "主管" && staff.staffRole !== "主管")) {
        unmatched.value += 1;
        continue;
      }
      supervisors.value.push({
        id: user.id,
        empNo: item.id,
        name: staff.name || user.displayName || user.email || item.id,
      });
    }
    for (const item of assignmentSnapshot.docs) {
      selected[item.id] = item.data().managerUid;
    }
  } catch (e) {
    console.error("讀取主管考評上級失敗:", e);
    error.value = `讀取設定失敗：${e.message}`;
  } finally {
    loading.value = false;
  }
});

async function save(supervisor) {
  const managerUid = selected[supervisor.empNo] || "";
  if (managerUid && !reviewers.value.some((reviewer) => reviewer.id === managerUid && reviewer.id !== supervisor.id)) {
    error.value = "請選擇有效且非本人的考評上級。";
    return;
  }
  saving.value = supervisor.empNo;
  error.value = "";
  try {
    const assignmentRef = doc(db, "performanceReviewAssignments", supervisor.empNo);
    if (managerUid) {
      await setDoc(assignmentRef, { employeeUid: supervisor.id, managerUid });
    } else {
      await deleteDoc(assignmentRef);
    }
    emit("saved");
  } catch (e) {
    console.error("儲存主管考評上級失敗:", e);
    error.value = `儲存設定失敗：${e.message}`;
  } finally {
    saving.value = "";
  }
}
</script>

<style scoped>
.assignments { margin: 24px 0; padding: 16px; border: 1px solid #ddd; border-radius: 8px; }
.assignment { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 8px 0; }
.error { color: #b91c1c; }
</style>
