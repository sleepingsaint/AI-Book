// Every view has a hash URL: #/blogs[/<handle>][/posts/<id>][?q=<search>] or #/topics[/<slug>][/posts/<id>].
export interface Route {
  section: "blogs" | "topics";
  key: string | null;
  postId: number | null;
  query: string;
}

export const SUBMIT_ROUTE = /^#\/submit(?:\/([0-9a-f-]{36}))?$/;

export function parseRoute(hash: string): Route {
  const [path, search = ""] = hash.replace(/^#/, "").split("?");
  const parts = path.split("/").filter(Boolean).map(decodeURIComponent);
  const section = parts[0] === "topics" ? "topics" : "blogs";
  const rest = parts[0] === section ? parts.slice(1) : [];
  const [key, postPart] = rest[0] === "posts" ? [null, rest.slice(0, 2)] : [rest[0] ?? null, rest.slice(1, 3)];
  const postId = postPart[0] === "posts" && /^\d+$/.test(postPart[1] ?? "") ? Number(postPart[1]) : null;
  const query = section === "blogs" ? (new URLSearchParams(search).get("q") ?? "").trim() : "";
  return { section, key, postId, query };
}

export function routeHash({ section, key, postId, query }: Partial<Route> & Pick<Route, "section">): string {
  const path = [section, key && encodeURIComponent(key), postId && `posts/${postId}`].filter(Boolean).join("/");
  return `#/${path}${query ? `?${new URLSearchParams({ q: query })}` : ""}`;
}
