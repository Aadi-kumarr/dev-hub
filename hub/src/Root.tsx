import { MotionConfig } from "framer-motion";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { AppStatusProvider } from "./lib/appStatus";

/** Everything that only exists once you are signed in. main.tsx loads it lazily. */
export default function Root() {
  return (
    <BrowserRouter>
      <MotionConfig reducedMotion="user">
        <AppStatusProvider>
          <App />
        </AppStatusProvider>
      </MotionConfig>
    </BrowserRouter>
  );
}
