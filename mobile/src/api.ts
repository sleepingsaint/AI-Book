import Constants from "expo-constants";

// On a phone "localhost" is the phone itself, so default to the dev machine that serves the Expo bundle.
const devHost = Constants.expoConfig?.hostUri?.split(":")[0] ?? "localhost";
const API_URL = process.env.EXPO_PUBLIC_API_URL ?? `http://${devHost}:8000/v0`;

export interface Source {
  handle: string;
  name: string;
  site_url: string;
  feed_url: string | null;
  icon_url: string | null;
  icon_inset: number;
  description: string | null;
  category: string | null;
  verified: boolean;
}

export interface Post {
  id: number;
  source: string;
  url: string;
  title: string;
  summary: string | null;
  image_url: string | null;
  published_at: string | null;
}

export interface Page<T> {
  items: T[];
  next: string | null;
}

async function get<T>(path: string): Promise<T> {
  const response = await fetch(API_URL + path);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error ?? `API ${response.status} for ${path}`);
  return body;
}

export const fetchSources = () => get<Page<Source>>("/sources").then((page) => page.items);


export const fetchPost = (id: string) => get<Post>(`/posts/${encodeURIComponent(id)}`);

export interface Topic {
  slug: string;
  name: string;
  description: string;
  post_count: number;
  blog_count: number;
  top_blogs: string[];
}

export const fetchTopics = () => get<{ items: Topic[] }>("/topics").then((result) => result.items);

export const fetchTopic = (slug: string) => get<{ topic: Topic; items: Post[] }>(`/topics/${encodeURIComponent(slug)}`);

export const fetchRelated = (id: number) => get<{ items: Post[] }>(`/posts/${id}/related`).then((result) => result.items);

export function fetchPosts(handle: string | null, cursor: string | null): Promise<Page<Post>> {
  const path = handle ? `/sources/${encodeURIComponent(handle)}/posts` : "/newposts";
  return get(`${path}?limit=30${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
}

export function searchPosts(query: string, handle: string | null): Promise<Page<Post>> {
  const params = new URLSearchParams({ q: query, limit: "50" });
  if (handle) params.set("source", handle);
  return get<{ items: Post[] }>(`/search?${params}`).then((result) => ({ items: result.items, next: null }));
}

export const safeUrl = (url: string | null) => (url && /^https?:\/\//i.test(url) ? url : undefined);

export const formatDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "";

export function shortDate(iso: string | null) {
  if (!iso) return "";
  const date = new Date(iso);
  const thisYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: thisYear ? undefined : "numeric" });
}
