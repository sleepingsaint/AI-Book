import type { Source, Topic } from "../api";
import { routeHash } from "../routes";
import SourceIcon from "./SourceIcon";

interface Props {
  topics: Topic[];
  sourcesByHandle: Map<string, Source>;
}

export default function TopicGrid({ topics, sourcesByHandle }: Props) {
  return (
    <main className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-6xl px-8 py-8">
        <h1 className="text-2xl font-bold text-white">Topics</h1>
        <p className="mt-1 mb-6 text-sm text-[#949ba4]">What AI blogs are writing about, across every blog on AI-Book.</p>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4">
          {topics.map((topic) => (
            <a
              key={topic.slug}
              href={routeHash({ section: "topics", key: topic.slug })}
              className="flex flex-col gap-3 rounded-lg border border-[#3f4147] bg-[#2b2d31] p-4 text-left transition-colors hover:border-[#5865f2] hover:bg-[#35373c]"
            >
              <span className="text-base font-semibold text-white">{topic.name}</span>
              <span className="line-clamp-3 text-sm text-[#b5bac1]">{topic.description}</span>
              <span className="mt-auto flex items-center gap-3">
                <span className="flex -space-x-2">
                  {topic.top_blogs.map((handle) => {
                    const source = sourcesByHandle.get(handle);
                    return source ? (
                      <span key={handle} title={source.name} className="rounded-full ring-2 ring-[#2b2d31]">
                        <SourceIcon source={source} className="h-7 w-7 rounded-full" />
                      </span>
                    ) : null;
                  })}
                </span>
                <span className="text-xs text-[#949ba4]">
                  <span className="font-semibold text-[#dbdee1]">{topic.blog_count}</span> {topic.blog_count === 1 ? "blog" : "blogs"} ·{" "}
                  <span className="font-semibold text-[#dbdee1]">{topic.post_count}</span> posts
                </span>
              </span>
            </a>
          ))}
        </div>
      </div>
    </main>
  );
}
