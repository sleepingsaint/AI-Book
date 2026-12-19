const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8000/v0";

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

export type SubmissionState = "checking" | "failed" | "in_review" | "approved" | "rejected";

export interface Submission {
  id: string;
  handle: string;
  name: string;
  site_url: string;
  feed_url: string | null;
  state: SubmissionState;
  error: string | null;
  review_note: string | null;
  preview: { title: string; url: string; published_at: string | null }[];
  verification: { verified: boolean; checking: boolean; error: string | null; meta_tag: string; file_url: string; token: string };
  embeddings: { allowed: boolean | null; on: boolean };
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(API_URL + path, init);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error ?? `API ${response.status} for ${path}`);
  return body;
}

const get = <T>(path: string) => request<T>(path);

const post = <T>(path: string, body: object) =>
  request<T>(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

export const createSubmission = (fields: { url: string; handle: string; name: string; description: string }) =>
  post<Submission>("/submissions", fields);

export const fetchSubmission = (id: string) => get<Submission>(`/submissions/${encodeURIComponent(id)}`);

export const setEmbeddings = (id: string, allowed: boolean) =>
  post<Submission>(`/submissions/${encodeURIComponent(id)}/embeddings`, { allowed });

export const checkSubmission = (id: string) => post<Submission>(`/submissions/${encodeURIComponent(id)}/check`, {});

export const fetchSources = () => get<Page<Source>>("/sources").then((page) => page.items);

export interface Topic {
  slug: string;
  name: string;
  description: string;
  post_count: number;
  blog_count: number;
  top_blogs: string[];
}

export const fetchTopics = () => get<{ items: Topic[] }>("/topics").then((result) => result.items);

export const fetchTopicPosts = (slug: string): Promise<Page<Post>> =>
  get<{ items: Post[] }>(`/topics/${encodeURIComponent(slug)}`).then((result) => ({ items: result.items, next: null }));

export const fetchPost = (id: number) => get<Post>(`/posts/${id}`);

export const fetchRelated = (id: number) => get<{ items: Post[] }>(`/posts/${id}/related`).then((result) => result.items);

export function fetchPosts(handle: string | null, cursor: string | null): Promise<Page<Post>> {
  const path = handle ? `/sources/${encodeURIComponent(handle)}/posts` : "/newposts";
  return get(`${path}?limit=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
}

export function searchPosts(query: string, handle: string | null): Promise<Page<Post>> {
  const params = new URLSearchParams({ q: query, limit: "50" });
  if (handle) params.set("source", handle);
  return get<{ items: Post[] }>(`/search?${params}`).then((result) => ({ items: result.items, next: null }));
}

export const safeUrl = (url: string | null) => (url && /^https?:\/\//i.test(url) ? url : undefined);

export const formatDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "";
