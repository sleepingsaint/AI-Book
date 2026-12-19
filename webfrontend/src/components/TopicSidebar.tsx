import { LayoutGrid } from "lucide-react";
import type { Topic } from "../api";
import { routeHash } from "../routes";

export default function TopicSidebar({ topics, selected }: { topics: Topic[]; selected: string | null }) {
  const item = (active: boolean) =>
    `flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm ${
      active ? "bg-[#404249] text-white" : "text-[#949ba4] hover:bg-[#35373c] hover:text-[#dbdee1]"
    }`;

  return (
    <nav className="flex w-60 shrink-0 flex-col overflow-y-auto bg-[#1e1f22] p-2">
      <a href="#/topics" className={item(selected === null)}>
        <LayoutGrid size={16} /> All topics
      </a>
      <p className="mt-4 mb-1 px-2.5 text-[11px] font-semibold tracking-wide text-[#80848e] uppercase">Topics</p>
      {topics.map((topic) => (
        <a
          key={topic.slug}
          href={routeHash({ section: "topics", key: topic.slug })}
          title={topic.description}
          className={item(topic.slug === selected)}
        >
          <span className="truncate">{topic.name}</span>
          <span className="ml-auto text-xs text-[#80848e]">{topic.post_count}</span>
        </a>
      ))}
    </nav>
  );
}
