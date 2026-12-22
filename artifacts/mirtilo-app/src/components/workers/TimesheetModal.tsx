import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useGetWorkerTimesheet, useDeleteAttendanceShift } from "@workspace/api-client-react";
import { Plus, Clock, Download, X, Calendar as CalendarIcon, Euro, Pencil, Trash2, AlertTriangle, FileText, Medal } from "lucide-react";
import { format } from "date-fns";
import { keepPreviousData } from "@tanstack/react-query";
import { Modal } from "@/components/Modal";
import { Spinner } from "@/components/Spinner";
import { StatTile as Stat } from "@/components/StatTile";
import { QualityBadges } from "@/components/QualityChips";
import { ShiftEditorModal, type ShiftDraft } from "@/components/ShiftEditorModal";
import { useConfirm } from "@/components/ConfirmProvider";
import { useToast } from "@/hooks/use-toast";
import { apiUrl, useRangeReport } from "@/lib/api";
import { renderToPng, savePngAsPdf } from "@/lib/export-image";
import { daysAgoISO, fmtDate, fmtHours, fmtTime, todayISO } from "@/lib/format";
import { QUALITY_ISSUES, QUALITY_LABELS } from "@/lib/quality-issues";
import { buildTimesheetElement, type WorkerRank } from "./timesheet-export";

const MEDAL_BG = ["bg-yellow-500", "bg-slate-400", "bg-amber-600"];

/** Per-worker timesheet: shifts per day, hours, pay and CSV/PDF export. */
export function TimesheetModal({ worker, onClose }: { worker: { id: string; name: string }; onClose: () => void }) {
  const [from, setFrom] = useState(daysAgoISO(30));
  const [to, setTo] = useState(todayISO());
  const [rateInput, setRateInput] = useState("");
  const [shiftDraft, setShiftDraft] = useState<ShiftDraft | null>(null);
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const confirm = useConfirm();
  const deleteShift = useDeleteAttendanceShift();

  const handleDeleteShift = async (id: number) => {
    const ok = await confirm({ title: "Apagar este turno?", confirmLabel: "Apagar", destructive: true });
    if (!ok) return;
    try {
      await deleteShift.mutateAsync({ id });
      await queryClient.invalidateQueries();
      toast({ title: "Turno apagado" });
    } catch {
      toast({ title: "Erro ao apagar", variant: "destructive" });
    }
  };

  const hourlyRate = useMemo(() => {
    const n = Number(rateInput.replace(",", "."));
    return Number.isFinite(n) && n > 0 ? n : null;
  }, [rateInput]);

  const { data: ts, isLoading } = useGetWorkerTimesheet(
    worker.id,
    { from, to, ...(hourlyRate !== null ? { hourlyRate } : {}) },
    { query: { placeholderData: keepPreviousData } as any },
  );

  // Team ranking for the same period, to show this worker's position.
  const { data: rankingReport } = useRangeReport(from, to);

  const workerRank = useMemo<WorkerRank | null>(() => {
    if (!rankingReport?.workers) return null;
    const sorted = [...rankingReport.workers].sort((a, b) => (b.totalKg ?? 0) - (a.totalKg ?? 0));
    const idx = sorted.findIndex(w => w.workerId === worker.id);
    if (idx === -1) return null;
    const w = sorted[idx];
    const kgPorHora = w.hoursWorked ? Math.round(((w.totalKg ?? 0) / w.hoursWorked) * 100) / 100 : null;
    return { position: idx + 1, total: sorted.length, totalKg: w.totalKg ?? 0, kgPorHora };
  }, [rankingReport, worker.id]);

  const handleExportCSV = () => {
    const params = new URLSearchParams({ from, to });
    if (hourlyRate !== null) params.set("hourlyRate", String(hourlyRate));
    window.location.href = apiUrl(`/api/workers/${encodeURIComponent(worker.id)}/timesheet/export?${params}`);
  };

  const handleExportPDF = async () => {
    try {
      const content = buildTimesheetElement({ worker, from, to, hourlyRate, timesheet: ts, rank: workerRank });
      const dataUrl = await renderToPng(content);
      await savePngAsPdf(dataUrl, `folha-horas-${worker.id}-${from}${from !== to ? `-${to}` : ""}.pdf`);
      toast({ title: "PDF exportado!" });
    } catch (err) {
      console.error("Erro ao exportar PDF:", err);
      toast({ title: "Erro ao exportar PDF", variant: "destructive" });
    }
  };

  const setQuickRange = (days: number) => {
    setFrom(daysAgoISO(days));
    setTo(todayISO());
  };

  return (
    <>
      <Modal
        onClose={onClose}
        dismissOnBackdrop
        aria-labelledby="timesheet-title"
        className="max-w-4xl flex flex-col max-h-[90vh]"
        overlayClassName="bg-black/70 backdrop-blur-md overflow-y-auto"
      >
    {/* Header */}
    <div className="flex items-start justify-between p-5 border-b border-border">
      <div className="flex items-center gap-3 min-w-0">
        <div className="p-2.5 bg-primary/10 text-primary rounded-xl shrink-0">
          <Clock className="w-6 h-6" />
        </div>
        <div className="min-w-0">
          <h2 id="timesheet-title" className="text-xl font-display font-bold text-foreground truncate">Folha de Horas — {worker.name}</h2>
          <p className="text-xs text-muted-foreground font-mono">{worker.id}</p>
        </div>
      </div>
      <button onClick={onClose} className="p-2 hover:bg-muted rounded-lg text-muted-foreground hover:text-foreground shrink-0" aria-label="Fechar">
        <X className="w-5 h-5" />
      </button>
    </div>

    {/* Filters */}
    <div className="p-5 space-y-3 border-b border-border">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1">De</label>
          <div className="relative">
            <CalendarIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
            <input
              type="date"
              value={from}
              max={to}
              onChange={e => setFrom(e.target.value)}
              className="w-full bg-background border border-border rounded-xl pl-10 pr-3 py-2.5 font-medium focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1">Até</label>
          <div className="relative">
            <CalendarIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
            <input
              type="date"
              value={to}
              min={from}
              onChange={e => setTo(e.target.value)}
              className="w-full bg-background border border-border rounded-xl pl-10 pr-3 py-2.5 font-medium focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1">Valor / hora</label>
          <div className="relative">
            <Euro className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              placeholder="0.00"
              value={rateInput}
              onChange={e => setRateInput(e.target.value)}
              className="w-full bg-background border border-border rounded-xl pl-10 pr-3 py-2.5 font-medium focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button onClick={() => setQuickRange(6)} className="px-3 py-1.5 text-xs font-bold bg-muted text-muted-foreground rounded-lg hover:bg-muted/70">Últ. 7 dias</button>
        <button onClick={() => setQuickRange(13)} className="px-3 py-1.5 text-xs font-bold bg-muted text-muted-foreground rounded-lg hover:bg-muted/70">Últ. 14 dias</button>
        <button onClick={() => setQuickRange(29)} className="px-3 py-1.5 text-xs font-bold bg-muted text-muted-foreground rounded-lg hover:bg-muted/70">Últ. 30 dias</button>
        <button onClick={() => {
          const d = new Date();
          setFrom(format(new Date(d.getFullYear(), d.getMonth(), 1), "yyyy-MM-dd"));
          setTo(format(d, "yyyy-MM-dd"));
        }} className="px-3 py-1.5 text-xs font-bold bg-muted text-muted-foreground rounded-lg hover:bg-muted/70">Este mês</button>
      </div>
    </div>

    {/* Ranking position */}
    {workerRank && (
      <div className="mx-5 mt-4 p-3 bg-primary/5 border border-primary/20 rounded-xl flex items-center justify-center gap-3">
        <div className={`w-9 h-9 rounded-full flex items-center justify-center text-white font-black text-sm ${MEDAL_BG[workerRank.position - 1] ?? "bg-primary"}`}>
          {workerRank.position <= 3 ? <Medal className="w-5 h-5" /> : workerRank.position}
        </div>
        <div>
          <p className="text-sm font-bold text-primary">Posição {workerRank.position}º de {workerRank.total} trabalhadores</p>
          <p className="text-xs text-muted-foreground font-medium">{workerRank.totalKg.toFixed(2)} kg total — Ranking por Total KG</p>
          {workerRank.kgPorHora !== null && (
            <p className="text-xs font-bold text-success mt-0.5">{workerRank.kgPorHora.toFixed(2)} kg/h — Rácio de produtividade</p>
          )}
        </div>
      </div>
    )}

    {/* Stats */}
    <div className="p-5 grid grid-cols-2 sm:grid-cols-4 gap-3 border-b border-border bg-muted/20">
      <Stat label="Dias" value={ts?.totalDays?.toString() ?? "0"} />
      <Stat label="Total horas" value={ts ? `${ts.totalHours.toFixed(2)} h` : "—"} />
      <Stat label="Valor / hora" value={hourlyRate !== null ? `${hourlyRate.toFixed(2)} €` : "—"} />
      <Stat
        label="Total a pagar"
        value={ts?.totalPay !== null && ts?.totalPay !== undefined ? `${ts.totalPay.toFixed(2)} €` : "—"}
        highlight
      />
    </div>

    {/* Days table */}
    <div className="flex-1 overflow-auto -mx-5 px-5">
      {isLoading ? (
        <div className="p-12 flex justify-center">
          <Spinner />
        </div>
      ) : !ts || ts.days.length === 0 ? (
        <div className="p-12 text-center text-muted-foreground">
          <Clock className="w-12 h-12 mx-auto mb-3 opacity-20" />
          <p>Sem dias trabalhados neste período.</p>
          <button
            onClick={() => setShiftDraft({ mode: "create", workerId: worker.id, date: to })}
            className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-primary/10 text-primary font-bold rounded-xl hover:bg-primary/20"
          >
            <Plus className="w-4 h-4" /> Adicionar turno
          </button>
        </div>
      ) : (
        <table className="w-full text-left text-sm">
          <thead className="bg-muted/50 sticky top-0">
            <tr>
              <th className="px-3 py-2 font-bold text-[11px] uppercase tracking-wider whitespace-nowrap text-muted-foreground">Data</th>
              <th className="px-3 py-2 font-bold text-[11px] uppercase tracking-wider whitespace-nowrap text-muted-foreground text-center">Entrada</th>
              <th className="px-3 py-2 font-bold text-[11px] uppercase tracking-wider whitespace-nowrap text-muted-foreground text-center">Saída</th>
              <th className="px-3 py-2 font-bold text-[11px] uppercase tracking-wider whitespace-nowrap text-muted-foreground text-right">Horas</th>
              <th className="px-3 py-2 font-bold text-[11px] uppercase tracking-wider whitespace-nowrap text-warning-foreground/80 text-center" title="Ocorrências de qualidade">
                <AlertTriangle className="w-3.5 h-3.5 inline" /> Ocor.
              </th>
              <th className="px-3 py-2 font-bold text-[11px] uppercase tracking-wider whitespace-nowrap text-primary text-right">Valor (€)</th>
              <th className="px-3 py-2 font-bold text-[11px] uppercase tracking-wider whitespace-nowrap text-muted-foreground text-center">Ações</th>
            </tr>
          </thead>
          <tbody>
            {ts.days.map(d => {
              // Cada dia pode ter vários turnos. A Data e as Ocorrências
              // (que são por dia) ocupam todas as linhas via rowSpan; cada
              // turno tem a sua própria linha de entrada/saída/horas/valor.
              const shifts = d.shifts ?? [];
              const rows = Math.max(shifts.length, 1);
              return shifts.map((s, idx) => (
                <tr key={s.id} className="border-b border-border/50 hover:bg-muted/20" data-testid={`timesheet-row-${s.id}`}>
                  {idx === 0 && (
                    <td className="px-3 py-2 font-medium text-foreground align-top" rowSpan={rows}>
                      <div>{fmtDate(d.date)}</div>
                      {rows > 1 && (
                        <div className="text-xs text-muted-foreground mt-1">{rows} turnos · {fmtHours(d.hoursWorked)}</div>
                      )}
                      <button
                        onClick={() => setShiftDraft({ mode: "create", workerId: worker.id, date: d.date })}
                        className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
                        title="Adicionar turno neste dia"
                      >
                        <Plus className="w-3 h-3" /> turno
                      </button>
                    </td>
                  )}
                  <td className="px-3 py-2 text-center font-mono text-foreground">{fmtTime(s.checkInAt)}</td>
                  <td className="px-3 py-2 text-center font-mono text-foreground">{fmtTime(s.checkOutAt)}</td>
                  <td className="px-3 py-2 text-right font-bold text-foreground">{fmtHours(s.hoursWorked)}</td>
                  {idx === 0 && (
                    <td className="px-3 py-2 text-center align-top" rowSpan={rows}>
                      {d.totalIssues > 0 ? (
                        <div className="inline-flex items-center gap-1" title={
                          QUALITY_ISSUES
                            .filter(k => (d.issuesByType?.[k] ?? 0) > 0)
                            .map(k => `${QUALITY_LABELS[k]}: ${d.issuesByType[k]}`)
                            .join(" · ")
                        }>
                          <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-warning/20 text-warning-foreground">
                            {d.totalIssues}
                          </span>
                          <span className="hidden sm:inline-flex gap-0.5">
                            <QualityBadges
                            issues={QUALITY_ISSUES.filter(k => (d.issuesByType?.[k] ?? 0) > 0)}
                            className="text-[9px] px-1 py-0.5"
                          />
                          </span>
                        </div>
                      ) : (
                        <span className="text-muted-foreground text-xs">—</span>
                      )}
                    </td>
                  )}
                  <td className="px-3 py-2 text-right">
                    {s.pay !== null && s.pay !== undefined ? (
                      <span className="bg-success/10 text-success px-2.5 py-1 rounded-lg font-bold">
                        {s.pay.toFixed(2)}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-center">
                    <div className="flex items-center justify-center gap-2">
                      <button onClick={() => setShiftDraft({ mode: "edit", id: s.id, date: d.date, checkInAt: s.checkInAt, checkOutAt: s.checkOutAt })} className="p-2 rounded-lg hover:bg-primary/10 text-primary transition-colors" title="Editar turno" aria-label="Editar turno">
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button onClick={() => handleDeleteShift(s.id)} className="p-2 rounded-lg hover:bg-destructive/10 text-destructive transition-colors" title="Apagar turno" aria-label="Apagar turno">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ));
            })}
          </tbody>
          {ts.days.length > 0 && (
            <tfoot className="bg-muted/40 border-t-2 border-border sticky bottom-0">
              <tr>
                <td className="px-3 py-2 font-display font-bold uppercase text-foreground" colSpan={3}>Total</td>
                <td className="px-3 py-2 text-right font-display font-black text-foreground">{ts.totalHours.toFixed(2)} h</td>
                <td className="px-3 py-2 text-center font-display font-black text-warning-foreground/80">
                  {ts.days.reduce((acc, d) => acc + (d.totalIssues ?? 0), 0)}
                </td>
                <td className="px-3 py-2 text-right font-display font-black text-primary">
                  {ts.totalPay !== null ? `${ts.totalPay.toFixed(2)} €` : "—"}
                </td>
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      )}
    </div>

    {/* Footer */}
    <div className="p-4 border-t border-border flex flex-col sm:flex-row gap-3">
      <button
        onClick={onClose}
        className="flex-1 py-3 bg-muted text-foreground font-bold rounded-xl hover:bg-muted/80"
      >
        Fechar
      </button>
      <button
        onClick={handleExportCSV}
        disabled={!ts || ts.days.length === 0}
        className="flex-1 flex items-center justify-center gap-2 py-3 bg-secondary text-secondary-foreground font-bold rounded-xl hover:bg-secondary/80 disabled:opacity-50"
      >
        <Download className="w-5 h-5" />
        CSV
      </button>
      <button
        onClick={handleExportPDF}
        disabled={!ts || ts.days.length === 0}
        className="flex-1 flex items-center justify-center gap-2 py-3 bg-primary text-primary-foreground font-bold rounded-xl shadow-lg shadow-primary/25 hover:shadow-primary/40 disabled:opacity-50"
      >
        <FileText className="w-5 h-5" />
        PDF
      </button>
    </div>
      </Modal>
      {shiftDraft && <ShiftEditorModal draft={shiftDraft} onClose={() => setShiftDraft(null)} />}
    </>
  );
}
