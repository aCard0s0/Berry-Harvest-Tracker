import type { WorkerTimesheet } from "@workspace/api-client-react";
import { APP_NAME, APP_FOOTER, BRAND } from "@/lib/brand";
import { el } from "@/lib/export-image";
import { fmtDate, fmtHours, fmtTime } from "@/lib/format";

export type WorkerRank = {
  position: number;
  total: number;
  totalKg: number;
  kgPorHora: number | null;
};

const GREY = { text: "#111827", body: "#374151", muted: "#6b7280", faint: "#9ca3af", line: "#e5e7eb", row: "#f3f4f6" };
const MEDALS = ["\uD83E\uDD47", "\uD83E\uDD48", "\uD83E\uDD49"];
const MEDAL_COLOURS = ["#eab308", "#94a3b8", "#b45309"];

function cell(text: string, styles: Partial<CSSStyleDeclaration> = {}): HTMLTableCellElement {
  return el("td", { padding: "8px 10px", ...styles }, text) as HTMLTableCellElement;
}

/**
 * Build the printable timesheet as a detached element with inline styles,
 * ready for `renderToPng`. Kept free of Tailwind so the capture is identical
 * regardless of the app's stylesheet.
 */
export function buildTimesheetElement({
  worker,
  from,
  to,
  hourlyRate,
  timesheet: ts,
  rank,
}: {
  worker: { id: string; name: string };
  from: string;
  to: string;
  hourlyRate: number | null;
  timesheet: WorkerTimesheet | undefined;
  rank: WorkerRank | null;
}): HTMLElement {
  const dateLabel = from === to ? fmtDate(from) : `${fmtDate(from)} — ${fmtDate(to)}`;

  const root = el("div", {
    width: "800px",
    padding: "32px",
    background: "#ffffff",
    fontFamily: 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif',
  });

  // Header
  const header = el("div", { textAlign: "center", marginBottom: "24px" });
  header.appendChild(el("h2", { margin: "0 0 4px", fontSize: "24px", fontWeight: "900", color: BRAND.primary }, APP_NAME));
  header.appendChild(el("p", { margin: "0", fontSize: "14px", color: GREY.muted }, "Folha de Horas"));
  header.appendChild(el("p", { margin: "4px 0 0", fontSize: "16px", fontWeight: "700", color: GREY.text }, worker.name));
  header.appendChild(el("p", { margin: "2px 0 0", fontSize: "12px", color: GREY.muted, fontFamily: "monospace" }, worker.id));
  header.appendChild(el("p", { margin: "4px 0 0", fontSize: "12px", color: GREY.muted }, dateLabel));
  if (hourlyRate !== null) {
    header.appendChild(el("p", { margin: "4px 0 0", fontSize: "12px", fontWeight: "700", color: BRAND.primary }, `Valor/hora: ${hourlyRate.toFixed(2)} €`));
  }
  root.appendChild(header);

  // Ranking position
  if (rank) {
    const wrapper = el("div", {
      display: "flex", alignItems: "center", justifyContent: "center", gap: "12px",
      marginBottom: "20px", padding: "12px 20px", background: BRAND.primarySoft,
      borderRadius: "10px", border: `2px solid ${BRAND.primaryBorder}`,
    });
    const isTop3 = rank.position <= 3;
    wrapper.appendChild(el("div", {
      width: "36px", height: "36px", borderRadius: "50%", display: "flex",
      alignItems: "center", justifyContent: "center",
      background: isTop3 ? MEDAL_COLOURS[rank.position - 1] : BRAND.primary,
      color: "#ffffff", fontWeight: "900", fontSize: isTop3 ? "20px" : "14px", lineHeight: "1",
    }, isTop3 ? MEDALS[rank.position - 1] : String(rank.position)));
    const text = el("div", { textAlign: "left" });
    text.appendChild(el("p", { margin: "0", fontSize: "14px", fontWeight: "800", color: BRAND.primaryDark }, `Posição ${rank.position}º de ${rank.total} trabalhadores`));
    text.appendChild(el("p", { margin: "2px 0 0", fontSize: "12px", fontWeight: "700", color: BRAND.primary }, `${rank.totalKg.toFixed(2)} kg total — Ranking por Total KG`));
    if (rank.kgPorHora !== null) {
      text.appendChild(el("p", { margin: "2px 0 0", fontSize: "12px", fontWeight: "800", color: BRAND.success }, `${rank.kgPorHora.toFixed(2)} kg/h — Rácio de produtividade`));
    }
    wrapper.appendChild(text);
    root.appendChild(wrapper);
  }

  if (ts && ts.days.length > 0) {
    // Stats
    const stats = el("div", { display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: "12px", marginBottom: "20px" });
    const stat = (label: string, value: string) => {
      const box = el("div", { textAlign: "center", padding: "10px", background: BRAND.primarySoft, borderRadius: "8px" });
      box.appendChild(el("p", { margin: "0 0 2px", fontSize: "10px", fontWeight: "700", color: GREY.muted, textTransform: "uppercase" }, label));
      box.appendChild(el("p", { margin: "0", fontSize: "16px", fontWeight: "900", color: BRAND.primary }, value));
      return box;
    };
    stats.appendChild(stat("Dias", String(ts.totalDays ?? 0)));
    stats.appendChild(stat("Horas", `${(ts.totalHours ?? 0).toFixed(2)} h`));
    stats.appendChild(stat("Valor/h", hourlyRate !== null ? `${hourlyRate.toFixed(2)} €` : "—"));
    stats.appendChild(stat("Total", ts.totalPay !== null ? `${ts.totalPay.toFixed(2)} €` : "—"));
    root.appendChild(stats);

    // Table
    const table = el("table", { width: "100%", borderCollapse: "collapse", fontSize: "12px", marginBottom: "16px" });
    const thead = document.createElement("thead");
    const headRow = el("tr", { background: GREY.row });
    ["Data", "Entrada", "Saída", "Horas", "Ocor.", "Valor (€)"].forEach((label, idx) => {
      headRow.appendChild(el("th", {
        padding: "8px 10px", fontWeight: "700", fontSize: "10px", textTransform: "uppercase",
        color: GREY.muted, borderBottom: `2px solid ${GREY.line}`,
        textAlign: idx === 0 ? "left" : idx === 5 ? "right" : "center",
      }, label));
    });
    thead.appendChild(headRow);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");
    for (const day of ts.days) {
      const shifts = day.shifts ?? [];
      const rows = Math.max(shifts.length, 1);
      shifts.forEach((shift, idx) => {
        const tr = el("tr", { borderBottom: `1px solid ${GREY.row}` });
        if (idx === 0) {
          const td = cell(fmtDate(day.date), { fontWeight: "600", color: GREY.text, verticalAlign: "top", borderRight: `1px solid ${GREY.row}` });
          td.rowSpan = rows;
          tr.appendChild(td);
        }
        tr.appendChild(cell(fmtTime(shift.checkInAt), { textAlign: "center", fontFamily: "monospace", color: GREY.body }));
        tr.appendChild(cell(fmtTime(shift.checkOutAt), { textAlign: "center", fontFamily: "monospace", color: GREY.body }));
        tr.appendChild(cell(fmtHours(shift.hoursWorked), { textAlign: "center", fontWeight: "700", color: GREY.text }));
        if (idx === 0) {
          const td = cell("", { textAlign: "center", verticalAlign: "top" });
          td.rowSpan = rows;
          if (day.totalIssues > 0) {
            td.appendChild(el("span", {
              display: "inline-block", fontSize: "10px", fontWeight: "800", padding: "2px 8px",
              borderRadius: "999px", background: "#fef3c7", color: "#92400e",
            }, String(day.totalIssues)));
          } else {
            td.textContent = "—";
            td.style.color = GREY.faint;
          }
          tr.appendChild(td);
        }
        const hasPay = shift.pay !== null && shift.pay !== undefined;
        tr.appendChild(cell(hasPay ? shift.pay!.toFixed(2) : "—", {
          textAlign: "right", fontWeight: "700", color: hasPay ? BRAND.success : GREY.faint,
        }));
        tbody.appendChild(tr);
      });
    }

    // Totals row
    const totalIssues = ts.days.reduce((acc, d) => acc + (d.totalIssues ?? 0), 0);
    const total = { padding: "10px", fontWeight: "900", fontSize: "13px" };
    const footRow = el("tr", { background: GREY.row, borderTop: `2px solid ${GREY.line}` });
    const label = cell("Total", { ...total, color: GREY.text });
    label.colSpan = 3;
    footRow.appendChild(label);
    footRow.appendChild(cell(`${(ts.totalHours ?? 0).toFixed(2)} h`, { ...total, textAlign: "center", color: GREY.text }));
    footRow.appendChild(cell(String(totalIssues), { ...total, textAlign: "center", color: totalIssues > 0 ? "#92400e" : GREY.faint }));
    footRow.appendChild(cell(ts.totalPay !== null ? `${ts.totalPay.toFixed(2)} €` : "—", { ...total, textAlign: "right", color: BRAND.primary }));
    tbody.appendChild(footRow);

    table.appendChild(tbody);
    root.appendChild(table);
  }

  const footer = el("div", { marginTop: "20px", paddingTop: "12px", borderTop: `1px solid ${GREY.line}`, textAlign: "center" });
  footer.appendChild(el("p", { margin: "0", fontSize: "10px", color: GREY.faint }, APP_FOOTER));
  root.appendChild(footer);

  return root;
}
