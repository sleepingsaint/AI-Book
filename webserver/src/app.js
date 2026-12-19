import { randomBytes } from "node:crypto";
import express from "express";
import cors from "cors";
import pg from "pg";
import { embedQuery, toPgVector } from "./embed.js";

// Post ids are bigserial; they stay far below 2^53, so plain JSON numbers are safe.
pg.types.setTypeParser(pg.types.builtins.INT8, Number);

const DEFAULT_LIMIT = 30;
const MAX_LIMIT = 100;
const PUBLIC_SOURCE = "s.status IN ('active', 'disabled')";
const SOURCE_FIELDS = "s.handle, s.name, s.site_url, s.feed_url, s.icon_url, s.icon_inset, s.description, s.category, s.verified_at IS NOT NULL AS verified";
const HANDLE = /^[a-z0-9][a-z0-9-]{1,38}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SUBMISSIONS_PER_HOUR = 30;
const SEARCH_CANDIDATES = 50;
const RELATED_CANDIDATES = 100;
const DEFAULT_RELATED = 5;
const MAX_RELATED = 20;
const MAX_QUERY = 200;
const POST_FIELDS = "p.id, s.handle AS source, p.url, p.title, p.summary, p.image_url, p.published_at";
const POSTS_FROM = `FROM posts p JOIN sources s ON s.id = p.source_id WHERE ${PUBLIC_SOURCE}`;
const NEWEST_FIRST = "ORDER BY p.published_at DESC NULLS LAST, p.id DESC";

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function parseLimit(value) {
  if (value === undefined) return DEFAULT_LIMIT;
  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
    throw new HttpError(400, `limit must be an integer from 1 to ${MAX_LIMIT}`);
  }
  return limit;
}

function parseCursor(value) {
  if (value === undefined) return null;
  try {
    const [time, id] = JSON.parse(Buffer.from(String(value), "base64url").toString());
    const validTime = time === null || (typeof time === "string" && !Number.isNaN(Date.parse(time)));
    if (validTime && Number.isSafeInteger(id)) return { time, id };
  } catch {
    // falls through to the 400 below
  }
  throw new HttpError(400, "invalid cursor");
}

const encodeCursor = (row) => Buffer.from(JSON.stringify([row.cursor_time, row.id])).toString("base64url");

function page(rows, limit, nextOf) {
  const items = rows.slice(0, limit).map(({ cursor_time, ...post }) => post);
  return { items, next: rows.length > limit ? nextOf(rows[limit - 1]) : null };
}

function requireText(body, field, max, { optional = false } = {}) {
  const value = typeof body?.[field] === "string" ? body[field].trim() : "";
  if (!value && optional) return null;
  if (!value || value.length > max) throw new HttpError(400, `${field} is required, up to ${max} characters`);
  return value;
}

function parseSubmission(body) {
  const url = requireText(body, "url", 500);
  if (!URL.canParse(url) || !["http:", "https:"].includes(new URL(url).protocol)) {
    throw new HttpError(400, "url must be a full http:// or https:// address");
  }
  const handle = requireText(body, "handle", 39).toLowerCase();
  if (!HANDLE.test(handle)) throw new HttpError(400, "handle must be 2-39 characters: a-z, 0-9 and -, starting with a letter or digit");
  return { url, handle, name: requireText(body, "name", 100), description: requireText(body, "description", 500, { optional: true }) };
}

function submissionState(row) {
  if (row.status === "rejected") return "rejected";
  if (row.status !== "pending") return "approved";
  if (row.last_error) return "failed";
  return row.last_fetched_at ? "in_review" : "checking";
}

function parseId(value) {
  if (!/^\d{1,15}$/.test(value)) throw new HttpError(400, "id must be a positive integer");
  return Number(value);
}

// Reciprocal rank fusion of the top vector matches and the top keyword matches (k = 60).
const RELATED_SQL = `
  WITH target AS (SELECT source_id, embedding FROM posts WHERE id = $1 AND embedding IS NOT NULL),
  nearest AS (
    SELECT p.id, p.source_id, p.embedding <=> t.embedding AS distance FROM posts p, target t
    WHERE p.source_id <> t.source_id AND p.embedding IS NOT NULL
    ORDER BY p.embedding <=> t.embedding LIMIT ${RELATED_CANDIDATES}
  ), best_per_blog AS (
    SELECT DISTINCT ON (source_id) id, distance FROM nearest ORDER BY source_id, distance
  )
  SELECT ${POST_FIELDS} FROM best_per_blog b JOIN posts p ON p.id = b.id JOIN sources s ON s.id = p.source_id
  WHERE ${PUBLIC_SOURCE} ORDER BY b.distance LIMIT $2`;

const SEARCH_SQL = `
  WITH vector AS (
    SELECT id, row_number() OVER (ORDER BY distance) AS rank FROM (
      SELECT p.id, p.embedding <=> $1::vector AS distance ${POSTS_FROM}
        AND p.embedding IS NOT NULL AND ($3::text IS NULL OR s.handle = $3)
      ORDER BY distance LIMIT ${SEARCH_CANDIDATES}) v
  ), keyword AS (
    SELECT id, row_number() OVER (ORDER BY score DESC) AS rank FROM (
      SELECT p.id, ts_rank(p.search_text, websearch_to_tsquery('english', $2)) AS score ${POSTS_FROM}
        AND p.search_text @@ websearch_to_tsquery('english', $2) AND ($3::text IS NULL OR s.handle = $3)
      ORDER BY score DESC LIMIT ${SEARCH_CANDIDATES}) k
  ), fused AS (
    SELECT id, sum(1.0 / (60 + rank)) AS score FROM (SELECT * FROM vector UNION ALL SELECT * FROM keyword) ranked GROUP BY id
  )
  SELECT ${POST_FIELDS} FROM fused f JOIN posts p ON p.id = f.id JOIN sources s ON s.id = p.source_id
  ORDER BY f.score DESC, p.id DESC LIMIT $4`;

// A post is on a topic if it is close in meaning, or a bit less close but uses one of the topic's keywords.
// Thresholds were read off bge-small scores (T7-search.md) and need re-checking if the embedding model changes.
const TOPIC_SIMILARITY = 0.72;
const TOPIC_KEYWORD_SIMILARITY = 0.68;
const TOPIC_POSTS = 40;
const TOP_BLOGS = 5;
const TOPIC_LIST_TTL_MS = 10 * 60 * 1000;
// Every match, best first (up to TOPIC_CANDIDATES): counts use all of them, the page shows the best TOPIC_POSTS.
const TOPIC_CANDIDATES = 500;
const TOPIC_SQL = `
  WITH nearest AS (
    SELECT p.id, 1 - (p.embedding <=> $1::vector) AS similarity ${POSTS_FROM} AND p.embedding IS NOT NULL
    ORDER BY p.embedding <=> $1::vector LIMIT ${TOPIC_CANDIDATES}
  )
  SELECT ${POST_FIELDS} FROM nearest n JOIN posts p ON p.id = n.id JOIN sources s ON s.id = p.source_id
  WHERE n.similarity >= ${TOPIC_SIMILARITY}
     OR (n.similarity >= ${TOPIC_KEYWORD_SIMILARITY} AND p.search_text @@ websearch_to_tsquery('english', $2))
  ORDER BY n.similarity DESC`;

const newestFirst = (a, b) => (b.published_at ?? 0) - (a.published_at ?? 0) || b.id - a.id;

export function createApp(db, { embed = embedQuery } = {}) {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: "10kb" }));

  const items = async (sql, params) => ({ items: (await db.query(sql, params)).rows });
  const one = async (sql, params) => {
    const { rows } = await db.query(sql, params);
    if (!rows[0]) throw new HttpError(404, "not found");
    return rows[0];
  };
  // Keyset paging on (published_at DESC NULLS LAST, id DESC); published_at travels as text so microseconds survive.
  const postPage = async (filter, params, query) => {
    const limit = parseLimit(query.limit);
    const cursor = parseCursor(query.cursor);
    let after = "";
    if (cursor?.time === null) {
      params.push(cursor.id);
      after = `AND p.published_at IS NULL AND p.id < $${params.length}`;
    } else if (cursor) {
      params.push(cursor.time, cursor.id);
      const [time, id] = [params.length - 1, params.length];
      after = `AND (p.published_at < $${time} OR (p.published_at = $${time} AND p.id < $${id}) OR p.published_at IS NULL)`;
    }
    params.push(limit + 1);
    const { rows } = await db.query(
      `SELECT ${POST_FIELDS}, p.published_at::text AS cursor_time ${POSTS_FROM} ${filter} ${after} ${NEWEST_FIRST} LIMIT $${params.length}`,
      params,
    );
    return page(rows, limit, encodeCursor);
  };

  const source = (handle) => one(`SELECT ${SOURCE_FIELDS} FROM sources s WHERE ${PUBLIC_SOURCE} AND s.handle = $1`, [handle]);

  app.get("/v0/sources", async (req, res) => {
    res.json(await items(`SELECT ${SOURCE_FIELDS} FROM sources s WHERE ${PUBLIC_SOURCE} ORDER BY s.name`));
  });

  app.get("/v0/sources/:handle", async (req, res) => {
    res.json(await source(req.params.handle));
  });

  app.get("/v0/sources/:handle/posts", async (req, res) => {
    await source(req.params.handle);
    res.json(await postPage("AND s.handle = $1", [req.params.handle], req.query));
  });

  app.get("/v0/posts/:id", async (req, res) => {
    res.json(await one(`SELECT ${POST_FIELDS} ${POSTS_FROM} AND p.id = $1`, [parseId(req.params.id)]));
  });

  app.get("/v0/posts/:id/related", async (req, res) => {
    const id = parseId(req.params.id);
    const limit = req.query.limit === undefined ? DEFAULT_RELATED : Math.min(parseLimit(req.query.limit), MAX_RELATED);
    await one(`SELECT p.id ${POSTS_FROM} AND p.id = $1`, [id]);
    res.json(await items(RELATED_SQL, [id, limit]));
  });

  app.get("/v0/newposts", async (req, res) => {
    res.json(await postPage("", [], req.query));
  });

  app.get("/v0/search", async (req, res) => {
    const query = typeof req.query.q === "string" ? req.query.q.trim() : "";
    if (!query || query.length > MAX_QUERY) throw new HttpError(400, `q is required, up to ${MAX_QUERY} characters`);
    const limit = Math.min(parseLimit(req.query.limit), SEARCH_CANDIDATES);
    const handle = typeof req.query.source === "string" ? req.query.source : null;
    if (handle) await source(handle);
    const vector = toPgVector(await embed(query));
    res.json({ query, ...(await items(SEARCH_SQL, [vector, query, handle, limit])) });
  });

  const topicVectors = new Map();
  const topicVector = async ({ slug, description }) => {
    const cached = topicVectors.get(slug);
    if (cached?.description === description) return cached.vector;
    const vector = toPgVector(await embed(description));
    topicVectors.set(slug, { description, vector });
    return vector;
  };

  const topicCard = ({ keywords, ...topic }, matches) => {
    const perBlog = new Map();
    for (const post of matches) perBlog.set(post.source, (perBlog.get(post.source) ?? 0) + 1);
    const topBlogs = [...perBlog].sort((a, b) => b[1] - a[1]).slice(0, TOP_BLOGS);
    return { ...topic, post_count: matches.length, blog_count: perBlog.size, top_blogs: topBlogs.map(([handle]) => handle) };
  };

  const topicMatches = async (topic) => (await db.query(TOPIC_SQL, [await topicVector(topic), topic.keywords])).rows;

  // Counting matches for every topic takes about a second and new posts arrive hourly at most.
  let topicList = { at: 0, items: null };

  app.get("/v0/topics", async (req, res) => {
    if (topicList.items && Date.now() - topicList.at < TOPIC_LIST_TTL_MS) return res.json({ items: topicList.items });
    const { rows } = await db.query("SELECT slug, name, description, keywords FROM topics ORDER BY position, slug");
    const topics = await Promise.all(rows.map(async (row) => topicCard(row, await topicMatches(row))));
    topicList = { at: Date.now(), items: topics };
    res.json({ items: topics });
  });

  app.get("/v0/topics/:slug", async (req, res) => {
    const row = await one("SELECT slug, name, description, keywords FROM topics WHERE slug = $1", [req.params.slug]);
    const matches = await topicMatches(row);
    res.json({ topic: topicCard(row, matches), items: matches.slice(0, TOPIC_POSTS).sort(newestFirst) });
  });

  app.get("/v0/updates", async (req, res) => {
    const limit = parseLimit(req.query.limit);
    const after = req.query.after === undefined ? 0 : parseId(req.query.after);
    const { rows } = await db.query(`SELECT ${POST_FIELDS} ${POSTS_FROM} AND p.id > $1 ORDER BY p.id LIMIT $2`, [after, limit + 1]);
    res.json(page(rows, limit, (last) => last.id));
  });

  const submission = async (id) => {
    if (!UUID.test(id)) throw new HttpError(404, "not found");
    const row = await one("SELECT * FROM sources WHERE submission_id = $1", [id]);
    const { rows: preview } = await db.query(
      "SELECT title, url, published_at FROM posts WHERE source_id = $1 ORDER BY published_at DESC NULLS LAST LIMIT 5",
      [row.id],
    );
    return {
      id: row.submission_id,
      handle: row.handle,
      name: row.name,
      site_url: row.site_url,
      feed_url: row.feed_url,
      state: submissionState(row),
      error: row.last_error,
      review_note: row.review_note,
      preview,
      verification: {
        verified: row.verified_at !== null,
        checking: row.verify_requested_at !== null,
        error: row.verify_error,
        meta_tag: `<meta name="ai-book-verify" content="${row.verify_token}">`,
        file_url: new URL("/.well-known/ai-book.txt", row.site_url).href,
        token: row.verify_token,
      },
      // T13.1: allowed is the owner's own decision (null = none yet); on is what applies, after the category default.
      embeddings: { allowed: row.embeddings_allowed, on: row.embeddings_on },
    };
  };

  app.post("/v0/submissions", async (req, res) => {
    const { url, handle, name, description } = parseSubmission(req.body);
    const { rows } = await db.query("SELECT count(*)::int AS recent FROM sources WHERE submitted_at > now() - interval '1 hour'");
    if (rows[0].recent >= SUBMISSIONS_PER_HOUR) throw new HttpError(429, "too many submissions right now, try again later");
    try {
      const { rows: created } = await db.query(
        `INSERT INTO sources (handle, name, site_url, description, status, submission_id, submitted_at, verify_token)
         VALUES ($1, $2, $3, $4, 'pending', gen_random_uuid(), now(), $5) RETURNING submission_id`,
        [handle, name, url, description, randomBytes(12).toString("hex")],
      );
      await db.query("NOTIFY ai_book");
      res.status(201).json(await submission(created[0].submission_id));
    } catch (error) {
      if (error.code !== "23505") throw error;
      throw new HttpError(409, error.constraint === "sources_handle_key" ? "handle is taken" : "this blog is already on AI-Book");
    }
  });

  // T13.1: a verified owner decides whether the blog's posts are embedded (semantic search). Turning it on re-reads the
  // blog's pages so their article text can be embedded; turning it off deletes the vectors and any article text.
  app.post("/v0/submissions/:id/embeddings", async (req, res) => {
    if (!UUID.test(req.params.id)) throw new HttpError(404, "not found");
    const allowed = req.body?.allowed;
    if (typeof allowed !== "boolean") throw new HttpError(400, "allowed must be true or false");
    const { rows } = await db.query(
      `WITH before AS (SELECT id, embeddings_on AS was_on, verified_at FROM sources WHERE submission_id = $1)
       UPDATE sources s SET embeddings_allowed = $2 FROM before
       WHERE s.id = before.id AND before.verified_at IS NOT NULL
       RETURNING s.id, before.was_on, s.embeddings_on`,
      [req.params.id, allowed],
    );
    if (rows.length === 0) {
      await submission(req.params.id);
      throw new HttpError(403, "verify that you own this blog first");
    }
    const { id, was_on, embeddings_on } = rows[0];
    if (embeddings_on && !was_on) {
      await db.query("UPDATE posts SET page_checked_at = NULL, embedding = NULL WHERE source_id = $1", [id]);
    } else if (!embeddings_on) {
      await db.query("UPDATE posts SET embedding = NULL, body_text = NULL WHERE source_id = $1", [id]);
    }
    await db.query("NOTIFY ai_book");
    res.json(await submission(req.params.id));
  });

  app.get("/v0/submissions/:id", async (req, res) => {
    res.json(await submission(req.params.id));
  });

  app.post("/v0/submissions/:id/check", async (req, res) => {
    if (!UUID.test(req.params.id)) throw new HttpError(404, "not found");
    await db.query(
      `UPDATE sources SET
         verify_requested_at = CASE WHEN verified_at IS NULL THEN now() END,
         verify_error = NULL,
         last_fetched_at = CASE WHEN status = 'pending' AND last_error IS NOT NULL THEN NULL ELSE last_fetched_at END,
         fail_count = CASE WHEN status = 'pending' AND last_error IS NOT NULL THEN 0 ELSE fail_count END,
         last_error = CASE WHEN status = 'pending' THEN NULL ELSE last_error END
       WHERE submission_id = $1`,
      [req.params.id],
    );
    await db.query("NOTIFY ai_book");
    res.status(202).json(await submission(req.params.id));
  });

  app.use((req, res) => res.status(404).json({ error: "not found" }));

  app.use((error, req, res, next) => {
    if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });
    if (error.expose && error.status < 500) return res.status(error.status).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: "internal error" });
  });

  return app;
}
