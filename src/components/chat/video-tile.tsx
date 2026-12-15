"use client";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

export function VideoTile({
  stream,
  muted = false,
  mirrored = false,
  className,
  label,
}: {
  stream: MediaStream | null;
  muted?: boolean;
  mirrored?: boolean;
  className?: string;
  label: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.srcObject !== stream) el.srcObject = stream;
    if (stream) el.play().catch(() => {});
  }, [stream]);
  return (
    <video
      ref={ref}
      aria-label={label}
      autoPlay
      playsInline
      muted={muted}
      className={cn("h-full w-full bg-black object-cover", mirrored && "-scale-x-100", className)}
    />
  );
}
