import pg from "pg";
import { createApp } from "./app.js";
import { embedQuery } from "./embed.js";

const DATABASE_URL = process.env.DATABASE_URL ?? "postgresql://aibook:aibook@localhost:5432/aibook";
const PORT = process.env.PORT ?? 8000;

const db = new pg.Pool({ connectionString: DATABASE_URL });
createApp(db).listen(PORT, () => console.log(`API on http://localhost:${PORT}/v0`));
embedQuery("warm up").catch((error) => console.error("search model failed to load", error));
