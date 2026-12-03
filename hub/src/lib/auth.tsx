import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type User = { id: string; email: string; name: string };

type AuthState =
  | { status: "loading" }
  | { status: "signedOut" }
  | { status: "offline" }
  | { status: "signedIn"; user: User };

type AuthApi = {
  state: AuthState;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  /** Asks the server again who is signed in. Used after the connection comes back. */
  retry: () => void;
};

const AuthContext = createContext<AuthApi | null>(null);

async function call(path: string, body?: unknown): Promise<{ user?: User }> {
  const response = await fetch(`/auth/${path}`, {
    method: body === undefined && path === "me" ? "GET" : "POST",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: "same-origin",
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw Object.assign(new Error(data?.error ?? `Request failed (${response.status})`), {
      status: response.status,
    });
  }
  return data;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: "loading" });

  const check = useCallback(() => {
    call("me")
      .then(({ user }) => setState(user ? { status: "signedIn", user } : { status: "signedOut" }))
      // No status means the request never reached the server (no connection): don't pretend
      // the session ended. Any server answer, 401 or an error, lands on the sign-in screen,
      // which then shows the real error when you try to sign in.
      .catch((error: { status?: number }) =>
        setState({ status: error.status === undefined ? "offline" : "signedOut" }),
      );
  }, []);

  useEffect(() => {
    check();
    window.addEventListener("online", check);
    return () => window.removeEventListener("online", check);
  }, [check]);

  const signIn = useCallback(async (email: string, password: string) => {
    const { user } = await call("login", { email, password });
    if (user) setState({ status: "signedIn", user });
  }, []);

  const signUp = useCallback(async (name: string, email: string, password: string) => {
    const { user } = await call("signup", { name, email, password });
    if (user) setState({ status: "signedIn", user });
  }, []);

  const signOut = useCallback(async () => {
    await call("logout", {}).catch(() => {});
    setState({ status: "signedOut" });
  }, []);

  const retry = useCallback(() => {
    setState({ status: "loading" });
    check();
  }, [check]);

  const api = useMemo(() => ({ state, signIn, signUp, signOut, retry }), [state, signIn, signUp, signOut, retry]);
  return <AuthContext.Provider value={api}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthApi {
  const api = useContext(AuthContext);
  if (!api) throw new Error("useAuth must be used inside AuthProvider");
  return api;
}

/** The signed-in user. Only call this below AuthGate. */
export function useUser(): User {
  const { state } = useAuth();
  if (state.status !== "signedIn") throw new Error("useUser needs a signed-in user");
  return state.user;
}
