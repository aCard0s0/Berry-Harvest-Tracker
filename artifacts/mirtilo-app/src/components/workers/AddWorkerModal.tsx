import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useCreateWorker, getListWorkersQueryKey } from "@workspace/api-client-react";
import { Modal } from "@/components/Modal";
import { useToast } from "@/hooks/use-toast";

export function AddWorkerModal({ onClose }: { onClose: () => void }) {
  const [id, setId] = useState("");
  const [name, setName] = useState("");
  const createWorker = useCreateWorker();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const workerId = id.trim().toUpperCase();
    try {
      await createWorker.mutateAsync({ data: { id: workerId, name: name.trim() } });
      await queryClient.invalidateQueries({ queryKey: getListWorkersQueryKey() });
      toast({ title: "Trabalhador criado", description: `${name.trim()} (${workerId})` });
      onClose();
    } catch {
      toast({
        title: "Erro ao criar",
        description: `Já existe um trabalhador com o ID "${workerId}"?`,
        variant: "destructive",
      });
    }
  };

  return (
    <Modal onClose={onClose} aria-labelledby="add-worker-title" className="p-6">
      <h2 id="add-worker-title" className="text-2xl font-display font-bold mb-6">Novo Trabalhador</h2>
      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block text-sm font-bold text-muted-foreground">
          ID (Identificador Único)
          <input
            required
            autoFocus
            value={id}
            onChange={e => setId(e.target.value)}
            placeholder="ex: W001"
            autoComplete="off"
            className="mt-1 w-full bg-background border-2 border-border rounded-xl px-4 py-3 font-mono font-normal text-foreground uppercase focus:border-primary focus:outline-none"
            data-testid="input-new-worker-id"
          />
        </label>
        <label className="block text-sm font-bold text-muted-foreground">
          Nome Completo
          <input
            required
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="Nome do trabalhador"
            autoComplete="off"
            className="mt-1 w-full bg-background border-2 border-border rounded-xl px-4 py-3 font-normal text-foreground focus:border-primary focus:outline-none"
            data-testid="input-new-worker-name"
          />
        </label>
        <div className="flex gap-3 pt-4">
          <button type="button" onClick={onClose} className="flex-1 py-3 bg-muted text-muted-foreground font-bold rounded-xl hover:bg-muted/80">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={createWorker.isPending}
            className="flex-1 py-3 bg-primary text-primary-foreground font-bold rounded-xl shadow-lg shadow-primary/25 hover:shadow-primary/40 disabled:opacity-50"
          >
            {createWorker.isPending ? "A guardar…" : "Guardar"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
