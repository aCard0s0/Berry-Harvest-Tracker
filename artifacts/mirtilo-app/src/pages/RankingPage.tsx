import { useMemo, useState } from "react";
import { useListWeighRecords, useUpdateWeighRecord, useDeleteWeighRecord, type UpdateWeighRecordBody } from "@workspace/api-client-react";
import { Trophy, Download, Calendar as CalendarIcon, Medal, Filter, ListOrdered, Clock, AlertTriangle, Pencil, Trash2, Camera, FileText, Eye, EyeOff, X } from "lucide-react";
import { format, isValid, parseISO } from "date-fns";
import { keepPreviousData } from "@tanstack/react-query";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { Modal } from "@/components/Modal";
import { SearchInput } from "@/components/SearchInput";
import { FilterBar, FilterChips, FilterSummary, ToggleChip } from "@/components/FilterChips";
import { SortTh, TableEmpty, WorkerCell, workerTdClass, rowActionClass, tableClass, tdClass, thClass, theadClass, trClass } from "@/components/DataTable";
import { useSort } from "@/hooks/use-sort";
import { compareValues, matchesQuery, type SortDir } from "@/lib/search";
import { QUALITY_ISSUES, QUALITY_LABELS } from "@/lib/quality-issues";
import { Spinner } from "@/components/Spinner";
import { QualityBadges } from "@/components/QualityChips";
import { useConfirm } from "@/components/ConfirmProvider";
import { buildRankingElement } from "@/components/ranking/ranking-export";
import { apiUrl, useRangeReport, type DayPeriod } from "@/lib/api";
import { APP_NAME, APP_FOOTER } from "@/lib/brand";
import { downloadDataUrl, renderToPng, savePngAsPdf } from "@/lib/export-image";
import { daysAgoISO, fmtDate, fmtHours, todayISO } from "@/lib/format";

type RankSortKey = "name" | "kg" | "kgPorHora" | "caixas" | "horas" | "media" | "cxh" | "issues";
type RecordSortKey = "time" | "worker" | "weight";
type OriginFilter = "all" | "scale" | "manual";

const RANK_SORT_DIRS: Partial<Record<RankSortKey, SortDir>> = { name: "asc" };
const RECORD_SORT_DIRS: Partial<Record<RecordSortKey, SortDir>> = { worker: "asc" };
const MEDAL_TEXT = ["text-yellow-500", "text-slate-400", "text-amber-700"];

/** "HH:mm" → minutes since midnight; `fallback` when the field is empty. */
const toMinutes = (hhmm: string, fallback: number) => {
  const [h, m] = hhmm.split(":").map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : fallback;
};
type Tab = "ranking" | "weighings";

/** Flat hourly labour cost used for the "Custo equipa" estimate. */
const TEAM_HOURLY_COST_EUR = 7.5;
const MIN_GRAMS = 50;
const MAX_GRAMS = 10000;

/** Quick date ranges, as "days ago" for the start and end of the range. */
const QUICK_RANGES = [
  { label: "Hoje", from: 0, to: 0 },
  { label: "Ontem", from: 1, to: 1 },
  { label: "7 dias", from: 6, to: 0 },
  { label: "30 dias", from: 29, to: 0 },
];

const PERIODS: { key: DayPeriod; label: string }[] = [
  { key: "all", label: "Dia todo" },
  { key: "morning", label: "Manhã (00–13h)" },
  { key: "afternoon", label: "Tarde (14–23h)" },
];

const dateInputClass =
  "w-full bg-background border border-border rounded-xl pl-10 pr-3 py-2.5 font-medium text-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20";

const isDateISO = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && isValid(parseISO(v));

export default function RankingPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const [dateFrom, setDateFrom] = useState(todayISO());
  const [dateTo, setDateTo] = useState(todayISO());
  
  const { sort: rankSort, toggle: toggleRankSort } = useSort<RankSortKey>({ key: "kg", dir: "desc" }, RANK_SORT_DIRS);
  const { sort: recordSort, toggle: toggleRecordSort } = useSort<RecordSortKey>({ key: "time", dir: "desc" }, RECORD_SORT_DIRS);
  const [rankSearch, setRankSearch] = useState("");
  const [onlyWithHours, setOnlyWithHours] = useState(false);
  const [onlyWithIssues, setOnlyWithIssues] = useState(false);
  const [originFilter, setOriginFilter] = useState<OriginFilter>("all");
  const [onlyEdited, setOnlyEdited] = useState(false);
  const [recordsOnlyIssues, setRecordsOnlyIssues] = useState(false);
  const [tab, setTab] = useState<Tab>("ranking");
  const [hourFrom, setHourFrom] = useState("00:00");
  const [hourTo, setHourTo] = useState("23:59");
  const [workerFilter, setWorkerFilter] = useState("");
  const [editingRecord, setEditingRecord] = useState<{ id: number; weightGrams: number; timestamp: string } | null>(null);
  const [editWeight, setEditWeight] = useState("");
  const [editTimestamp, setEditTimestamp] = useState("");

  const updateRecord = useUpdateWeighRecord();
  const deleteRecord = useDeleteWeighRecord();

  const [period, setPeriod] = useState<DayPeriod>("all");
  const { data: report, isLoading, isFetching, isError: reportError } = useRangeReport(dateFrom, dateTo, period);
  const isSingleDay = dateFrom === dateTo;

  // Keep the range valid: clearing a date input or picking "from" after "to"
  // used to send an empty or inverted range to the API.
  const changeFrom = (v: string) => {
    if (!isDateISO(v)) return;
    setDateFrom(v);
    if (v > dateTo) setDateTo(v);
  };
  const changeTo = (v: string) => {
    if (!isDateISO(v)) return;
    setDateTo(v);
    if (v < dateFrom) setDateFrom(v);
  };
  const { data: allRecords = [], isLoading: recordsLoading } = useListWeighRecords({ date: dateFrom }, { query: { placeholderData: keepPreviousData } as any });

  const hourRangeInverted = useMemo(() => toMinutes(hourFrom, 0) > toMinutes(hourTo, 1439), [hourFrom, hourTo]);

  const originCounts = useMemo(() => {
    const manual = allRecords.filter(r => r.scaleId?.includes("MANUAL")).length;
    return { all: allRecords.length, manual, scale: allRecords.length - manual };
  }, [allRecords]);

  const filteredRecords = useMemo(() => {
    const fromRaw = toMinutes(hourFrom, 0);
    const toRaw = toMinutes(hourTo, 1439);
    const fromMin = Math.min(fromRaw, toRaw);
    const toMin = Math.max(fromRaw, toRaw);
    return allRecords
      .filter(r => {
        const d = new Date(r.timestamp);
        const min = d.getHours() * 60 + d.getMinutes();
        if (min < fromMin || min > toMin) return false;
        const isManual = !!r.scaleId?.includes("MANUAL");
        if (originFilter === "manual" && !isManual) return false;
        if (originFilter === "scale" && isManual) return false;
        if (onlyEdited && !r.editedAt) return false;
        if (recordsOnlyIssues && !(r.qualityIssues && r.qualityIssues.length > 0)) return false;
        return matchesQuery(workerFilter, r.workerName, r.workerId, String(r.weightGrams));
      })
      .sort((a, b) => {
        switch (recordSort.key) {
          case "weight": return compareValues(a.weightGrams, b.weightGrams, recordSort.dir);
          case "worker": return compareValues(a.workerName, b.workerName, recordSort.dir) || compareValues(a.timestamp, b.timestamp, "desc");
          default: return compareValues(a.timestamp, b.timestamp, recordSort.dir);
        }
      });
  }, [allRecords, hourFrom, hourTo, workerFilter, originFilter, onlyEdited, recordsOnlyIssues, recordSort]);

  const clearRecordFilters = () => {
    setWorkerFilter("");
    setHourFrom("00:00");
    setHourTo("23:59");
    setOriginFilter("all");
    setOnlyEdited(false);
    setRecordsOnlyIssues(false);
  };

  const filteredTotalKg = useMemo(() => filteredRecords.reduce((acc, r) => acc + r.weightGrams, 0) / 1000, [filteredRecords]);

  /**
   * The ranking in its current order. This is what "rank" means and what gets
   * exported, so the search box below never changes anyone's position.
   */
  const sortedWorkers = useMemo(() => {
    if (!report?.workers) return [];
    const { key, dir } = rankSort;
    return report.workers
      .filter(w => !onlyWithHours || (w.hoursWorked !== null && w.hoursWorked > 0))
      .sort((a, b) => {
        const byKg = b.totalKg - a.totalKg;
        switch (key) {
          case "name": return compareValues(a.workerName, b.workerName, dir);
          // Workers without recorded hours have no kg/h: always listed last.
          case "kgPorHora": return compareValues(a.kgPorHora, b.kgPorHora, dir) || byKg;
          case "caixas": return compareValues(a.totalCaixas, b.totalCaixas, dir) || byKg;
          case "horas": return compareValues(a.hoursWorked, b.hoursWorked, dir) || byKg;
          case "media": return compareValues(a.mediaGrPorCaixa, b.mediaGrPorCaixa, dir) || byKg;
          case "cxh": return compareValues(a.hoursWorked ? a.caixasPorHora : null, b.hoursWorked ? b.caixasPorHora : null, dir) || byKg;
          case "issues": return compareValues(a.totalIssues, b.totalIssues, dir) || byKg;
          default: return compareValues(a.totalKg, b.totalKg, dir);
        }
      });
  }, [report, rankSort, onlyWithHours]);

  // Medals only mean something when the best performer is on top.
  const showMedals = rankSort.dir === "desc" && rankSort.key !== "name" && rankSort.key !== "issues";

  /** Rows on screen: the ranking narrowed by search, keeping each rank number. */
  const visibleWorkers = useMemo(
    () =>
      sortedWorkers
        .map((w, i) => ({ w, rank: i + 1 }))
        .filter(({ w }) => (!onlyWithIssues || w.totalIssues > 0) && matchesQuery(rankSearch, w.workerName, w.workerId)),
    [sortedWorkers, rankSearch, onlyWithIssues],
  );

  const teamHours = useMemo(() => (report?.workers ?? []).reduce((acc, w) => acc + (w.hoursWorked ?? 0), 0), [report]);
  const teamKgPorHora = teamHours > 0 ? (report?.totalKg ?? 0) / teamHours : null;

  const handleExport = () => { window.location.href = apiUrl(`/api/reports/export?date=${dateFrom}`); };

  const [showExportModal, setShowExportModal] = useState(false);
  const [showNames, setShowNames] = useState(true);

  const exportFileBase = `ranking-${dateFrom}${dateFrom !== dateTo ? `-${dateTo}` : ""}`;

  const renderRankingPng = () => {
    if (!report) throw new Error("Sem dados para exportar");
    return renderToPng(buildRankingElement({ dateFrom, dateTo, period, report, sortedWorkers, showNames }));
  };

  const handleExportImage = async () => {
    try {
      downloadDataUrl(await renderRankingPng(), `${exportFileBase}.png`);
      toast({ title: "Imagem exportada!" });
    } catch (err) {
      console.error("Erro ao exportar imagem:", err);
      toast({ title: "Erro ao exportar imagem", variant: "destructive" });
    }
  };

  const handleExportPDF = async () => {
    try {
      await savePngAsPdf(await renderRankingPng(), `${exportFileBase}.pdf`, { margin: 5, align: "center" });
      toast({ title: "PDF exportado!" });
    } catch (err) {
      console.error("Erro ao exportar PDF:", err);
      toast({ title: "Erro ao exportar PDF", variant: "destructive" });
    }
  };

  const handleEdit = (id: number, weightGrams: number, timestamp: string) => {
    setEditingRecord({ id, weightGrams, timestamp });
    setEditWeight(String(weightGrams));
    setEditTimestamp(format(new Date(timestamp), "yyyy-MM-dd'T'HH:mm"));
  };

  const handleEditSave = async () => {
    if (!editingRecord) return;
    const newWeight = parseInt(editWeight, 10);
    if (isNaN(newWeight) || newWeight < MIN_GRAMS || newWeight > MAX_GRAMS) {
      toast({ title: "Peso inválido", description: `O valor tem de estar entre ${MIN_GRAMS} e ${MAX_GRAMS} g.`, variant: "destructive" });
      return;
    }
    try {
      // `timestamp` is accepted by the API but missing from the OpenAPI spec.
      const data: UpdateWeighRecordBody & { timestamp?: string } = { weightGrams: newWeight };
      if (editTimestamp) data.timestamp = new Date(editTimestamp).toISOString();
      await updateRecord.mutateAsync({ id: editingRecord.id, data });
      await queryClient.invalidateQueries();
      toast({ title: "Pesagem atualizada" });
      setEditingRecord(null);
    } catch { toast({ title: "Erro ao atualizar", variant: "destructive" }); }
  };

  const handleDelete = async (id: number) => {
    const ok = await confirm({
      title: "Apagar esta pesagem?",
      description: "Esta acção não pode ser desfeita.",
      confirmLabel: "Apagar",
      destructive: true,
    });
    if (!ok) return;
    try {
      await deleteRecord.mutateAsync({ id });
      await queryClient.invalidateQueries();
      toast({ title: "Pesagem apagada" });
    } catch { toast({ title: "Erro ao apagar", variant: "destructive" }); }
  };

  return (
    <>
      {editingRecord && (
        <Modal onClose={() => setEditingRecord(null)} aria-labelledby="edit-weighing-title" className="max-w-sm p-6 space-y-4">
            <h2 id="edit-weighing-title" className="text-lg font-bold">Editar Pesagem</h2>
            <div>
              <label className="text-sm font-medium text-muted-foreground">Peso (gramas)</label>
              <input type="number" inputMode="numeric" min={MIN_GRAMS} max={MAX_GRAMS} value={editWeight} onChange={e => setEditWeight(e.target.value)}
                className="w-full mt-1 border border-border rounded-lg px-4 py-2 text-lg font-mono focus:outline-none focus:border-primary" autoFocus />
            </div>
            <div>
              <label className="text-sm font-medium text-muted-foreground">Data e Hora</label>
              <input type="datetime-local" value={editTimestamp} onChange={e => setEditTimestamp(e.target.value)}
                className="w-full mt-1 border border-border rounded-lg px-4 py-2 font-mono focus:outline-none focus:border-primary" />
            </div>
            <div className="flex gap-3">
              <button onClick={() => setEditingRecord(null)} className="flex-1 py-2 rounded-lg border border-border font-bold hover:bg-muted/50">Cancelar</button>
              <button onClick={handleEditSave} disabled={updateRecord.isPending} className="flex-1 py-2 rounded-lg bg-primary text-primary-foreground font-bold hover:opacity-90 disabled:opacity-50">
                {updateRecord.isPending ? "A guardar…" : "Guardar"}
              </button>
            </div>
        </Modal>
      )}
      <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-3">
        <div className="bg-card p-4 sm:p-6 rounded-2xl border border-border shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-3 bg-primary/10 text-primary rounded-xl shrink-0"><Trophy className="w-6 h-6" /></div>
              <div className="min-w-0">
                <h1 className="text-2xl font-display font-bold">Ranking</h1>
                <p className="text-muted-foreground text-sm truncate">
                  {isSingleDay ? fmtDate(dateFrom) : `${fmtDate(dateFrom)} — ${fmtDate(dateTo)}`}
                  {isFetching && !isLoading && <span className="ml-2 text-primary">a actualizar…</span>}
                </p>
              </div>
            </div>
            <div className="flex gap-2 shrink-0">
              <button
                onClick={handleExport}
                title={isSingleDay ? "Exportar pesagens em CSV" : `O CSV exporta apenas ${fmtDate(dateFrom)}`}
                className="flex items-center justify-center gap-2 bg-secondary text-secondary-foreground px-4 py-2.5 rounded-xl font-bold hover:bg-secondary/80 transition-colors"
              >
                <Download className="w-4 h-4" /><span className="hidden sm:inline">CSV</span>
              </button>
              <button onClick={() => setShowExportModal(true)} disabled={isLoading || !sortedWorkers.length} className="flex items-center justify-center gap-2 bg-primary text-primary-foreground px-4 py-2.5 rounded-xl font-bold hover:bg-primary/90 transition-colors shadow-md disabled:opacity-50 disabled:cursor-not-allowed">
                <Camera className="w-4 h-4" /><span className="hidden sm:inline">Partilhar</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <label className="block flex-1 min-w-[9.5rem]">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1 block">De</span>
              <span className="relative block">
                <CalendarIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                <input type="date" value={dateFrom} max={todayISO()} onChange={(e) => changeFrom(e.target.value)} className={dateInputClass} />
              </span>
            </label>
            <label className="block flex-1 min-w-[9.5rem]">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1 block">Até</span>
              <span className="relative block">
                <CalendarIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                <input type="date" value={dateTo} min={dateFrom} max={todayISO()} onChange={(e) => changeTo(e.target.value)} className={dateInputClass} />
              </span>
            </label>
            <div className="flex gap-2 flex-wrap">
              {QUICK_RANGES.map(r => {
                const active = dateFrom === daysAgoISO(r.from) && dateTo === daysAgoISO(r.to);
                return (
                  <button
                    key={r.label}
                    onClick={() => { setDateFrom(daysAgoISO(r.from)); setDateTo(daysAgoISO(r.to)); }}
                    aria-pressed={active}
                    className={`px-3 py-2.5 text-sm font-bold rounded-xl transition-colors ${active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-muted/70"}`}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex gap-2 flex-wrap items-center">
            <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Período</span>
            {PERIODS.map(pd => (
              <button
                key={pd.key}
                onClick={() => setPeriod(pd.key)}
                aria-pressed={period === pd.key}
                className={`px-3 py-2 text-sm font-bold rounded-xl transition-colors ${period === pd.key ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-muted/70"}`}
              >
                {pd.label}
              </button>
            ))}
          </div>
          {period !== "all" && (
            <p className="text-xs text-muted-foreground">
              Com um período seleccionado, kg e caixas contam só esse período, mas as horas (e por isso kg/h) são do dia inteiro.
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
          <StatCard label="Total Colhido" value={`${(report?.totalKg ?? 0).toFixed(1) || 0} kg`} />
          <StatCard label="Total Caixas" value={report?.totalRecords.toString() || "0"} />
          <StatCard label="Trabalhadores" value={report?.workers.length.toString() || "0"} />
          <StatCard label="Custo equipa" value={`${(teamHours * TEAM_HOURLY_COST_EUR).toFixed(2)} €`} />
          <div className="col-span-2 md:col-span-1">
            <StatCard label="Kg / hora (equipa)" value={teamKgPorHora !== null ? `${(teamKgPorHora ?? 0).toFixed(2)} kg/h` : "—"} highlight />
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl p-1 flex gap-1">
          <button onClick={() => setTab("ranking")} className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-lg font-bold text-sm transition-colors ${tab === "ranking" ? "bg-primary text-primary-foreground shadow" : "text-muted-foreground hover:bg-muted/50"}`}>
            <Trophy className="w-4 h-4 shrink-0" /> Ranking<span className="hidden sm:inline"> por trabalhador</span>
          </button>
          <button onClick={() => setTab("weighings")} className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-lg font-bold text-sm transition-colors ${tab === "weighings" ? "bg-primary text-primary-foreground shadow" : "text-muted-foreground hover:bg-muted/50"}`}>
            <ListOrdered className="w-4 h-4 shrink-0" /> Pesagens<span className="hidden sm:inline">{isSingleDay ? " do dia" : ` de ${fmtDate(dateFrom)}`}</span>
          </button>

        </div>

        {tab === "ranking" && (
          <>
            <FilterBar>
              <SearchInput
                value={rankSearch}
                onChange={setRankSearch}
                placeholder="Nome ou ID…"
                label="Pesquisar trabalhador no ranking"
                className="flex-1 basis-48"
                testId="search-ranking"
              />
              <ToggleChip pressed={onlyWithHours} onChange={setOnlyWithHours} testId="toggle-only-with-hours">
                <Clock className="w-4 h-4" /> Com horas
              </ToggleChip>
              <ToggleChip pressed={onlyWithIssues} onChange={setOnlyWithIssues} testId="toggle-only-with-issues">
                <AlertTriangle className="w-4 h-4" /> Com ocorrências
              </ToggleChip>
            </FilterBar>
            <FilterSummary
              shown={visibleWorkers.length}
              total={report?.workers.length ?? 0}
              noun={["trabalhador", "trabalhadores"]}
              onClear={() => { setRankSearch(""); setOnlyWithHours(false); setOnlyWithIssues(false); }}
            >
              <span className="hidden sm:inline">· toque num cabeçalho para ordenar</span>
            </FilterSummary>
            <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden">
              {isLoading ? <div className="p-10 flex justify-center"><Spinner /></div>
              : reportError ? <TableEmpty><span className="text-destructive font-medium">Não foi possível carregar o ranking. Verifique a ligação e tente de novo.</span></TableEmpty>
              : !report?.workers.length ? <TableEmpty icon={<Trophy />}>Sem pesagens neste intervalo.</TableEmpty>
              : !visibleWorkers.length ? <TableEmpty icon={<Filter />}>Nenhum trabalhador corresponde aos filtros.</TableEmpty>
              : (
                <div className="overflow-x-auto">
                  <table className={tableClass}>
                    <thead className={theadClass}>
                      <tr>
                        <th className={`${thClass} w-10 text-center`}>#</th>
                        <SortTh sortKey="name" sort={rankSort} onSort={toggleRankSort}>Trabalhador</SortTh>
                        <SortTh sortKey="caixas" sort={rankSort} onSort={toggleRankSort} align="right">Caixas</SortTh>
                        <SortTh sortKey="kg" sort={rankSort} onSort={toggleRankSort} align="right">Kg</SortTh>
                        <SortTh sortKey="kgPorHora" sort={rankSort} onSort={toggleRankSort} align="right">Kg/h</SortTh>
                        <SortTh sortKey="horas" sort={rankSort} onSort={toggleRankSort} align="right" className="hidden md:table-cell">Horas</SortTh>
                        <SortTh sortKey="media" sort={rankSort} onSort={toggleRankSort} align="right" className="hidden sm:table-cell">Méd/cx</SortTh>
                        <SortTh sortKey="cxh" sort={rankSort} onSort={toggleRankSort} align="right" className="hidden md:table-cell">Cx/h</SortTh>
                        <SortTh sortKey="issues" sort={rankSort} onSort={toggleRankSort} align="center" className="hidden sm:table-cell">Ocor.</SortTh>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleWorkers.map(({ w, rank }) => (
                        <tr key={w.workerId} className={trClass} data-testid={`ranking-row-${w.workerId}`}>
                          <td className={`${tdClass} text-center`}>
                            {showMedals && rank <= 3
                              ? <Medal className={`w-5 h-5 mx-auto ${MEDAL_TEXT[rank - 1]}`} aria-label={`${rank}º lugar`} />
                              : <span className="font-bold text-muted-foreground tabular-nums">{rank}</span>}
                          </td>
                          <td className={`${tdClass} ${workerTdClass}`}><WorkerCell name={w.workerName} id={w.workerId} /></td>
                          <td className={`${tdClass} text-right tabular-nums`}>{w.totalCaixas}</td>
                          <td className={`${tdClass} text-right font-bold text-primary tabular-nums`}>{(w.totalKg ?? 0).toFixed(2)}</td>
                          <td className={`${tdClass} text-right tabular-nums`}>
                            {w.kgPorHora !== null ? <span className="font-bold text-success">{w.kgPorHora.toFixed(2)}</span> : <span className="text-muted-foreground">—</span>}
                          </td>
                          <td className={`${tdClass} text-right text-muted-foreground tabular-nums hidden md:table-cell`}>{fmtHours(w.hoursWorked)}</td>
                          <td className={`${tdClass} text-right text-muted-foreground tabular-nums hidden sm:table-cell`}>{(w.mediaGrPorCaixa ?? 0).toFixed(0)} g</td>
                          <td className={`${tdClass} text-right text-muted-foreground tabular-nums hidden md:table-cell`}>{w.hoursWorked ? (w.caixasPorHora ?? 0).toFixed(1) : "—"}</td>
                          <td className={`${tdClass} text-center hidden sm:table-cell`}>
                            {w.totalIssues > 0
                              ? (
                                <span
                                  className="text-xs font-bold px-2 py-0.5 rounded-full bg-warning/20 text-warning-foreground tabular-nums"
                                  title={QUALITY_ISSUES.filter(k => (w.issuesByType?.[k] ?? 0) > 0).map(k => `${QUALITY_LABELS[k]}: ${w.issuesByType[k]}`).join(" · ")}
                                >
                                  {w.totalIssues}
                                </span>
                              )
                              : <span className="text-muted-foreground text-xs">—</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}

        {tab === "weighings" && (
          <>
            <FilterBar>
              <SearchInput
                value={workerFilter}
                onChange={setWorkerFilter}
                placeholder="Nome, ID ou peso…"
                label="Pesquisar pesagens"
                className="flex-1 basis-48"
                testId="search-weighings"
              />
              <div className="flex items-center gap-1 h-10 px-2 rounded-lg border border-border bg-background" title="Intervalo de horas">
                <Clock className="w-4 h-4 text-muted-foreground shrink-0" />
                <input type="time" value={hourFrom} onChange={(e) => setHourFrom(e.target.value || "00:00")} aria-label="Desde as" className="bg-transparent font-mono text-sm focus:outline-none" />
                <span className="text-muted-foreground">–</span>
                <input type="time" value={hourTo} onChange={(e) => setHourTo(e.target.value || "23:59")} aria-label="Até às" className="bg-transparent font-mono text-sm focus:outline-none" />
              </div>
              <FilterChips<OriginFilter>
                label="Origem da pesagem"
                value={originFilter}
                onChange={setOriginFilter}
                testIdPrefix="origin"
                options={[
                  { value: "all", label: "Todas", count: originCounts.all },
                  { value: "scale", label: "Balança", count: originCounts.scale },
                  { value: "manual", label: "Manual", count: originCounts.manual },
                ]}
              />
              <ToggleChip pressed={onlyEdited} onChange={setOnlyEdited} testId="toggle-only-edited">
                <Pencil className="w-4 h-4" /> Editadas
              </ToggleChip>
              <ToggleChip pressed={recordsOnlyIssues} onChange={setRecordsOnlyIssues} testId="toggle-records-issues">
                <AlertTriangle className="w-4 h-4" /> Com ocorrências
              </ToggleChip>
            </FilterBar>
            <FilterSummary
              shown={filteredRecords.length}
              total={allRecords.length}
              noun={["pesagem", "pesagens"]}
              onClear={clearRecordFilters}
            >
              <span>· <strong className="text-primary tabular-nums">{filteredTotalKg.toFixed(2)} kg</strong></span>
              {hourRangeInverted && <span className="text-warning-foreground font-medium">· intervalo invertido: a mostrar entre {hourTo} e {hourFrom}</span>}
            </FilterSummary>
            <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden">
              {recordsLoading ? <div className="p-10 flex justify-center"><Spinner /></div>
              : !allRecords.length ? <TableEmpty icon={<ListOrdered />}>Sem pesagens em {fmtDate(dateFrom)}.</TableEmpty>
              : !filteredRecords.length ? <TableEmpty icon={<Filter />}>Nenhuma pesagem corresponde aos filtros.</TableEmpty>
              : (
                <div className="overflow-x-auto">
                  <table className={tableClass}>
                    <thead className={theadClass}>
                      <tr>
                        <SortTh sortKey="time" sort={recordSort} onSort={toggleRecordSort}>Hora</SortTh>
                        <SortTh sortKey="worker" sort={recordSort} onSort={toggleRecordSort}>Trabalhador</SortTh>
                        <SortTh sortKey="weight" sort={recordSort} onSort={toggleRecordSort} align="right">Peso</SortTh>
                        <th className={`${thClass} hidden sm:table-cell`}>Origem</th>
                        <th className={`${thClass} text-right`}><span className="sr-only">Ações</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRecords.map((r) => {
                        const wasEdited = !!r.editedAt;
                        const isManual = !!r.scaleId?.includes("MANUAL");
                        return (
                          <tr key={r.id} className={`${trClass} ${wasEdited ? "bg-warning/10 hover:bg-warning/15" : ""}`} data-testid={`weighing-row-${r.id}`}>
                            <td className={`${tdClass} font-mono tabular-nums whitespace-nowrap`}>{format(new Date(r.timestamp), "HH:mm")}<span className="hidden sm:inline text-muted-foreground">{format(new Date(r.timestamp), ":ss")}</span></td>
                            <td className={`${tdClass} ${workerTdClass}`}><WorkerCell name={r.workerName} id={r.workerId} /></td>
                            <td className={`${tdClass} text-right whitespace-nowrap`}>
                              {r.qualityIssues && r.qualityIssues.length > 0 && (
                                <span className="inline-flex gap-0.5 mr-2 align-middle">
                                  <QualityBadges issues={r.qualityIssues} />
                                </span>
                              )}
                              {wasEdited && <span className="mr-2 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded text-warning-foreground bg-warning/25 align-middle" title={`Editado às ${format(new Date(r.editedAt as string), "HH:mm")}`}>✎</span>}
                              <span className="font-mono font-bold tabular-nums">{r.weightGrams}</span>
                              <span className="text-muted-foreground text-xs ml-1">g</span>
                            </td>
                            <td className={`${tdClass} hidden sm:table-cell`}>
                              <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${isManual ? "text-warning-foreground bg-warning/20" : "text-success bg-success/15"}`}>
                                {isManual ? "manual" : "balança"}
                              </span>
                            </td>
                            <td className={`${tdClass} text-right whitespace-nowrap`}>
                              <button onClick={() => handleEdit(r.id, r.weightGrams, r.timestamp)} className={`${rowActionClass} hover:bg-primary/10 text-primary`} title="Editar" aria-label="Editar pesagem"><Pencil className="w-4 h-4" /></button>
                              <button onClick={() => handleDelete(r.id)} className={`${rowActionClass} hover:bg-destructive/10 text-destructive`} title="Apagar" aria-label="Apagar pesagem"><Trash2 className="w-4 h-4" /></button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}

      </div>

      {/* Export Modal */}
      {showExportModal && (
        <Modal
          onClose={() => setShowExportModal(false)}
          dismissOnBackdrop
          aria-labelledby="export-title"
          className="max-w-lg flex flex-col max-h-[90vh]"
          overlayClassName="bg-black/70 backdrop-blur-md"
        >
            {/* Header */}
            <div className="flex items-center justify-between p-5 border-b border-border">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-primary/10 text-primary rounded-xl">
                  <Camera className="w-5 h-5" />
                </div>
                <div>
                  <h2 id="export-title" className="text-lg font-bold">Exportar Resultados</h2>
                  <p className="text-xs text-muted-foreground">{dateFrom === dateTo ? fmtDate(dateFrom) : `${fmtDate(dateFrom)} → ${fmtDate(dateTo)}`}</p>
                </div>
              </div>
              <button onClick={() => setShowExportModal(false)} className="p-2 hover:bg-muted rounded-lg text-muted-foreground hover:text-foreground" aria-label="Fechar">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Toggle names */}
            <div className="p-4 border-b border-border flex items-center justify-between">
              <span className="text-sm font-medium text-muted-foreground">Mostrar nomes dos trabalhadores</span>
              <button
                onClick={() => setShowNames(v => !v)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-bold transition-colors ${showNames ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}
              >
                {showNames ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                {showNames ? "Visível" : "Anonimizado"}
              </button>
            </div>

            {/* Preview */}
            <div className="flex-1 overflow-auto p-4 bg-muted/30">
              <div className="bg-white rounded-xl p-6 shadow-sm">
                {/* Header do preview */}
                <div className="text-center mb-6">
                  <h3 className="text-2xl font-black text-primary mb-1">{APP_NAME}</h3>
                  <p className="text-sm text-muted-foreground">Ranking de Produtividade</p>
                  <p className="text-xs text-muted-foreground mt-1">{dateFrom === dateTo ? fmtDate(dateFrom) : `${fmtDate(dateFrom)} — ${fmtDate(dateTo)}`}</p>
                  {period !== "all" && (
                    <p className="text-xs text-primary font-bold mt-1">{period === "morning" ? "Manhã (00-13h)" : "Tarde (14-23h)"}</p>
                  )}
                </div>

                {/* Stats */}
                <div className="grid grid-cols-3 gap-3 mb-6">
                  <div className="text-center p-3 bg-primary/5 rounded-lg">
                    <p className="text-xs text-muted-foreground font-bold uppercase">Total</p>
                    <p className="text-lg font-black text-primary">{(report?.totalKg ?? 0).toFixed(1)} kg</p>
                  </div>
                  <div className="text-center p-3 bg-primary/5 rounded-lg">
                    <p className="text-xs text-muted-foreground font-bold uppercase">Caixas</p>
                    <p className="text-lg font-black text-primary">{report?.totalRecords ?? 0}</p>
                  </div>
                  <div className="text-center p-3 bg-primary/5 rounded-lg">
                    <p className="text-xs text-muted-foreground font-bold uppercase">Equipa</p>
                    <p className="text-lg font-black text-primary">{report?.workers?.length ?? 0}</p>
                  </div>
                </div>

                {/* Ranking list — 2 columns to match export */}
                <div className="grid grid-cols-2 gap-3">
                  {sortedWorkers.map((w, i) => (
                    <div key={w.workerId} className="flex items-center gap-3 p-3 rounded-xl bg-white border-2 border-gray-200">
                      <div className="w-10 h-10 flex items-center justify-center shrink-0">
                        {i === 0 ? (
                          <div className="w-10 h-10 rounded-full bg-yellow-500 flex items-center justify-center text-white text-xl">
                            <Medal className="w-5 h-5" />
                          </div>
                        ) : i === 1 ? (
                          <div className="w-10 h-10 rounded-full bg-slate-400 flex items-center justify-center text-white text-xl">
                            <Medal className="w-5 h-5" />
                          </div>
                        ) : i === 2 ? (
                          <div className="w-10 h-10 rounded-full bg-amber-600 flex items-center justify-center text-white text-xl">
                            <Medal className="w-5 h-5" />
                          </div>
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-gray-100 border-2 border-gray-200 flex items-center justify-center text-gray-500 font-black text-sm">
                            {i + 1}
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        {showNames ? (
                          <>
                            <p className="font-bold text-sm text-foreground truncate">{w.workerName}</p>
                            <p className="text-xs text-muted-foreground font-mono font-semibold">{w.workerId}</p>
                          </>
                        ) : (
                          <p className="font-bold text-sm text-foreground">{w.workerId}</p>
                        )}
                        {w.totalIssues > 0 && (
                          <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 mt-1">
                            {w.totalIssues} ocor.
                          </span>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-black text-primary text-lg">{(w.totalKg ?? 0).toFixed(2)} <span className="text-xs font-medium text-muted-foreground">kg</span></p>
                        <p className="text-xs text-muted-foreground font-medium">{w.totalCaixas} cx</p>
                        <span className="inline-block text-xs font-bold px-2 py-1 rounded-md bg-[#2a2399] text-white mt-1">
                          {(w.kgPorHora ?? 0).toFixed(2)} kg/h
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Footer */}
                <div className="mt-6 pt-4 border-t border-gray-100 text-center">
                  <p className="text-xs text-muted-foreground">{APP_FOOTER}</p>
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="p-4 border-t border-border flex gap-3">
              <button onClick={() => setShowExportModal(false)} className="flex-1 py-3 bg-muted text-foreground font-bold rounded-xl hover:bg-muted/80">
                Cancelar
              </button>
              <button onClick={handleExportImage} className="flex-1 flex items-center justify-center gap-2 py-3 bg-primary text-primary-foreground font-bold rounded-xl shadow-lg shadow-primary/25 hover:shadow-primary/40">
                <Camera className="w-5 h-5" /> Imagem
              </button>
              <button onClick={handleExportPDF} className="flex-1 flex items-center justify-center gap-2 py-3 bg-secondary text-secondary-foreground font-bold rounded-xl hover:bg-secondary/80">
                <FileText className="w-5 h-5" /> PDF
              </button>
            </div>
        </Modal>
      )}
    </>
  );
}

function StatCard({ label, value, highlight = false }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className={`border rounded-xl px-3 py-2.5 shadow-sm ${highlight ? "bg-primary/5 border-primary/30" : "bg-card border-border"}`}>
      <p className={`text-[10px] font-bold uppercase tracking-wider ${highlight ? "text-primary/80" : "text-muted-foreground"}`}>{label}</p>
      <p className={`text-xl font-display font-bold tabular-nums ${highlight ? "text-primary" : "text-foreground"}`}>{value}</p>
    </div>
  );
}