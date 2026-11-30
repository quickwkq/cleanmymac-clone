import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
import "./refinements.css";
import "./buttons.css";
import "./sidebar.css";
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

// Pause decorative motion while the window is inactive, as native interfaces do.
function syncWindowActivity() {
  document.documentElement.classList.toggle(
    "window-inactive",
    document.hidden || !document.hasFocus(),
  );
}
window.addEventListener("blur", syncWindowActivity);
window.addEventListener("focus", syncWindowActivity);
document.addEventListener("visibilitychange", syncWindowActivity);
syncWindowActivity();
