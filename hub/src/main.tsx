import "@fontsource-variable/geist";
import "@fontsource-variable/jetbrains-mono";
import { StrictMode, lazy } from "react";
import { createRoot } from "react-dom/client";
import { AuthGate } from "./components/AuthGate";
import "./index.css";
import { AuthProvider } from "./lib/auth";

// The router, animation library and the app itself load after sign-in, in their own files.
const Root = lazy(() => import("./Root"));

// Offline shell: only on the hosted site, where it has HTTPS. Locally it would cache dev builds.
if ("serviceWorker" in navigator && import.meta.env.PROD && !["localhost", "127.0.0.1"].includes(location.hostname)) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AuthProvider>
      <AuthGate>
        <Root />
      </AuthGate>
    </AuthProvider>
  </StrictMode>,
);
