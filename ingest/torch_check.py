"""T7.7.3: does PyTorch run bge-small on this GPU, how fast, and do its vectors match the stored ONNX ones? Needs .venv-torch."""
import time

import numpy as np
import psycopg
import torch
from psycopg.rows import dict_row
from sentence_transformers import SentenceTransformer

from ingest.embed import MODEL, post_text
from ingest.feeds import DATABASE_URL

COUNT = 1000


def timed(label, embed, texts):
    embed(texts[:16])
    start = time.perf_counter()
    vectors = np.asarray(embed(texts))
    print(f"{label:24} {len(texts)} posts in {time.perf_counter() - start:5.1f}s")
    return vectors


def main():
    print(f"torch {torch.__version__}, GPU: {torch.cuda.get_device_name(0)}, chips supported: {torch.cuda.get_arch_list()}")
    with psycopg.connect(DATABASE_URL, row_factory=dict_row) as conn:
        posts = conn.execute(
            # Stored vectors of posts with article text were made by ONNX from this same text, so they are the reference.
            """SELECT title, summary, body_text, embedding::text FROM posts
               WHERE body_text IS NOT NULL AND embedding IS NOT NULL ORDER BY id LIMIT %s""",
            (COUNT,),
        ).fetchall()
    texts = [post_text(post) for post in posts]
    onnx = np.array([[float(value) for value in post["embedding"].strip("[]").split(",")] for post in posts])

    model = SentenceTransformer(MODEL, device="cuda")
    vectors = timed("PyTorch, GPU", lambda batch: model.encode(batch, batch_size=64, normalize_embeddings=True), texts)
    print(f"GPU memory used: {torch.cuda.max_memory_allocated() / 2**20:.0f} MiB")
    agreement = (vectors * onnx).sum(axis=1)
    print(f"GPU vs ONNX cosine: min {agreement.min():.5f}, mean {agreement.mean():.5f}")


if __name__ == "__main__":
    main()
