import { useState, type FormEvent } from "react";
import { Hash, Newspaper, Plus, Search, X } from "lucide-react";

interface Props {
  section: "blogs" | "topics";
  query: string;
  scope: string | null;
  onSearch: (query: string) => void;
}

export default function NavBar({ section, query, scope, onSearch }: Props) {
  const [draft, setDraft] = useState(query);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (draft.trim()) onSearch(draft.trim());
  };
  const clear = () => {
    setDraft("");
    if (query) onSearch("");
  };

  const tab = (active: boolean) =>
    `flex h-full items-center gap-2 border-b-2 px-3 text-sm font-medium ${
      active ? "border-[#5865f2] text-white" : "border-transparent text-[#949ba4] hover:text-[#dbdee1]"
    }`;

  return (
    <header className="flex h-12 shrink-0 items-center gap-6 border-b border-[#1f2023] bg-[#1e1f22] px-4">
      <a href="#/blogs" className="font-bold tracking-tight text-white">
        AI-Book
      </a>
      <nav className="flex h-full items-center">
        <a href="#/blogs" className={tab(section === "blogs")}>
          <Newspaper size={16} /> Blogs
        </a>
        <a href="#/topics" className={tab(section === "topics")}>
          <Hash size={16} /> Topics
        </a>
      </nav>
      <form onSubmit={submit} role="search" className="mx-auto flex w-full max-w-md items-center gap-2 rounded-md bg-[#313338] px-3 py-1.5">
        <Search size={15} className="shrink-0 text-[#949ba4]" />
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={200}
          placeholder={`Search ${scope ?? "all blogs"}`}
          className="min-w-0 flex-1 bg-transparent text-sm text-[#dbdee1] outline-none placeholder:text-[#6d6f78]"
        />
        {(draft || query) && (
          <button type="button" onClick={clear} title="Clear search" className="text-[#949ba4] hover:text-white">
            <X size={15} />
          </button>
        )}
      </form>
      <a
        href="#/submit"
        className="flex shrink-0 items-center gap-1.5 rounded-md bg-[#23a55a] px-3 py-1.5 text-sm font-medium text-white hover:bg-[#1a8a4a]"
      >
        <Plus size={16} /> Submit your blog
      </a>
    </header>
  );
}
