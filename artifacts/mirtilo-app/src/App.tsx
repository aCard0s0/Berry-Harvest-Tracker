import { useCallback, useMemo, useState } from "react";
import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { ChecklistModal } from "@/components/ChecklistModal";
import { ConfirmProvider } from "@/components/ConfirmProvider";
import { ScaleProvider } from "@/hooks/use-scale";
import { SessionContext, getStoredRole, clearRole } from "@/lib/session";
import LoginPage from "@/pages/LoginPage";
import WeighingPage from "@/pages/WeighingPage";
import RankingPage from "@/pages/RankingPage";
import WorkersPage from "@/pages/WorkersPage";
import AttendancePage from "@/pages/AttendancePage";
import NotFound from "@/pages/not-found";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function Router() {
  return (
    <Switch>
      <Route path="/" component={WeighingPage} />
      <Route path="/attendance" component={AttendancePage} />
      <Route path="/ranking" component={RankingPage} />
      <Route path="/workers" component={WorkersPage} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  const [role, setRole] = useState<string | null>(getStoredRole);

  const logout = useCallback(() => {
    clearRole();
    queryClient.clear();
    setRole(null);
  }, []);

  const session = useMemo(() => (role ? { role, logout } : null), [role, logout]);

  if (!session) {
    return <LoginPage onLogin={setRole} />;
  }

  return (
    <SessionContext.Provider value={session}>
      <QueryClientProvider client={queryClient}>
        <ConfirmProvider>
          <ScaleProvider>
            <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
              <ChecklistModal />
              <Router />
            </WouterRouter>
            <Toaster />
          </ScaleProvider>
        </ConfirmProvider>
      </QueryClientProvider>
    </SessionContext.Provider>
  );
}

export default App;
