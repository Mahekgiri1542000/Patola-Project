// A round seal with text running around its edge that turns slowly.
export function RotatingBadge({ text, className = "" }: { text: string; className?: string }) {
  return (
    <div className={`grid aspect-square place-items-center rounded-full bg-marigold text-ink ${className || "relative"}`} aria-hidden>
      <svg viewBox="0 0 200 200" className="absolute inset-0 h-full w-full animate-[spin-slow_22s_linear_infinite] motion-reduce:animate-none">
        <defs>
          <path id="badge-circle" d="M100,100 m-74,0 a74,74 0 1,1 148,0 a74,74 0 1,1 -148,0" />
        </defs>
        <text className="fill-current font-mono text-[13.5px] tracking-[0.32em] uppercase">
          <textPath href="#badge-circle" startOffset="0">{text}</textPath>
        </text>
      </svg>
      <svg viewBox="0 0 30 30" className="h-[26%] w-[26%]">
        <path d="M15 1 29 15 15 29 1 15Z" fill="none" stroke="currentColor" strokeWidth="1.4" />
        <path d="M15 7.5 22.5 15 15 22.5 7.5 15Z" fill="var(--color-maroon)" />
        <path d="M15 12.5 17.5 15 15 17.5 12.5 15Z" fill="currentColor" />
      </svg>
    </div>
  );
}
