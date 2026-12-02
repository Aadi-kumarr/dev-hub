import { Suspense, lazy, type ReactNode } from "react";
import { useAuth } from "../lib/auth";

// The sign-in screen is only fetched when there is no session, and the app (below) only
// once there is one, so neither visitor downloads the other's code.
const AuthScreen = lazy(() => import("./AuthScreen"));

function Splash() {
  return <div className="h-dvh bg-ink" />;
}

/** Shows the sign-in screen until there is a session, then the app. */
export function AuthGate({ children }: { children: ReactNode }) {
  const { state } = useAuth();
  if (state.status === "loading") return <Splash />;
  if (state.status === "signedOut") {
    return (
      <Suspense fallback={<Splash />}>
        <AuthScreen />
      </Suspense>
    );
  }
  return <Suspense fallback={<Splash />}>{children}</Suspense>;
}
