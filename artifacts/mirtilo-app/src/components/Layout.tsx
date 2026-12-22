import { ReactNode, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { Scale, Trophy, Users, Clock, LogOut, WifiOff, Usb } from "lucide-react";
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

  const activeIndex = NAV_ITEMS.findIndex(item => item.href === location);

  return (
    <div className="app-backdrop flex flex-col min-h-screen">
      <header className="sticky top-0 z-40 bg-card/80 backdrop-blur-xl border-b border-border/70 pt-safe">
        <div className="px-3 sm:px-4 h-14 flex items-center justify-between gap-2 sm:gap-3">
          <Link href="/" className="flex items-center gap-2 min-w-0 group" aria-label="MirtiloTrack — início">
            <LogoMark className="w-8 h-8 shrink-0 transition-transform duration-300 group-hover:rotate-[-8deg] group-hover:scale-105" />
            <Wordmark className="hidden min-[380px]:block text-lg leading-none" />
          </Link>

          <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
            <button
              onClick={isConnected ? disconnect : connect}
              disabled={isConnecting}
              title={isConnected ? "Desligar balança" : "Ligar balança"}
              className={`press min-w-0 max-w-[62vw] inline-flex items-center gap-2 h-10 pl-3 pr-3.5 rounded-full text-sm font-bold border disabled:opacity-70 ${
                isConnected
                  ? "bg-success/10 border-success/30 text-success hover:bg-success/15"
                  : isError
                    ? "bg-destructive/10 border-destructive/30 text-destructive hover:bg-destructive/15"
                    : "bg-card border-border text-foreground hover:border-primary/40 hover:text-primary"
              }`}
              data-testid="button-scale-connect"
            >
              <span
                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                  isConnected ? "bg-success pulse-ring"
                    : isError ? "bg-destructive"
                    : isConnecting ? "bg-warning animate-pulse"
                    : "bg-muted-foreground/40"
                }`}
              />
              <span className="truncate" role="status" data-testid="text-scale-status">{statusText}</span>
              {!isConnected && !isConnecting && (
                <span className="hidden sm:inline-flex items-center gap-1 pl-2 ml-0.5 border-l border-current/20 text-primary">
                  <Usb className="w-4 h-4" /> Ligar
                </span>
              )}
            </button>
            <span className="hidden md:inline-flex items-center h-10 px-3 rounded-full bg-muted/70 text-xs font-bold text-muted-foreground">
              {ROLE_LABELS[role] ?? role}
            </span>
            <button
              onClick={handleLogout}
              className="press shrink-0 w-10 h-10 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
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
            className="anim-rise flex items-center justify-center gap-2 bg-warning text-warning-foreground text-sm font-bold px-4 py-1.5"
            data-testid="banner-offline"
          >
            <WifiOff className="w-4 h-4 shrink-0" />
            Sem ligação à internet — os registos não serão guardados até voltar.
          </div>
        )}
      </header>

      {/* Keyed by route so each page fades up as it opens. */}
      <main key={location} className="anim-page flex-1 pb-24 relative">{children}</main>

      <nav
        className="fixed bottom-0 left-0 right-0 z-40 pb-safe pointer-events-none"
        aria-label="Navegação principal"
      >
        <div className="pointer-events-auto relative mx-auto mb-2 grid grid-cols-4 w-[min(26rem,calc(100%-1rem))] p-1 rounded-2xl bg-card/85 backdrop-blur-xl border border-border/70 shadow-[var(--elev-2)]">
          {activeIndex >= 0 && (
            <span
              aria-hidden
              className="absolute top-1 bottom-1 left-1 rounded-xl bg-primary/10 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{ width: "calc((100% - 0.5rem) / 4)", transform: `translateX(${activeIndex * 100}%)` }}
            />
          )}
          {NAV_ITEMS.map(({ href, icon: Icon, label }) => {
            const active = location === href;
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`press relative flex flex-col items-center justify-center gap-1 h-[3.25rem] rounded-xl transition-colors ${
                  active ? "text-primary" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon
                  className={`w-5 h-5 transition-transform duration-300 ${active ? "scale-110 -translate-y-px" : ""}`}
                  strokeWidth={active ? 2.5 : 2}
                />
                <span className="text-[11px] font-bold leading-none">{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
