import argparse

import psycopg
from psycopg.rows import dict_row

from ingest.feeds import DATABASE_URL

CATEGORIES = ("lab", "academia", "people", "engineering", "news")


def list_pending(conn):
    rows = conn.execute(
        """SELECT s.handle, s.name, s.site_url, s.feed_url, s.verified_at IS NOT NULL AS verified, s.last_error,
                  s.submitted_at, count(p.id) AS posts
           FROM sources s LEFT JOIN posts p ON p.source_id = s.id
           WHERE s.status = 'pending' GROUP BY s.id ORDER BY s.submitted_at"""
    ).fetchall()
    if not rows:
        print("No pending submissions.")
    for row in rows:
        state = f"error: {row['last_error']}" if row["last_error"] else f"{row['posts']} posts"
        print(f"{row['handle']:24} {'verified' if row['verified'] else 'unverified':10} {state:28} {row['name']} <{row['site_url']}>")


def review(conn, handle, status, note=None, category=None):
    updated = conn.execute(
        """UPDATE sources SET status = %s, review_note = %s, category = COALESCE(%s, category), next_fetch_at = now()
           WHERE handle = %s AND status = 'pending' AND (%s = 'rejected' OR feed_url IS NOT NULL)""",
        (status, note, category, handle, status),
    ).rowcount
    print(f"{handle}: {status}" if updated else f"{handle}: not a pending submission with a working feed")


def main():
    parser = argparse.ArgumentParser(prog="python -m ingest.moderate")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("list", help="show pending submissions")
    approve = commands.add_parser("approve", help="publish a pending blog")
    approve.add_argument("handle")
    approve.add_argument("--category", choices=CATEGORIES, help="rail section the blog appears in")
    reject = commands.add_parser("reject", help="reject a pending blog, with a reason shown to the submitter")
    reject.add_argument("handle")
    reject.add_argument("reason")
    args = parser.parse_args()

    with psycopg.connect(DATABASE_URL, row_factory=dict_row, autocommit=True) as conn:
        if args.command == "list":
            list_pending(conn)
        elif args.command == "approve":
            review(conn, args.handle, "active", category=args.category)
        else:
            review(conn, args.handle, "rejected", args.reason)


if __name__ == "__main__":
    main()
