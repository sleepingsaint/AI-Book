import argparse

import psycopg
from psycopg.rows import dict_row

from ingest.embed import embed_texts, to_pgvector
from ingest.feeds import DATABASE_URL

# Must match QUERY_PREFIX in webserver/src/embed.js.
QUERY_PREFIX = "Represent this sentence for searching relevant passages: "


def show(title, rows):
    print(f"\n{title}")
    for rank, row in enumerate(rows, 1):
        print(f"{rank:2}. [{row['score']:.3f}] {row['handle']}: {row['title']}")
        print(f"      summary: {(row['summary'] or '-')[:110]}")


def main():
    parser = argparse.ArgumentParser(prog="python -m ingest.explain_search")
    parser.add_argument("--limit", type=int, default=8)
    parser.add_argument("query", nargs="+")
    args = parser.parse_args()
    query, limit = " ".join(args.query), args.limit
    vector = to_pgvector(embed_texts([QUERY_PREFIX + query])[0])
    with psycopg.connect(DATABASE_URL, row_factory=dict_row) as conn:
        print("keyword query:", conn.execute("SELECT websearch_to_tsquery('english', %s)::text AS q", (query,)).fetchone()["q"])
        show("By meaning (cosine similarity)", conn.execute(
            """SELECT s.handle, p.title, p.summary, 1 - (p.embedding <=> %s::vector) AS score
               FROM posts p JOIN sources s ON s.id = p.source_id WHERE p.embedding IS NOT NULL
               ORDER BY p.embedding <=> %s::vector LIMIT %s""",
            (vector, vector, limit),
        ).fetchall())
        show("By keyword (ts_rank)", conn.execute(
            """SELECT s.handle, p.title, p.summary, ts_rank(p.search_text, q) AS score
               FROM posts p JOIN sources s ON s.id = p.source_id, websearch_to_tsquery('english', %s) q
               WHERE p.search_text @@ q ORDER BY score DESC LIMIT %s""",
            (query, limit),
        ).fetchall())


if __name__ == "__main__":
    main()
