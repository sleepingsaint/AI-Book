import { useEffect, useState } from "react";
import { ExternalLink, Newspaper } from "lucide-react";
import { fetchRelated, formatDate, safeUrl, type Post, type Source } from "../api";
import SourceIcon from "./SourceIcon";

interface Props {
  post: Post | null;
  sourcesByHandle: Map<string, Source>;
  onOpen: (post: Post) => void;
}

export default function PostView({ post, sourcesByHandle, onOpen }: Props) {
  const [related, setRelated] = useState<{ postId: number; items: Post[] }>({ postId: 0, items: [] });

  useEffect(() => {
    if (!post) return;
    let current = true;
    fetchRelated(post.id)
      .then((items) => current && setRelated({ postId: post.id, items }))
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [post]);

  if (!post) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-3 text-[#949ba4]">
        <Newspaper size={48} strokeWidth={1.25} />
        <p>Pick a post to read it here.</p>
      </main>
    );
  }

  const url = safeUrl(post.url);
  const image = safeUrl(post.image_url);
  const source = sourcesByHandle.get(post.source);
  const relatedPosts = related.postId === post.id ? related.items : [];

  return (
    <main className="flex min-w-0 flex-1 flex-col">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-[#26272b] px-4 shadow-sm">
        <span className="text-xl text-[#80848e]">#</span>
        <h2 className="truncate font-semibold text-white">{post.title}</h2>
      </header>

      <div key={post.id} className="flex-1 overflow-y-auto">
        <article className="mx-auto max-w-3xl px-8 py-8">
          <div className="mb-3 flex items-center gap-2 text-sm">
            {source && <SourceIcon source={source} className="h-6 w-6 rounded-full" />}
            <span className="font-medium text-white">{source?.name ?? post.source}</span>
            <span className="text-[#80848e]">{formatDate(post.published_at)}</span>
          </div>

          <h1 className="mb-5 text-3xl leading-tight font-bold text-white">{post.title}</h1>

          {image && (
            <img src={image} alt="" referrerPolicy="no-referrer" className="mb-6 max-h-96 w-full rounded-lg bg-[#2b2d31] object-cover" />
          )}

          {post.summary && <p className="mb-8 text-[15px] leading-relaxed text-[#dbdee1]">{post.summary}</p>}

          {url && (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-md bg-[#5865f2] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#4752c4]"
            >
              Read on {source?.name ?? "the author's site"} <ExternalLink size={16} />
            </a>
          )}
          <p className="mt-3 text-xs text-[#80848e]">Full articles open on the author's site.</p>

          {relatedPosts.length > 0 && (
            <section className="mt-10 border-t border-[#3f4147] pt-6">
              <h3 className="mb-3 text-xs font-semibold tracking-wide text-[#949ba4] uppercase">Related blogs</h3>
              <ul className="flex flex-col gap-1">
                {relatedPosts.map((item) => {
                  const itemSource = sourcesByHandle.get(item.source);
                  return (
                    <li key={item.id}>
                      <button
                        onClick={() => onOpen(item)}
                        className="flex w-full items-start gap-3 rounded-md px-3 py-2 text-left hover:bg-[#35373c]"
                      >
                        {itemSource && <SourceIcon source={itemSource} className="mt-0.5 h-5 w-5 shrink-0 rounded-full" />}
                        <span className="min-w-0">
                          <span className="block text-[15px] text-[#dbdee1]">{item.title}</span>
                          <span className="text-xs text-[#80848e]">
                            {itemSource?.name ?? item.source} · {formatDate(item.published_at)}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </article>
      </div>
    </main>
  );
}
