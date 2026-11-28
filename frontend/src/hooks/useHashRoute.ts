import { useEffect, useState } from "react";

export const ROUTES = ["overview", "humanitarian", "maritime", "evidence", "reports", "history"] as const;
export type Route = (typeof ROUTES)[number];

function parse(): Route {
  const value = window.location.hash.replace(/^#\/?/, "").split("?")[0];
  return (ROUTES as readonly string[]).includes(value) ? (value as Route) : "overview";
}

export function navigate(route: Route) {
  window.location.hash = `/${route}`;
}

export function useHashRoute(): Route {
  const [route, setRoute] = useState<Route>(parse);
  useEffect(() => {
    const onChange = () => setRoute(parse());
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return route;
}
