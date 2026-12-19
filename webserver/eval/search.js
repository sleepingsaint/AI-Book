import { readFile } from "node:fs/promises";
import pg from "pg";
import { createApp } from "../src/app.js";

const DATABASE_URL = process.env.DATABASE_URL ?? "postgresql://aibook:aibook@localhost:5432/aibook";
const K = 10;

const cases = JSON.parse(await readFile(new URL("./search-cases.json", import.meta.url)));
const db = new pg.Pool({ connectionString: DATABASE_URL });
const server = createApp(db).listen(0);
const base = `http://localhost:${server.address().port}/v0`;

let hits = 0;
let reciprocalRanks = 0;
for (const { query, relevant } of cases) {
  const { items } = await (await fetch(`${base}/search?${new URLSearchParams({ q: query, limit: K })}`)).json();
  const rank = items.findIndex((post) => relevant.includes(post.url)) + 1;
  if (rank) {
    hits += 1;
    reciprocalRanks += 1 / rank;
  }
  console.log(`${rank ? String(rank).padStart(2) : " -"}  ${query}${rank ? "" : `  (top: ${items[0]?.title})`}`);
}
console.log(`\nfound in top ${K}: ${hits}/${cases.length}   MRR: ${(reciprocalRanks / cases.length).toFixed(3)}`);

server.close();
await db.end();
