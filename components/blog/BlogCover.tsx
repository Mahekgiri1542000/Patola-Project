/* Shared by the blog list and post pages. */

export const dateIn = (lang: string, d: Date) => {
  try {
    return new Intl.DateTimeFormat(lang.includes("-") ? lang : `${lang}-IN`, { day: "numeric", month: "long", year: "numeric" }).format(d);
  } catch {
    return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric" }).format(d);
  }
};

/** Cover image, or a woven diamond pattern when a post has none. */
export function Cover({ src, alt, className = "" }: { src: string | null; alt: string; className?: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} loading="lazy" className={`h-full w-full object-cover ${className}`} />
  ) : (
    <div className={`grid h-full w-full place-items-center bg-maroon ${className}`} aria-hidden>
      <svg viewBox="0 0 120 120" className="h-1/2 w-1/2 opacity-80">
        <path d="M60 6 114 60 60 114 6 60Z" fill="none" stroke="var(--color-marigold)" strokeWidth="2" />
        <path d="M60 30 90 60 60 90 30 60Z" fill="var(--color-marigold)" opacity=".85" />
        <path d="M60 50 70 60 60 70 50 60Z" fill="var(--color-ivory)" />
      </svg>
    </div>
  );
}
