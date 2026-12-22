import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useUpdateWorker,
  useDeleteWorker,
  getListWorkersQueryKey,
  getListAttendanceQueryKey,
} from "@workspace/api-client-react";
import { X, Trash2, Power, PowerOff } from "lucide-react";
import { Modal } from "@/components/Modal";
import { useConfirm } from "@/components/ConfirmProvider";
import { useToast } from "@/hooks/use-toast";

export type WorkerRow = { id: string; name: string; active: boolean };

export function EditWorkerModal({ worker, onClose }: { worker: WorkerRow; onClose: () => void }) {
  const [name, setName] = useState(worker.name);
  const [active, setActive] = useState(worker.active);
  const updateWorker = useUpdateWorker();
  const deleteWorker = useDeleteWorker();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const confirm = useConfirm();

  const dirty = name.trim() !== worker.name || active !== worker.active;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    if (worker.active && !active) {
      const ok = await confirm({
        title: `Desativar ${worker.name}?`,
        description: "Deixará de aparecer em Entradas/Saídas e não pode pesar. O histórico é mantido.",
        confirmLabel: "Desativar",
        destructive: true,
      });
      if (!ok) return;
    }
    try {
      await updateWorker.mutateAsync({ id: worker.id, data: { name: trimmed, active } });
      await Promise.all([
        queryClient.refetchQueries({ queryKey: getListWorkersQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getListAttendanceQueryKey() }),
      ]);
      toast({ title: "Trabalhador atualizado", description: trimmed });
      onClose();
    } catch {
      toast({ title: "Erro ao guardar", variant: "destructive" });
    }
  };

  const handleDelete = async () => {
    const ok = await confirm({
      title: `Apagar definitivamente ${worker.name}?`,
      description: "Se tem pesagens registadas, prefira DESATIVAR para preservar o histórico.",
      confirmLabel: "Apagar",
      destructive: true,
    });
    if (!ok) return;
    try {
      await deleteWorker.mutateAsync({ id: worker.id });
      await queryClient.invalidateQueries({ queryKey: getListWorkersQueryKey() });
      toast({ title: "Trabalhador apagado", description: worker.name });
      onClose();
    } catch {
      toast({
        title: "Erro ao apagar",
        description: "Tem pesagens associadas? Tente desativar em vez de apagar.",
        variant: "destructive",
      });
    }
  };

  return (
    <Modal onClose={onClose} dismissOnBackdrop aria-labelledby="edit-worker-title" className="p-4 sm:p-5">
      <div className="flex items-center justify-between mb-4">
        <h2 id="edit-worker-title" className="text-2xl font-display font-bold">Editar Trabalhador</h2>
        <button onClick={onClose} className="p-2 rounded-lg hover:bg-muted text-muted-foreground" aria-label="Fechar">
          <X className="w-5 h-5" />
        </button>
      </div>
      <form onSubmit={handleSave} className="space-y-4">
        <label className="block text-sm font-bold text-muted-foreground">
          ID
          <input
            value={worker.id}
            disabled
            className="mt-1 w-full bg-muted/40 border-2 border-border rounded-xl px-4 py-3 font-mono font-normal uppercase text-muted-foreground cursor-not-allowed"
          />
        </label>
        <label className="block text-sm font-bold text-muted-foreground">
          Nome Completo
          <input
            required
            value={name}
            onChange={e => setName(e.target.value)}
            className="mt-1 w-full bg-background border-2 border-border rounded-xl px-4 py-3 font-normal text-foreground focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10 transition-[border-color,box-shadow]"
            data-testid="input-edit-worker-name"
          />
        </label>

        <button
          type="button"
          role="switch"
          aria-checked={active}
          onClick={() => setActive(v => !v)}
          className={`w-full flex items-center justify-between gap-3 p-4 rounded-xl border-2 transition-all ${
            active
              ? "bg-success/10 border-success/30 text-success"
              : "bg-destructive/10 border-destructive/30 text-destructive"
          }`}
          data-testid="button-modal-toggle-active"
        >
          <div className="flex items-center gap-3 text-left">
            {active ? <Power className="w-5 h-5 shrink-0" /> : <PowerOff className="w-5 h-5 shrink-0" />}
            <div>
              <p className="font-bold">{active ? "Ativo" : "Inativo"}</p>
              <p className="text-xs opacity-80 font-medium">
                {active
                  ? "Aparece em Entradas/Saídas e pode pesar."
                  : "Não aparece em Entradas/Saídas. Histórico mantido."}
              </p>
            </div>
          </div>
          <span className={`shrink-0 w-12 h-6 rounded-full p-0.5 transition-colors ${active ? "bg-success" : "bg-muted"}`}>
            <span className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${active ? "translate-x-6" : "translate-x-0"}`} />
          </span>
        </button>

        <div className="flex gap-3 pt-2">
          <button
            type="button"
            onClick={handleDelete}
            disabled={deleteWorker.isPending}
            className="press px-4 py-3 bg-destructive/10 text-destructive font-bold rounded-xl hover:bg-destructive/20 disabled:opacity-50 flex items-center gap-2"
            data-testid="button-delete-worker"
            title="Apagar permanentemente"
          >
            <Trash2 className="w-4 h-4" />
            Apagar
          </button>
          <button
            type="button"
            onClick={onClose}
            className="press flex-1 py-3 bg-muted text-muted-foreground font-bold rounded-xl hover:bg-muted/80"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={updateWorker.isPending || !dirty || !name.trim()}
            className="press flex-1 py-3 bg-primary text-primary-foreground font-bold rounded-xl shadow-lg shadow-primary/25 hover:shadow-primary/40 disabled:opacity-50"
            data-testid="button-save-worker"
          >
            {updateWorker.isPending ? "A guardar…" : "Guardar"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
