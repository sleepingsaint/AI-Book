import math
import unittest

from ingest.embed import embed_texts, post_text, to_pgvector


class EmbedTest(unittest.TestCase):
    def test_vectors_are_normalized_and_capture_meaning(self):
        robots, grasping, bread = embed_texts([
            "Teaching robots to grasp objects with reinforcement learning",
            "Machines that learn to pick things up",
            "A recipe for sourdough bread",
        ])
        cosine = lambda a, b: sum(x * y for x, y in zip(a, b))
        self.assertEqual(len(robots), 384)
        self.assertAlmostEqual(math.sqrt(cosine(robots, robots)), 1.0, places=4)
        self.assertGreater(cosine(robots, grasping), cosine(robots, bread))

    def test_post_text_and_pgvector_format(self):
        self.assertEqual(post_text({"title": "T", "summary": None, "body_text": None}), "T")
        self.assertEqual(post_text({"title": "T", "summary": "S", "body_text": "B"}), "T\nS\nB")
        self.assertEqual(to_pgvector([0.5, -0.25]), "[0.5000000,-0.2500000]")


if __name__ == "__main__":
    unittest.main()
