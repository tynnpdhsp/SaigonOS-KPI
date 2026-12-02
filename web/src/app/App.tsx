// SPDX-License-Identifier: Apache-2.0
import { useEffect, useState } from "react";
import { AppLayout } from "../layout/AppLayout";
import { SessionExpired } from "../layout/SessionExpired";
import { onExpired } from "../services/auth";
import { useDirectory } from "./directory";
import { BASE, currentPath, findRoute, routesFor } from "./routes";

const APP_TITLE = "Đánh giá KPI";

export function App() {
  const directory = useDirectory();
  const routes = routesFor(directory);
  const known = (path: string) => findRoute(routes, path) !== undefined;
  const home = routes[0]!.path;
  const [path, setPath] = useState(() => {
    const start = currentPath();
    if (!known(start)) {
      history.replaceState(null, "", `${BASE}${home}`);
      return home;
    }
    return start;
  });
  const [visit, setVisit] = useState(0);
  const [expired, setExpired] = useState(false);

  useEffect(() => onExpired(() => setExpired(true)), []);
  useEffect(() => {
    const back = () => {
      setPath(known(currentPath()) ? currentPath() : home);
      setVisit((value) => value + 1);
    };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);

  const route = findRoute(routes, path) ?? routes[0]!;
  const Page = route.page;

  useEffect(() => {
    document.title = route.path ? `${route.label} | ${APP_TITLE}` : APP_TITLE;
    window.scrollTo(0, 0);
  }, [route.path, route.label, visit]);

  function go(next: string) {
    const [target = "", query] = next.split("?");
    const page = known(target) ? target : home;
    const url = `${BASE}${page}${query ? `?${query}` : ""}`;
    if (url !== `${location.pathname}${location.search}`) {
      history.pushState(null, "", url);
    }
    setPath(page);
    setVisit((value) => value + 1);
  }

  return (
    <>
      <AppLayout routes={routes.filter((item) => !item.pattern)} active={route.pattern ? "detail" : route.path} go={go}>
        <Page key={`${path}:${visit}`} go={go} path={path} />
      </AppLayout>
      {expired && <SessionExpired />}
    </>
  );
}
