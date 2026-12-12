"use client";
import { useState } from "react";

export default function Avatar({ src, fallback, name, size = 32, className = "" }:
  { src?: string | null; fallback?: string | null; name: string; size?: number; className?: string }) {
  const list = [src, fallback].filter(Boolean) as string[];
  const [i, setI] = useState(0);
  const initials = name.replace(/[^\p{L}\p{N} ]/gu, "").trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "?";
  const style = { width: size, height: size, minWidth: size };
  if (i >= list.length)
    return (
      <span style={{ ...style, fontSize: size * 0.38 }} className={`inline-flex items-center justify-center rounded-full bg-line font-bold text-mute ${className}`}>
        {initials}
      </span>
    );
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={list[i]} alt={name} style={style} className={`rounded-full object-cover ${className}`} referrerPolicy="no-referrer"
      loading="lazy" onError={() => setI(i + 1)} />
  );
}
