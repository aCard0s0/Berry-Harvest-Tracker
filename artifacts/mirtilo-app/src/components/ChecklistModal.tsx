import { useState } from "react";
import { Check, AlertTriangle, ShieldCheck } from "lucide-react";
import { Modal } from "@/components/Modal";
import { todayISO } from "@/lib/format";

const STORAGE_KEY = "mirtilo_checklist_date";

const SECTIONS = [
  {
    title: "Manhã (início do dia)",
    tasks: [
      { id: "t1", label: "Balança ligada e estável (aguardar 30s)" },
      { id: "t4", label: "Tara feita com recipiente vazio" },
    ],
  },
  {
    title: "Equipamento",
    tasks: [{ id: "e1", label: "Cabo USB-OTG bem ligado" }],
  },
] as const;

const ALL_TASK_IDS = SECTIONS.flatMap(s => s.tasks.map(t => t.id));

/** Mandatory once-a-day equipment checklist, tracked per device in localStorage. */
export function ChecklistModal() {
  // Compared against the *local* date: using UTC here would re-show (or skip)
  // the checklist for shifts that start around midnight Lisbon time.
  const [isOpen, setIsOpen] = useState(() => localStorage.getItem(STORAGE_KEY) !== todayISO());
  const [checked, setChecked] = useState<Set<string>>(new Set());

  if (!isOpen) return null;

  const remaining = ALL_TASK_IDS.filter(id => !checked.has(id)).length;
  const allChecked = remaining === 0;

  const toggle = (id: string) =>
    setChecked(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const handleComplete = () => {
    if (!allChecked) return;
    localStorage.setItem(STORAGE_KEY, todayISO());
    setIsOpen(false);
  };

  return (
    <Modal
      aria-labelledby="checklist-title"
      className="max-w-lg overflow-hidden flex flex-col max-h-[90vh]"
      overlayClassName="sm:p-6"
    >
      <div className="bg-gradient-to-br from-[#5b55f5] to-[#2a2399] px-5 py-4 text-primary-foreground text-center relative overflow-hidden">
        <ShieldCheck className="w-24 h-24 opacity-15 absolute -right-4 -top-4" aria-hidden />
        <h2 id="checklist-title" className="text-2xl font-display font-bold relative z-10">
          Verificação Diária
        </h2>
        <p className="text-primary-foreground/80 mt-1 relative z-10">
          Obrigatório antes de iniciar a colheita
        </p>
        {/* Progress: fills as items are confirmed. */}
        <div className="relative z-10 mt-3 h-1.5 rounded-full bg-white/20 overflow-hidden" aria-hidden>
          <div
            className="h-full rounded-full bg-white transition-[width] duration-500 ease-out"
            style={{ width: `${((ALL_TASK_IDS.length - remaining) / ALL_TASK_IDS.length) * 100}%` }}
          />
        </div>
      </div>

      <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4 stagger">
        {!allChecked && (
          <div className="bg-warning/10 border border-warning/20 rounded-xl p-4 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-warning shrink-0 mt-0.5" />
            <p className="text-sm text-foreground">
              Confirme fisicamente cada item no local. A precisão dos dados depende desta calibração.
            </p>
          </div>
        )}

        {SECTIONS.map(section => (
          <div key={section.title}>
            <h3 className="text-xs font-bold tracking-wider text-muted-foreground uppercase mb-2">
              {section.title}
            </h3>
            <div className="space-y-2">
              {section.tasks.map(task => {
                const on = checked.has(task.id);
                return (
                  <button
                    key={task.id}
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    onClick={() => toggle(task.id)}
                    className={`press w-full flex items-center gap-3 p-3 rounded-xl border-2 transition-colors duration-200 text-left ${
                      on ? "bg-success/5 border-success/30" : "bg-background border-border hover:border-primary/30"
                    }`}
                  >
                    <span
                      className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 border-2 transition-colors ${
                        on ? "bg-success border-success text-success-foreground" : "border-muted-foreground/30 bg-background"
                      }`}
                    >
                      {on && <Check className="anim-pop w-4 h-4" strokeWidth={3} />}
                    </span>
                    <span className="text-sm font-medium text-foreground">{task.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="p-3 sm:p-4 bg-muted/30 border-t border-border mt-auto">
        <button
          onClick={handleComplete}
          disabled={!allChecked}
          className={`press w-full h-14 rounded-xl font-bold text-lg shadow-lg ${
            allChecked
              ? "bg-primary text-primary-foreground shadow-primary/25 hover:shadow-primary/40"
              : "bg-muted text-muted-foreground cursor-not-allowed shadow-none"
          }`}
        >
          {allChecked ? "Iniciar Dia de Trabalho" : remaining === 1 ? "Falta 1 passo" : `Faltam ${remaining} passos`}
        </button>
      </div>
    </Modal>
  );
}
