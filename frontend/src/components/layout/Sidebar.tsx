import { Anchor, FileSearch, History, LayoutDashboard, LifeBuoy, MessageSquarePlus, RotateCcw } from "lucide-react";
import type { ReactNode } from "react";
import { useApp } from "../../app/AppContext";
import type { Route } from "../../hooks/useHashRoute";

const NAV: Array<{ route: Route; label: string; icon: ReactNode; group: string }> = [
  { route: "overview", label: "Overview", icon: <LayoutDashboard size={16} />, group: "Operations" },
  { route: "humanitarian", label: "Humanitarian", icon: <LifeBuoy size={16} />, group: "Workspaces" },
  { route: "maritime", label: "Maritime", icon: <Anchor size={16} />, group: "Workspaces" },
  { route: "evidence", label: "Evidence", icon: <FileSearch size={16} />, group: "Integrity" },
  { route: "reports", label: "Reports", icon: <MessageSquarePlus size={16} />, group: "Integrity" },
  { route: "history", label: "Decision history", icon: <History size={16} />, group: "Integrity" },
];

export function Sidebar({ route, open, onNavigate }: { route: Route; open: boolean; onNavigate: () => void }) {
  const { mode, api, resetMock } = useApp();
  const groups = [...new Set(NAV.map((n) => n.group))];
  return (
    <nav className={`sidebar${open ? " open" : ""}`} aria-label="Primary">
      {groups.map((group) => (
        <div className="nav-group" key={group}>
          <div className="nav-group-title">{group}</div>
          {NAV.filter((n) => n.group === group).map((item) => (
            <a
              key={item.route}
              href={`#/${item.route}`}
              className={`nav-item${route === item.route ? " active" : ""}`}
              aria-current={route === item.route ? "page" : undefined}
              onClick={onNavigate}
            >
              {item.icon}
              <span>{item.label}</span>
            </a>
          ))}
        </div>
      ))}
      <div className="sidebar-foot">
        {mode === "mock" ? (
          <>
            <p>Mock data: recorded backend responses and synthetic fixtures.</p>
            <button className="btn btn-ghost btn-sm" onClick={resetMock}>
              <RotateCcw size={13} /> Reset demo state
            </button>
          </>
        ) : (
          <p>
            Live API <code className="block">{api.baseUrl}</code>
          </p>
        )}
      </div>
    </nav>
  );
}
