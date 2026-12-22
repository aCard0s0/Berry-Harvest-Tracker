import { useState, type FormEvent } from "react";
import { KeyRound } from "lucide-react";
import { supabase } from "@/lib/supabase";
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
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const role = ACCESS_CODES[code.trim().toUpperCase()];
    if (!role) {
      setError(true);
      return;
    }
    setBusy(true);
    // The access log is best-effort: a Supabase outage (or no signal in the
    // field) must never keep an operator out of the app.
    try {
      await supabase?.from("access_logs").insert({ role });
    } catch (err) {
      console.warn("access_logs insert failed:", err);
    }
    storeRole(role);
    onLogin(role);
  }

  return (
    <div className="relative flex items-center justify-center min-h-screen bg-background p-4 overflow-hidden">
      <div
        aria-hidden
        className="absolute -top-32 -right-24 w-96 h-96 rounded-full bg-primary/10 blur-3xl"
      />
      <div
        aria-hidden
        className="absolute -bottom-32 -left-24 w-96 h-96 rounded-full bg-success/10 blur-3xl"
      />

      <form
        onSubmit={handleSubmit}
        className="relative bg-card border border-border p-8 rounded-3xl shadow-xl w-full max-w-sm flex flex-col gap-5"
      >
        <div className="flex flex-col items-center text-center gap-2">
          <LogoMark className="w-20 h-20" />
          <h1 className="text-3xl leading-none">
            <Wordmark />
          </h1>
          <p className="text-sm text-muted-foreground">{APP_TAGLINE}</p>
        </div>

        <div>
          <label htmlFor="access-code" className="block text-sm font-bold text-muted-foreground mb-1.5">
            Código de acesso
          </label>
          <div className="relative">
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
          disabled={busy || !code.trim()}
          className="bg-primary text-primary-foreground rounded-xl py-4 font-bold text-lg shadow-lg shadow-primary/25 hover:shadow-primary/40 active:scale-[0.98] transition-all disabled:opacity-50 disabled:shadow-none"
          data-testid="button-login"
        >
          {busy ? "A entrar…" : "Entrar"}
        </button>
      </form>
    </div>
  );
}
