import { useRef, useState, type FormEvent } from "react";
import { ArrowRight, KeyRound } from "lucide-react";
import { logAccess } from "@/lib/supabase";
import { storeRole } from "@/lib/session";
import { APP_TAGLINE } from "@/lib/brand";
import { LogoMark, Wordmark } from "@/components/Logo";

const ACCESS_CODES: Record<string, string> = {
  "ADMIN26": "admin",
  "DML26": "operador1",
  "NF26": "operador2",
};

export default function LoginPage({ onLogin }: { onLogin: (role: string) => void }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState(false);
  const fieldRef = useRef<HTMLDivElement>(null);

  /** Shake the field on a wrong code, without remounting (keeps focus in it). */
  const shake = () => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    fieldRef.current?.animate(
      [0, -6, 6, -6, 6, -3, 3, 0].map(x => ({ transform: `translateX(${x}px)` })),
      { duration: 420, easing: "ease-in-out" },
    );
  };

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const role = ACCESS_CODES[code.trim().toUpperCase()];
    if (!role) {
      setError(true);
      shake();
      return;
    }
    // Fire-and-forget: the audit log must never delay or block entry.
    void logAccess(role);
    storeRole(role);
    onLogin(role);
  }

  return (
    <div className="app-backdrop relative flex items-center justify-center min-h-screen p-4 overflow-hidden">
      <div
        aria-hidden
        className="anim-float absolute -top-32 -right-24 w-96 h-96 rounded-full bg-primary/15 blur-3xl"
      />
      <div
        aria-hidden
        className="anim-float [animation-delay:-7s] absolute -bottom-32 -left-24 w-96 h-96 rounded-full bg-success/15 blur-3xl"
      />

      <form
        onSubmit={handleSubmit}
        className="anim-sheet relative bg-card/90 backdrop-blur-xl border border-border/70 p-6 sm:p-8 rounded-3xl shadow-[var(--elev-2)] w-full max-w-sm flex flex-col gap-5"
      >
        <div className="stagger flex flex-col items-center text-center gap-2">
          <LogoMark className="w-20 h-20 drop-shadow-[0_10px_18px_rgba(64,57,238,0.35)]" />
          <h1 className="text-3xl leading-none">
            <Wordmark />
          </h1>
          <p className="text-sm text-muted-foreground">{APP_TAGLINE}</p>
        </div>

        <div>
          <label htmlFor="access-code" className="block text-sm font-bold text-muted-foreground mb-1.5">
            Código de acesso
          </label>
          <div ref={fieldRef} className="relative">
            <KeyRound className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground pointer-events-none" />
            <input
              id="access-code"
              type="password"
              autoComplete="current-password"
              autoCapitalize="characters"
              autoFocus
              value={code}
              onChange={e => { setCode(e.target.value); setError(false); }}
              aria-invalid={error}
              aria-describedby={error ? "access-code-error" : undefined}
              className={`w-full bg-background border-2 rounded-xl pl-12 pr-4 py-3.5 text-lg tracking-widest focus:outline-none focus:ring-4 transition-all ${
                error
                  ? "border-destructive focus:ring-destructive/10"
                  : "border-border focus:border-primary focus:ring-primary/10"
              }`}
              data-testid="input-access-code"
            />
          </div>
          {error && (
            <p id="access-code-error" role="alert" className="text-destructive text-sm font-medium mt-2">
              Código incorreto. Tente novamente.
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={!code.trim()}
          className="press group flex items-center justify-center gap-2 bg-gradient-to-b from-[#4f48f2] to-[#3530d6] text-primary-foreground rounded-xl h-14 font-bold text-lg shadow-lg shadow-primary/30 hover:shadow-xl hover:shadow-primary/40 disabled:opacity-50 disabled:shadow-none"
          data-testid="button-login"
        >
          Entrar
          <ArrowRight className="w-5 h-5 transition-transform duration-300 group-hover:translate-x-1" />
        </button>
      </form>
    </div>
  );
}
