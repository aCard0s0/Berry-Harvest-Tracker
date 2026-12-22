import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useCreateWorker, getListWorkersQueryKey } from "@workspace/api-client-react";
import { Modal } from "@/components/Modal";
import { useToast } from "@/hooks/use-toast";

/**
 * Next free ID following the team's existing pattern (e.g. W001…W014 → W015).
 * Uses the most common letter prefix and keeps the zero padding.
 */
export function suggestNextId(existingIds: string[]): string {
  const byPrefix = new Map<string, { max: number; width: number; count: number }>();
  for (const id of existingIds) {
    const m = /^([A-Z]*)(\d+)$/.exec(id.toUpperCase());
    if (!m) continue;
    const entry = byPrefix.get(m[1]) ?? { max: 0, width: m[2].length, count: 0 };
    entry.max = Math.max(entry.max, parseInt(m[2], 10));
    entry.width = Math.max(entry.width, m[2].length);
    entry.count += 1;
    byPrefix.set(m[1], entry);
  }
  const best = [...byPrefix.entries()].sort((a, b) => b[1].count - a[1].count)[0];
  if (!best) return "W001";
  const [prefix, { max, width }] = best;
  return `${prefix}${String(max + 1).padStart(width, "0")}`;
}

export function AddWorkerModal({
  existingIds,
  onClose,
  onCreated,
}: {
  existingIds: string[];
  onClose: () => void;
  /** Called after a successful create, e.g. to open the new worker's badge. */
  onCreated?: (worker: { id: string; name: string }) => void;
}) {
  const [id, setId] = useState(() => suggestNextId(existingIds));
  const [name, setName] = useState("");
  const taken = useMemo(() => new Set(existingIds.map(v => v.toUpperCase())), [existingIds]);
  const normalizedId = id.trim().toUpperCase();
  const idTaken = taken.has(normalizedId);
  const createWorker = useCreateWorker();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const workerId = normalizedId;
    const workerName = name.trim();
    if (!workerId || !workerName || idTaken) return;
    try {
      await createWorker.mutateAsync({ data: { id: workerId, name: workerName } });
      await queryClient.invalidateQueries({ queryKey: getListWorkersQueryKey() });
      toast({ title: "Trabalhador criado", description: `${workerName} (${workerId})` });
      onClose();
      onCreated?.({ id: workerId, name: workerName });
    } catch {
      toast({
        title: "Erro ao criar",
        description: `Já existe um trabalhador com o ID "${workerId}"?`,
        variant: "destructive",
      });
    }
  };

  return (
    <Modal onClose={onClose} aria-labelledby="add-worker-title" className="p-4 sm:p-5">
      <h2 id="add-worker-title" className="text-2xl font-display font-bold mb-4">Novo Trabalhador</h2>
      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block text-sm font-bold text-muted-foreground">
          ID (Identificador Único)
          <input
            required
            value={id}
            onChange={e => setId(e.target.value)}
            placeholder="ex: W001"
            autoComplete="off"
            aria-invalid={idTaken}
            className={`mt-1 w-full bg-background border-2 rounded-xl px-4 py-3 font-mono font-normal text-foreground uppercase focus:outline-none ${
              idTaken ? "border-destructive" : "border-border focus:border-primary"
            }`}
            data-testid="input-new-worker-id"
          />
          <span className={`mt-1 block text-xs font-medium ${idTaken ? "text-destructive" : "text-muted-foreground"}`}>
            {idTaken
              ? `O ID ${normalizedId} já está em uso.`
              : "Sugestão automática: o próximo ID livre. É o código do cartão QR."}
          </span>
        </label>
        <label className="block text-sm font-bold text-muted-foreground">
          Nome Completo
          <input
            required
            autoFocus
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="Nome do trabalhador"
            autoComplete="off"
            className="mt-1 w-full bg-background border-2 border-border rounded-xl px-4 py-3 font-normal text-foreground focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10 transition-[border-color,box-shadow]"
            data-testid="input-new-worker-name"
          />
        </label>
        <div className="flex gap-2 pt-2">
          <button type="button" onClick={onClose} className="press flex-1 py-3 bg-muted text-muted-foreground font-bold rounded-xl hover:bg-muted/80">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={createWorker.isPending || idTaken || !normalizedId || !name.trim()}
            className="press flex-1 py-3 bg-primary text-primary-foreground font-bold rounded-xl shadow-lg shadow-primary/25 hover:shadow-primary/40 disabled:opacity-50"
          >
            {createWorker.isPending ? "A guardar…" : "Guardar e ver cartão"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
