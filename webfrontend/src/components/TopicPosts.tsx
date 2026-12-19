import { ChevronRight } from "lucide-react";
import { formatDate, type Post, type Source, type Topic } from "../api";
import SourceIcon from "./SourceIcon";

interface Props {
  topic: Topic | undefined;
  posts: Post[];
  loading: boolean;
  sourcesByHandle: Map<string, Source>;
  selectedId: number | undefined;
  onSelect: (post: Post) => void;
}

export default function TopicPosts({ topic, posts, loading, sourcesByHandle, selectedId, onSelect }: Props) {
  return (
    <section className="flex w-[400px] shrink-0 flex-col border-r border-[#1f2023] bg-[#2b2d31]">
      <header className="shrink-0 border-b border-[#1f2023] px-5 pt-4 pb-4">
        <nav className="flex items-center gap-1 text-xs text-[#949ba4]">
          <a href="#/topics" className="hover:text-white hover:underline">
            Topics
          </a>
          <ChevronRight size={12} />
          <span className="truncate text-[#dbdee1]">{topic?.name}</span>
        </nav>
        {topic && (
          <>
            <h1 className="mt-3 text-xl font-bold text-white">{topic.name}</h1>
            <p className="mt-1 text-sm text-[#b5bac1]">{topic.description}</p>
            <div className="mt-3 flex items-center gap-3">
              <span className="flex -space-x-2">
                {topic.top_blogs.map((handle) => {
                  const source = sourcesByHandle.get(handle);
                  return source ? (
                    <span key={handle} title={source.name} className="rounded-full ring-2 ring-[#2b2d31]">
                      <SourceIcon source={source} className="h-6 w-6 rounded-full" />
                    </span>
                  ) : null;
                })}
              </span>
              <span className="text-xs text-[#949ba4]">
                {topic.blog_count} blogs · {topic.post_count} posts
                {topic.post_count > posts.length && posts.length > 0 ? ` · the ${posts.length} closest, newest first` : " · newest first"}
              </span>
            </div>
          </>
        )}
      </header>

      <ul className="flex-1 overflow-y-auto p-2">
        {loading && posts.length === 0 && <li className="px-3 py-4 text-sm text-[#949ba4]">Loading…</li>}
        {!loading && posts.length === 0 && <li className="px-3 py-4 text-sm text-[#949ba4]">No posts on this topic yet.</li>}
        {posts.map((item) => {
          const source = sourcesByHandle.get(item.source);
          return (
            <li key={item.id}>
              <button
                onClick={() => onSelect(item)}
                className={`mb-1 w-full rounded-md px-3 py-2.5 text-left ${selectedId === item.id ? "bg-[#404249]" : "hover:bg-[#35373c]"}`}
              >
                <span className="block text-[15px] leading-snug text-[#f2f3f5]">{item.title}</span>
                {item.summary && <span className="mt-1 line-clamp-2 block text-xs leading-relaxed text-[#949ba4]">{item.summary}</span>}
                <span className="mt-1.5 flex items-center gap-1.5 text-xs text-[#80848e]">
                  {source && <SourceIcon source={source} className="h-4 w-4 shrink-0 rounded-full" />}
                  <span className="truncate">{source?.name ?? item.source}</span>
                  <span className="ml-auto shrink-0 pl-2">{formatDate(item.published_at)}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
