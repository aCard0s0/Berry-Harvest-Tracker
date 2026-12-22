import { ReactNode, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { Scale, Trophy, Users, Clock, LogOut, WifiOff } from "lucide-react";
import { useScale } from "@/hooks/use-scale";
import { useOnline } from "@/hooks/use-online";
import { useToast } from "@/hooks/use-toast";
import { useSession, ROLE_LABELS } from "@/lib/session";
import { useConfirm } from "@/components/ConfirmProvider";
import { LogoMark, Wordmark } from "@/components/Logo";

const NAV_ITEMS = [
  { href: "/", icon: Scale, label: "Pesar" },
  { href: "/attendance", icon: Clock, label: "Entrada/Saída" },
  { href: "/ranking", icon: Trophy, label: "Ranking" },
  { href: "/workers", icon: Users, label: "Equipa" },
] as const;

export function Layout({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const { status, error, connect, disconnect } = useScale();
  const { role, logout } = useSession();
  const confirm = useConfirm();
  const online = useOnline();
  const { toast } = useToast();

  // Connection failures used to be silent unless the scale was already
  // connected (e.g. "browser not supported"). Always tell the operator.
  useEffect(() => {
    if (error) toast({ title: "Balança", description: error, variant: "destructive" });
  }, [error, toast]);

  const isConnected = status === "CONNECTED";
  const isConnecting = status === "CONNECTING";
  const isError = status === "ERROR";

  const statusText = isConnected ? "Balança ligada"
    : isConnecting ? "A ligar…"
    : isError ? (error || "Erro na balança")
    : "Balança desligada";

  const handleLogout = async () => {
    const ok = await confirm({
      title: "Terminar sessão?",
      description: `Sessão actual: ${ROLE_LABELS[role] ?? role}. Será pedido o código de acesso para voltar a entrar.`,
      confirmLabel: "Terminar sessão",
    });
    if (!ok) return;
    if (isConnected) await disconnect();
    logout();
  };

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <header className="sticky top-0 z-40 bg-card/90 backdrop-blur-xl border-b border-border pt-safe">
        <div className="px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2 sm:gap-3">
          <Link href="/" className="flex items-center gap-2 min-w-0" aria-label="MirtiloTrack — início">
            <LogoMark className="w-9 h-9 shrink-0" />
            <div className="min-w-0">
              <Wordmark className="block text-lg leading-tight" />
              <p
                className={`flex items-center gap-1.5 text-xs font-medium truncate ${
                  isConnected ? "text-success" : isError ? "text-destructive" : "text-muted-foreground"
                }`}
                role="status"
                data-testid="text-scale-status"
              >
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    isConnected ? "bg-success"
                      : isError ? "bg-destructive"
                      : isConnecting ? "bg-warning animate-pulse"
                      : "bg-muted-foreground/40"
                  }`}
                />
                <span className="truncate">{statusText}</span>
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-0.5 sm:gap-1.5 shrink-0">
            <button
              onClick={isConnected ? disconnect : connect}
              disabled={isConnecting}
              className={`px-3 sm:px-4 py-2.5 text-sm font-bold rounded-xl transition-all disabled:opacity-60 ${
                isConnected
                  ? "bg-background border-2 border-border text-foreground hover:bg-muted"
                  : "bg-primary text-primary-foreground shadow-md shadow-primary/25 hover:shadow-lg active:scale-[0.98]"
              }`}
              data-testid="button-scale-connect"
            >
              {isConnected ? "Desligar" : "Ligar balança"}
            </button>
            <button
              onClick={handleLogout}
              className="p-2.5 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              title="Terminar sessão"
              aria-label="Terminar sessão"
              data-testid="button-logout"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </div>
        {!online && (
          <div
            role="alert"
            className="flex items-center justify-center gap-2 bg-warning text-warning-foreground text-sm font-bold px-4 py-1.5"
            data-testid="banner-offline"
          >
            <WifiOff className="w-4 h-4 shrink-0" />
            Sem ligação à internet — os registos não serão guardados até voltar.
          </div>
        )}
      </header>

      <main className="flex-1 pb-24 relative">{children}</main>

      <nav
        className="fixed bottom-0 left-0 right-0 bg-card/90 backdrop-blur-xl border-t border-border z-40 pb-safe"
        aria-label="Navegação principal"
      >
        <div className="max-w-md mx-auto flex justify-around px-2 py-1.5">
          {NAV_ITEMS.map(({ href, icon: Icon, label }) => {
            const active = location === href;
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center justify-center gap-1 w-full py-1.5 px-1 rounded-xl transition-colors ${
                  active ? "text-primary" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <span
                  className={`flex items-center justify-center w-14 h-8 rounded-full transition-colors ${
                    active ? "bg-primary/12" : ""
                  }`}
                >
                  <Icon className="w-5 h-5" strokeWidth={active ? 2.5 : 2} />
                </span>
                <span className="text-[11px] font-bold leading-none">{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
