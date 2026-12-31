export function calculateFirstPaymentLeaveDetails(
  details,
  firstHourlyRate,
  originalHourlyRate,
  salaryType,
) {
  return details.map((leave) => {
    let deduction = 0;
    if (salaryType !== "時薪") {
      const hours = leave.firstPaymentHours != null
        ? Number(leave.firstPaymentHours) || 0
        : leave.unit === "小時"
          ? Number(leave.hours) || 0
          : (Number(leave.days) || 0) * 8;
      const type = String(leave.type || "").trim();
      if (hours > 0) {
        const factor = [
          "年假（特休）",
          "特休",
          "婚假",
          "喪假",
          "產假",
          "陪產假",
          "公假",
        ].includes(type)
          ? 0
          : type === "病假" || type === "生理假"
            ? 0.5
            : 1;
        deduction = Math.round(firstHourlyRate * hours * factor);
      } else if (originalHourlyRate > 0) {
        deduction = Math.round(
          ((Number(leave.deduction) || 0) * firstHourlyRate) / originalHourlyRate,
        );
      } else {
        deduction = Number(leave.deduction) || 0;
      }
    }
    return { ...leave, deduction };
  });
}
