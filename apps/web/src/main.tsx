import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import { registerSW } from "virtual:pwa-register";
import App from "./App";
import { syncPlatformFlags } from "./lib/pwa";
import "./index.css";

registerSW({ immediate: true });
syncPlatformFlags();

const convexUrl = import.meta.env.VITE_CONVEX_URL || import.meta.env.CONVEX_URL;
const rootNode = document.getElementById("root");

if (!rootNode) {
  throw new Error("Root element not found");
}

const app = (
  <StrictMode>
    <BrowserRouter>
      <App convexEnabled={Boolean(convexUrl)} />
    </BrowserRouter>
  </StrictMode>
);

const root = createRoot(rootNode);

if (!convexUrl) {
  root.render(app);
} else {
  const client = new ConvexReactClient(convexUrl);
  root.render(<ConvexProvider client={client}>{app}</ConvexProvider>);
}
