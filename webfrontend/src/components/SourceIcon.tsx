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
  const img = (zoom?: string) => (
    <img
      src={source.icon_url!}
      alt=""
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
      style={zoom ? { transform: zoom } : undefined}
      className={zoom ? "h-full w-full object-contain" : `bg-white object-contain ${className}`}
    />
  );
  // A tile inside a clear margin is zoomed so the margin, which shows our white backing as a ring, is cropped off.
  if (source.icon_inset > 0) {
    return <span className={`block overflow-hidden bg-white ${className}`}>{img(`scale(${1 / (1 - 2 * source.icon_inset)})`)}</span>;
  }
  return img();
}
