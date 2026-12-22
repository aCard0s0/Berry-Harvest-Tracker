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

type StatusFilter = "all" | "pending" | "in" | "done";

type EntryLike = { checkInAt: string | null; checkOutAt: string | null };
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
    const q = search.trim().toLowerCase();
    return entries
      .filter(e => statusFilter === "all" || entryStatus(e) === statusFilter)
      .filter(e => !q || e.workerName.toLowerCase().includes(q) || e.workerId.toLowerCase().includes(q))
      .sort((a, b) => a.workerName.localeCompare(b.workerName, "pt"));
  }, [entries, statusFilter, search]);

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

  const FILTERS: { key: StatusFilter; label: string; count: number }[] = [
    { key: "all", label: "Todos", count: stats.total },
    { key: "pending", label: "Por entrar", count: stats.pending },
    { key: "in", label: "No terreno", count: stats.checkedIn },
    { key: "done", label: "Já saíram", count: stats.done },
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
      <div className="p-4 sm:p-6 max-w-3xl mx-auto space-y-6 pb-32">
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

        {/* Filters */}
        <div className="space-y-3">
          <div className="no-scrollbar flex gap-2 overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0" role="tablist" aria-label="Filtrar por estado">
            {FILTERS.map(f => (
              <button
                key={f.key}
                role="tab"
                aria-selected={statusFilter === f.key}
                onClick={() => changeFilter(f.key)}
                className={`shrink-0 px-4 py-2.5 rounded-full text-sm font-bold border transition-colors ${
                  statusFilter === f.key
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-card text-muted-foreground border-border hover:bg-muted/50"
                }`}
                data-testid={`filter-${f.key}`}
              >
                {f.label} <span className="opacity-70">{f.count}</span>
              </button>
            ))}
          </div>
          {entries.length > 8 && (
            <div className="relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Pesquisar por nome ou ID…"
                aria-label="Pesquisar trabalhadores"
                className="w-full bg-card border-2 border-border rounded-xl pl-12 pr-4 py-3 font-medium focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 transition-all"
              />
            </div>
          )}
        </div>

        {/* Selection toolbar */}
        <div className="bg-card rounded-2xl shadow-sm border border-border p-3 flex items-center justify-between sticky top-[4.5rem] z-10">
          <button
            onClick={toggleAll}
            disabled={visibleEntries.length === 0}
            className="disabled:opacity-40 flex items-center gap-2 px-3 py-2 text-sm font-bold text-foreground hover:bg-muted/50 rounded-lg transition-colors whitespace-nowrap"
          >
            {allSelected
              ? <CheckSquare className="w-5 h-5 text-primary" />
              : <Square className="w-5 h-5 text-muted-foreground" />}
            {allSelected ? "Desmarcar todos" : "Seleccionar todos"}
          </button>
          <span className="text-sm font-bold text-muted-foreground whitespace-nowrap pr-2">
            {selected.size} de {visibleEntries.length}<span className="hidden sm:inline"> seleccionado{selected.size === 1 ? "" : "s"}</span>
          </span>
        </div>

        {/* Worker list */}
        <div className="bg-card rounded-2xl shadow-sm border border-border overflow-hidden">
          {isLoading ? (
            <div className="py-12 flex justify-center"><Spinner /></div>
          ) : isError ? (
            <div className="py-12 px-6 text-center text-destructive font-medium">
              <p>Não foi possível carregar as entradas. Verifique a ligação.</p>
              <button onClick={() => refetch()} className="mt-4 px-5 py-2.5 rounded-xl bg-destructive/10 font-bold hover:bg-destructive/20">
                Tentar de novo
              </button>
            </div>
          ) : entries.length === 0 ? (
            <div className="py-12 px-6 text-center text-muted-foreground">
              <Users className="w-12 h-12 mx-auto mb-3 opacity-30" />
              <p>Ainda não há trabalhadores ativos.</p>
              <Link href="/workers" className="mt-4 inline-flex px-5 py-2.5 rounded-xl bg-primary/10 text-primary font-bold hover:bg-primary/20">
                Adicionar em Equipa
              </Link>
            </div>
          ) : visibleEntries.length === 0 ? (
            <div className="py-12 px-6 text-center text-muted-foreground">
              <Users className="w-12 h-12 mx-auto mb-3 opacity-30" />
              <p>Ninguém neste filtro.</p>
              <button onClick={() => { changeFilter("all"); setSearch(""); }} className="mt-4 px-5 py-2.5 rounded-xl bg-primary/10 text-primary font-bold hover:bg-primary/20">
                Ver todos
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {visibleEntries.map((e) => {
                const isIn = !!e.checkInAt && !e.checkOutAt;
                const isDone = !!e.checkInAt && !!e.checkOutAt;
                const isChecked = selected.has(e.workerId);

                return (
                  <li
                    key={e.workerId}
                    role="checkbox"
                    aria-checked={isChecked}
                    aria-label={`${e.workerName} (${e.workerId})`}
                    tabIndex={0}
                    className={`p-4 flex items-center gap-3 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-primary ${
                      isChecked ? "bg-primary/5" : "hover:bg-muted/30"
                    }`}
                    onClick={() => toggle(e.workerId)}
                    onKeyDown={ev => {
                      if (ev.key === " " || ev.key === "Enter") { ev.preventDefault(); toggle(e.workerId); }
                    }}
                  >
                    {/* Checkbox */}
                    <div className="shrink-0">
                      {isChecked
                        ? <CheckSquare className="w-6 h-6 text-primary" />
                        : <Square className="w-6 h-6 text-muted-foreground" />}
                    </div>

                    {/* Status dot */}
                    <div className={`shrink-0 w-9 h-9 rounded-full flex items-center justify-center ${
                      isIn ? "bg-success/15 text-success" :
                      isDone ? "bg-muted text-muted-foreground" :
                      "bg-destructive/10 text-destructive"
                    }`}>
                      {isIn ? <CheckCircle2 className="w-5 h-5" /> :
                       isDone ? <Hourglass className="w-5 h-5" /> :
                       <Circle className="w-5 h-5" />}
                    </div>

                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-foreground truncate">{e.workerName}</p>
                      <p className="text-xs text-muted-foreground font-mono">{e.workerId}</p>
                      <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-1 text-[11px] text-muted-foreground">
                        <span>Entrada: <strong className="text-foreground">{fmtTime(e.checkInAt)}</strong></span>
                        <span>Saída: <strong className="text-foreground">{fmtTime(e.checkOutAt)}</strong></span>
                        {e.hoursWorked !== null && (
                          <span>Total: <strong className="text-primary">{fmtShiftHours(e.hoursWorked)}</strong></span>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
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

            {/* Shift list */}
            <div className="flex-1 overflow-auto">
              {shifts.length === 0 ? (
                <div className="p-12 text-center text-muted-foreground">
                  <Clock className="w-12 h-12 mx-auto mb-3 opacity-20" />
                  <p>Sem turnos neste dia.</p>
                  <button
                    onClick={handleAddShift}
                    className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-primary/10 text-primary font-bold rounded-xl hover:bg-primary/20"
                  >
                    <Plus className="w-4 h-4" /> Adicionar turno
                  </button>
                </div>
              ) : (
                <table className="w-full text-left">
                  <thead className="bg-muted/50 sticky top-0">
                    <tr>
                      <th className="p-3">
                        <button
                          onClick={toggleAllShifts}
                          className="text-xs font-bold text-muted-foreground hover:text-foreground flex items-center gap-1"
                        >
                          {selectedShiftIds.size === shifts.length
                            ? <><CheckSquare className="w-4 h-4 text-primary" /> Desmarcar</>
                            : <><Square className="w-4 h-4" /> Todos</>
                          }
                        </button>
                      </th>
                      <th className="p-3 font-bold text-xs uppercase tracking-wider text-muted-foreground">Trabalhador</th>
                      <th className="p-3 font-bold text-xs uppercase tracking-wider text-muted-foreground text-center">Entrada</th>
                      <th className="p-3 font-bold text-xs uppercase tracking-wider text-muted-foreground text-center">Saída</th>
                      <th className="p-3 font-bold text-xs uppercase tracking-wider text-muted-foreground text-right hidden sm:table-cell">Horas</th>
                      <th className="p-3 font-bold text-xs uppercase tracking-wider text-muted-foreground text-center">Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shifts.map((s) => {
                      const isChecked = selectedShiftIds.has(s.id ?? 0);
                      return (
                        <tr key={s.id} className="border-b border-border/50 hover:bg-muted/20">
                          <td className="p-3">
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
                          <td className="p-3">
                            <p className="font-bold text-foreground">{s.workerName}</p>
                            <p className="text-xs text-muted-foreground font-mono">{s.workerId}</p>
                          </td>
                          <td className="p-3 text-center font-mono text-foreground">{fmtTime(s.checkInAt)}</td>
                          <td className="p-3 text-center font-mono text-foreground">{fmtTime(s.checkOutAt)}</td>
                          <td className="p-3 text-right font-bold text-foreground hidden sm:table-cell">{fmtShiftHours(s.hoursWorked)}</td>
                          <td className="p-3 text-center">
                            <div className="flex items-center justify-center gap-2">
                              <button onClick={() => setShiftDraft({ mode: "edit", id: s.id ?? 0, date: s.date, checkInAt: s.checkInAt, checkOutAt: s.checkOutAt })} className="p-2 rounded-lg hover:bg-primary/10 text-primary transition-colors" title="Editar turno" aria-label="Editar turno">
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button onClick={() => handleDeleteShift(s.id ?? 0)} className="p-2 rounded-lg hover:bg-destructive/10 text-destructive transition-colors" title="Apagar turno" aria-label="Apagar turno">
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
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
