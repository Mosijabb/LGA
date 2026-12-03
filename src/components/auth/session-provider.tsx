"use client";

import * as React from "react";
import { useEffect, useState, useCallback } from "react";

interface SessionUser {
  id: string;
  email: string;
  name: string | null;
}

interface WorkspaceContext {
  user: SessionUser;
  workspaceId: string | null;
  workspaceName: string | null;
  role: string | null;
}

interface SessionContextType {
  context: WorkspaceContext | null;
  loading: boolean;
  refetch: () => Promise<void>;
}

const SessionContext = React.createContext<SessionContextType>({
  context: null,
  loading: true,
  refetch: async () => {},
});

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [context, setContext] = useState<WorkspaceContext | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchContext = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setContext(data.data ?? null);
      } else {
        setContext(null);
      }
    } catch {
      setContext(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await fetchContext();
    })();
    return () => {
      cancelled = true;
    };
  }, [fetchContext]);

  return (
    <SessionContext.Provider value={{ context, loading, refetch: fetchContext }}>
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  return React.useContext(SessionContext);
}
