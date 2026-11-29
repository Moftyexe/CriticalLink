import { useEffect, useState } from "react";
import { AlertOctagon } from "lucide-react";
import { AppProvider, useApp } from "./AppContext";
import { useHashRoute } from "../hooks/useHashRoute";
import { TopBar } from "../components/layout/TopBar";
import { Sidebar } from "../components/layout/Sidebar";
import { EvidenceInspector } from "../components/evidence/EvidenceInspector";
import { formatRelative, formatUtc } from "../components/common/format";
import { OverviewPage } from "../features/overview/OverviewPage";
import { HumanitarianWorkspace } from "../features/humanitarian/HumanitarianWorkspace";
import { MaritimeWorkspace } from "../features/maritime/MaritimeWorkspace";
import { EvidencePage } from "../features/evidence/EvidencePage";
import { ReportsPage } from "../features/reporting/ReportsPage";
import { DecisionHistoryPage } from "../features/audit/DecisionHistoryPage";

function ConnectivityBanner() {
  const { mode, connectivity, lastRetrievedAt } = useApp();
  // Mock mode is identified by the top-bar pill and decision badges; only failures get a banner.
  if (mode === "mock" || connectivity.kind !== "unreachable") return null;
  return (
    <div className="banner banner-error" role="alert">
      <AlertOctagon size={14} />
      <span>
        <strong>Backend unreachable.</strong>{" "}
        {lastRetrievedAt
          ? `Showing data retrieved ${formatRelative(lastRetrievedAt)} (${formatUtc(lastRetrievedAt)}). It may be outdated. Submissions and reassessment are disabled.`
          : "No data has been retrieved. Start the backend or switch to mock mode."}
        {connectivity.lastReachableAt && ` Last successful contact ${formatRelative(connectivity.lastReachableAt)}.`}
      </span>
      <button className="btn btn-ghost btn-sm" onClick={connectivity.recheck}>
        Retry
      </button>
    </div>
  );
}

function Shell() {
  const route = useHashRoute();
  const [navOpen, setNavOpen] = useState(false);
  const { mode, closeInspector } = useApp();
  // The inspector belongs to the page that opened it.
  useEffect(() => closeInspector(), [route, closeInspector]);
  return (
    <div className="shell">
      <TopBar onToggleNav={() => setNavOpen((o) => !o)} />
      <Sidebar route={route} open={navOpen} onNavigate={() => setNavOpen(false)} />
      <main className="main" key={mode}>
        <ConnectivityBanner />
        {route === "overview" && <OverviewPage />}
        {route === "humanitarian" && <HumanitarianWorkspace />}
        {route === "maritime" && <MaritimeWorkspace />}
        {route === "evidence" && <EvidencePage />}
        {route === "reports" && <ReportsPage />}
        {route === "history" && <DecisionHistoryPage />}
      </main>
      <EvidenceInspector />
    </div>
  );
}

export function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
}
