import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import PendingCosign from "./pages/PendingCosign";

/**
 * Standalone harness, NOT the federation entrypoint: the host only imports `./manifest`.
 */
window.CARE_API_URL ??= "http://127.0.0.1:9000";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={new QueryClient()}>
      <PendingCosign facilityId="00000000-0000-0000-0000-000000000000" />
    </QueryClientProvider>
  </StrictMode>,
);
