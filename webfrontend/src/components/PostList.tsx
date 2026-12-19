import { useEffect, useRef } from "react";
import { BadgeCheck, ChevronRight, ExternalLink, X } from "lucide-react";
import { formatDate, safeUrl, type Post, type Source } from "../api";
import SourceIcon from "./SourceIcon";

interface Props {
  source: Source | null;
  posts: Post[];
  loading: boolean;
  query: string;
  onClearSearch: () => void;
  hasMore: boolean;
  onLoadMore: () => void;
  sourcesByHandle: Map<string, Source>;
  selectedId: number | undefined;
  onSelect: (post: Post) => void;
}

export default function PostList(props: Props) {
  const { source, posts, loading, query, onClearSearch, hasMore, onLoadMore, sourcesByHandle, selectedId, onSelect } = props;
  const sentinel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!sentinel.current || !hasMore) return;
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && onLoadMore(), { rootMargin: "400px" });
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, [hasMore, onLoadMore]);

  return (
    <aside className="flex w-80 shrink-0 flex-col bg-[#2b2d31]">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-[#1f2023] px-4 shadow-sm">
        <h1 className="flex min-w-0 items-center gap-1 font-semibold text-white">
          {source && (
            <>
              <a href="#/blogs" className="shrink-0 font-normal text-[#949ba4] hover:text-white hover:underline">
                Blogs
              </a>
              <ChevronRight size={14} className="shrink-0 text-[#949ba4]" />
            </>
          )}
          <span className="truncate">{source ? source.name : "All blogs"}</span>
        </h1>
        {source?.verified && (
          <span title="Verified owner">
            <BadgeCheck size={16} className="shrink-0 text-[#23a55a]" />
          </span>
        )}
        {source && safeUrl(source.site_url) && (
          <a
            href={safeUrl(source.site_url)}
            target="_blank"
            rel="noopener noreferrer"
            title="Open blog"
            className="text-[#949ba4] hover:text-white"
          >
            <ExternalLink size={14} />
          </a>
        )}
      </header>

      <div className="flex-1 overflow-y-auto p-2">
        {source && !query && (
          <p className="px-2 pt-2 text-xs text-[#949ba4]">
            @{source.handle}
            {source.description && <span className="mt-1 line-clamp-3 block text-[#b5bac1]">{source.description}</span>}
          </p>
        )}
        <p className="flex items-center gap-2 px-2 pt-2 pb-1 text-xs font-semibold tracking-wide text-[#949ba4] uppercase">
          <span className="truncate">{query ? `Results for “${query}”` : source ? "Posts" : "Newest posts"}</span>
          {query && (
            <button
              onClick={onClearSearch}
              className="ml-auto flex shrink-0 items-center gap-0.5 font-normal tracking-normal normal-case hover:text-white"
            >
              <X size={12} /> Clear
            </button>
          )}
        </p>
        {!loading && posts.length === 0 && (
          <p className="px-2 py-4 text-sm text-[#949ba4]">{query ? "Nothing matches that search." : "No posts yet."}</p>
        )}
        {posts.map((post) => {
          const postSource = sourcesByHandle.get(post.source);
          return (
            <button
              key={post.id}
              onClick={() => onSelect(post)}
              className={`mb-0.5 w-full rounded-md px-2 py-2 text-left ${
                selectedId === post.id ? "bg-[#404249] text-white" : "text-[#949ba4] hover:bg-[#35373c] hover:text-[#dbdee1]"
              }`}
            >
              <span className="line-clamp-2 text-sm leading-snug">{post.title}</span>
              <span className="mt-1 flex items-center gap-1.5 text-xs text-[#80848e]">
                {!source && postSource && (
                  <>
                    <SourceIcon source={postSource} className="h-4 w-4 rounded-full" />
                    <span className="truncate">{postSource.name}</span>
                    <span>·</span>
                  </>
                )}
                <span className="shrink-0">{formatDate(post.published_at)}</span>
              </span>
            </button>
          );
        })}
        {loading && <p className="px-2 py-4 text-sm text-[#949ba4]">Loading…</p>}
        <div ref={sentinel} />
      </div>
    </aside>
  );
}
