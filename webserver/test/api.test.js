import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { createApp } from "../src/app.js";
import { embed, toPgVector } from "../src/embed.js";

const db = new pg.Pool({ connectionString: process.env.DATABASE_URL ?? "postgresql://aibook:aibook@localhost:5432/aibook" });
const cleanup = () =>
  Promise.all([
    db.query("DELETE FROM sources WHERE handle LIKE 'api-test-%' OR handle LIKE 'sub-test-%'"),
    db.query("DELETE FROM topics WHERE slug LIKE 'api-test-%'"),
  ]);
let server, base, posts;

async function addSource(handle, status) {
  const { rows } = await db.query(
    "INSERT INTO sources (handle, name, site_url, feed_url, status, etag) VALUES ($1, $1, $2, $3, $4, 'internal') RETURNING id",
    [handle, `https://${handle}.example/`, `https://${handle}.example/feed`, status],
  );
  return rows[0].id;
}

async function addPost(sourceId, slug, publishedAt) {
  const { rows } = await db.query(
    "INSERT INTO posts (source_id, url, title, published_at) VALUES ($1, $2, $3, $4) RETURNING id",
    [sourceId, `https://api-test.example/${slug}`, slug, publishedAt],
  );
  return rows[0].id;
}

const get = async (path) => {
  const response = await fetch(base + path);
  return { status: response.status, body: await response.json() };
};

const post = async (path, body) => {
  const response = await fetch(base + path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
};

before(async () => {
  await cleanup();
  const active = await addSource("api-test-active", "active");
  const pending = await addSource("api-test-pending", "pending");
  // Far-future dates put these posts at the top of /v0/newposts, above the real data.
  posts = {
    undated: await addPost(active, "undated", null),
    older: await addPost(active, "older", "2099-01-01T00:00:00Z"),
    newer: await addPost(active, "newer", "2099-01-02T00:00:00Z"),
    hidden: await addPost(pending, "hidden", "2099-01-03T00:00:00Z"),
  };
  server = createApp(db).listen(0);
  base = `http://localhost:${server.address().port}/v0`;
});

after(async () => {
  server.close();
  await cleanup();
  await db.end();
});

test("lists public sources without internal fields", async () => {
  const { status, body } = await get("/sources");
  assert.equal(status, 200);
  const handles = body.items.map((s) => s.handle);
  assert.ok(handles.includes("api-test-active"));
  assert.ok(!handles.includes("api-test-pending"));
  assert.deepEqual(Object.keys(body.items[0]).sort(), ["category", "description", "feed_url", "handle", "icon_inset", "icon_url", "name", "site_url", "verified"]);
});

test("gets one source by handle, hides pending ones", async () => {
  assert.equal((await get("/sources/api-test-active")).body.name, "api-test-active");
  assert.equal((await get("/sources/api-test-pending")).status, 404);
  assert.equal((await get("/sources/no-such-blog")).status, 404);
});

test("lists a source's posts newest first, undated last", async () => {
  const { body } = await get("/sources/api-test-active/posts");
  assert.deepEqual(body.items.map((p) => p.id), [posts.newer, posts.older, posts.undated]);
  assert.equal((await get("/sources/api-test-active/posts?limit=1")).body.items.length, 1);
  assert.equal((await get("/sources/api-test-pending/posts")).status, 404);
});

test("gets one post with its source handle", async () => {
  const { body } = await get(`/posts/${posts.newer}`);
  assert.deepEqual(body, {
    id: posts.newer, source: "api-test-active", url: "https://api-test.example/newer",
    title: "newer", summary: null, image_url: null, published_at: "2099-01-02T00:00:00.000Z",
  });
  assert.equal((await get(`/posts/${posts.hidden}`)).status, 404);
  assert.equal((await get("/posts/abc")).status, 400);
});

test("newposts skips non-public sources", async () => {
  const { body } = await get("/newposts?limit=2");
  assert.deepEqual(body.items.map((p) => p.id), [posts.newer, posts.older]);
});

test("pages through a source with cursors", async () => {
  const seen = [];
  let path = "/sources/api-test-active/posts?limit=1";
  for (;;) {
    const { body } = await get(path);
    seen.push(...body.items.map((p) => p.id));
    if (!body.next) break;
    path = `/sources/api-test-active/posts?limit=1&cursor=${body.next}`;
  }
  assert.deepEqual(seen, [posts.newer, posts.older, posts.undated]);
});

test("rejects a bad cursor", async () => {
  for (const cursor of ["abc", Buffer.from('["not a date", 1]').toString("base64url")]) {
    assert.equal((await get(`/newposts?cursor=${cursor}`)).status, 400);
  }
});

test("updates lists public posts added after an id, oldest first", async () => {
  const first = await get(`/updates?after=${posts.undated - 1}&limit=2`);
  assert.deepEqual(first.body.items.map((p) => p.id), [posts.undated, posts.older]);
  assert.equal(first.body.next, posts.older);
  const rest = await get(`/updates?after=${first.body.next}`);
  assert.deepEqual(rest.body.items.map((p) => p.id), [posts.newer]);
  assert.equal(rest.body.next, null);
});

test("rejects bad limits", async () => {
  for (const limit of ["0", "101", "abc", "1.5"]) {
    const { status, body } = await get(`/newposts?limit=${limit}`);
    assert.equal(status, 400, limit);
    assert.match(body.error, /limit/);
  }
});

test("submitting a blog creates a pending, hidden source", async () => {
  const { status, body } = await post("/submissions", {
    url: "https://sub-test.example/", handle: "Sub-Test-One", name: "Sub Test", description: "Writing about evals",
  });
  assert.equal(status, 201);
  assert.match(body.id, /^[0-9a-f-]{36}$/);
  assert.equal(body.handle, "sub-test-one");
  assert.equal(body.state, "checking");
  assert.equal(body.verification.verified, false);
  assert.equal(body.verification.file_url, "https://sub-test.example/.well-known/ai-book.txt");
  assert.match(body.verification.meta_tag, /^<meta name="ai-book-verify" content="[0-9a-f]{24}">$/);
  assert.equal((await get("/sources/sub-test-one")).status, 404);
  assert.deepEqual((await get(`/submissions/${body.id}`)).body, body);
});

test("submission states follow the worker's results", async () => {
  const { body } = await post("/submissions", { url: "https://sub-test-two.example/", handle: "sub-test-two", name: "Two" });
  await db.query("UPDATE sources SET last_error = 'No RSS or Atom feed found at this URL.', last_fetched_at = now() WHERE submission_id = $1", [body.id]);
  assert.equal((await get(`/submissions/${body.id}`)).body.state, "failed");

  const checked = await post(`/submissions/${body.id}/check`, {});
  assert.equal(checked.status, 202);
  assert.equal(checked.body.state, "checking");
  assert.equal(checked.body.verification.checking, true);

  await db.query("UPDATE sources SET last_fetched_at = now(), verify_requested_at = NULL WHERE submission_id = $1", [body.id]);
  assert.equal((await get(`/submissions/${body.id}`)).body.state, "in_review");
  await db.query("UPDATE sources SET status = 'active' WHERE submission_id = $1", [body.id]);
  assert.equal((await get(`/submissions/${body.id}`)).body.state, "approved");
  assert.equal((await get("/sources/sub-test-two")).status, 200);
});

test("only a verified owner can switch embeddings, and switching off deletes the vectors", async () => {
  const { body } = await post("/submissions", { url: "https://sub-test-five.example/", handle: "sub-test-five", name: "Five" });
  assert.deepEqual(body.embeddings, { allowed: null, on: false });
  assert.equal((await post(`/submissions/${body.id}/embeddings`, { allowed: true })).status, 403);
  assert.equal((await post(`/submissions/${body.id}/embeddings`, { allowed: "yes" })).status, 400);
  assert.equal((await post("/submissions/00000000-0000-0000-0000-000000000000/embeddings", { allowed: true })).status, 404);

  const { rows } = await db.query("UPDATE sources SET verified_at = now() WHERE submission_id = $1 RETURNING id", [body.id]);
  await db.query(
    `INSERT INTO posts (source_id, url, title, embedding, body_text, page_checked_at)
     VALUES ($1, 'https://sub-test-five.example/p', 'P', array_fill(0.1, ARRAY[384])::vector, 'words', now())`,
    [rows[0].id],
  );
  const on = await post(`/submissions/${body.id}/embeddings`, { allowed: true });
  assert.deepEqual(on.body.embeddings, { allowed: true, on: true });
  const queued = await db.query("SELECT page_checked_at IS NULL AS reread FROM posts WHERE source_id = $1", [rows[0].id]);
  assert.equal(queued.rows[0].reread, true);

  const off = await post(`/submissions/${body.id}/embeddings`, { allowed: false });
  assert.deepEqual(off.body.embeddings, { allowed: false, on: false });
  const cleared = await db.query("SELECT embedding IS NULL AS no_vector, body_text FROM posts WHERE source_id = $1", [rows[0].id]);
  assert.deepEqual(cleared.rows[0], { no_vector: true, body_text: null });
});

test("rejects invalid and duplicate submissions", async () => {
  const valid = { url: "https://sub-test-three.example/", handle: "sub-test-three", name: "Three" };
  assert.equal((await post("/submissions", { ...valid, url: "javascript:alert(1)" })).status, 400);
  assert.equal((await post("/submissions", { ...valid, handle: "-bad" })).status, 400);
  assert.equal((await post("/submissions", { ...valid, name: "" })).status, 400);
  assert.equal((await post("/submissions", "{not json")).status, 400);
  assert.equal((await post("/submissions", valid)).status, 201);
  assert.deepEqual((await post("/submissions", { ...valid, url: "https://other.example/" })).body, { error: "handle is taken" });
  assert.deepEqual((await post("/submissions", { ...valid, handle: "sub-test-four" })).body, { error: "this blog is already on AI-Book" });
  assert.equal((await get("/submissions/not-a-uuid")).status, 404);
  assert.equal((await get("/submissions/00000000-0000-0000-0000-000000000000")).status, 404);
});

async function addEmbeddedPost(sourceId, slug, title, summary) {
  const vector = toPgVector(await embed(`${title}\n${summary}`));
  const { rows } = await db.query(
    "INSERT INTO posts (source_id, url, title, summary, embedding) VALUES ($1, $2, $3, $4, $5::vector) RETURNING id",
    [sourceId, `https://api-test.example/${slug}`, title, summary, vector],
  );
  return rows[0].id;
}

test("search finds posts by meaning and by exact words", async () => {
  const sourceId = await addSource("api-test-search", "active");
  await addEmbeddedPost(sourceId, "robots", "Teaching robots to grasp objects", "Reinforcement learning for robotic manipulation.");
  await addEmbeddedPost(sourceId, "bread", "A sourdough recipe", "Flour, water, salt and a long fermentation.");

  const byMeaning = await get("/search?q=machines+that+pick+things+up&source=api-test-search");
  assert.equal(byMeaning.status, 200);
  assert.equal(byMeaning.body.query, "machines that pick things up");
  assert.equal(byMeaning.body.items[0].title, "Teaching robots to grasp objects");

  const byWord = await get("/search?q=sourdough&source=api-test-search");
  assert.equal(byWord.body.items[0].title, "A sourdough recipe");
});

test("related posts come from other blogs, best one per blog", async () => {
  const [mine, other, unrelated] = await Promise.all(
    ["api-test-related-a", "api-test-related-b", "api-test-related-c"].map((handle) => addSource(handle, "active")),
  );
  const target = await addEmbeddedPost(mine, "rel-a1", "Teaching robots to grasp objects", "Reinforcement learning for robotic grasping.");
  await addEmbeddedPost(mine, "rel-a2", "Teaching robots to grasp objects, again", "More reinforcement learning for robotic grasping.");
  await addEmbeddedPost(other, "rel-b1", "Teaching robots to grasp objects, part two", "Reinforcement learning for robotic grasping, continued.");
  await addEmbeddedPost(other, "rel-b2", "Robots that pick things up", "A short recap of robotic grasping.");
  await addEmbeddedPost(unrelated, "rel-c1", "A sourdough recipe", "Flour, water, salt and a long fermentation.");

  const { status, body } = await get(`/posts/${target}/related?limit=20`);
  assert.equal(status, 200);
  const titles = body.items.map((item) => item.title);
  assert.ok(body.items.every((item) => item.source !== "api-test-related-a"), "no posts from the same blog");
  assert.deepEqual(
    body.items.filter((item) => item.source === "api-test-related-b").map((item) => item.title),
    ["Teaching robots to grasp objects, part two"],
    "only the closest post of each blog",
  );
  const sourdough = titles.indexOf("A sourdough recipe");
  assert.ok(sourdough === -1 || sourdough > titles.indexOf("Teaching robots to grasp objects, part two"));

  assert.deepEqual((await get(`/posts/${posts.undated}/related`)).body, { items: [] });
  assert.equal((await get("/posts/999999999/related")).status, 404);
  assert.equal((await get(`/posts/${posts.hidden}/related`)).status, 404);
});

test("topic pages list matching posts across blogs, newest first", async () => {
  const blog = await addSource("api-test-topic", "active");
  await addEmbeddedPost(blog, "topic-old", "Robot hands that grasp mugs", "Learning dexterous robotic grasping.");
  await addEmbeddedPost(blog, "topic-new", "Robots grasping fragile objects", "Robotic manipulation with touch sensors.");
  await db.query("UPDATE posts SET published_at = $1 WHERE url = 'https://api-test.example/topic-old'", ["2098-01-01T00:00:00Z"]);
  await db.query("UPDATE posts SET published_at = $1 WHERE url = 'https://api-test.example/topic-new'", ["2098-06-01T00:00:00Z"]);
  await db.query(
    `INSERT INTO topics (slug, name, description, keywords, position)
     VALUES ('api-test-grasping', 'Grasping', 'Robots that pick up and grasp physical objects.', 'grasp or grasping', 999)`,
  );

  const list = await get("/topics");
  const card = list.body.items.find((topic) => topic.slug === "api-test-grasping");
  assert.deepEqual(Object.keys(card).sort(), ["blog_count", "description", "name", "post_count", "slug", "top_blogs"]);
  assert.ok(card.post_count >= 2 && card.blog_count >= 1);
  assert.equal(card.top_blogs.length, Math.min(card.blog_count, 5));
  assert.ok(card.top_blogs.includes("api-test-topic"));

  const { status, body } = await get("/topics/api-test-grasping");
  assert.equal(status, 200);
  assert.deepEqual(
    { slug: body.topic.slug, name: body.topic.name, description: body.topic.description },
    { slug: "api-test-grasping", name: "Grasping", description: "Robots that pick up and grasp physical objects." },
  );
  assert.deepEqual(body.topic, card, "same counts as the topic list");
  const titles = body.items.map((item) => item.title);
  assert.deepEqual(titles.slice(0, 2), ["Robots grasping fragile objects", "Robot hands that grasp mugs"], "newest first");

  assert.equal((await get("/topics/no-such-topic")).status, 404);
});

test("search validates its input", async () => {
  assert.equal((await get("/search")).status, 400);
  assert.equal((await get(`/search?q=${"x".repeat(201)}`)).status, 400);
  assert.equal((await get("/search?q=llm&source=no-such-blog")).status, 404);
});

test("the API embeds text exactly like the Python worker", async (t) => {
  // Stored posts keep no article text (T13.5), so both sides embed the same sentence directly.
  const python = new URL("../../venv/bin/python", import.meta.url).pathname;
  if (!existsSync(python)) return t.skip("no Python venv");
  const text = "Teaching robots to grasp objects with reinforcement learning";
  const script = "import json, sys; from ingest.embed import embed_texts; print(json.dumps(embed_texts([sys.argv[1]])[0]))";
  const theirs = JSON.parse(execFileSync(python, ["-c", script, text], { cwd: new URL("../..", import.meta.url).pathname }));
  const ours = await embed(text);
  const cosine = ours.reduce((sum, value, i) => sum + value * theirs[i], 0);
  assert.ok(cosine > 0.99, `cosine ${cosine}`);
});

test("unknown paths return JSON 404", async () => {
  const { status, body } = await get("/nothing");
  assert.equal(status, 404);
  assert.deepEqual(body, { error: "not found" });
});
