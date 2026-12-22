import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListWorkers,
  useUpdateWorker,
  getListWorkersQueryKey,
  getListAttendanceQueryKey,
} from "@workspace/api-client-react";
import { Users, Plus, QrCode, Barcode, Search, UserCheck, Clock, Pencil, Power, PowerOff } from "lucide-react";
import { Spinner } from "@/components/Spinner";
import { useConfirm } from "@/components/ConfirmProvider";
import { AddWorkerModal } from "@/components/workers/AddWorkerModal";
import { EditWorkerModal, type WorkerRow } from "@/components/workers/EditWorkerModal";
import { QRModal, BarcodeModal } from "@/components/workers/BadgeModals";
import { TimesheetModal } from "@/components/workers/TimesheetModal";
import { useToast } from "@/hooks/use-toast";

export default function WorkersPage() {
  const [search, setSearch] = useState("");
  const [showInactive, setShowInactive] = useState(true);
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
    const q = search.trim().toLowerCase();
    return workers
      .filter(w => {
        if (!showInactive && !w.active) return false;
        return !q || w.name.toLowerCase().includes(q) || w.id.toLowerCase().includes(q);
      })
      // Active workers first, then by ID in natural order (W2 before W10).
      .sort((a, b) =>
        Number(b.active) - Number(a.active) || a.id.localeCompare(b.id, "pt", { numeric: true }),
      );
  }, [workers, search, showInactive]);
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
      <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-6">

        {/* Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-3xl font-display font-bold text-foreground">Equipa</h1>
            <p className="text-muted-foreground">
              Gestão de trabalhadores, badges QR e folhas de horas
              {workers.length > 0 && <> · <strong className="text-foreground">{activeCount}</strong> ativos de {workers.length}</>}
            </p>
          </div>

          <button
            onClick={() => setIsAddOpen(true)}
            className="flex items-center gap-2 bg-primary text-primary-foreground px-5 py-3 rounded-xl font-bold shadow-lg shadow-primary/25 hover:shadow-xl hover:-translate-y-0.5 transition-all"
          >
            <Plus className="w-5 h-5" />
            Adicionar Trabalhador
          </button>
        </div>

        {/* Search + filter */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <div className="absolute inset-y-0 left-4 flex items-center pointer-events-none">
              <Search className="w-5 h-5 text-muted-foreground" />
            </div>
            <input
              type="search"
              aria-label="Pesquisar trabalhadores"
              placeholder="Pesquisar por nome ou ID…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-card border-2 border-border rounded-xl pl-12 pr-4 py-4 text-foreground font-medium focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 transition-all shadow-sm"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowInactive(v => !v)}
            className={`flex items-center justify-center gap-2 px-4 py-4 rounded-xl border-2 font-bold text-sm transition-all shadow-sm ${
              showInactive
                ? "bg-card border-border text-foreground hover:bg-muted/50"
                : "bg-success/10 border-success/30 text-success hover:bg-success/20"
            }`}
            title={showInactive ? "A mostrar trabalhadores inativos" : "A esconder inativos"}
            data-testid="button-filter-inactive"
            aria-pressed={!showInactive}
          >
            {showInactive ? <PowerOff className="w-4 h-4" /> : <Power className="w-4 h-4" />}
            {showInactive ? "Mostrar todos" : "Só ativos"}
          </button>
        </div>

        {/* Grid */}
        {isLoading ? (
          <div className="flex justify-center p-12">
            <Spinner />
          </div>
        ) : filteredWorkers.length === 0 ? (
          <div className="py-12 text-center text-muted-foreground border-2 border-dashed border-border rounded-2xl">
            <Users className="w-12 h-12 mx-auto mb-3 opacity-30" />
            <p>{workers.length === 0 ? "Ainda não há trabalhadores. Adicione o primeiro." : "Nenhum trabalhador corresponde à pesquisa."}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredWorkers.map(worker => (
              <div
                key={worker.id}
                className={`bg-card border rounded-2xl p-5 shadow-sm hover:shadow-md transition-shadow group flex flex-col ${
                  worker.active ? "border-border" : "border-destructive/30 bg-muted/20 opacity-80"
                }`}
                data-testid={`worker-card-${worker.id}`}
              >
                <div className="flex justify-between items-start mb-4 gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className={`font-bold text-lg truncate ${worker.active ? "text-foreground" : "text-muted-foreground line-through"}`} data-testid={`text-worker-name-${worker.id}`}>
                        {worker.name}
                      </h3>
                      {!worker.active && (
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-destructive/10 text-destructive border border-destructive/30">
                          Inativo
                        </span>
                      )}
                    </div>
                    <span className="inline-flex mt-1 items-center gap-1 bg-muted px-2 py-1 rounded text-xs font-mono font-medium text-muted-foreground">
                      <UserCheck className="w-3 h-3" /> {worker.id}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => toggleActive({ id: worker.id, name: worker.name, active: worker.active })}
                      disabled={togglingId === worker.id}
                      className={`p-2 rounded-lg transition-colors ${
                        worker.active
                          ? "text-success hover:bg-success/10"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground"
                      } disabled:opacity-50`}
                      title={worker.active ? "Desativar trabalhador" : "Ativar trabalhador"}
                      aria-label={worker.active ? "Desativar trabalhador" : "Ativar trabalhador"}
                      data-testid={`button-toggle-active-${worker.id}`}
                      aria-pressed={worker.active}
                    >
                      {worker.active ? <Power className="w-4 h-4" /> : <PowerOff className="w-4 h-4" />}
                    </button>
                    <button
                      onClick={() => setSelectedEdit({ id: worker.id, name: worker.name, active: worker.active })}
                      className="p-2 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                      title="Editar trabalhador"
                      aria-label="Editar trabalhador"
                      data-testid={`button-edit-worker-${worker.id}`}
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-auto pt-4 grid grid-cols-3 gap-2">
                  <button
                    onClick={() => setSelectedQR({ id: worker.id, name: worker.name })}
                    className="flex items-center justify-center gap-2 bg-secondary text-secondary-foreground py-2.5 rounded-lg font-medium hover:bg-secondary/80 transition-colors text-sm"
                  >
                    <QrCode className="w-4 h-4" />
                    QR
                  </button>
                  <button
                    onClick={() => setSelectedBarcode({ id: worker.id, name: worker.name })}
                    className="flex items-center justify-center gap-2 bg-primary/10 text-primary py-2.5 rounded-lg font-bold hover:bg-primary/20 transition-colors text-sm"
                  >
                    <Barcode className="w-4 h-4" />
                    Barras
                  </button>
                  <button
                    onClick={() => setSelectedTimesheet({ id: worker.id, name: worker.name })}
                    className="flex items-center justify-center gap-2 bg-muted text-muted-foreground py-2.5 rounded-lg font-bold hover:bg-muted/70 transition-colors text-sm"
                  >
                    <Clock className="w-4 h-4" />
                    Horas
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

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
