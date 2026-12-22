import { APP_NAME, APP_FOOTER, BRAND } from "@/lib/brand";
import type { DayPeriod, RangeReport, RangeReportWorker } from "@/lib/api";
import { el } from "@/lib/export-image";
import { fmtDate } from "@/lib/format";

/**
 * Build the shareable ranking card as a detached element with inline styles,
 * ready for `renderToPng`. `showNames: false` anonymises workers to their IDs.
 */
export function buildRankingElement({
  dateFrom,
  dateTo,
  period,
  report,
  sortedWorkers,
  showNames,
}: {
  dateFrom: string;
  dateTo: string;
  period: DayPeriod;
  report: RangeReport;
  sortedWorkers: RangeReportWorker[];
  showNames: boolean;
}): HTMLElement {
  const dateLabel = dateFrom === dateTo
    ? fmtDate(dateFrom)
    : `${fmtDate(dateFrom)} \u2014 ${fmtDate(dateTo)}`;
  const periodLabel = period === "morning" ? "Manh\u00e3 (00-13h)" : period === "afternoon" ? "Tarde (14-23h)" : "";

  const root = document.createElement("div");
  root.style.width = "960px";
  root.style.padding = "24px";
  root.style.background = "#ffffff";
  root.style.fontFamily = 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';


  const header = el("div", { textAlign: "center", marginBottom: "24px" });
  const h3 = el("h3", { margin: "0 0 4px", fontSize: "28px", fontWeight: "900", color: BRAND.primary }, APP_NAME);
  const p1 = el("p", { margin: "0", fontSize: "14px", color: "#6b7280" }, "Ranking de Produtividade");
  const p2 = el("p", { margin: "4px 0 0", fontSize: "12px", color: "#6b7280" }, dateLabel);
  header.appendChild(h3);
  header.appendChild(p1);
  header.appendChild(p2);
  if (periodLabel) {
    const p3 = el("p", { margin: "4px 0 0", fontSize: "12px", fontWeight: "700", color: BRAND.primary }, periodLabel);
    header.appendChild(p3);
  }
  root.appendChild(header);

  const stats = el("div", { display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: "12px", marginBottom: "24px" });
  const mkStat = (label: string, value: string) => {
    const box = el("div", { textAlign: "center", padding: "12px", background: BRAND.primarySoft, borderRadius: "8px" });
    const lbl = el("p", { margin: "0 0 4px", fontSize: "11px", fontWeight: "700", color: "#6b7280", textTransform: "uppercase" }, label);
    const val = el("p", { margin: "0", fontSize: "20px", fontWeight: "900", color: BRAND.primary }, value);
    box.appendChild(lbl);
    box.appendChild(val);
    return box;
  };
  stats.appendChild(mkStat("Total", `${(report.totalKg ?? 0).toFixed(1)} kg`));
  stats.appendChild(mkStat("Caixas", String(report.totalRecords ?? 0)));
  stats.appendChild(mkStat("Equipa", String(report.workers.length ?? 0)));
  root.appendChild(stats);

  const grid = el("div", { display: "grid", gridTemplateColumns: "repeat(2,1fr)", gap: "14px" });
  sortedWorkers.forEach((w, i) => {
    const isMedal = i < 3;
    const bg = "#ffffff";
    const border = "#e5e7eb";
    const rankColor = i === 0 ? "#eab308" : i === 1 ? "#94a3b8" : i === 2 ? "#b45309" : "#6b7280";
    const medalEmoji = i === 0 ? "\uD83E\uDD47" : i === 1 ? "\uD83E\uDD48" : i === 2 ? "\uD83E\uDD49" : "";

    const card = el("div", { display: "flex", alignItems: "center", gap: "12px", padding: "14px", borderRadius: "10px", background: bg, border: `2px solid ${border}` });

    // Rank badge — medal for top 3, circle for others
    const rankWrapper = el("div", { width: "44px", height: "44px", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: "0" });
    if (isMedal) {
      const medalCircle = el("div", { width: "44px", height: "44px", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", background: rankColor, fontSize: "24px", lineHeight: "1" }, medalEmoji);
      rankWrapper.appendChild(medalCircle);
    } else {
      const numCircle = el("div", { width: "36px", height: "36px", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", background: "#f3f4f6", border: "2px solid #e5e7eb", fontWeight: "900", fontSize: "16px", color: "#6b7280" }, String(i + 1));
      rankWrapper.appendChild(numCircle);
    }
    card.appendChild(rankWrapper);

    const info = el("div", { flex: "1", minWidth: "0" });
    if (showNames) {
      const nameP = el("p", { margin: "0", fontWeight: "800", fontSize: "15px", color: "#111827", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, w.workerName);
      const idP = el("p", { margin: "3px 0 0", fontSize: "12px", color: "#6b7280", fontFamily: "monospace", fontWeight: "600" }, w.workerId);
      info.appendChild(nameP);
      info.appendChild(idP);
    } else {
      const anonP = el("p", { margin: "0", fontWeight: "800", fontSize: "15px", color: "#111827" }, w.workerId);
      info.appendChild(anonP);
    }
    if (w.totalIssues > 0) {
      const badge = el("span", { display: "inline-block", marginTop: "4px", fontSize: "10px", fontWeight: "800", padding: "2px 8px", borderRadius: "999px", background: "#fef3c7", color: "#92400e" }, `${w.totalIssues} ocor.`);
      info.appendChild(badge);
    }
    card.appendChild(info);

    const right = el("div", { textAlign: "right", flexShrink: "0" });
    const kgP = el("p", { margin: "0", fontWeight: "900", fontSize: "22px", color: BRAND.primary });
    kgP.textContent = `${(w.totalKg ?? 0).toFixed(2)} `;
    const kgSpan = el("span", { fontSize: "13px", fontWeight: "600", color: "#6b7280" }, "kg");
    kgP.appendChild(kgSpan);
    right.appendChild(kgP);
    const cxMeta = el("p", { margin: "3px 0 0", fontSize: "12px", color: "#6b7280", fontWeight: "600" }, `${w.totalCaixas} cx`);
    right.appendChild(cxMeta);

    const kgh = w.kgPorHora ?? 0;
    const kghBadge = el("span", { display: "inline-block", marginTop: "4px", fontSize: "12px", fontWeight: "900", padding: "3px 10px", borderRadius: "6px", background: BRAND.primaryDark, color: "#ffffff" }, `${kgh.toFixed(2)} kg/h`);
    right.appendChild(kghBadge);
    card.appendChild(right);

    grid.appendChild(card);
  });
  root.appendChild(grid);

  const footer = el("div", { marginTop: "24px", paddingTop: "16px", borderTop: "1px solid #e5e7eb", textAlign: "center" });
  footer.appendChild(el("p", { margin: "0", fontSize: "11px", color: "#6b7280" }, APP_FOOTER));
  root.appendChild(footer);

  return root;
}
