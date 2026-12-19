import os

from fastembed import TextEmbedding

# Must match the query side in webserver/src/embed.js (same model, CLS pooling, normalized).
MODEL = "BAAI/bge-small-en-v1.5"
BATCH = 256
# "cuda" runs the same weights through PyTorch (ingest/requirements-gpu.txt), because ONNX Runtime's GPU builds
# don't support this machine's GPU. Vectors match the CPU ones (ingest/torch_check.py). Production: hosted API (T7.7.2).
DEVICE = os.environ.get("EMBED_DEVICE", "cpu")
_model = None


def post_text(post):
    # The model reads at most 512 tokens, so the title and summary go first.
    return "\n".join(part for part in (post["title"], post["summary"], post["body_text"]) if part)


def embed_texts(texts):
    global _model
    if DEVICE == "cuda":
        if _model is None:
            from sentence_transformers import SentenceTransformer

            _model = SentenceTransformer(MODEL, device="cuda")
        return _model.encode(texts, batch_size=64, normalize_embeddings=True).tolist()
    if _model is None:
        _model = TextEmbedding(MODEL)
    return [vector.tolist() for vector in _model.embed(texts)]


def to_pgvector(vector):
    return "[" + ",".join(f"{value:.7f}" for value in vector) + "]"


def embed_posts(conn, client=None, limit=BATCH):
    # Only blogs that allow embeddings (T13.1); the article text is deleted as soon as its vector is stored (T13.5).
    posts = conn.execute(
        """SELECT p.id, p.title, p.summary, p.body_text FROM posts p JOIN sources s ON s.id = p.source_id
           WHERE p.embedding IS NULL AND s.embeddings_on ORDER BY p.id DESC LIMIT %s""",
        (limit,),
    ).fetchall()
    if not posts:
        return 0
    vectors = embed_texts([post_text(post) for post in posts])
    with conn.transaction():
        for post, vector in zip(posts, vectors):
            conn.execute("UPDATE posts SET embedding = %s::vector, body_text = NULL WHERE id = %s", (to_pgvector(vector), post["id"]))
    return len(posts)
