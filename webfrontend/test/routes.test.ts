import assert from "node:assert/strict";
import { test } from "node:test";
import { parseRoute, routeUrl } from "../src/routes.ts";

test("parses every view", () => {
  assert.deepEqual(parseRoute("/"), { section: "blogs", key: null, postId: null, query: "" });
  assert.deepEqual(parseRoute("/sources/openai"), { section: "blogs", key: "openai", postId: null, query: "" });
  assert.deepEqual(parseRoute("/sources/openai/posts/12"), { section: "blogs", key: "openai", postId: 12, query: "" });
  assert.deepEqual(parseRoute("/posts/12"), { section: "blogs", key: null, postId: 12, query: "" });
  assert.deepEqual(parseRoute("/", "?q=why%20models%20lie"), { section: "blogs", key: null, postId: null, query: "why models lie" });
  assert.deepEqual(parseRoute("/topics"), { section: "topics", key: null, postId: null, query: "" });
  assert.deepEqual(parseRoute("/topics/rag/posts/7"), { section: "topics", key: "rag", postId: 7, query: "" });
});

test("unknown paths and broken post ids fall back", () => {
  assert.deepEqual(parseRoute("/nope/x"), parseRoute("/"));
  assert.deepEqual(parseRoute("/sources/openai/posts/abc"), { section: "blogs", key: "openai", postId: null, query: "" });
});

test("routeUrl round-trips", () => {
  for (const url of ["/", "/sources/openai", "/sources/openai/posts/12", "/posts/3?q=rag+eval", "/?q=rag", "/topics", "/topics/rag/posts/7"]) {
    const [path, search = ""] = url.split(/(?=\?)/);
    assert.equal(routeUrl(parseRoute(path, search)), url);
  }
});
