import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useCreateAttendanceShift, useUpdateAttendanceShift } from "@workspace/api-client-react";
import { Modal } from "@/components/Modal";
import { useToast } from "@/hooks/use-toast";
import { errorMessage } from "@/lib/api";
import { fmtTime, localDateTimeToISO } from "@/lib/format";

export type ShiftDraft =
  | { mode: "create"; workerId: string; date: string }
  | {
      mode: "edit";
      id: number;
      date: string;
      checkInAt: string | null;
      checkOutAt: string | null;
    };

const fieldClass =
  "w-full mt-1 bg-background border border-border rounded-lg px-4 py-2.5 font-mono focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20";

const toTimeInput = (iso: string | null) => (iso ? fmtTime(iso) : "");

/**
 * Create or edit a single shift (entrada/saída). Used from the Attendance page
 * and from a worker's timesheet. Pass `workerOptions` to let the operator pick
 * the worker when creating.
 */
export function ShiftEditorModal({
  draft,
  workerOptions,
  onClose,
}: {
  draft: ShiftDraft;
  workerOptions?: { id: string; name: string }[];
  onClose: () => void;
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const createShift = useCreateAttendanceShift();
  const updateShift = useUpdateAttendanceShift();

  const [workerId, setWorkerId] = useState(draft.mode === "create" ? draft.workerId : "");
  const [date, setDate] = useState(draft.date);
  const [checkIn, setCheckIn] = useState(draft.mode === "edit" ? toTimeInput(draft.checkInAt) : "");
  const [checkOut, setCheckOut] = useState(draft.mode === "edit" ? toTimeInput(draft.checkOutAt) : "");

  const busy = createShift.isPending || updateShift.isPending;

  const handleSave = async () => {
    if (!date) { toast({ title: "Data inválida", variant: "destructive" }); return; }
    if (!checkIn) { toast({ title: "Entrada obrigatória", variant: "destructive" }); return; }
    const times = {
      date,
      checkInAt: localDateTimeToISO(date, checkIn),
      checkOutAt: checkOut ? localDateTimeToISO(date, checkOut) : null,
    };
    try {
      if (draft.mode === "create") {
        await createShift.mutateAsync({ data: { workerId, ...times } });
      } else {
        await updateShift.mutateAsync({ id: draft.id, data: times });
      }
      // Shifts feed attendance, timesheets and the ranking's hours.
      await queryClient.invalidateQueries();
      toast({ title: draft.mode === "create" ? "Turno adicionado" : "Turno atualizado" });
      onClose();
    } catch (err) {
      toast({ title: errorMessage(err, "Erro ao guardar"), variant: "destructive" });
    }
  };

  return (
    <Modal onClose={onClose} aria-labelledby="shift-editor-title" className="max-w-sm p-4 sm:p-5 space-y-3" overlayClassName="z-[60]">
      <h2 id="shift-editor-title" className="text-lg font-bold">
        {draft.mode === "create" ? "Adicionar Turno" : "Editar Turno"}
      </h2>
      {draft.mode === "create" && workerOptions && (
        <label className="block text-sm font-medium text-muted-foreground">
          Trabalhador
          <select value={workerId} onChange={e => setWorkerId(e.target.value)} className={`${fieldClass} font-sans font-medium text-foreground`}>
            {workerOptions.map(w => (
              <option key={w.id} value={w.id}>{w.name} ({w.id})</option>
            ))}
          </select>
        </label>
      )}
      <label className="block text-sm font-medium text-muted-foreground">
        Dia
        <input type="date" value={date} onChange={e => setDate(e.target.value)} className={`${fieldClass} text-foreground`} />
      </label>
      <label className="block text-sm font-medium text-muted-foreground">
        Entrada
        <input type="time" value={checkIn} onChange={e => setCheckIn(e.target.value)} className={`${fieldClass} text-foreground`} />
      </label>
      <label className="block text-sm font-medium text-muted-foreground">
        Saída
        <input type="time" value={checkOut} onChange={e => setCheckOut(e.target.value)} className={`${fieldClass} text-foreground`} />
      </label>
      <div className="flex gap-3">
        <button onClick={onClose} className="flex-1 py-2.5 rounded-lg border border-border font-bold hover:bg-muted/50">
          Cancelar
        </button>
        <button
          onClick={handleSave}
          disabled={busy}
          className="flex-1 py-2.5 rounded-lg bg-primary text-primary-foreground font-bold hover:opacity-90 disabled:opacity-50"
        >
          {busy ? "A guardar…" : "Guardar"}
        </button>
      </div>
    </Modal>
  );
}
