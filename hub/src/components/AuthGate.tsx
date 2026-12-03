import { Suspense, lazy, type ReactNode } from "react";
import { useAuth } from "../lib/auth";

// The sign-in screen is only fetched when there is no session, and the app (below) only
// once there is one, so neither visitor downloads the other's code.
const AuthScreen = lazy(() => import("./AuthScreen"));

function Splash() {
  return <div className="h-dvh bg-ink" />;
}

function Offline({ retry }: { retry: () => void }) {
  return (
    <div className="grid h-dvh place-items-center bg-ink px-6 text-center">
      <div className="max-w-xs">
        <p className="text-base font-medium text-white">You're offline</p>
        <p className="mt-2 text-sm text-white/60">
          The hub needs a connection to sign you in. It will reconnect on its own.
        </p>
        <button
          type="button"
          onClick={retry}
          className="mt-5 rounded-lg border border-white/15 px-4 py-2 text-sm text-white/90 hover:bg-white/5"
        >
          Try again
        </button>
      </div>
    </div>
  );
}

/** Shows the sign-in screen until there is a session, then the app. */
export function AuthGate({ children }: { children: ReactNode }) {
  const { state, retry } = useAuth();
  if (state.status === "loading") return <Splash />;
  if (state.status === "offline") return <Offline retry={retry} />;
  if (state.status === "signedOut") {
    return (
      <Suspense fallback={<Splash />}>
        <AuthScreen />
      </Suspense>
    );
  }
  return <Suspense fallback={<Splash />}>{children}</Suspense>;
}
