import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useScale } from "@/hooks/use-scale";
import { SIMULATOR_SCALE_ID, setSimulatorEnabled } from "@/lib/scale-simulator";
import { useQRScanner } from "@/hooks/use-qr-scanner";
import { useBeep } from "@/hooks/use-beep";
import {
  useListWorkers,
  useCreateWeighRecord,
  useListWeighRecords,
  useListAttendance,
  useUpdateWeighRecord,
  useDeleteWeighRecord,
  useCheckInWorker,
  getListAttendanceQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  X, User, Scale, AlertCircle, Trash2, CheckCircle2,
  Keyboard, Usb, ZapOff, ScanLine, LogIn, Pencil, Save, AlertTriangle, Undo2,
} from "lucide-react";
import { format } from "date-fns";
import { Link } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { QUALITY_LABELS, isQualityIssue, type QualityIssue } from "@/lib/quality-issues";
import { QualityChipToggles, QualityBadges, toggleInSet } from "@/components/QualityChips";
import { Modal } from "@/components/Modal";
import { useConfirm } from "@/components/ConfirmProvider";
import { todayISO } from "@/lib/format";
import { rowActionClass } from "@/components/DataTable";

type WeightMode = "scale" | "manual";

const MIN_GRAMS = 50;
const MAX_GRAMS = 10000;
const SCALE_ID = "FFN-BAXTRAN-01";
const MANUAL_SCALE_ID = "MANUAL-MANUAL";
/** Registering two boxes faster than this asks for confirmation (double-tap guard). */
const FAST_REPEAT_MS = 15_000;

const MODE_STORAGE_KEY = "mirtilo_weight_mode";

function initialWeightMode(scaleSupported: boolean): WeightMode {
  if (!scaleSupported) return "manual";
  try {
    return localStorage.getItem(MODE_STORAGE_KEY) === "manual" ? "manual" : "scale";
  } catch {
    return "scale";
  }
}

const isValidGrams = (g: number) => Number.isInteger(g) && g >= MIN_GRAMS && g <= MAX_GRAMS;

export default function WeighingPage() {
  const {
    status: scaleStatus, reading, lastRaw, bytesReceived, lastByteAt,
    isSupported: scaleSupported, isSimulated: scaleSimulated, connect: connectScale,
  } = useScale();
  const queryClient = useQueryClient();
  const beep = useBeep();
  const { toast } = useToast();
  const confirm = useConfirm();

  // ── Worker identification ──
  const [activeWorkerId, setActiveWorkerId] = useState<string | null>(null);
  const [manualIdInput, setManualIdInput] = useState("");
  const [showScanner, setShowScanner] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const lastRecordTimeRef = useRef<number>(0);
  const scanInputRef = useRef<HTMLInputElement>(null);

  // ── Weight mode ──
  const [weightMode, setWeightModeState] = useState<WeightMode>(() => initialWeightMode(scaleSupported));
  const setWeightMode = (mode: WeightMode) => {
    setWeightModeState(mode);
    try { localStorage.setItem(MODE_STORAGE_KEY, mode); } catch { /* ignore */ }
  };
  const [manualGrams, setManualGrams] = useState("");
  const manualGramsValue = parseInt(manualGrams, 10);

  const { data: workers = [] } = useListWorkers();
  const { data: attendance = [], isSuccess: attendanceLoaded } = useListAttendance(undefined, {
    query: { refetchInterval: 30_000 } as any,
  });

  const checkedInIds = useMemo(
    () => new Set(attendance.filter(a => a.checkInAt && !a.checkOutAt).map(a => a.workerId)),
    [attendance],
  );

  const activeWorker = workers.find(w => w.id === activeWorkerId);
  const activeWorkerCheckedIn = activeWorkerId ? checkedInIds.has(activeWorkerId) : false;
  // Only warn once attendance has actually loaded, so the red banner does not
  // flash for a worker who is checked in.
  const showNotCheckedIn = !!activeWorkerId && attendanceLoaded && !activeWorkerCheckedIn;

  const { data: todayRecords = [], refetch: refetchRecords } = useListWeighRecords(
    { workerId: activeWorkerId || undefined, date: todayISO(), limit: 50 },
    { query: { enabled: !!activeWorkerId } as any },
  );

  const createRecord = useCreateWeighRecord();
  const checkInWorker = useCheckInWorker();

  // ── One-tap check-in for a worker who has no open shift today ──
  const handleCheckInNow = async () => {
    if (!activeWorkerId) return;
    try {
      await checkInWorker.mutateAsync({ data: { workerId: activeWorkerId } });
      await queryClient.invalidateQueries({ queryKey: getListAttendanceQueryKey() });
      beep("success");
      toast({ title: "Entrada registada", description: `${activeWorker?.name ?? activeWorkerId} pode pesar.` });
    } catch (err) {
      beep("error");
      const e = err as { data?: { error?: string } | null };
      toast({ title: "Erro ao registar entrada", description: e?.data?.error ?? "Tente de novo.", variant: "destructive" });
    }
  };

  // ── Undo for the box that was just registered ──
  const [lastRegistered, setLastRegistered] = useState<{
    id: number;
    workerName: string;
    grams: number;
  } | null>(null);

  const handleUndoLast = async () => {
    if (!lastRegistered) return;
    try {
      await deleteRecord.mutateAsync({ id: lastRegistered.id });
      beep("warning");
      toast({ title: "Pesagem anulada", description: `${lastRegistered.grams} g de ${lastRegistered.workerName} foi removida.` });
      setLastRegistered(null);
      lastRecordTimeRef.current = 0;
      await refetchRecords();
    } catch {
      beep("error");
      toast({ title: "Erro ao anular", description: "Tente de novo ou apague no Ranking.", variant: "destructive" });
    }
  };
  const updateRecord = useUpdateWeighRecord();
  const deleteRecord = useDeleteWeighRecord();

  // ── Quality issues for the next box ──
  const [pendingIssues, setPendingIssues] = useState<Set<QualityIssue>>(new Set());
  const toggleIssue = (k: QualityIssue) => setPendingIssues(prev => toggleInSet(prev, k));

  // ── Edit/delete state for the records list ──
  const [editingRecord, setEditingRecord] = useState<{
    id: number;
    weightGrams: number;
    qualityIssues: QualityIssue[];
  } | null>(null);
  const [editGramsInput, setEditGramsInput] = useState("");
  const [editIssues, setEditIssues] = useState<Set<QualityIssue>>(new Set());

  const openEdit = (id: number, weightGrams: number, qualityIssues: string[] | undefined | null) => {
    const issues = (qualityIssues ?? []).filter(isQualityIssue);
    setEditingRecord({ id, weightGrams, qualityIssues: issues });
    setEditGramsInput(String(Math.round(weightGrams)));
    setEditIssues(new Set(issues));
  };
  const closeEdit = () => {
    setEditingRecord(null);
    setEditGramsInput("");
    setEditIssues(new Set());
  };
  const submitEdit = async () => {
    if (!editingRecord) return;
    const g = parseInt(editGramsInput, 10);
    if (!isValidGrams(g)) {
      beep("error");
      toast({
        title: "Peso inválido",
        description: `O valor tem de estar entre ${MIN_GRAMS} e ${MAX_GRAMS} g.`,
        variant: "destructive",
      });
      return;
    }
    try {
      await updateRecord.mutateAsync({
        id: editingRecord.id,
        data: { weightGrams: g, qualityIssues: Array.from(editIssues) },
      });
      beep("success");
      await refetchRecords();
      closeEdit();
      toast({ title: "Pesagem corrigida", description: `Novo valor: ${g} g.` });
    } catch {
      beep("error");
      toast({ title: "Erro ao guardar", description: "Tente novamente.", variant: "destructive" });
    }
  };

  const handleDeleteRecord = async (id: number) => {
    const ok = await confirm({
      title: "Apagar esta pesagem?",
      description: "Esta acção não pode ser desfeita.",
      confirmLabel: "Apagar",
      destructive: true,
    });
    if (!ok) return;
    try {
      await deleteRecord.mutateAsync({ id });
      beep("success");
      await refetchRecords();
      toast({ title: "Pesagem apagada" });
    } catch {
      beep("error");
      toast({ title: "Erro ao apagar", variant: "destructive" });
    }
  };

  // ── QR Scanner ──
  const startScannerRef = useRef<() => void>(() => {});

  const showScannerRef = useRef(false);
  useEffect(() => { showScannerRef.current = showScanner; }, [showScanner]);

  /**
   * Resolve a scanned or typed ID to a worker and make them active.
   * Shared by the camera scanner, the HID gun and the manual input.
   * Returns whether a worker was selected.
   */
  const identifyWorker = useCallback((rawId: string, notFoundTitle: string): boolean => {
    const id = rawId.trim().toUpperCase();
    const worker = workers.find(w => w.id === id);
    if (!worker) {
      beep("error");
      toast({
        title: notFoundTitle,
        description: `"${id}" não corresponde a nenhum trabalhador.`,
        variant: "destructive",
      });
      return false;
    }
    if (!worker.active) {
      beep("error");
      toast({
        title: "Trabalhador inativo",
        description: `${worker.name} (${worker.id}) está inativo. Reative-o em Equipa.`,
        variant: "destructive",
      });
      return false;
    }
    beep("success");
    setActiveWorkerId(worker.id);
    setPendingIssues(new Set());
    setManualIdInput("");
    toast({ title: "Trabalhador identificado", description: `${worker.name} (${worker.id})` });
    return true;
  }, [workers, beep, toast]);

  const handleQRScan = useCallback((code: string) => {
    if (identifyWorker(code, "QR não reconhecido")) {
      setShowScanner(false);
      return;
    }
    // Keep the camera scanning after a bad read, unless it was closed meanwhile.
    if (!showScannerRef.current) return;
    setTimeout(() => {
      if (showScannerRef.current) startScannerRef.current();
    }, 1500);
  }, [identifyWorker]);

  const { videoRef: qrVideoRef, canvasRef: qrCanvasRef, isScanning, error: scannerError, startScanner, stopScanner } =
    useQRScanner(handleQRScan);

  useEffect(() => { startScannerRef.current = startScanner; }, [startScanner]);

  useEffect(() => {
    if (showScanner) {
      startScanner();
    } else {
      stopScanner();
    }
    return () => stopScanner();
  }, [showScanner]);

  // Auto-focus scan input when no worker selected
  useEffect(() => {
    if (!activeWorkerId) {
      setTimeout(() => scanInputRef.current?.focus(), 100);
    }
  }, [activeWorkerId]);

  // ── Global HID barcode/QR scanner buffer (e.g. Iatech BCST-35) ──
  // The scanner emits scanned codes as ultra-fast keystrokes ending in Enter.
  // We capture them anywhere on the page so the operator can scan a new badge
  // even while a worker is already selected (switches worker on the fly).
  // Skips real text inputs/textareas so manual typing in edit fields still works.
  useEffect(() => {
    let buffer = "";
    let lastKeyAt = 0;
    const FAST_KEY_MS = 60; // human typing rarely beats ~80ms between keys
    const MIN_CODE_LEN = 3;

    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      const isManualScanInput = target === scanInputRef.current;
      const isOtherTextField =
        (tag === "INPUT" || tag === "TEXTAREA" || target?.isContentEditable) &&
        !isManualScanInput;
      // Let normal typing inputs handle themselves (weight edit, name edit, etc.)
      if (isOtherTextField) return;

      // Don't intercept scans while a blocking modal/dialog is open
      // (checklist, edit pesagem, confirm dialogs, etc.). Switching the active
      // worker behind a modal would be invisible and confusing to the operator.
      const modalOpen =
        typeof document !== "undefined" &&
        document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]');
      if (modalOpen && !isManualScanInput) {
        buffer = "";
        return;
      }

      const now = performance.now();
      const gap = now - lastKeyAt;
      lastKeyAt = now;

      if (e.key === "Enter") {
        const code = buffer.trim();
        buffer = "";
        if (code.length >= MIN_CODE_LEN) {
          // Manual input handles its own submit; don't double-process
          if (isManualScanInput) return;
          e.preventDefault();
          handleQRScan(code);
        }
        return;
      }

      // Reset buffer if previous keystroke was too slow (= human typing, not scan)
      if (gap > FAST_KEY_MS && buffer.length > 0) buffer = "";

      if (e.key.length === 1) {
        buffer += e.key;
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handleQRScan]);

  // ── Manual ID submit ──
  const handleManualIdSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualIdInput.trim()) return;
    identifyWorker(manualIdInput, "ID não encontrado");
  };

  // ── Weight resolution ──
  const getWeightToRegister = (): { grams: number; source: WeightMode } | null => {
    if (weightMode === "scale") {
      if (reading?.status === "STABLE" && reading.weightGrams >= MIN_GRAMS && reading.weightGrams <= MAX_GRAMS)
        return { grams: reading.weightGrams, source: "scale" };
      return null;
    }
    return isValidGrams(manualGramsValue) ? { grams: manualGramsValue, source: "manual" } : null;
  };

  const handleWeigh = async () => {
    if (!activeWorkerId || isProcessing) return;
    if (!activeWorkerCheckedIn) {
      beep("error");
      toast({
        title: "Sem entrada para hoje",
        description: "Registe a entrada do trabalhador no separador Entradas/Saídas antes de pesar.",
        variant: "destructive",
      });
      return;
    }
    const weight = getWeightToRegister();
    if (!weight) return;

    if (Date.now() - lastRecordTimeRef.current < FAST_REPEAT_MS) {
      beep("warning");
      const ok = await confirm({
        title: "Pesagem muito rápida",
        description: `Registou uma caixa há menos de ${FAST_REPEAT_MS / 1000} segundos. Quer mesmo registar outra de ${weight.grams} g?`,
        confirmLabel: "Registar",
      });
      if (!ok) return;
    }

    setIsProcessing(true);
    try {
      const scaleId =
        weight.source === "manual" ? MANUAL_SCALE_ID : scaleSimulated ? SIMULATOR_SCALE_ID : SCALE_ID;
      const rawLine =
        weight.source === "scale" ? (reading?.rawLine ?? "") : `${scaleId}:${weight.grams}g`;

      const issues = Array.from(pendingIssues);
      const created = await createRecord.mutateAsync({
        data: {
          workerId: activeWorkerId,
          weightGrams: weight.grams,
          unit: "g",
          scaleId,
          rawLine,
          timestamp: new Date().toISOString(),
          qualityIssues: issues,
        },
      });
      beep("success");
      lastRecordTimeRef.current = Date.now();
      setLastRegistered({
        id: created.id,
        workerName: activeWorker?.name ?? activeWorkerId,
        grams: weight.grams,
      });
      await refetchRecords();

      // Reset workflow for the next worker / next box
      setManualGrams("");
      setActiveWorkerId(null);
      setPendingIssues(new Set());
      toast({
        title: "Caixa registada",
        description: issues.length
          ? `${weight.grams} g · ocorrências: ${issues.map(i => QUALITY_LABELS[i]).join(", ")}.`
          : `${weight.grams} g — pronto para o próximo trabalhador.`,
      });
    } catch (err: unknown) {
      beep("error");
      // ApiError from the generated client exposes `status` and the parsed body in `data`.
      const e = err as { status?: number; data?: { error?: string } | null };
      const msg =
        e?.status === 403
          ? (e.data?.error ?? "Trabalhador sem entrada para hoje.")
          : "Verifique a ligação e tente de novo.";
      toast({ title: "Erro ao registar", description: msg, variant: "destructive" });
    } finally {
      setIsProcessing(false);
    }
  };

  const weight = getWeightToRegister();
  const canWeigh = !!activeWorkerId && activeWorkerCheckedIn && !!weight && !isProcessing;
  const isOverload = reading?.status === "OVERLOAD";

  return (
    <>
      <div className="p-4 sm:p-6 max-w-3xl mx-auto space-y-6">

        {/* ══════ WORKER IDENTIFICATION ══════ */}
        <div className="bg-card rounded-2xl shadow-sm border border-border overflow-hidden">
          {!activeWorkerId ? (
            <div className="p-6">
              <h2 className="text-lg font-bold text-foreground mb-4 flex items-center gap-2">
                <User className="text-primary w-5 h-5" /> Identificar Trabalhador
              </h2>

              {!showScanner ? (
                <div className="space-y-4">
                  <button
                    onClick={() => setShowScanner(true)}
                    className="w-full flex flex-col items-center justify-center gap-3 p-8 border-2 border-dashed border-primary/40 rounded-2xl bg-primary/5 text-primary hover:bg-primary/10 active:scale-[0.98] transition-all"
                  >
                    <ScanLine className="w-12 h-12" />
                    <span className="font-bold text-xl">Ler QR Code</span>
                    <span className="text-sm opacity-60">Aponte a câmara para o cartão do trabalhador</span>
                  </button>

                  <div className="relative flex items-center gap-3">
                    <div className="flex-1 h-px bg-border" />
                    <span className="text-xs font-bold text-muted-foreground uppercase tracking-widest">ou</span>
                    <div className="flex-1 h-px bg-border" />
                  </div>

                  <form onSubmit={handleManualIdSubmit} className="flex gap-2">
                    <input
                      ref={scanInputRef}
                      type="text"
                      placeholder="ID ou leitura QR"
                      aria-label="ID do trabalhador ou leitura da pistola QR"
                      value={manualIdInput}
                      onChange={(e) => setManualIdInput(e.target.value.toUpperCase())}
                      autoComplete="off"
                      autoCorrect="off"
                      spellCheck={false}
                      className="flex-1 min-w-0 bg-background border-2 border-primary rounded-xl px-4 py-3 font-mono uppercase placeholder:normal-case placeholder:font-sans focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 transition-all text-lg"
                      data-testid="input-worker-id"
                      autoFocus
                    />
                    <button
                      type="submit"
                      className="px-5 py-3 bg-primary text-primary-foreground font-bold rounded-xl shadow-lg shadow-primary/25 hover:shadow-primary/40 active:scale-[0.98] transition-all"
                      data-testid="button-submit-manual-id"
                    >
                      OK
                    </button>
                  </form>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="relative rounded-2xl overflow-hidden bg-black aspect-[4/3]">
                    <video
                      ref={qrVideoRef}
                      className="absolute inset-0 w-full h-full object-cover"
                      playsInline
                      muted
                    />
                    <canvas ref={qrCanvasRef} className="hidden" />

                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                      <div className="relative w-56 h-56">
                        <div className="absolute top-0 left-0 w-8 h-8 border-t-4 border-l-4 border-white rounded-tl-lg" />
                        <div className="absolute top-0 right-0 w-8 h-8 border-t-4 border-r-4 border-white rounded-tr-lg" />
                        <div className="absolute bottom-0 left-0 w-8 h-8 border-b-4 border-l-4 border-white rounded-bl-lg" />
                        <div className="absolute bottom-0 right-0 w-8 h-8 border-b-4 border-r-4 border-white rounded-br-lg" />
                        {isScanning && (
                          <div className="scan-line absolute left-2 right-2 h-0.5 bg-primary shadow-[0_0_8px_2px_hsl(var(--primary)/0.8)]" />
                        )}
                      </div>
                    </div>

                    <div className="absolute top-4 left-0 right-0 flex justify-center">
                      <span className={`px-4 py-1.5 rounded-full text-xs font-bold backdrop-blur-sm ${
                        isScanning ? "bg-success/80 text-white" : "bg-black/60 text-white"
                      }`}>
                        {isScanning ? "A procurar QR Code…" : "A iniciar câmara…"}
                      </span>
                    </div>

                    <button
                      onClick={() => setShowScanner(false)}
                      className="absolute top-4 right-4 bg-black/50 text-white p-2.5 rounded-full backdrop-blur-sm z-10"
                      aria-label="Fechar câmara"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  {scannerError && (
                    <p className="text-center text-sm text-destructive font-medium">{scannerError}</p>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="bg-primary p-6 text-primary-foreground flex justify-between items-center">
              <div>
                <p className="text-primary-foreground/70 text-sm font-medium mb-1">Trabalhador Activo</p>
                <h2 className="text-2xl font-display font-bold">{activeWorker?.name || activeWorkerId}</h2>
                <span className="inline-block mt-2 bg-black/20 px-3 py-1 rounded-full text-sm font-mono font-bold border border-white/10">
                  {activeWorkerId}
                </span>
              </div>
              <button
                onClick={() => { setActiveWorkerId(null); setPendingIssues(new Set()); }}
                className="bg-white/10 hover:bg-white/20 p-3 rounded-full transition-colors"
                aria-label="Trocar de trabalhador"
                title="Trocar de trabalhador"
              >
                <X className="w-6 h-6" />
              </button>
            </div>
          )}
        </div>

        {/* ══════ ATTENDANCE WARNING ══════ */}
        {showNotCheckedIn && (
          <div className="bg-destructive/10 border border-destructive/30 rounded-2xl p-4 flex items-start gap-3" role="alert">
            <AlertCircle className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-bold text-destructive">Sem entrada registada para hoje</p>
              <p className="text-sm text-destructive/80 mt-1">
                Este trabalhador ainda não deu entrada hoje (ou já deu saída). Registe a entrada para poder pesar.
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-3">
                <button
                  onClick={handleCheckInNow}
                  disabled={checkInWorker.isPending}
                  className="inline-flex items-center gap-2 bg-success text-success-foreground px-5 py-3 rounded-xl font-bold shadow-md hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-50"
                  data-testid="button-check-in-now"
                >
                  <LogIn className="w-5 h-5" />
                  {checkInWorker.isPending ? "A registar…" : "Dar entrada agora"}
                </button>
                <Link href="/attendance" className="text-sm font-bold text-destructive underline underline-offset-2">
                  Abrir Entradas/Saídas
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* ══════ UNDO LAST BOX ══════ */}
        {lastRegistered && !activeWorkerId && (
          <div
            className="bg-success/10 border border-success/30 rounded-2xl p-4 flex items-center gap-3 animate-in fade-in-0 slide-in-from-top-2 duration-300"
            data-testid="last-registered"
          >
            <CheckCircle2 className="w-6 h-6 text-success shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-success">Última caixa registada</p>
              <p className="font-bold text-foreground truncate">
                {lastRegistered.workerName} · <span className="font-mono">{lastRegistered.grams} g</span>
              </p>
            </div>
            <button
              onClick={handleUndoLast}
              disabled={deleteRecord.isPending}
              className="shrink-0 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-card border-2 border-border font-bold text-sm text-foreground hover:bg-muted transition-colors disabled:opacity-50"
              data-testid="button-undo-last"
            >
              <Undo2 className="w-4 h-4" /> Anular
            </button>
          </div>
        )}

        {/* ══════ WEIGHT MODE TABS ══════ */}
        <div className="bg-card rounded-2xl shadow-sm border border-border overflow-hidden">
          <div className="flex border-b border-border">
            {([
              { mode: "scale" as WeightMode, icon: <Usb className="w-4 h-4" />, label: "Balança" },
              { mode: "manual" as WeightMode, icon: <Keyboard className="w-4 h-4" />, label: "Manual" },
            ]).map(({ mode, icon, label }) => (
              <button
                key={mode}
                onClick={() => setWeightMode(mode)}
                className={`flex-1 flex items-center justify-center gap-2 py-4 text-sm font-bold transition-all ${
                  weightMode === mode
                    ? "text-primary border-b-2 border-primary bg-primary/5"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/30"
                }`}
              >
                {icon} {label}
              </button>
            ))}
          </div>

          <div className="p-6">
            {/* ── SCALE ── */}
            {weightMode === "scale" && (
              <div className="text-center">
                {scaleStatus === "DISCONNECTED" && (
                  <div className="flex flex-col items-center gap-3 py-8 text-muted-foreground">
                    <ZapOff className="w-14 h-14 opacity-30" />
                    <p className="font-semibold">Balança desligada</p>
                    {scaleSupported ? (
                      <button
                        onClick={connectScale}
                        className="mt-1 px-6 py-3 bg-primary text-primary-foreground font-bold rounded-xl shadow-md shadow-primary/25 active:scale-[0.98] transition-all"
                        data-testid="button-connect-scale-inline"
                      >
                        {scaleSimulated ? "Ligar balança simulada" : "Ligar balança FFN Baxtran"}
                      </button>
                    ) : (
                      <>
                        <p className="text-sm max-w-xs">
                          Este browser não suporta a ligação à balança. Use o Chrome no tablet, ou introduza o peso à mão.
                        </p>
                        <button
                          onClick={() => setWeightMode("manual")}
                          className="mt-1 px-6 py-3 bg-primary text-primary-foreground font-bold rounded-xl shadow-md shadow-primary/25 active:scale-[0.98] transition-all"
                        >
                          Usar modo Manual
                        </button>
                      </>
                    )}
                    {import.meta.env.DEV && !scaleSimulated && (
                      <button
                        onClick={() => setSimulatorEnabled(true)}
                        className="text-sm font-semibold text-primary underline underline-offset-4"
                        data-testid="button-enable-simulator"
                      >
                        Testar com balança simulada
                      </button>
                    )}
                  </div>
                )}
                {scaleStatus !== "DISCONNECTED" && (
                  <>
                    <div className="flex justify-between items-center mb-4">
                      <h3 className="text-sm font-bold tracking-wider text-muted-foreground uppercase flex items-center gap-2">
                        <Scale className="w-4 h-4" /> Leitura Actual
                      </h3>
                      {reading?.status === "STABLE" && (
                        <span className="bg-success/15 text-success px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> ESTÁVEL
                        </span>
                      )}
                    </div>
                    {isOverload ? (
                      <div className="py-8 flex flex-col items-center text-destructive animate-pulse">
                        <AlertCircle className="w-16 h-16 mb-4" />
                        <div className="text-5xl font-display font-black tracking-tight">OVERLOAD</div>
                        <p className="mt-2 font-medium">Retire peso da balança!</p>
                      </div>
                    ) : (
                      <div className="py-4">
                        <div className={`text-7xl sm:text-8xl font-display font-black tracking-tighter transition-colors duration-300 ${
                          reading?.status === "STABLE" ? "text-foreground" : "text-muted-foreground"
                        }`}>
                          {reading ? reading.weightGrams : "0"}
                          <span className="text-3xl text-muted-foreground ml-1">g</span>
                        </div>
                      </div>
                    )}
                    <ScaleDiagnostics
                      bytesReceived={bytesReceived}
                      lastByteAt={lastByteAt}
                      lastRaw={lastRaw}
                    />

                  </>
                )}
              </div>
            )}

            {/* ── MANUAL ── */}
            {weightMode === "manual" && (
              <form className="space-y-4" onSubmit={e => { e.preventDefault(); void handleWeigh(); }}>
                <p className="text-sm text-muted-foreground text-center">Introduza o peso directamente em gramas</p>
                <div className="flex gap-3 items-center">
                  <input
                    type="number"
                    inputMode="numeric"
                    placeholder="0"
                    min={MIN_GRAMS}
                    max={MAX_GRAMS}
                    value={manualGrams}
                    onChange={(e) => setManualGrams(e.target.value)}
                    aria-label="Peso em gramas"
                    data-testid="input-manual-grams"
                    className="flex-1 min-w-0 text-center text-5xl font-display font-black bg-background border-2 border-border rounded-2xl px-4 py-6 focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 transition-all"
                  />
                  <span className="text-2xl font-bold text-muted-foreground">g</span>
                </div>
                {manualGrams && (
                  <div className={`text-center text-sm font-medium px-4 py-2 rounded-xl ${
                    isValidGrams(manualGramsValue)
                      ? "bg-success/10 text-success"
                      : "bg-destructive/10 text-destructive"
                  }`}>
                    {manualGramsValue < MIN_GRAMS ? `Peso muito baixo (mín. ${MIN_GRAMS} g)` :
                     manualGramsValue > MAX_GRAMS ? `Peso muito alto (máx. ${MAX_GRAMS} g)` :
                     isValidGrams(manualGramsValue) ? `✓ ${(manualGramsValue / 1000).toFixed(3)} kg` :
                     "Peso inválido"}
                  </div>
                )}
              </form>
            )}
          </div>
        </div>

        {/* ══════ QUALITY ISSUES (compact, optional) ══════ */}
        {activeWorkerId && activeWorkerCheckedIn && (
          <div
            className="bg-card/80 border border-border rounded-xl px-3 py-2 flex items-center gap-2 flex-wrap"
            data-testid="quality-chip-row"
          >
            <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1 shrink-0">
              <AlertTriangle className="w-3 h-3" />
              Reportar
            </span>
            <div className="flex flex-wrap gap-1.5">
              <QualityChipToggles selected={pendingIssues} onToggle={toggleIssue} />
              {pendingIssues.size > 0 && (
                <button
                  type="button"
                  onClick={() => setPendingIssues(new Set())}
                  className="text-[11px] text-muted-foreground hover:text-foreground underline ml-1"
                  data-testid="quality-chip-clear"
                >
                  limpar
                </button>
              )}
            </div>
          </div>
        )}

        {/* ══════ REGISTER BUTTON ══════ */}
        {/* Sticky above the bottom nav: always reachable without scrolling. */}
        <button
          onClick={handleWeigh}
          disabled={!canWeigh}
          data-testid="button-register"
          className={`${activeWorkerId ? "sticky bottom-[5.5rem] z-20" : ""} w-full py-6 rounded-2xl font-display font-black text-2xl sm:text-3xl transition-all duration-300 shadow-xl ${
            canWeigh
              ? "bg-success text-success-foreground shadow-success/30 hover:shadow-success/50 active:scale-[0.99] active:shadow-md"
              : "bg-muted text-muted-foreground cursor-not-allowed shadow-none"
          }`}
        >
          {isProcessing ? "A REGISTAR…" :
           !activeWorkerId ? "IDENTIFICAR TRABALHADOR" :
           !activeWorkerCheckedIn ? "SEM ENTRADA PARA HOJE" :
           !weight ? (weightMode === "manual" ? "INTRODUZIR PESO" : "AGUARDAR LEITURA") :
           `REGISTAR  ${weight.grams} g`}
        </button>

        {/* ══════ TODAY'S HISTORY ══════ */}
        {activeWorkerId && (
          <div className="bg-card rounded-2xl shadow-sm border border-border p-4">
            <div className="flex justify-between items-end mb-3">
              <h3 className="font-bold text-foreground">
                Registos de Hoje
                <span className="ml-2 text-sm font-medium text-muted-foreground">
                  {todayRecords.length} {todayRecords.length === 1 ? "caixa" : "caixas"}
                </span>
              </h3>
              <div className="text-right">
                <p className="text-xs text-muted-foreground font-medium uppercase">Total Acumulado</p>
                <p className="text-lg font-bold text-primary">
                  {(todayRecords.reduce((acc, r) => acc + r.weightGrams, 0) / 1000).toFixed(2)} kg
                </p>
              </div>
            </div>

            {todayRecords.length === 0 ? (
              <div className="py-8 text-center text-muted-foreground border-2 border-dashed border-border rounded-xl">
                Nenhum registo ainda hoje.
              </div>
            ) : (
              <ul className="border border-border rounded-xl overflow-hidden divide-y divide-border/60">
                {todayRecords.map((record) => {
                  const wasEdited = !!record.editedAt;
                  const isManual = !!record.scaleId?.includes("MANUAL");
                  const isSimulated = record.scaleId === SIMULATOR_SCALE_ID;
                  return (
                    <li
                      key={record.id}
                      className={`animate-in fade-in-0 slide-in-from-top-2 duration-300 flex items-center gap-2 pl-3 pr-1 py-1 ${
                        wasEdited ? "bg-warning/10" : "bg-background"
                      }`}
                      data-testid={`record-row-${record.id}`}
                    >
                      <span className="font-mono text-sm text-muted-foreground tabular-nums shrink-0">
                        {format(new Date(record.timestamp), "HH:mm")}
                      </span>
                      <span className="font-mono text-lg font-bold text-foreground tabular-nums shrink-0">
                        {record.weightGrams}<span className="text-xs font-medium text-muted-foreground ml-0.5">g</span>
                      </span>
                      <span className="flex flex-wrap items-center gap-1 min-w-0 flex-1" data-testid={`record-issues-${record.id}`}>
                        <QualityBadges issues={record.qualityIssues} />
                      </span>
                      {wasEdited ? (
                        <span
                          className="shrink-0 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded text-warning-foreground bg-warning/25"
                          title={`Editado às ${format(new Date(record.editedAt as string), "HH:mm")}`}
                        >
                          ✎ {format(new Date(record.editedAt as string), "HH:mm")}
                        </span>
                      ) : (
                        <span className={`shrink-0 text-[11px] font-bold px-2 py-0.5 rounded-full ${
                          isManual ? "text-warning-foreground bg-warning/20" : "text-success bg-success/15"
                        }`}>
                          {isManual ? "manual" : isSimulated ? "simulador" : "balança"}
                        </span>
                      )}
                      <span className="shrink-0 flex">
                        <button
                          onClick={() => openEdit(record.id, record.weightGrams, record.qualityIssues as string[] | undefined)}
                          className={`${rowActionClass} text-muted-foreground hover:text-primary hover:bg-primary/10`}
                          data-testid={`button-edit-record-${record.id}`}
                          title="Editar peso"
                          aria-label="Editar peso"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteRecord(record.id)}
                          className={`${rowActionClass} text-muted-foreground hover:text-destructive hover:bg-destructive/10`}
                          data-testid={`button-delete-record-${record.id}`}
                          title="Apagar"
                          aria-label="Apagar pesagem"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* ══════ EDIT RECORD MODAL ══════ */}
        {editingRecord && (
          <Modal onClose={closeEdit} aria-labelledby="edit-record-title" className="overflow-hidden">
              <div className="bg-warning p-5 text-warning-foreground flex items-center gap-3">
                <Pencil className="w-6 h-6" />
                <div>
                  <h3 id="edit-record-title" className="text-xl font-display font-bold">Corrigir Pesagem</h3>
                  <p className="text-warning-foreground/80 text-sm">Valor original: {editingRecord.weightGrams} g</p>
                </div>
              </div>

              <div className="p-6 space-y-4">
                <label className="block">
                  <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Novo peso (gramas)</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={editGramsInput}
                    onChange={(e) => setEditGramsInput(e.target.value)}
                    autoFocus
                    min={MIN_GRAMS}
                    max={MAX_GRAMS}
                    className="mt-2 w-full bg-background border-2 border-border rounded-xl px-4 py-3 font-mono text-2xl text-center focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
                    data-testid="input-edit-grams"
                  />
                  <p className="mt-2 text-xs text-muted-foreground text-center">
                    Permitido entre {MIN_GRAMS} g e {MAX_GRAMS} g
                  </p>
                </label>

                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" /> Ocorrências de qualidade
                  </span>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    <QualityChipToggles
                      selected={editIssues}
                      onToggle={k => setEditIssues(prev => toggleInSet(prev, k))}
                      testIdPrefix="edit-quality-chip"
                    />
                  </div>
                </div>

                <p className="text-xs text-muted-foreground text-center">
                  O registo ficará marcado como <span className="font-bold text-warning-foreground">editado</span> e o valor anterior <strong>não</strong> é mantido.
                </p>
              </div>

              <div className="p-4 bg-muted/30 border-t border-border flex gap-2">
                <button
                  onClick={closeEdit}
                  className="flex-1 py-3 rounded-xl font-bold bg-muted hover:bg-muted/70 text-foreground transition-colors"
                  data-testid="button-cancel-edit"
                >
                  Cancelar
                </button>
                <button
                  onClick={submitEdit}
                  disabled={updateRecord.isPending}
                  className="flex-1 py-3 rounded-xl font-bold bg-warning text-warning-foreground hover:bg-warning/85 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                  data-testid="button-save-edit"
                >
                  <Save className="w-4 h-4" />
                  {updateRecord.isPending ? "A guardar…" : "Guardar"}
                </button>
              </div>
          </Modal>
        )}
    </>
  );
}

function ScaleDiagnostics({
  bytesReceived,
  lastByteAt,
  lastRaw,
}: {
  bytesReceived: number;
  lastByteAt: number;
  lastRaw: string;
}) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);

  const silentForMs = lastByteAt > 0 ? now - lastByteAt : -1;
  const dotColour =
    bytesReceived === 0
      ? "bg-destructive animate-pulse"
      : silentForMs > 3000
        ? "bg-warning"
        : "bg-success animate-pulse";

  return (
    <div className="mt-4 px-3 py-2.5 bg-muted/40 rounded-lg text-left space-y-1.5" data-testid="scale-diagnostics">
      <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className={`w-2 h-2 rounded-full ${dotColour}`} />
          Diagnóstico cabo
        </span>
        <span className="font-mono normal-case font-medium" data-testid="text-bytes-counter">
          {bytesReceived} bytes
        </span>
      </div>

      {bytesReceived === 0 ? (
        <p className="text-[11px] text-destructive font-medium leading-snug">
          Sem dados a chegar do adaptador. Verifique:
          <br />• A balança está em modo "stream contínuo"
          <br />• Baudrate do SH-B30 = 9600, 8N1 (DIP-switches)
          <br />• Cabo RS-232 entre balança e adaptador (TX/RX)
          <br />• Tente a outra porta COM se o Windows criou duas
        </p>
      ) : (
        <div className="text-[10px] font-mono text-muted-foreground break-all" data-testid="text-scale-raw">
          <span className="opacity-60 mr-1">RX:</span>
          {lastRaw || <span className="italic opacity-50">a aguardar fim de linha…</span>}
        </div>
      )}
    </div>
  );
}
