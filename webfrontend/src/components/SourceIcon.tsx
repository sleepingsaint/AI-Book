import { useState } from "react";
import type { Source } from "../api";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("");

export default function SourceIcon({ source, className = "" }: { source: Source; className?: string }) {
  const [broken, setBroken] = useState(false);

  if (!source.icon_url || broken) {
    return (
      <span className={`flex items-center justify-center bg-[#313338] text-xs font-semibold text-[#dbdee1] ${className}`}>
        {initials(source.name)}
      </span>
    );
  }
  return (
    <img
      src={source.icon_url}
      alt=""
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
      className={`bg-white object-contain ${className}`}
    />
  );
}
