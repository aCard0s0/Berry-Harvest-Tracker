import { useMemo, useState } from "react";
import {
  useListAttendance,
  useListWorkers,
  useListAttendanceShifts,
  useCheckInAll,
  useCheckOutAll,
  useDeleteAttendanceShift,
} from "@workspace/api-client-react";
import {
  LogIn, LogOut, Users, Clock, CheckCircle2, Circle, Hourglass, RefreshCw, CheckSquare, Square,
  Plus, Pencil, Trash2, X, Calendar as CalendarIcon, CalendarClock, Search,
} from "lucide-react";
import { format } from "date-fns";
import { pt } from "date-fns/locale";
import { useToast } from "@/hooks/use-toast";
import { useBeep } from "@/hooks/use-beep";
import { useQueryClient } from "@tanstack/react-query";
import { Modal } from "@/components/Modal";
import { useConfirm } from "@/components/ConfirmProvider";
import { ShiftEditorModal, type ShiftDraft } from "@/components/ShiftEditorModal";
import { toggleInSet } from "@/components/QualityChips";
import { bulkUpdateShifts, errorMessage } from "@/lib/api";
import { fmtHours, fmtTime, localDateTimeToISO, todayISO } from "@/lib/format";
import { Link } from "wouter";
import { Spinner } from "@/components/Spinner";
import { SearchInput } from "@/components/SearchInput";
import { FilterBar, FilterChips, FilterSummary } from "@/components/FilterChips";
import { SortTh, TableEmpty, WorkerCell, workerTdClass, rowActionClass, tableClass, tdClass, thClass, theadClass, trClass } from "@/components/DataTable";
import { useSort } from "@/hooks/use-sort";
import { compareValues, matchesQuery, type SortDir } from "@/lib/search";

type StatusFilter = "all" | "pending" | "in" | "done";

type EntryLike = { checkInAt: string | null; checkOutAt: string | null };
type ShiftFilter = "all" | "open" | "closed";
type TimeSortKey = "name" | "in" | "out" | "hours";
const TIME_SORT_DIRS: Partial<Record<TimeSortKey, SortDir>> = { name: "asc", in: "asc", out: "asc" };

const STATUS_LABEL = { pending: "por entrar", in: "no terreno", done: "já saiu" } as const;
const STATUS_DOT = { pending: "bg-destructive/60", in: "bg-success", done: "bg-muted-foreground/40" } as const;

const entryStatus = (e: EntryLike): Exclude<StatusFilter, "all"> =>
  !e.checkInAt ? "pending" : e.checkOutAt ? "done" : "in";

const fmtShiftHours = (h: number | null) => fmtHours(h, "long");

export default function AttendancePage() {
  const { toast } = useToast();
  const beep = useBeep();
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState<"in" | "out" | null>(null);

  const [showShiftModal, setShowShiftModal] = useState(false);
  const [shiftDate, setShiftDate] = useState(todayISO());
  const [shiftDraft, setShiftDraft] = useState<ShiftDraft | null>(null);
  const [bulkEditOpen, setBulkEditOpen] = useState(false);
  const [bulkCheckIn, setBulkCheckIn] = useState("");
  const [bulkCheckOut, setBulkCheckOut] = useState("");
  const [bulkEditBusy, setBulkEditBusy] = useState(false);
  const [selectedShiftIds, setSelectedShiftIds] = useState<Set<number>>(new Set());

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [search, setSearch] = useState("");
  const { sort: entrySort, toggle: toggleEntrySort } = useSort<TimeSortKey>({ key: "name", dir: "asc" }, TIME_SORT_DIRS);
  const [shiftSearch, setShiftSearch] = useState("");
  const [shiftFilter, setShiftFilter] = useState<ShiftFilter>("all");
  const { sort: shiftSort, toggle: toggleShiftSort } = useSort<TimeSortKey>({ key: "name", dir: "asc" }, TIME_SORT_DIRS);

  const { data: entries = [], refetch, isFetching, isLoading, isError } = useListAttendance(undefined, {
    query: { refetchInterval: 30_000 } as any,
  });

  const { data: shifts = [] } = useListAttendanceShifts(
    { date: shiftDate },
    { query: { enabled: showShiftModal, refetchInterval: 30_000 } as any },
  );

  const { data: workers = [] } = useListWorkers();

  const checkInAll = useCheckInAll();
  const checkOutAll = useCheckOutAll();
  const deleteShift = useDeleteAttendanceShift();

  const stats = useMemo(() => {
    const total = entries.length;
    const checkedIn = entries.filter(e => entryStatus(e) === "in").length;
    const done = entries.filter(e => entryStatus(e) === "done").length;
    const pending = total - checkedIn - done;
    const totalHours = entries.reduce((acc, e) => acc + (e.hoursWorked ?? 0), 0);
    return { total, checkedIn, done, pending, totalHours };
  }, [entries]);

  // What the operator sees after the status chips and the search box.
  // "Seleccionar todos" and the counter act on this list, not on everyone.
  const visibleEntries = useMemo(() => {
    const { key, dir } = entrySort;
    return entries
      .filter(e => statusFilter === "all" || entryStatus(e) === statusFilter)
      .filter(e => matchesQuery(search, e.workerName, e.workerId))
      .sort((a, b) => {
        const byName = compareValues(a.workerName, b.workerName, "asc");
        switch (key) {
          case "in": return compareValues(a.checkInAt, b.checkInAt, dir) || byName;
          case "out": return compareValues(a.checkOutAt, b.checkOutAt, dir) || byName;
          case "hours": return compareValues(a.hoursWorked, b.hoursWorked, dir) || byName;
          default: return compareValues(a.workerName, b.workerName, dir);
        }
      });
  }, [entries, statusFilter, search, entrySort]);

  // ── Shifts modal: search, open/closed filter, sort ──
  const openShiftCount = useMemo(() => shifts.filter(s => !s.checkOutAt).length, [shifts]);
  const visibleShifts = useMemo(() => {
    const { key, dir } = shiftSort;
    return shifts
      .filter(s => shiftFilter === "all" || (shiftFilter === "open") === !s.checkOutAt)
      .filter(s => matchesQuery(shiftSearch, s.workerName, s.workerId))
      .sort((a, b) => {
        const byName = compareValues(a.workerName, b.workerName, "asc");
        switch (key) {
          case "in": return compareValues(a.checkInAt, b.checkInAt, dir) || byName;
          case "out": return compareValues(a.checkOutAt, b.checkOutAt, dir) || byName;
          case "hours": return compareValues(a.hoursWorked, b.hoursWorked, dir) || byName;
          default: return compareValues(a.workerName, b.workerName, dir) || compareValues(a.checkInAt, b.checkInAt, "asc");
        }
      });
  }, [shifts, shiftFilter, shiftSearch, shiftSort]);
  const allVisibleShiftsSelected = visibleShifts.length > 0 && visibleShifts.every(s => selectedShiftIds.has(s.id ?? 0));
  const toggleVisibleShifts = () => {
    setSelectedShiftIds(prev => {
      const next = new Set(prev);
      for (const s of visibleShifts) {
        if (allVisibleShiftsSelected) next.delete(s.id ?? 0);
        else next.add(s.id ?? 0);
      }
      return next;
    });
  };

  const today = format(new Date(), "EEEE, d 'de' MMMM yyyy", { locale: pt });

  const toggle = (workerId: string) => setSelected(prev => toggleInSet(prev, workerId));

  const allSelected = visibleEntries.length > 0 && visibleEntries.every(e => selected.has(e.workerId));
  const toggleAll = () => {
    setSelected(prev => {
      const next = new Set(prev);
      for (const e of visibleEntries) {
        if (allSelected) next.delete(e.workerId);
        else next.add(e.workerId);
      }
      return next;
    });
  };

  const changeFilter = (next: StatusFilter) => {
    setStatusFilter(next);
    // A selection made under another filter would be acted on unseen.
    setSelected(new Set());
  };

  const FILTERS: { value: StatusFilter; label: string; count: number }[] = [
    { value: "all", label: "Todos", count: stats.total },
    { value: "pending", label: "Por entrar", count: stats.pending },
    { value: "in", label: "No terreno", count: stats.checkedIn },
    { value: "done", label: "Já saíram", count: stats.done },
  ];

  const doCheckInSelected = async () => {
    if (selected.size === 0) return;

    const selectedArray = Array.from(selected);
    const alreadyIn = entries.filter(e => selectedArray.includes(e.workerId) && e.checkInAt && !e.checkOutAt);
    if (alreadyIn.length > 0) {
      const names = alreadyIn.map(e => e.workerName).join(", ");
      const ok = await confirm({
        title: `${alreadyIn.length} já no terreno`,
        description: `${names}\n\nRegistar nova entrada?`,
        confirmLabel: "Registar entrada",
      });
      if (!ok) return;
    }

    setBulkBusy("in");
    try {
      await checkInAll.mutateAsync({ data: { workerIds: selectedArray } });
      beep("success");
      await refetch();
      toast({ title: "Entradas registadas", description: `${selected.size} trabalhador(es).` });
      setSelected(new Set());
    } catch {
      beep("error");
      toast({ title: "Erro ao registar entradas", variant: "destructive" });
    } finally {
      setBulkBusy(null);
    }
  };

  const doCheckOutSelected = async () => {
    if (selected.size === 0) return;

    const selectedArray = Array.from(selected);
    const alreadyOut = entries.filter(e => selectedArray.includes(e.workerId) && e.checkInAt && e.checkOutAt);
    if (alreadyOut.length > 0) {
      const names = alreadyOut.map(e => e.workerName).join(", ");
      const ok = await confirm({
        title: `${alreadyOut.length} já ${alreadyOut.length === 1 ? "saiu" : "saíram"}`,
        description: `${names}\n\nRegistar nova saída?`,
        confirmLabel: "Registar saída",
      });
      if (!ok) return;
    }

    setBulkBusy("out");
    try {
      await checkOutAll.mutateAsync({ data: { workerIds: selectedArray } });
      beep("success");
      await refetch();
      toast({ title: "Saídas registadas", description: `${selected.size} trabalhador(es).` });
      setSelected(new Set());
    } catch {
      beep("error");
      toast({ title: "Erro ao registar saídas", variant: "destructive" });
    } finally {
      setBulkBusy(null);
    }
  };

  const handleAddShift = () => {
    setShiftDraft({ mode: "create", workerId: workers[0]?.id ?? "", date: shiftDate });
  };

  const invalidateAttendance = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["/api/attendance"] }),
      queryClient.invalidateQueries({ queryKey: ["/api/attendance/shift"] }),
    ]);

  const handleDeleteShift = async (id: number) => {
    const ok = await confirm({ title: "Apagar este turno?", confirmLabel: "Apagar", destructive: true });
    if (!ok) return;
    try {
      await deleteShift.mutateAsync({ id });
      await invalidateAttendance();
      toast({ title: "Turno apagado" });
    } catch {
      toast({ title: "Erro ao apagar", variant: "destructive" });
    }
  };

  const toggleShift = (id: number) => setSelectedShiftIds(prev => toggleInSet(prev, id));
  const toggleAllShifts = () => {
    const all = new Set(shifts.map(s => s.id ?? 0));
    setSelectedShiftIds(prev => (prev.size === all.size ? new Set() : all));
  };

  const handleBulkEdit = async () => {
    const validIds = new Set(shifts.map(s => s.id ?? 0));
    const ids = Array.from(selectedShiftIds).filter(id => validIds.has(id));
    if (ids.length === 0) {
      toast({ title: "Nenhum turno seleccionado", variant: "destructive" });
      return;
    }
    if (!bulkCheckIn && !bulkCheckOut) {
      toast({ title: "Nada a alterar", variant: "destructive" });
      return;
    }
    const plural = ids.length === 1 ? "" : "s";
    const ok = await confirm({
      title: `Alterar horários de ${ids.length} turno${plural}?`,
      description: `Entrada: ${bulkCheckIn || "—"}\nSaída: ${bulkCheckOut || "—"}`,
      confirmLabel: "Alterar",
    });
    if (!ok) return;
    setBulkEditBusy(true);
    try {
      await bulkUpdateShifts({
        shiftIds: ids,
        date: shiftDate,
        ...(bulkCheckIn ? { checkInAt: localDateTimeToISO(shiftDate, bulkCheckIn) } : {}),
        ...(bulkCheckOut ? { checkOutAt: localDateTimeToISO(shiftDate, bulkCheckOut) } : {}),
      });
      await invalidateAttendance();
      setBulkEditOpen(false);
      setBulkCheckIn("");
      setBulkCheckOut("");
      setSelectedShiftIds(new Set());
      toast({ title: "Horários alterados", description: `${ids.length} turno${plural} actualizado${plural}.` });
    } catch (err) {
      toast({ title: errorMessage(err, "Erro ao alterar"), variant: "destructive" });
    } finally {
      setBulkEditBusy(false);
    }
  };

  return (
    <>
      <div className="p-4 sm:p-6 max-w-3xl mx-auto space-y-3 pb-32">
        {/* Header */}
        <div className="bg-card rounded-2xl shadow-sm border border-border p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h1 className="text-xl sm:text-2xl font-display font-bold text-foreground flex items-center gap-2 whitespace-nowrap">
                <Clock className="text-primary w-6 h-6 shrink-0" /> Entradas / Saídas
              </h1>
              <p className="text-sm text-muted-foreground first-letter:uppercase mt-1">{today}</p>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setShowShiftModal(true)}
                className="flex items-center gap-2 px-3 py-2 text-sm font-bold text-primary bg-primary/10 rounded-lg hover:bg-primary/20 transition-colors"
                title="Ver e editar turnos"
                data-testid="button-open-shifts"
              >
                <CalendarClock className="w-5 h-5" /> Turnos
              </button>
              <button
                onClick={() => refetch()}
                className="p-2 text-muted-foreground hover:text-foreground rounded-lg hover:bg-muted/50 transition-colors"
                title="Actualizar"
                aria-label="Actualizar"
              >
                <RefreshCw className={`w-5 h-5 ${isFetching ? "animate-spin" : ""}`} />
              </button>
            </div>
          </div>

          <p className="text-sm text-muted-foreground">
            <strong className="text-success">{stats.checkedIn}</strong> no terreno ·{" "}
            <strong className="text-foreground">{stats.done}</strong> já saíram ·{" "}
            <strong className="text-primary">{stats.totalHours.toFixed(1)} h</strong> em turnos fechados
          </p>
        </div>

        {/* Search + filters (sticky under the header) */}
        <div className="sticky top-[4.25rem] z-10 space-y-1.5">
          <FilterBar className="shadow-sm">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Nome ou ID…"
              label="Pesquisar trabalhadores"
              className="flex-1 basis-40"
              testId="search-attendance"
            />
            <FilterChips<StatusFilter>
              label="Filtrar por estado"
              value={statusFilter}
              onChange={changeFilter}
              options={FILTERS}
            />
          </FilterBar>
        </div>
        <FilterSummary
          shown={visibleEntries.length}
          total={entries.length}
          noun={["trabalhador", "trabalhadores"]}
          onClear={() => { changeFilter("all"); setSearch(""); }}
        >
          {selected.size > 0 && (
            <span>
              · <strong className="text-primary tabular-nums">{selected.size}</strong> seleccionado{selected.size === 1 ? "" : "s"}{" "}
              <button type="button" onClick={() => setSelected(new Set())} className="font-bold text-primary hover:underline">
                (desmarcar)
              </button>
            </span>
          )}
        </FilterSummary>

        {/* Worker list */}
        <div className="bg-card rounded-xl shadow-sm border border-border overflow-hidden">
          {isLoading ? (
            <div className="py-10 flex justify-center"><Spinner /></div>
          ) : isError ? (
            <TableEmpty>
              <p className="text-destructive font-medium">Não foi possível carregar as entradas. Verifique a ligação.</p>
              <button onClick={() => refetch()} className="mt-3 px-4 py-2 rounded-lg bg-destructive/10 text-destructive font-bold hover:bg-destructive/20">
                Tentar de novo
              </button>
            </TableEmpty>
          ) : entries.length === 0 ? (
            <TableEmpty icon={<Users />}>
              <p>Ainda não há trabalhadores ativos.</p>
              <Link href="/workers" className="mt-3 inline-flex px-4 py-2 rounded-lg bg-primary/10 text-primary font-bold hover:bg-primary/20">
                Adicionar em Equipa
              </Link>
            </TableEmpty>
          ) : visibleEntries.length === 0 ? (
            <TableEmpty icon={<Search />}>Ninguém corresponde à pesquisa ou ao filtro.</TableEmpty>
          ) : (
            <table className={tableClass}>
              <thead className={theadClass}>
                <tr>
                  <th className={`${thClass} w-10 pr-0`}>
                    <button
                      onClick={toggleAll}
                      role="checkbox"
                      aria-checked={allSelected}
                      aria-label={allSelected ? "Desmarcar todos os visíveis" : "Seleccionar todos os visíveis"}
                      title={allSelected ? "Desmarcar todos" : "Seleccionar todos"}
                      className="flex items-center justify-center w-8 h-8 -my-1 rounded-md hover:bg-muted"
                      data-testid="button-select-all"
                    >
                      {allSelected
                        ? <CheckSquare className="w-5 h-5 text-primary" />
                        : <Square className="w-5 h-5" />}
                    </button>
                  </th>
                  <SortTh sortKey="name" sort={entrySort} onSort={toggleEntrySort}>Trabalhador</SortTh>
                  <SortTh sortKey="in" sort={entrySort} onSort={toggleEntrySort} align="center">Entrada</SortTh>
                  <SortTh sortKey="out" sort={entrySort} onSort={toggleEntrySort} align="center">Saída</SortTh>
                  <SortTh sortKey="hours" sort={entrySort} onSort={toggleEntrySort} align="right" className="hidden sm:table-cell">Horas</SortTh>
                </tr>
              </thead>
              <tbody>
                {visibleEntries.map((e) => {
                  const status = entryStatus(e);
                  const isChecked = selected.has(e.workerId);
                  return (
                    <tr
                      key={e.workerId}
                      role="checkbox"
                      aria-checked={isChecked}
                      aria-label={`${e.workerName} (${e.workerId}) — ${STATUS_LABEL[status]}`}
                      tabIndex={0}
                      className={`${trClass} cursor-pointer select-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary ${
                        isChecked ? "bg-primary/5 hover:bg-primary/10" : ""
                      }`}
                      onClick={() => toggle(e.workerId)}
                      onKeyDown={ev => {
                        if (ev.key === " " || ev.key === "Enter") { ev.preventDefault(); toggle(e.workerId); }
                      }}
                      data-testid={`attendance-row-${e.workerId}`}
                    >
                      <td className={`${tdClass} pr-0`}>
                        <span className="flex items-center justify-center w-8 h-8">
                          {isChecked
                            ? <CheckSquare className="w-5 h-5 text-primary" />
                            : <Square className="w-5 h-5 text-muted-foreground" />}
                        </span>
                      </td>
                      <td className={`${tdClass} ${workerTdClass}`}>
                        <WorkerCell
                          name={e.workerName}
                          id={e.workerId}
                          leading={<span className={`shrink-0 w-2.5 h-2.5 rounded-full ${STATUS_DOT[status]}`} title={STATUS_LABEL[status]} />}
                        />
                      </td>
                      <td className={`${tdClass} px-1.5 sm:px-3 text-center font-mono tabular-nums whitespace-nowrap`}>{fmtTime(e.checkInAt)}</td>
                      <td className={`${tdClass} px-1.5 sm:px-3 text-center font-mono tabular-nums whitespace-nowrap`}>{fmtTime(e.checkOutAt)}</td>
                      <td className={`${tdClass} text-right font-bold text-primary tabular-nums hidden sm:table-cell`}>
                        {e.hoursWorked !== null ? fmtShiftHours(e.hoursWorked) : <span className="font-normal text-muted-foreground">—</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Sticky action bar */}
      <div className="fixed bottom-20 left-0 right-0 z-30 px-4 pointer-events-none">
        <div className={`max-w-3xl mx-auto rounded-2xl border-2 shadow-2xl backdrop-blur-xl transition-all ${
          selected.size > 0
            ? "pointer-events-auto bg-card/95 border-primary"
            : "pointer-events-auto bg-card/95 border-border"
        }`}>
          <div className="p-3 grid grid-cols-2 gap-3">
            <button
              onClick={doCheckInSelected}
              disabled={selected.size === 0 || bulkBusy !== null}
              className="flex items-center justify-center gap-2 py-4 bg-success text-success-foreground font-bold rounded-xl shadow-lg shadow-success/20 hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <LogIn className="w-5 h-5" />
              {bulkBusy === "in" ? "A registar…" : `Entrada (${selected.size})`}
            </button>
            <button
              onClick={doCheckOutSelected}
              disabled={selected.size === 0 || bulkBusy !== null}
              className="flex items-center justify-center gap-2 py-4 bg-foreground text-background font-bold rounded-xl shadow-lg hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <LogOut className="w-5 h-5" />
              {bulkBusy === "out" ? "A registar…" : `Saída (${selected.size})`}
            </button>
          </div>
        </div>
      </div>

      {/* Shift Modal */}
      {showShiftModal && (
        <Modal
          onClose={() => setShowShiftModal(false)}
          aria-labelledby="shifts-title"
          className="max-w-4xl rounded-none sm:rounded-2xl flex flex-col max-h-screen sm:max-h-[90vh]"
          overlayClassName="items-stretch sm:items-center p-0 sm:p-4 bg-black/70 backdrop-blur-md overflow-y-auto"
        >
            {/* Header */}
            <div className="flex items-start justify-between p-5 border-b border-border">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2.5 bg-primary/10 text-primary rounded-xl shrink-0">
                  <Clock className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <h2 id="shifts-title" className="text-xl font-display font-bold text-foreground truncate">Turnos do Dia</h2>
                  <p className="text-xs text-muted-foreground">Editar entrada/saída de toda a gente</p>
                </div>
              </div>
              <button onClick={() => setShowShiftModal(false)} className="p-2 hover:bg-muted rounded-lg text-muted-foreground hover:text-foreground shrink-0" aria-label="Fechar">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Date picker */}
            <div className="p-5 border-b border-border">
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative flex-1 basis-full sm:basis-0">
                  <CalendarIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                  <input
                    type="date"
                    value={shiftDate}
                    onChange={e => setShiftDate(e.target.value)}
                    className="w-full bg-background border border-border rounded-xl pl-10 pr-3 py-2.5 font-medium focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </div>
                <button
                  onClick={handleAddShift}
                  disabled={workers.length === 0}
                  className="inline-flex flex-1 sm:flex-none items-center justify-center gap-2 px-4 py-2.5 bg-success text-success-foreground font-bold rounded-xl shadow-lg shadow-success/20 hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-40"
                >
                  <Plus className="w-4 h-4" /> Adicionar
                </button>
                <button
                  onClick={() => {
                    if (selectedShiftIds.size === 0) {
                      setSelectedShiftIds(new Set(shifts.map(s => s.id ?? 0)));
                    }
                    setBulkEditOpen(true);
                  }}
                  disabled={shifts.length === 0}
                  className="inline-flex flex-1 sm:flex-none items-center justify-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground font-bold rounded-xl shadow-lg shadow-primary/20 hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-40"
                >
                  <Pencil className="w-4 h-4" /> Horários
                </button>
              </div>
            </div>

            {/* Shift filters */}
            {shifts.length > 0 && (
              <div className="px-3 py-2 border-b border-border space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <SearchInput
                    value={shiftSearch}
                    onChange={setShiftSearch}
                    placeholder="Nome ou ID…"
                    label="Pesquisar turnos"
                    className="flex-1 basis-40"
                    testId="search-shifts"
                  />
                  <FilterChips<ShiftFilter>
                    label="Filtrar turnos"
                    value={shiftFilter}
                    onChange={setShiftFilter}
                    testIdPrefix="shift-filter"
                    options={[
                      { value: "all", label: "Todos", count: shifts.length },
                      { value: "open", label: "Abertos", count: openShiftCount },
                      { value: "closed", label: "Fechados", count: shifts.length - openShiftCount },
                    ]}
                  />
                </div>
                <FilterSummary
                  shown={visibleShifts.length}
                  total={shifts.length}
                  noun={["turno", "turnos"]}
                  onClear={() => { setShiftSearch(""); setShiftFilter("all"); }}
                >
                  {selectedShiftIds.size > 0 && <span>· <strong className="text-primary tabular-nums">{selectedShiftIds.size}</strong> seleccionado{selectedShiftIds.size === 1 ? "" : "s"}</span>}
                </FilterSummary>
              </div>
            )}

            {/* Shift list */}
            <div className="flex-1 overflow-auto">
              {shifts.length === 0 ? (
                <TableEmpty icon={<Clock />}>
                  <p>Sem turnos neste dia.</p>
                  <button
                    onClick={handleAddShift}
                    className="mt-3 inline-flex items-center gap-2 px-4 py-2 bg-primary/10 text-primary font-bold rounded-lg hover:bg-primary/20"
                  >
                    <Plus className="w-4 h-4" /> Adicionar turno
                  </button>
                </TableEmpty>
              ) : visibleShifts.length === 0 ? (
                <TableEmpty icon={<Search />}>Nenhum turno corresponde à pesquisa ou ao filtro.</TableEmpty>
              ) : (
                <table className={tableClass}>
                  <thead className={theadClass}>
                    <tr>
                      <th className={`${thClass} w-10 pr-0`}>
                        <button
                          onClick={toggleVisibleShifts}
                          role="checkbox"
                          aria-checked={allVisibleShiftsSelected}
                          aria-label={allVisibleShiftsSelected ? "Desmarcar turnos visíveis" : "Seleccionar turnos visíveis"}
                          className="flex items-center justify-center w-8 h-8 -my-1 rounded-md hover:bg-muted"
                        >
                          {allVisibleShiftsSelected
                            ? <CheckSquare className="w-5 h-5 text-primary" />
                            : <Square className="w-5 h-5" />}
                        </button>
                      </th>
                      <SortTh sortKey="name" sort={shiftSort} onSort={toggleShiftSort}>Trabalhador</SortTh>
                      <SortTh sortKey="in" sort={shiftSort} onSort={toggleShiftSort} align="center">Entrada</SortTh>
                      <SortTh sortKey="out" sort={shiftSort} onSort={toggleShiftSort} align="center">Saída</SortTh>
                      <SortTh sortKey="hours" sort={shiftSort} onSort={toggleShiftSort} align="right" className="hidden sm:table-cell">Horas</SortTh>
                      <th className={`${thClass} px-0 sm:px-3 text-right`}><span className="sr-only">Ações</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleShifts.map((s) => {
                      const isChecked = selectedShiftIds.has(s.id ?? 0);
                      return (
                        <tr key={s.id} className={`${trClass} ${isChecked ? "bg-primary/5" : ""}`}>
                          <td className={`${tdClass} pr-0`}>
                            <button
                              onClick={() => toggleShift(s.id ?? 0)}
                              className="flex items-center justify-center w-8 h-8 rounded-md text-muted-foreground hover:bg-muted"
                              role="checkbox"
                              aria-checked={isChecked}
                              aria-label={`Seleccionar turno de ${s.workerName}`}
                            >
                              {isChecked
                                ? <CheckSquare className="w-5 h-5 text-primary" />
                                : <Square className="w-5 h-5" />
                              }
                            </button>
                          </td>
                          <td className={`${tdClass} ${workerTdClass}`}><WorkerCell name={s.workerName} id={s.workerId} /></td>
                          <td className={`${tdClass} px-1.5 sm:px-3 text-center font-mono tabular-nums whitespace-nowrap`}>{fmtTime(s.checkInAt)}</td>
                          <td className={`${tdClass} px-1.5 sm:px-3 text-center font-mono tabular-nums whitespace-nowrap`}>
                            {s.checkOutAt ? fmtTime(s.checkOutAt) : <span className="font-sans text-xs font-bold px-2 py-0.5 rounded-full bg-success/15 text-success">aberto</span>}
                          </td>
                          <td className={`${tdClass} text-right font-bold tabular-nums hidden sm:table-cell`}>{fmtShiftHours(s.hoursWorked)}</td>
                          <td className={`${tdClass} px-0 sm:px-3 text-right whitespace-nowrap`}>
                            <button onClick={() => setShiftDraft({ mode: "edit", id: s.id ?? 0, date: s.date, checkInAt: s.checkInAt, checkOutAt: s.checkOutAt })} className={`${rowActionClass} hover:bg-primary/10 text-primary`} title="Editar turno" aria-label="Editar turno">
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button onClick={() => handleDeleteShift(s.id ?? 0)} className={`${rowActionClass} hover:bg-destructive/10 text-destructive`} title="Apagar turno" aria-label="Apagar turno">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
        </Modal>
      )}

      {/* Bulk Edit Modal */}
      {bulkEditOpen && (
        <Modal
          onClose={() => setBulkEditOpen(false)}
          aria-labelledby="bulk-edit-title"
          className="max-w-lg p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          overlayClassName="z-[60]"
        >
            <h2 id="bulk-edit-title" className="text-lg font-bold">Alterar Horários do Dia</h2>
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Aplica a <strong>{selectedShiftIds.size}</strong> de {shifts.length} turno{shifts.length === 1 ? "" : "s"}</span>
              <button
                onClick={toggleAllShifts}
                className="text-primary font-bold hover:underline"
              >
                {selectedShiftIds.size === shifts.length ? "Desmarcar todos" : "Seleccionar todos"}
              </button>
            </div>
            {/* Lista de turnos dentro do modal */}
            <div className="border border-border rounded-xl overflow-hidden max-h-48 overflow-y-auto">
              <table className="w-full text-left text-sm">
                <tbody>
                  {shifts.map((s) => {
                    const isChecked = selectedShiftIds.has(s.id ?? 0);
                    return (
                      <tr key={s.id} className="border-b border-border/50 hover:bg-muted/20">
                        <td className="p-2">
                          <button
                            onClick={() => toggleShift(s.id ?? 0)}
                            className="text-muted-foreground hover:text-foreground"
                            role="checkbox"
                            aria-checked={isChecked}
                            aria-label={`Seleccionar turno de ${s.workerName}`}
                          >
                            {isChecked
                              ? <CheckSquare className="w-5 h-5 text-primary" />
                              : <Square className="w-5 h-5" />
                            }
                          </button>
                        </td>
                        <td className="p-2 font-bold text-foreground">{s.workerName}</td>
                        <td className="p-2 text-muted-foreground font-mono">{s.workerId}</td>
                        <td className="p-2 text-center font-mono text-muted-foreground">{fmtTime(s.checkInAt)}</td>
                        <td className="p-2 text-center font-mono text-muted-foreground">{fmtTime(s.checkOutAt)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div>
              <label className="text-sm font-medium text-muted-foreground">Nova Entrada</label>
              <input type="time" value={bulkCheckIn} onChange={e => setBulkCheckIn(e.target.value)}
                className="w-full mt-1 border border-border rounded-lg px-4 py-2 font-mono focus:outline-none focus:border-primary" />
            </div>
            <div>
              <label className="text-sm font-medium text-muted-foreground">Nova Saída</label>
              <input type="time" value={bulkCheckOut} onChange={e => setBulkCheckOut(e.target.value)}
                className="w-full mt-1 border border-border rounded-lg px-4 py-2 font-mono focus:outline-none focus:border-primary" />
            </div>
            <div className="flex gap-3">
              <button onClick={() => setBulkEditOpen(false)} className="flex-1 py-2 rounded-lg border border-border font-bold hover:bg-muted/50">Cancelar</button>
              <button
                onClick={handleBulkEdit}
                disabled={bulkEditBusy}
                className="flex-1 py-2 rounded-lg bg-primary text-primary-foreground font-bold hover:opacity-90 disabled:opacity-40"
              >
                {bulkEditBusy ? "A gravar…" : "Alterar"}
              </button>
            </div>
        </Modal>
      )}

      {shiftDraft && (
        <ShiftEditorModal draft={shiftDraft} workerOptions={workers} onClose={() => setShiftDraft(null)} />
      )}
    </>
  );
}
