import { useState, type ReactNode } from "react";
import { ChevronDown, ChevronRight, ChevronsLeft, ChevronsRight, ExternalLink, Newspaper } from "lucide-react";
import { safeUrl, type Source } from "../api";
import SourceIcon from "./SourceIcon";

const SECTIONS = [
  { category: "lab", label: "Labs", short: "Labs" },
  { category: "academia", label: "Academia", short: "Acad" },
  { category: "people", label: "People", short: "People" },
  { category: "engineering", label: "Engineering", short: "Eng" },
  { category: "news", label: "News & tutorials", short: "News" },
  { category: null, label: "Other", short: "Other" },
];

interface Props {
  sources: Source[];
  selected: string | null | undefined;
  onSelect: (handle: string | null) => void;
}

export default function ServerRail({ sources, selected, onSelect }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [folded, setFolded] = useState<Set<string | null>>(new Set());

  const toggle = (category: string | null) => {
    const next = new Set(folded);
    if (next.has(category)) next.delete(category);
    else next.add(category);
    setFolded(next);
  };

  return (
    <nav
      className={`${expanded ? "w-64" : "w-[72px]"} flex shrink-0 flex-col gap-2 overflow-x-hidden overflow-y-auto bg-[#1e1f22] py-3 transition-[width] duration-200`}
    >
      <RailItem label="All blogs" active={selected === null} expanded={expanded} onClick={() => onSelect(null)}>
        <span className="flex h-12 w-12 items-center justify-center bg-[#5865f2] text-white">
          <Newspaper size={22} />
        </span>
      </RailItem>

      <button
        onClick={() => setExpanded(!expanded)}
        title={expanded ? "Collapse" : "Show names"}
        className="mx-3 flex h-8 items-center justify-center gap-2 rounded-md text-[#949ba4] hover:bg-[#2b2d31] hover:text-white"
      >
        {expanded ? <ChevronsLeft size={18} /> : <ChevronsRight size={18} />}
        {expanded && <span className="text-xs">Collapse</span>}
      </button>

      <div className="mx-auto h-0.5 w-8 shrink-0 rounded bg-[#35363c]" />

      {SECTIONS.map(({ category, label, short }) => {
        const members = sources.filter((source) => source.category === category);
        if (members.length === 0) return null;
        const isFolded = folded.has(category);
        return (
          <section key={category ?? "other"} className="flex flex-col gap-2">
            <button
              onClick={() => toggle(category)}
              title={expanded ? undefined : `${label} (${members.length})`}
              className={`mt-1 flex items-center gap-1 text-[10px] font-semibold tracking-wide text-[#949ba4] uppercase hover:text-white ${
                expanded ? "px-4" : "justify-center"
              }`}
            >
              {isFolded ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
              <span>{expanded ? label : short}</span>
              {expanded && <span className="ml-auto font-normal">{members.length}</span>}
            </button>
            {!isFolded &&
              members.map((source) => (
                <RailItem
                  key={source.handle}
                  label={source.name}
                  link={safeUrl(source.site_url)}
                  active={selected === source.handle}
                  expanded={expanded}
                  onClick={() => onSelect(source.handle)}
                >
                  <SourceIcon source={source} className="h-12 w-12" />
                </RailItem>
              ))}
          </section>
        );
      })}
    </nav>
  );
}

interface RailItemProps {
  label: string;
  link?: string;
  active: boolean;
  expanded: boolean;
  onClick: () => void;
  children: ReactNode;
}

function RailItem({ label, link, active, expanded, onClick, children }: RailItemProps) {
  return (
    <div className="group relative flex shrink-0 items-center pr-3">
      <span className={`absolute left-0 w-1 rounded-r bg-white transition-all ${active ? "h-10" : "h-0 group-hover:h-5"}`} />
      <button onClick={onClick} title={expanded ? undefined : label} className="ml-3 flex min-w-0 flex-1 items-center gap-3 text-left">
        <span className={`shrink-0 overflow-hidden transition-all ${active ? "rounded-2xl" : "rounded-3xl group-hover:rounded-2xl"}`}>
          {children}
        </span>
        {expanded && <span className={`truncate text-sm ${active ? "text-white" : "text-[#b5bac1]"}`}>{label}</span>}
      </button>
      {expanded && link && (
        <a href={link} target="_blank" rel="noopener noreferrer" title={`Open ${label}`} className="ml-1 text-[#949ba4] hover:text-white">
          <ExternalLink size={14} />
        </a>
      )}
    </div>
  );
}
