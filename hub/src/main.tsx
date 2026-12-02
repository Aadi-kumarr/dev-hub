import "@fontsource-variable/geist";
import "@fontsource-variable/jetbrains-mono";
import { StrictMode, lazy } from "react";
import { createRoot } from "react-dom/client";
import { AuthGate } from "./components/AuthGate";
import "./index.css";
import { AuthProvider } from "./lib/auth";

// The router, animation library and the app itself load after sign-in, in their own files.
const Root = lazy(() => import("./Root"));

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AuthProvider>
      <AuthGate>
        <Root />
      </AuthGate>
    </AuthProvider>
  </StrictMode>,
);
