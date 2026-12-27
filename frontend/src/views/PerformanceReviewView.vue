<template>
  <section class="page-card performance-page">
    <div class="page-head">
      <div>
        <h1>員工考評</h1>
        <p class="muted-text">
          季度考評期間：{{ period.startDate }} ～ {{ period.endDate }}
        </p>
      </div>
    </div>

    <div v-if="loading" class="muted-text">考評資料讀取中…</div>
    <div v-else-if="pageError" class="error-message">{{ pageError }}</div>

    <template v-else>
      <ReviewSupervisorAssignments v-if="canAssignSupervisors" @saved="loadPage" />
      <section v-if="canReview" class="manager-section">
        <div class="section-heading">
          <div>
            <h2>主管考評</h2>
            <p class="muted-text">
              部門：{{ departmentLabel(department) }}。請完成您負責的上一季考評。
            </p>
          </div>
          <span class="completion-count">
            已發布 {{ publishedCount }} / {{ employees.length }}
          </span>
        </div>

        <p v-if="managerError" class="error-message">{{ managerError }}</p>
        <div v-else class="review-layout">
          <div class="employee-list">
            <div v-if="!employees.length" class="empty-state">
              沒有您負責考評的在職員工帳號。
            </div>
            <button
              v-for="employee in employees"
              :key="employee.id"
              type="button"
              class="employee-row"
              :class="{ selected: employee.id === selectedEmployeeUid }"
              @click="selectEmployee(employee)"
            >
              <span class="employee-identity">
                <b>{{ employee.displayName || employee.name || employee.email }}</b>
                <small>{{ employee.empNo || employee.email || employee.id }}</small>
              </span>
              <span class="employee-status">
                {{ reviewStatusLabel(reviewsByEmployee[employee.id]?.status) }}
              </span>
              <span class="short-notice-count">
                臨時請假 {{ shortNoticeByEmployee[employee.id]?.length || 0 }} 筆
              </span>
            </button>
          </div>

          <div v-if="selectedEmployee" class="review-editor">
            <div class="editor-heading">
              <div>
                <h3>
                  {{ selectedEmployee.displayName || selectedEmployee.name }}
                </h3>
                <p class="muted-text">
                  {{ selectedEmployee.empNo || selectedEmployee.email || "" }}
                </p>
              </div>
              <span
                v-if="reviewsByEmployee[selectedEmployeeUid]?.status"
                class="status-badge"
              >
                {{
                  reviewStatusLabel(
                    reviewsByEmployee[selectedEmployeeUid]?.status,
                  )
                }}
              </span>
            </div>

            <section class="objective-card">
              <h4>客觀資料：請假與工作影響</h4>
              <p>
                未提前三個工作日提出 {{ selectedShortNotice.length }} 筆；其中突發或病假
                {{ selectedEmergencyCount }} 筆。突發／病假獨立呈現，不自動扣分。
              </p>
              <p>
                所有請假共 {{ selectedPeriodLeaves.length }} 筆，主管判斷：
                有影響 {{ selectedWorkImpact.affected }} 筆、
                無影響 {{ selectedWorkImpact.unaffected }} 筆、
                未判定 {{ selectedWorkImpact.unassessed }} 筆。
                包含各審核狀態，未核准的判定不計入有影響或無影響。
                僅供參考，不自動扣分。
              </p>
              <div v-if="selectedPeriodLeaves.length" class="table-wrap">
                <table class="data-table">
                  <thead>
                    <tr>
                      <th>請假開始日</th>
                      <th>假別</th>
                      <th>分類</th>
                      <th>申請日</th>
                      <th>狀態</th>
                      <th>已提前工作日</th>
                      <th>工作影響</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="item in selectedPeriodLeaves" :key="item.id">
                      <td>{{ item.startDate }}</td>
                      <td>{{ item.type }}</td>
                      <td>{{ item.unexpected || item.type === "病假" ? "突發／病假" : "一般" }}</td>
                      <td>{{ item.submittedDate }}</td>
                      <td>{{ leaveStatusLabel(item.status) }}</td>
                      <td>{{ item.workdaysNotice ?? "無法判定" }}</td>
                      <td>{{ workImpactLabel(item.workImpact) }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p v-else class="muted-text">此期間沒有請假紀錄。</p>
            </section>

            <div class="criteria-list">
              <section
                v-for="criterion in PERFORMANCE_REVIEW_CRITERIA"
                :key="criterion.key"
                class="criterion-card"
              >
                <div class="criterion-heading">
                  <h4>{{ criterion.label }}</h4>
                  <label>
                    評等
                    <select v-model.number="reviewForm.ratings[criterion.key].score">
                      <option :value="null">選擇</option>
                      <option v-for="score in 5" :key="score" :value="score">
                        {{ score }} — {{ ratingLabel(score) }}
                      </option>
                    </select>
                  </label>
                </div>
                <label class="textarea-label">
                  具體事證與回饋
                  <textarea
                    v-model.trim="reviewForm.ratings[criterion.key].note"
                    rows="2"
                    placeholder="請記錄具體表現或可改進之處"
                  />
                </label>
              </section>
            </div>

            <label class="textarea-label">
              整體評語
              <textarea
                v-model.trim="reviewForm.overallComment"
                rows="3"
                placeholder="描述本季整體表現"
              />
            </label>
            <label class="textarea-label">
              改善建議
              <textarea
                v-model.trim="reviewForm.improvementPlan"
                rows="3"
                placeholder="提出員工可實際執行的改善方向"
              />
            </label>

            <p v-if="saveMessage" :class="saveError ? 'error-message' : 'success-message'">
              {{ saveMessage }}
            </p>
            <div class="form-actions">
              <button
                v-if="reviewsByEmployee[selectedEmployeeUid]?.status !== 'published'"
                class="btn-aux"
                :disabled="saving"
                @click="saveReview('draft')"
              >
                {{ saving ? "儲存中…" : "儲存草稿" }}
              </button>
              <button
                class="btn-primary"
                :disabled="saving"
                @click="saveReview('published')"
              >
                {{
                  saving
                    ? "儲存中…"
                    : reviewsByEmployee[selectedEmployeeUid]?.status === "published"
                      ? "更新已發布考評"
                      : "發布考評"
                }}
              </button>
            </div>
          </div>
          <div v-else class="review-editor empty-state">
            請從左側選擇員工，查看客觀資料並填寫考評。
          </div>
        </div>
      </section>

      <section class="employee-section">
        <h2>我的考評</h2>
        <div v-if="!myReviews.length" class="empty-state">
          尚無已發布的考評。
        </div>
        <article
          v-for="review in myReviews"
          :key="review.id"
          class="published-review"
        >
          <div class="published-heading">
            <div>
              <h3>{{ review.periodLabel || review.periodKey }}</h3>
              <p class="muted-text">
                評核主管：{{ review.managerName || "—" }}
                <span v-if="review.publishedAt">
                  · 發布時間：{{ formatTimestamp(review.publishedAt) }}
                </span>
              </p>
            </div>
            <span class="completion-count">
              未提前三個工作日請假 {{ review.shortNoticeLeaveCount || 0 }} 筆
              （突發／病假 {{ review.shortNoticeEmergencyCount || 0 }} 筆）
            </span>
          </div>
          <div class="published-criteria">
            <div
              v-for="criterion in PERFORMANCE_REVIEW_CRITERIA"
              :key="criterion.key"
              class="published-criterion"
            >
              <b>{{ criterion.label }}</b>
              <span>
                {{ review.ratings?.[criterion.key]?.score || "—" }} / 5
                <small>{{
                  ratingLabel(review.ratings?.[criterion.key]?.score)
                }}</small>
              </span>
              <p>{{ review.ratings?.[criterion.key]?.note || "—" }}</p>
            </div>
          </div>
          <p><b>整體評語：</b>{{ review.overallComment || "—" }}</p>
          <p><b>改善建議：</b>{{ review.improvementPlan || "—" }}</p>
          <details v-if="review.shortNoticeLeaveByType">
            <summary>查看客觀請假統計</summary>
            <p v-if="review.leaveWorkImpact">
              發布時全部請假 {{ review.leaveWorkImpactLeaveCount }} 筆；主管判斷：
              有影響 {{ review.leaveWorkImpact.affected }} 筆、
              無影響 {{ review.leaveWorkImpact.unaffected }} 筆、
              未判定 {{ review.leaveWorkImpact.unassessed }} 筆。
            </p>
            <p v-else>發布時未記錄工作影響統計。</p>
            <p>
              {{
                Object.entries(review.shortNoticeLeaveByType)
                  .map(([type, count]) => `${type} ${count} 筆`)
                  .join("、") || "無"
              }}
            </p>
          </details>
        </article>
      </section>
    </template>
  </section>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from "vue";
import {
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
} from "firebase/firestore";
import {
  auth,
  authReadyPromise,
  db,
  getSystemSettings,
  getUserByUid,
} from "../firebase";
import {
  PERFORMANCE_REVIEW_CRITERIA,
  countWorkdaysBetween,
  getApprovedWorkImpact,
  getPreviousQuarterPeriod,
  summarizeWorkImpact,
} from "../utils/performanceReview";
import {
  canManagePerformanceReviews,
  getOwnQuarterReviews,
  getReviewDocumentId,
  normalizeReviewDepartment,
} from "../utils/performanceReviewAccess";
import { loadReviewAssignments } from "../utils/performanceReviewData";
import ReviewSupervisorAssignments from "../components/ReviewSupervisorAssignments.vue";

const period = getPreviousQuarterPeriod();
const loading = ref(true);
const pageError = ref("");
const managerError = ref("");
const canReview = ref(false);
const canAssignSupervisors = ref(false);
const department = ref("");
const reviewerUid = ref("");
const reviewerName = ref("");
const employees = ref([]);
const leaveRequests = ref([]);
const reviewsByEmployee = reactive({});
const myReviews = ref([]);
const selectedEmployeeUid = ref("");
const saving = ref(false);
const saveMessage = ref("");
const saveError = ref(false);
const holidaySettings = ref({});

const emptyRatings = () =>
  Object.fromEntries(
    PERFORMANCE_REVIEW_CRITERIA.map(({ key }) => [
      key,
      { score: null, note: "" },
    ]),
  );

const reviewForm = reactive({
  ratings: emptyRatings(),
  overallComment: "",
  improvementPlan: "",
});

const selectedEmployee = computed(
  () =>
    employees.value.find(
      (employee) => employee.id === selectedEmployeeUid.value,
    ) || null,
);
const selectedShortNotice = computed(
  () => shortNoticeByEmployee.value[selectedEmployeeUid.value] || [],
);
const selectedPeriodLeaves = computed(
  () => periodLeavesByEmployee.value[selectedEmployeeUid.value] || [],
);
const selectedEmergencyCount = computed(
  () =>
    selectedShortNotice.value.filter(
      (item) => item.unexpected || item.type === "病假",
    ).length,
);
const selectedWorkImpact = computed(() => summarizeWorkImpact(selectedPeriodLeaves.value));
const periodLeavesByEmployee = computed(() => {
  const records = {};
  for (const employee of employees.value) {
    records[employee.id] = leaveRequests.value
      .filter(
        (request) =>
          request.uid === employee.id &&
          request.startDate >= period.startDate &&
          request.startDate <= period.endDate,
      )
      .map((request) => {
        const workdaysNotice = countWorkdaysBetween(
          request.createdAt,
          request.startDate,
          holidaySettings.value,
        );
        const createdAt = request.createdAt?.toDate?.();
        return {
          id: request.id,
          type: request.type || "未分類",
          startDate: request.startDate,
          submittedDate: createdAt ? formatDate(createdAt) : "—",
          status: request.status,
          unexpected: request.unexpected === true,
          workImpact: getApprovedWorkImpact(request),
          workdaysNotice,
        };
      });
  }
  return records;
});
const shortNoticeByEmployee = computed(() =>
  Object.fromEntries(
    Object.entries(periodLeavesByEmployee.value).map(([uid, records]) => [
      uid,
      records.filter((record) => record.workdaysNotice !== null && record.workdaysNotice < 3),
    ]),
  ),
);
const publishedCount = computed(
  () =>
    employees.value.filter(
      (employee) => reviewsByEmployee[employee.id]?.status === "published",
    ).length,
);

onMounted(loadPage);

async function loadPage() {
  loading.value = true;
  pageError.value = "";
  managerError.value = "";
  try {
    await authReadyPromise;
    const authUser = auth.currentUser;
    if (!authUser) throw new Error("登入狀態已失效，請重新登入。");
    reviewerUid.value = authUser.uid;

    const userDoc = await getUserByUid(authUser.uid);
    if (!userDoc) throw new Error("找不到使用者資料，請聯絡管理者。");
    reviewerName.value = userDoc.displayName || authUser.displayName || "";
    canReview.value = canManagePerformanceReviews(userDoc);
    canAssignSupervisors.value = ["admin", "管理者"].includes(userDoc.role);

    const tasks = [loadMyReviews(authUser.uid)];
    if (canReview.value) {
      tasks.push(loadManagerData(userDoc, authUser.uid));
    }
    await Promise.all(tasks);
  } catch (error) {
    console.error("載入員工考評失敗:", error);
    pageError.value = error.message || "考評資料載入失敗，請稍後再試。";
  } finally {
    loading.value = false;
  }
}

async function loadMyReviews(uid) {
  const snapshot = await getDocs(
    query(
      collection(db, "employeeEvaluations"),
      where("employeeUid", "==", uid),
      where("status", "==", "published"),
    ),
  );
  myReviews.value = snapshot.docs
    .map((item) => ({ id: item.id, ...item.data() }))
    .sort((a, b) => String(b.periodKey).localeCompare(String(a.periodKey)));
}

async function loadManagerData(userDoc, uid) {
  department.value = userDoc.dept;
  if (
    department.value === undefined ||
    department.value === null ||
    department.value === ""
  ) {
    managerError.value = "主管尚未設定部門，無法載入部門考評。";
    return;
  }

  try {
    const [{ employees: assignedEmployees, reviews }, leaveSnapshot, settings] = await Promise.all([
      loadReviewAssignments(db, uid, department.value),
      getDocs(
        query(
          collection(db, "leaveRequests"),
          where("dept", "==", department.value),
        ),
      ),
      getSystemSettings(),
    ]);

    employees.value = assignedEmployees
      .sort((a, b) =>
        String(a.displayName || a.name || "").localeCompare(
          String(b.displayName || b.name || ""),
          "zh-Hant",
        ),
      );
    const crossDepartment = employees.value.filter(
      (employee) => employee.dept !== department.value,
    );
    const assignedLeaveSnapshots = await Promise.all(crossDepartment.map((employee) =>
      getDocs(query(collection(db, "leaveRequests"), where("uid", "==", employee.id))),
    ));
    const leaveMap = new Map(
      [...leaveSnapshot.docs, ...assignedLeaveSnapshots.flatMap((snapshot) => snapshot.docs)]
        .map((item) => [item.id, { id: item.id, ...item.data() }]),
    );
    leaveRequests.value = [...leaveMap.values()];
    holidaySettings.value = {
      publicHolidays: normalizeDateList(settings.publicHolidays),
      makeupWorkdays: normalizeDateList(settings.makeupWorkdays),
      typhoonLeaveDates: normalizeDateList(settings.typhoonLeaveDates),
    };

    for (const key of Object.keys(reviewsByEmployee)) {
      delete reviewsByEmployee[key];
    }
    getOwnQuarterReviews(reviews, uid, period.key).forEach((review) => {
      if (
        review.periodKey === period.key &&
        employees.value.some((employee) => employee.id === review.employeeUid)
      ) {
        reviewsByEmployee[review.employeeUid] = {
          ...review,
        };
      }
    });

    if (employees.value.length) {
      selectEmployee(employees.value[0]);
    } else {
      selectedEmployeeUid.value = "";
    }
  } catch (error) {
    console.error("載入部門考評資料失敗:", error);
    managerError.value = error.message || "部門考評資料載入失敗。";
  }
}

function selectEmployee(employee) {
  selectedEmployeeUid.value = employee.id;
  const saved = reviewsByEmployee[employee.id];
  reviewForm.ratings = emptyRatings();
  for (const criterion of PERFORMANCE_REVIEW_CRITERIA) {
    const rating = saved?.ratings?.[criterion.key];
    reviewForm.ratings[criterion.key] = {
      score: rating?.score ?? null,
      note: rating?.note || "",
    };
  }
  reviewForm.overallComment = saved?.overallComment || "";
  reviewForm.improvementPlan = saved?.improvementPlan || "";
  saveMessage.value = "";
  saveError.value = false;
}

async function saveReview(status) {
  if (!selectedEmployee.value || saving.value) return;
  const missingRatings = PERFORMANCE_REVIEW_CRITERIA.filter(
    ({ key }) => !Number.isInteger(reviewForm.ratings[key].score),
  );
  if (status === "published" && missingRatings.length) {
    saveMessage.value = `請完成評等：${missingRatings.map((item) => item.label).join("、")}`;
    saveError.value = true;
    return;
  }
  const missingEvidence = PERFORMANCE_REVIEW_CRITERIA.filter(
    ({ key }) => !reviewForm.ratings[key].note.trim(),
  );
  if (status === "published" && missingEvidence.length) {
    saveMessage.value = `請補上具體事證或回饋：${missingEvidence.map((item) => item.label).join("、")}`;
    saveError.value = true;
    return;
  }
  if (status === "published" && !reviewForm.improvementPlan.trim()) {
    saveMessage.value = "發布前請填寫改善建議，讓員工知道後續努力方向。";
    saveError.value = true;
    return;
  }

  saving.value = true;
  saveMessage.value = "";
  saveError.value = false;
  const employee = selectedEmployee.value;
  const objectiveRecords = selectedShortNotice.value;
  const allLeaveRecords = selectedPeriodLeaves.value;
  const byType = objectiveRecords.reduce((counts, item) => {
    counts[item.type] = (counts[item.type] || 0) + 1;
    return counts;
  }, {});
  const emergencyCount = objectiveRecords.filter(
    (item) => item.unexpected || item.type === "病假",
  ).length;
  const evaluationId = getReviewDocumentId(
    period.key, employee.id, reviewerUid.value, reviewsByEmployee[employee.id],
  );

  try {
    await setDoc(
      doc(db, "employeeEvaluations", evaluationId),
      {
        employeeUid: employee.id,
        employeeName: employee.displayName || employee.name || "",
        employeeEmpNo: employee.empNo || "",
        dept: employee.dept,
        periodKey: period.key,
        periodLabel: period.label,
        periodStart: period.startDate,
        periodEnd: period.endDate,
        managerUid: reviewerUid.value,
        managerName: reviewerName.value,
        ratings: reviewForm.ratings,
        overallComment: reviewForm.overallComment.trim(),
        improvementPlan: reviewForm.improvementPlan.trim(),
        shortNoticeLeaveCount: objectiveRecords.length,
        shortNoticeLeaveByType: byType,
        shortNoticeEmergencyCount: emergencyCount,
        leaveWorkImpact: summarizeWorkImpact(allLeaveRecords),
        leaveWorkImpactLeaveCount: allLeaveRecords.length,
        leaveWorkImpactRecords: allLeaveRecords,
        shortNoticeLeaveRecords: objectiveRecords,
        status,
        publishedAt: status === "published" ? serverTimestamp() : null,
        updatedAt: serverTimestamp(),
        ...(!reviewsByEmployee[employee.id]
          ? { createdAt: serverTimestamp() }
          : {}),
      },
      { merge: true },
    );
    reviewsByEmployee[employee.id] = {
      ...(reviewsByEmployee[employee.id] || {}),
      employeeUid: employee.id,
      status,
      periodKey: period.key,
    };
    if (status === "published") {
      myReviews.value = myReviews.value.filter(
        (review) => review.id !== evaluationId,
      );
      if (employee.id === reviewerUid.value) {
        myReviews.value.unshift({
          id: evaluationId,
          employeeUid: employee.id,
          status,
          periodKey: period.key,
          periodLabel: period.label,
          ratings: reviewForm.ratings,
          overallComment: reviewForm.overallComment.trim(),
          improvementPlan: reviewForm.improvementPlan.trim(),
          shortNoticeLeaveCount: objectiveRecords.length,
          shortNoticeLeaveByType: byType,
          leaveWorkImpact: summarizeWorkImpact(allLeaveRecords),
          leaveWorkImpactLeaveCount: allLeaveRecords.length,
          managerName: reviewerName.value,
          publishedAt: new Date(),
        });
      }
    }
    saveMessage.value =
      status === "published" ? "考評已發布，員工現在可以查看。" : "草稿已儲存。";
  } catch (error) {
    console.error("儲存員工考評失敗:", error);
    saveMessage.value = error.message || "儲存失敗，請稍後再試。";
    saveError.value = true;
  } finally {
    saving.value = false;
  }
}

function normalizeDateList(value) {
  return (Array.isArray(value) ? value : [])
    .map((item) =>
      typeof item === "string" ? item : String(item?.date || ""),
    )
    .map((date) => date.slice(0, 10))
    .filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date));
}

function workImpactLabel(value) {
  return value === true ? "有影響" : value === false ? "無影響" : "未判定";
}

function formatDate(date) {
  return new Intl.DateTimeFormat("sv-SE").format(date);
}

function formatTimestamp(value) {
  const date = value?.toDate?.() || (value instanceof Date ? value : null);
  return date ? new Intl.DateTimeFormat("zh-TW").format(date) : "—";
}

function departmentLabel(value) {
  const labels = {
    1: "辦公室",
    2: "安裝",
    3: "廠內",
    4: "外勞",
  };
  return labels[normalizeReviewDepartment(value)] || value || "—";
}

function reviewStatusLabel(status) {
  return status === "published"
    ? "已發布"
    : status === "draft"
      ? "草稿"
      : "未開始";
}

function leaveStatusLabel(status) {
  return (
    {
      pending: "待審",
      approved1: "主管已核准",
      approved2: "已核准",
      rejected: "已拒絕",
    }[status] || status || "—"
  );
}

function ratingLabel(score) {
  return (
    {
      1: "待改善",
      2: "需加強",
      3: "符合期待",
      4: "良好",
      5: "優秀",
    }[score] || "未評等"
  );
}
</script>

<style scoped>
.performance-page h1,
.performance-page h2,
.performance-page h3,
.performance-page h4 {
  margin-top: 0;
}

.page-head,
.section-heading,
.editor-heading,
.published-heading,
.criterion-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 14px;
}

.page-head p,
.section-heading p,
.editor-heading p,
.published-heading p {
  margin: 4px 0 0;
}

.manager-section,
.employee-section {
  margin-top: 20px;
}

.review-layout {
  display: grid;
  grid-template-columns: minmax(250px, 0.8fr) minmax(0, 1.7fr);
  gap: 18px;
  align-items: start;
}

.employee-list,
.review-editor,
.objective-card,
.criterion-card,
.published-review {
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  background: #fff;
}

.employee-list {
  overflow: hidden;
}

.employee-row {
  display: grid;
  grid-template-columns: minmax(100px, 1fr) auto;
  gap: 4px 10px;
  width: 100%;
  padding: 11px 12px;
  border: 0;
  border-bottom: 1px solid #e5e7eb;
  background: #fff;
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.employee-row:last-child {
  border-bottom: 0;
}

.employee-row.selected {
  background: #eff6ff;
}

.employee-identity {
  display: grid;
  gap: 3px;
  min-width: 0;
}

.employee-identity b,
.employee-identity small {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.employee-identity small,
.muted-text {
  color: #6b7280;
}

.employee-status {
  font-size: 0.82rem;
  color: #374151;
}

.short-notice-count {
  grid-column: 1 / -1;
  color: #92400e;
  font-size: 0.8rem;
}

.review-editor {
  padding: 16px;
}

.status-badge,
.completion-count {
  display: inline-block;
  border-radius: 999px;
  padding: 4px 10px;
  background: #eff6ff;
  color: #1d4ed8;
  font-size: 0.84rem;
  white-space: nowrap;
}

.objective-card {
  margin: 14px 0;
  padding: 14px;
  background: #fffbeb;
}

.objective-card h4,
.objective-card p {
  margin: 0 0 8px;
}

.criteria-list {
  display: grid;
  gap: 10px;
  margin: 14px 0;
}

.criterion-card {
  padding: 12px;
}

.criterion-heading h4 {
  margin-bottom: 0;
}

.criterion-heading label {
  display: flex;
  align-items: center;
  gap: 8px;
  white-space: nowrap;
}

.textarea-label {
  display: grid;
  gap: 6px;
  margin: 12px 0;
  font-weight: 600;
}

.textarea-label textarea,
.criterion-heading select {
  width: 100%;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  padding: 8px;
  font: inherit;
}

.criterion-heading select {
  width: auto;
}

.form-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 14px;
}

.form-actions button:disabled {
  cursor: wait;
  opacity: 0.6;
}

.success-message {
  color: #166534;
}

.error-message {
  color: #b91c1c;
}

.empty-state {
  padding: 20px;
  color: #6b7280;
}

.published-review {
  margin-top: 12px;
  padding: 16px;
}

.published-criteria {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 10px;
  margin: 14px 0;
}

.published-criterion {
  padding: 11px;
  border-radius: 8px;
  background: #f9fafb;
}

.published-criterion b {
  display: block;
  margin-bottom: 6px;
}

.published-criterion span {
  color: #1d4ed8;
  font-weight: 700;
}

.published-criterion small {
  color: #4b5563;
  font-weight: 400;
}

.published-criterion p {
  margin-bottom: 0;
  white-space: pre-wrap;
}

.table-wrap {
  overflow-x: auto;
}

@media (max-width: 800px) {
  .review-layout {
    grid-template-columns: 1fr;
  }

  .page-head,
  .section-heading,
  .editor-heading,
  .published-heading {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>
