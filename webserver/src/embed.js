import { pipeline } from "@huggingface/transformers";

// Must match the post side in ingest/embed.py: same weights, CLS pooling, normalized.
const MODEL = "Xenova/bge-small-en-v1.5";
const QUERY_PREFIX = "Represent this sentence for searching relevant passages: ";

let extractor;

export async function embed(text) {
  extractor ??= pipeline("feature-extraction", MODEL, { dtype: "fp32" });
  const output = await (await extractor)(text, { pooling: "cls", normalize: true });
  return Array.from(output.data);
}

export const embedQuery = (query) => embed(QUERY_PREFIX + query);

export const toPgVector = (vector) => `[${vector.join(",")}]`;
