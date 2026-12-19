import { useEffect, useState } from "react";

// Every view has a URL: /[sources/<handle>/][posts/<id>][?q=<search>] for blogs, /topics[/<slug>][/posts/<id>] for topics.
export interface Route {
  section: "blogs" | "topics";
  key: string | null;
  postId: number | null;
  query: string;
}

export const SUBMIT_ROUTE = /^\/submit(?:\/([0-9a-f-]{36}))?\/?$/;

export function parseRoute(path: string, search = ""): Route {
  const parts = path.split("/").filter(Boolean).map(decodeURIComponent);
  const section = parts[0] === "topics" ? "topics" : "blogs";
  const rest = parts[0] === "topics" || parts[0] === "sources" ? parts.slice(1) : parts[0] === "posts" ? parts : [];
  const [key, postPart] = rest[0] === "posts" ? [null, rest.slice(0, 2)] : [rest[0] ?? null, rest.slice(1, 3)];
  const postId = postPart[0] === "posts" && /^\d+$/.test(postPart[1] ?? "") ? Number(postPart[1]) : null;
  const query = section === "blogs" ? (new URLSearchParams(search).get("q") ?? "").trim() : "";
  return { section, key, postId, query };
}

export function routeUrl({ section, key, postId, query }: Partial<Route> & Pick<Route, "section">): string {
  const parts = [section === "topics" ? "topics" : key && "sources", key && encodeURIComponent(key), postId && `posts/${postId}`];
  return `/${parts.filter(Boolean).join("/")}${query ? `?${new URLSearchParams({ q: query })}` : ""}`;
}

export function navigate(url: string, replace = false) {
  window.history[replace ? "replaceState" : "pushState"](null, "", url);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

// Links stay plain <a href> (so open-in-new-tab works); a normal click on a same-site link is handled here without a reload.
function followLink(event: MouseEvent) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = (event.target as Element).closest("a");
  if (!link || link.target || link.hasAttribute("download") || link.origin !== window.location.origin) return;
  event.preventDefault();
  navigate(link.pathname + link.search);
}

export function useLocation() {
  const [location, setLocation] = useState(() => ({ path: window.location.pathname, search: window.location.search }));
  useEffect(() => {
    const update = () => setLocation({ path: window.location.pathname, search: window.location.search });
    window.addEventListener("popstate", update);
    document.addEventListener("click", followLink);
    return () => {
      window.removeEventListener("popstate", update);
      document.removeEventListener("click", followLink);
    };
  }, []);
  return location;
}
