import { createContext, useContext } from "react";

const STORAGE_KEY = "access_role";

export function getStoredRole(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function storeRole(role: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, role);
  } catch {
    /* storage unavailable (private mode): session lasts until reload */
  }
}

export function clearRole(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

export const ROLE_LABELS: Record<string, string> = {
  admin: "Administrador",
  operador1: "Operador 1",
  operador2: "Operador 2",
};

type Session = { role: string; logout: () => void };

export const SessionContext = createContext<Session | null>(null);

export function useSession(): Session {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used inside SessionContext");
  return ctx;
}
