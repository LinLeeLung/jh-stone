<template>
  <div class="help-wrap">
    <div class="help-header">
      <button class="btn-back" @click="$router.back()">← 返回</button>
      <h2>薪資計算說明</h2>
      <p class="subtitle">適用系統：JH-Stone 人資管理系統 ／ 計算引擎：Cloud Function <code>calculatePayroll</code></p>
    </div>

    <div class="toc">
      <strong>目錄</strong>
      <ol>
        <li><a href="#s1">加班費與審核規則（HR）</a></li>
        <li><a href="#s2">請假扣薪</a></li>
        <li><a href="#s3">未滿月 / 月中離職計薪</a></li>
        <li><a href="#s4">薪資計算觸發方式</a></li>
        <li><a href="#s5">實領薪資公式</a></li>
        <li><a href="#s6">曠職扣薪</a></li>
        <li><a href="#s7">兩次發薪（5日 / 10日）</a></li>
        <li><a href="#s8">國定假日與補班日</a></li>
      </ol>
    </div>

    <!-- 一、加班費與審核規則 -->
    <section id="s1">
      <h3>一、加班費與審核規則（HR）</h3>
      <h4>資料來源</h4>
      <p>從 <code>overtimeRequests</code> 查詢該員工當月且已雙層主管簽核（<code>status: "approved2"</code>）的加班申請。</p>
      <h4>人資審核規則（看這段即可）</h4>
      <table>
        <thead><tr><th>關卡</th><th>角色</th><th>規則</th></tr></thead>
        <tbody>
          <tr><td>第 1 關</td><td>部門主管</td><td>先審核申請時段與打卡交集</td></tr>
          <tr><td>第 2 關</td><td>HR</td><td>做最終核準（<code>approved2</code>）後才會進薪資</td></tr>
        </tbody>
      </table>
      <p class="note">
        系統會用「申請時段」比對「當日打卡時段」：
        有完整覆蓋就核準、僅部分重疊就部分核準（只核交集時數）、完全無交集則應駁回。
      </p>
      <table>
        <thead><tr><th>比對結果</th><th>建議動作</th><th>寫入欄位</th></tr></thead>
        <tbody>
          <tr><td>有完整交集</td><td>核準</td><td><code>approvalMode: "full"</code></td></tr>
          <tr><td>部分交集</td><td>部分核準（只核交集時數）</td><td><code>approvalMode: "partial"</code>、<code>approvedHours</code></td></tr>
          <tr><td>無交集</td><td>不核準，請改駁回或先修正打卡</td><td>不應進入 <code>approved2</code></td></tr>
        </tbody>
      </table>
      <p class="note">薪資計算時，加班依核準時數（<code>approvedHours</code>）與最終核準狀態（<code>approved2</code>）計入。</p>
      <h4>計算方式（勞基法第 24 條）</h4>
      <p>時薪基準（月薪制）：<code>時薪 = 月薪 ÷ 240</code>（30天 × 8小時）</p>
      <table>
        <thead><tr><th>加班時數</th><th>費率</th></tr></thead>
        <tbody>
          <tr><td>前 2 小時</td><td>時薪 × 4/3 ≈ 1.333</td></tr>
          <tr><td>第 3 小時起</td><td>時薪 × 5/3 ≈ 1.667</td></tr>
        </tbody>
      </table>
      <p class="note">員工 App 提交加班申請 → 主管兩次審核通過 → 點「計算薪資」→ 自動加總計入</p>
    </section>

    <!-- 二、請假扣薪 -->
    <section id="s2">
      <h3>二、請假扣薪</h3>
      <h4>扣薪規則</h4>
      <table>
        <thead><tr><th>假別</th><th>扣薪比例</th></tr></thead>
        <tbody>
          <tr><td>特休、婚假、喪假、產假、公假</td><td class="ok">不扣薪</td></tr>
          <tr><td>病假、生理假</td><td class="warn">半薪（× 0.5）</td></tr>
          <tr><td>事假、無薪假</td><td class="bad">全扣（× 1.0）</td></tr>
        </tbody>
      </table>
      <p><code>扣薪 = 時薪 × 請假時數 × 比例</code>（天數 × 8 = 小時數）</p>
      <h4>遲到 / 早退扣薪（另計）</h4>
      <p>從打卡紀錄比對上下班時間，超過寬限分鐘數後按分鐘扣薪。規則於「系統設定 → 差勤規則」調整。</p>
    </section>

    <!-- 三、新進員工 -->
    <section id="s3">
      <h3>三、未滿月 / 月中離職計薪</h3>
      <p>適用條件：薪資類型為月薪制，且員工在當月的在職區間短於整月。</p>
      <p>這包含兩種情況：<strong>月中到職</strong>與<strong>月中離職</strong>。</p>
      <p><code>當月底薪（baseSalary）維持月薪不變</code></p>
      <p><code>月薪日薪基準 = 月薪 ÷ 30</code></p>
      <p><code>未上班扣薪 = 月薪日薪基準 × 未上班天數</code></p>
      <p><code>未上班扣薪會另列在扣項（partialMonthDeduction）</code></p>
      <p>系統實際使用的在職區間為：</p>
      <ul>
        <li><code>employmentStart</code> = max(到職日, 當月 1 日)</li>
        <li><code>employmentEnd</code> = min(離職日, 當月最後一日)</li>
      </ul>
      <div class="example">
        <strong>範例 1（月中到職）</strong>：5 月 15 日到職，月薪 40,000<br>
        未上班 14 天，扣薪 = (40,000 ÷ 30) × 14 ≈ 18,667<br>
        底薪顯示 <strong>40,000 元</strong>，另列未上班扣薪 <strong>18,667 元</strong>
      </div>
      <div class="example">
        <strong>範例 2（月中離職）</strong>：5 月 20 日離職，月薪 40,000<br>
        未上班 11 天，扣薪 = (40,000 ÷ 30) × 11 ≈ 14,667<br>
        底薪顯示 <strong>40,000 元</strong>，另列未上班扣薪 <strong>14,667 元</strong>
      </div>
      <div class="example">
        <strong>範例 3（同月到離職）</strong>：5 月 10 日到職，5 月 20 日離職，月薪 40,000<br>
        未上班 20 天，扣薪 = (40,000 ÷ 30) × 20 ≈ 26,667<br>
        底薪顯示 <strong>40,000 元</strong>，另列未上班扣薪 <strong>26,667 元</strong>
      </div>
      <h4>日薪制底薪</h4>
      <p>適用條件：薪資類型為日薪制。</p>
      <p><code>當月底薪 = 日薪 × 當月實際出勤天數（有 punchIn 與 punchOut）</code></p>
      <p class="note">在職區間外（到職前、離職後）不會計入加班、請假、打卡與曠職統計。</p>

      <div class="hr-key-box">
        <h4>人資必看：如果忘了填離職日，系統會怎麼算？</h4>
        <p>
          系統會把該員工視為「仍在職」，<strong>計薪區間會算到月底</strong>。
        </p>
        <ul>
          <li>月薪制可能會算成整月或超出實際在職天數。</li>
          <li>離職後日期仍可能被納入加班、請假、打卡、曠職判斷。</li>
          <li>結果容易出現多算薪資或多算異常。</li>
        </ul>
        <p class="hr-key-checklist-title">計薪前 3 秒檢查：</p>
        <ol class="hr-key-checklist">
          <li>員工資料有填到職日。</li>
          <li>離職員工有填離職日（或 leaveDate / resignDate / terminationDate）。</li>
          <li>薪資單中的 <code>employmentStart</code> / <code>employmentEnd</code> 符合預期。</li>
        </ol>
      </div>
    </section>

    <!-- 四、觸發方式 -->
    <section id="s4">
      <h3>四、薪資計算觸發方式</h3>
      <table>
        <thead><tr><th>方式</th><th>說明</th></tr></thead>
        <tbody>
          <tr><td>手動計算</td><td>薪資管理頁面選擇月份後點「計算薪資」</td></tr>
          <tr><td>自動排程</td><td><code>autoCalculatePayroll</code> 每月自動執行（計算上個月）</td></tr>
        </tbody>
      </table>
    </section>

    <!-- 五、實領公式 -->
    <section id="s5">
      <h3>五、實領薪資公式</h3>
      <div class="formula">
        實領 = 底薪 + 獎金 + 加班費 + 伙食費<br>
        　　　− 請假扣薪 − 遲到早退扣薪 − <strong>曠職扣薪</strong><br>
        　　　− 勞保費 − 健保費（本人） − 健保費（眷屬）<br>
        　　　− 便當費 − 住宿費 − 水費 − 電費 − 體檢費 − 服務費<br>
        　　　− 借款本金 − 借款利息
      </div>
      <p class="note">最小值為 0（不會出現負數）。</p>
    </section>

    <!-- 六、曠職 -->
    <section id="s6">
      <h3>六、曠職扣薪</h3>
      <p><strong>定義：</strong>工作日無完整上下班打卡且無核准請假；只有上班或只有下班都視為打卡不完整。</p>
      <h4>自動偵測條件（全部符合才計入）</h4>
      <table>
        <thead><tr><th>條件</th><th>說明</th></tr></thead>
        <tbody>
          <tr><td>① 非未來日期</td><td>計算當天之後不納入</td></tr>
          <tr><td>② 非到職前</td><td>員工 <code>startDate</code> 之前不計</td></tr>
          <tr><td>③ 非週末</td><td>週六、日跳過（補班日除外）</td></tr>
          <tr><td>④ 非國定假日</td><td>需在「系統設定 → 國定假日」中設定</td></tr>
          <tr><td>⑤ 無完整出勤打卡</td><td><code>attendance</code> 中找不到當日完整 <code>punchIn</code> 與 <code>punchOut</code></td></tr>
          <tr><td>⑥ 無核准請假</td><td><code>leaveRequests</code> 中無 <code>approved2</code> 假單涵蓋該日</td></tr>
        </tbody>
      </table>
      <h4>扣薪計算</h4>
      <p><code>日薪 = 月薪 ÷ 240 × 8</code></p>
      <p><code>曠職扣薪 = 日薪 × 曠職天數</code></p>
    </section>

    <!-- 七、兩次發薪 -->
    <section id="s7">
      <h3>七、兩次發薪（5 日 / 10 日）</h3>
      <h4>5 日實發</h4>
      <p>5 日請假扣薪以投保薪資 ÷ 240 為時薪，依假別與請假時數逐筆計算；完整薪資仍以原薪資計算，差額反映於 10 日補發。</p>
      <div class="formula">
        5日實發 = max(0,<br>
        　投保薪資 + 申報加班費（不含週六、週日）<br>
        　− <strong>請假扣薪</strong> − <strong>曠職扣薪</strong> − <strong>遲到/早退扣薪</strong><br>
        　− <strong>勞保費</strong> − <strong>健保費（本人）</strong> − <strong>眷屬健保費</strong><br>
        　− <strong>互助金</strong> − <strong>便當費</strong><br>
        　)
      </div>
      <h4>10 日補發</h4>
      <p><code>10日補發 = 實領 − 5日實發</code></p>
      <div class="note">
        週六、週日加班與出勤明細只列入 10 日，不列入 5 日薪資單。<br>
        其他減項會在實領薪資中扣除，因此反映於 10 日補發。<br>
        若底薪高於投保薪資或加班費較多，差額於 10 日補齊。<br>
        若 5 日已多發，10 日補發為負數（補扣）。
      </div>
    </section>

    <!-- 八、假日設定 -->
    <section id="s8">
      <h3>八、國定假日與補班日</h3>
      <p>均在「<strong>系統設定</strong>」中維護，支援手動新增及一鍵自動載入。</p>
      <table>
        <thead><tr><th>類型</th><th>效果</th><th>設定位置</th></tr></thead>
        <tbody>
          <tr>
            <td>國定假日</td>
            <td class="ok">該日不計曠職</td>
            <td>系統設定 → 國定假日 / 公司休假日</td>
          </tr>
          <tr>
            <td>補班日</td>
            <td class="warn">週末視為工作日；無打卡 → 計曠職</td>
            <td>系統設定 → 補班日</td>
          </tr>
        </tbody>
      </table>
      <h4>判斷邏輯</h4>
      <div class="logic-flow">
        <div class="lf-row">該日 → 是補班日？</div>
        <div class="lf-branch">
          <div class="lf-yes">是 → 當作工作日，繼續往下判斷</div>
          <div class="lf-no">否 → 是週末？→ 直接跳過（不計曠職）</div>
        </div>
        <div class="lf-row">繼續判斷 → 是國定假日？→ 跳過</div>
        <div class="lf-row">→ 有完整上下班打卡？→ 跳過</div>
        <div class="lf-row">→ 有核准請假？→ 跳過</div>
        <div class="lf-row lf-result">→ 以上皆否 → <strong>計為曠職</strong></div>
      </div>
    </section>
  </div>
</template>

<script setup>
// 此頁面為純靜態說明，不需要任何資料請求
</script>

<style scoped>
.help-wrap {
  max-width: 820px;
  margin: 0 auto;
  padding: 24px 20px 60px;
  font-size: 0.95rem;
  line-height: 1.75;
  color: #222;
}
.help-header {
  margin-bottom: 24px;
}
.btn-back {
  background: none;
  border: none;
  color: #2563eb;
  cursor: pointer;
  font-size: 0.9rem;
  padding: 0;
  margin-bottom: 8px;
}
.btn-back:hover { text-decoration: underline; }
h2 {
  font-size: 1.6rem;
  margin: 4px 0 6px;
  border-bottom: 2px solid #2563eb;
  padding-bottom: 8px;
}
.subtitle { color: #666; font-size: 0.85rem; margin: 0; }
.toc {
  background: #f8faff;
  border: 1px solid #d0dff8;
  border-radius: 8px;
  padding: 14px 18px;
  margin-bottom: 28px;
}
.toc ol { margin: 6px 0 0; padding-left: 20px; }
.toc a { color: #2563eb; text-decoration: none; }
.toc a:hover { text-decoration: underline; }
section {
  margin-bottom: 32px;
  padding-top: 4px;
}
h3 {
  font-size: 1.15rem;
  border-left: 4px solid #2563eb;
  padding-left: 10px;
  margin: 0 0 14px;
}
h4 {
  font-size: 0.97rem;
  margin: 16px 0 6px;
  color: #333;
}
table {
  width: 100%;
  border-collapse: collapse;
  margin: 8px 0 14px;
  font-size: 0.9rem;
}
th, td {
  border: 1px solid #dde;
  padding: 7px 12px;
  text-align: left;
  vertical-align: top;
}
th { background: #f0f2f8; font-weight: 600; }
code {
  background: #f0f2f8;
  border-radius: 4px;
  padding: 1px 5px;
  font-family: ui-monospace, Consolas, monospace;
  font-size: 0.88em;
}
.formula {
  background: #f7f9ff;
  border: 1px solid #cdd9f5;
  border-radius: 6px;
  padding: 12px 16px;
  font-family: ui-monospace, Consolas, monospace;
  font-size: 0.9rem;
  line-height: 1.9;
  margin: 8px 0;
}
.example {
  background: #fff8e1;
  border-left: 4px solid #ffc107;
  padding: 10px 14px;
  border-radius: 0 6px 6px 0;
  margin: 8px 0;
  font-size: 0.9rem;
}
.note {
  color: #555;
  font-size: 0.88rem;
  background: #f5f5f5;
  border-left: 3px solid #ccc;
  padding: 6px 12px;
  border-radius: 0 4px 4px 0;
  margin: 6px 0;
}
.ok   { color: #1a7a3c; font-weight: 600; }
.warn { color: #b45309; font-weight: 600; }
.bad  { color: #c0392b; font-weight: 600; }
.logic-flow {
  background: #f7f9ff;
  border: 1px solid #cdd9f5;
  border-radius: 6px;
  padding: 12px 16px;
  font-size: 0.9rem;
  line-height: 2;
}
.lf-row { margin-left: 0; }
.lf-branch { margin-left: 18px; }
.lf-yes { color: #1a7a3c; }
.lf-no  { color: #b45309; }
.lf-result { color: #c0392b; margin-top: 4px; }

.hr-key-box {
  margin-top: 14px;
  background: #fff5f5;
  border: 1px solid #f3bcbc;
  border-left: 5px solid #dc2626;
  border-radius: 6px;
  padding: 12px 14px;
}
.hr-key-box h4 {
  margin-top: 0;
  color: #991b1b;
}
.hr-key-box ul {
  margin: 8px 0 6px;
  padding-left: 20px;
}
.hr-key-checklist-title {
  margin: 8px 0 2px;
  font-weight: 600;
}
.hr-key-checklist {
  margin: 4px 0 0;
  padding-left: 20px;
}
</style>
