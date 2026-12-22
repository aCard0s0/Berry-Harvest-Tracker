import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListWorkers,
  useUpdateWorker,
  getListWorkersQueryKey,
  getListAttendanceQueryKey,
} from "@workspace/api-client-react";
import { Users, Plus, QrCode, Barcode, Search, UserCheck, Clock, Pencil, Power, PowerOff } from "lucide-react";
import { useConfirm } from "@/components/ConfirmProvider";
import { AddWorkerModal } from "@/components/workers/AddWorkerModal";
import { EditWorkerModal, type WorkerRow } from "@/components/workers/EditWorkerModal";
import { QRModal, BarcodeModal } from "@/components/workers/BadgeModals";
import { TimesheetModal } from "@/components/workers/TimesheetModal";
import { useToast } from "@/hooks/use-toast";
import { SearchInput } from "@/components/SearchInput";
import { FilterBar, FilterChips, FilterSummary } from "@/components/FilterChips";
import { SortTh, TableEmpty, TableSkeleton, workerTdClass, rowActionClass, tableCardClass, tableClass, tbodyClass, tdClass, thClass, theadClass, trClass } from "@/components/DataTable";
import { PageHeader, headerButtonPrimary } from "@/components/PageHeader";
import { Avatar } from "@/components/Avatar";
import { useSort } from "@/hooks/use-sort";
import { compareValues, matchesQuery, type SortDir } from "@/lib/search";

type ActiveFilter = "all" | "active" | "inactive";
type WorkerSortKey = "id" | "name" | "active";
const WORKER_SORT_DIRS: Partial<Record<WorkerSortKey, SortDir>> = { id: "asc", name: "asc", active: "desc" };

export default function WorkersPage() {
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState<ActiveFilter>("all");
  const { sort, toggle: toggleSort } = useSort<WorkerSortKey>({ key: "active", dir: "desc" }, WORKER_SORT_DIRS);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [selectedQR, setSelectedQR] = useState<{id: string, name: string} | null>(null);
  const [selectedBarcode, setSelectedBarcode] = useState<{id: string, name: string} | null>(null);
  const [selectedTimesheet, setSelectedTimesheet] = useState<{id: string, name: string} | null>(null);
  const [selectedEdit, setSelectedEdit] = useState<WorkerRow | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const { toast } = useToast();
  const confirm = useConfirm();
  const queryClient = useQueryClient();
  const updateWorker = useUpdateWorker();

  const { data: workers = [], isLoading } = useListWorkers();
  const filteredWorkers = useMemo(() => {
    const { key, dir } = sort;
    // Natural ID order (W2 before W10) is the tie-breaker for every sort.
    const byId = (a: { id: string }, b: { id: string }) => compareValues(a.id, b.id, "asc");
    return workers
      .filter(w => activeFilter === "all" || (activeFilter === "active") === w.active)
      .filter(w => matchesQuery(search, w.name, w.id))
      .sort((a, b) => {
        switch (key) {
          case "name": return compareValues(a.name, b.name, dir) || byId(a, b);
          case "active": return compareValues(Number(a.active), Number(b.active), dir) || byId(a, b);
          default: return compareValues(a.id, b.id, dir);
        }
      });
  }, [workers, search, activeFilter, sort]);
  const workerIds = useMemo(() => workers.map(w => w.id), [workers]);
  const activeCount = useMemo(() => workers.filter(w => w.active).length, [workers]);

  const toggleActive = async (w: { id: string; name: string; active: boolean }) => {
    const willDeactivate = w.active;
    if (willDeactivate) {
      const ok = await confirm({
        title: `Desativar ${w.name}?`,
        description: "Deixará de aparecer em Entradas/Saídas, mas o histórico de pesagens é mantido.",
        confirmLabel: "Desativar",
        destructive: true,
      });
      if (!ok) return;
    }
    setTogglingId(w.id);
    try {
      await updateWorker.mutateAsync({ id: w.id, data: { active: !w.active } });
      await Promise.all([
        queryClient.refetchQueries({ queryKey: getListWorkersQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getListAttendanceQueryKey() }),
      ]);
      toast({
        title: willDeactivate ? "Trabalhador desativado" : "Trabalhador ativado",
        description: w.name,
      });
    } catch {
      toast({ title: "Erro ao atualizar", variant: "destructive" });
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <>
      <div className="p-3 sm:p-4 max-w-5xl mx-auto space-y-3 stagger">
        <PageHeader
          icon={Users}
          title="Equipa"
          subtitle={
            workers.length > 0
              ? <><strong className="text-foreground">{activeCount}</strong> ativos de {workers.length} · cartões QR e folhas de horas</>
              : "Trabalhadores, cartões QR e folhas de horas"
          }
          actions={
            <button onClick={() => setIsAddOpen(true)} className={headerButtonPrimary} data-testid="button-add-worker">
              <Plus className="w-5 h-5" />
              Adicionar<span className="hidden sm:inline"> trabalhador</span>
            </button>
          }
        />

        {/* Search + filter */}
        <FilterBar>
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Nome ou ID…"
            label="Pesquisar trabalhadores"
            className="flex-1 basis-40"
            testId="search-workers"
          />
          <FilterChips<ActiveFilter>
            label="Filtrar por estado"
            value={activeFilter}
            onChange={setActiveFilter}
            testIdPrefix="workers-filter"
            options={[
              { value: "all", label: "Todos", count: workers.length },
              { value: "active", label: "Ativos", count: activeCount },
              { value: "inactive", label: "Inativos", count: workers.length - activeCount },
            ]}
          />
        </FilterBar>
        <FilterSummary
          shown={filteredWorkers.length}
          total={workers.length}
          noun={["trabalhador", "trabalhadores"]}
          onClear={() => { setSearch(""); setActiveFilter("all"); }}
        />

        {/* Table */}
        <div className={tableCardClass}>
          {isLoading ? (
            <TableSkeleton />
          ) : workers.length === 0 ? (
            <TableEmpty icon={<Users />}>
              <p>Ainda não há trabalhadores.</p>
              <button onClick={() => setIsAddOpen(true)} className="press mt-3 inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-primary/10 text-primary font-bold hover:bg-primary/15">
                <Plus className="w-4 h-4" /> Adicionar o primeiro
              </button>
            </TableEmpty>
          ) : filteredWorkers.length === 0 ? (
            <TableEmpty icon={<Search />}>Nenhum trabalhador corresponde à pesquisa ou ao filtro.</TableEmpty>
          ) : (
            <div className="overflow-x-auto">
              <table className={tableClass}>
                <thead className={theadClass}>
                  <tr>
                    <SortTh sortKey="id" sort={sort} onSort={toggleSort} className="hidden sm:table-cell">ID</SortTh>
                    <SortTh sortKey="name" sort={sort} onSort={toggleSort}>Nome</SortTh>
                    <SortTh sortKey="active" sort={sort} onSort={toggleSort} align="center">Estado</SortTh>
                    <th className={`${thClass} text-right`}><span className="sr-only">Ações</span></th>
                  </tr>
                </thead>
                <tbody className={tbodyClass}>
                  {filteredWorkers.map(worker => (
                    <tr
                      key={worker.id}
                      className={`${trClass} ${worker.active ? "" : "bg-muted/20"}`}
                      data-testid={`worker-card-${worker.id}`}
                    >
                      <td className={`${tdClass} font-mono text-xs font-bold text-muted-foreground hidden sm:table-cell`}>{worker.id}</td>
                      <td className={`${tdClass} ${workerTdClass}`} data-testid={`text-worker-name-${worker.id}`}>
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Avatar name={worker.name} id={worker.id} muted={!worker.active} className="hidden sm:inline-flex" />
                          {/* The ID has its own column from sm up; on phones it sits under the name. */}
                          <span className="min-w-0">
                            <span className="block truncate font-bold">
                              <span className={worker.active ? "text-foreground" : "text-muted-foreground line-through"} title={worker.name}>{worker.name}</span>
                            </span>
                            <span className="block sm:hidden text-[11px] leading-tight text-muted-foreground font-mono">{worker.id}</span>
                          </span>
                        </span>
                      </td>
                      <td className={`${tdClass} px-1 sm:px-3 text-center`}>
                        <button
                          onClick={() => toggleActive({ id: worker.id, name: worker.name, active: worker.active })}
                          disabled={togglingId === worker.id}
                          role="switch"
                          aria-checked={worker.active}
                          aria-label={`${worker.name}: ${worker.active ? "ativo" : "inativo"}`}
                          title={worker.active ? "Desativar trabalhador" : "Ativar trabalhador"}
                          className={`press inline-flex items-center justify-center gap-1.5 h-8 w-8 sm:w-auto sm:px-2.5 rounded-full text-xs font-bold border disabled:opacity-50 ${
                            worker.active
                              ? "bg-success/10 border-success/30 text-success hover:bg-success/20"
                              : "bg-muted border-border text-muted-foreground hover:bg-muted/70"
                          }`}
                          data-testid={`button-toggle-active-${worker.id}`}
                        >
                          {worker.active ? <Power className="w-3.5 h-3.5" /> : <PowerOff className="w-3.5 h-3.5" />}
                          <span className="hidden sm:inline">{worker.active ? "Ativo" : "Inativo"}</span>
                        </button>
                      </td>
                      <td className={`${tdClass} pl-0 pr-1 sm:px-3 text-right whitespace-nowrap`}>
                        <button
                          onClick={() => setSelectedQR({ id: worker.id, name: worker.name })}
                          className={`${rowActionClass} sm:w-auto sm:px-2.5 sm:gap-1.5 text-xs font-bold text-foreground hover:bg-muted`}
                          title="Cartão QR" aria-label="Cartão QR"
                        >
                          <QrCode className="w-4 h-4" /><span className="hidden sm:inline">QR</span>
                        </button>
                        <button
                          onClick={() => setSelectedBarcode({ id: worker.id, name: worker.name })}
                          className={`${rowActionClass} sm:w-auto sm:px-2.5 sm:gap-1.5 text-xs font-bold text-foreground hover:bg-muted`}
                          title="Código de barras" aria-label="Código de barras"
                        >
                          <Barcode className="w-4 h-4" /><span className="hidden sm:inline">Barras</span>
                        </button>
                        <button
                          onClick={() => setSelectedTimesheet({ id: worker.id, name: worker.name })}
                          className={`${rowActionClass} sm:w-auto sm:px-2.5 sm:gap-1.5 text-xs font-bold text-primary hover:bg-primary/10`}
                          title="Folha de horas" aria-label="Folha de horas"
                        >
                          <Clock className="w-4 h-4" /><span className="hidden sm:inline">Horas</span>
                        </button>
                        <button
                          onClick={() => setSelectedEdit({ id: worker.id, name: worker.name, active: worker.active })}
                          className={`${rowActionClass} text-muted-foreground hover:bg-muted hover:text-foreground`}
                          title="Editar trabalhador" aria-label="Editar trabalhador"
                          data-testid={`button-edit-worker-${worker.id}`}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

      </div>

      {isAddOpen && (
        <AddWorkerModal
          existingIds={workerIds}
          onClose={() => setIsAddOpen(false)}
          onCreated={setSelectedQR}
        />
      )}
      {selectedQR && <QRModal data={selectedQR} onClose={() => setSelectedQR(null)} />}
      {selectedBarcode && <BarcodeModal data={selectedBarcode} onClose={() => setSelectedBarcode(null)} />}
      {selectedTimesheet && (
        <TimesheetModal
          worker={selectedTimesheet}
          onClose={() => setSelectedTimesheet(null)}
        />
      )}
      {selectedEdit && (
        <EditWorkerModal
          worker={selectedEdit}
          onClose={() => setSelectedEdit(null)}
        />
      )}
    </>
  );
}
