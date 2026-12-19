import assert from "node:assert/strict";
import { test } from "node:test";
import { parseRoute, routeHash } from "../src/routes.ts";

test("parses every view", () => {
  assert.deepEqual(parseRoute(""), { section: "blogs", key: null, postId: null, query: "" });
  assert.deepEqual(parseRoute("#/blogs/openai"), { section: "blogs", key: "openai", postId: null, query: "" });
  assert.deepEqual(parseRoute("#/blogs/openai/posts/12"), { section: "blogs", key: "openai", postId: 12, query: "" });
  assert.deepEqual(parseRoute("#/blogs/posts/12"), { section: "blogs", key: null, postId: 12, query: "" });
  assert.deepEqual(parseRoute("#/blogs?q=why%20models%20lie"), { section: "blogs", key: null, postId: null, query: "why models lie" });
  assert.deepEqual(parseRoute("#/topics"), { section: "topics", key: null, postId: null, query: "" });
  assert.deepEqual(parseRoute("#/topics/rag/posts/7"), { section: "topics", key: "rag", postId: 7, query: "" });
});

test("unknown or broken hashes fall back to all blogs", () => {
  assert.deepEqual(parseRoute("#/nope/x"), { section: "blogs", key: null, postId: null, query: "" });
  assert.equal(parseRoute("#/blogs/openai/posts/abc").postId, null);
});

test("routeHash round-trips", () => {
  for (const hash of ["#/blogs", "#/blogs/openai", "#/blogs/openai/posts/12", "#/blogs/posts/3?q=rag+eval", "#/topics", "#/topics/rag/posts/7"]) {
    assert.equal(routeHash(parseRoute(hash)), hash);
  }
});
