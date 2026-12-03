import Link from "next/link";
import { PatolaArt } from "@/components/PatolaArt";

type Item = { slug: string; name: string; count: number; description: string | null };

// A numbered index of collections. On hover the row fills with a dark ikat panel
// that wipes up from below, a preview grows in beside the number and pushes the
// name along, and the text turns ivory. Nothing floats over the list.
export function CollectionIndex({ items }: { items: Item[] }) {
  const ease = "ease-[var(--ease-out-expo)]";
  return (
    <ul className="border-t border-ink/15">
      {items.map((c, i) => (
        <li key={c.slug} className="border-b border-ink/15" data-reveal data-delay={String(i * 0.06)}>
          <Link href={`/shop?category=${c.slug}`} className="group relative isolate block overflow-hidden" data-cursor="link">
            {/* Fill: wipes up from the bottom edge */}
            <span
              className={`absolute inset-0 -z-10 bg-maroon-dark [clip-path:inset(100%_0_0_0)] transition-[clip-path] duration-700 ${ease} group-hover:[clip-path:inset(0_0_0_0)] group-focus-visible:[clip-path:inset(0_0_0_0)]`}
              aria-hidden
            >
              <PatolaArt seed={c.slug} className="absolute inset-0 h-full w-full opacity-[0.12]" />
            </span>

            <span className="grid grid-cols-[auto_1fr_auto] items-center gap-4 px-2 py-6 md:grid-cols-[56px_minmax(0,1.2fr)_minmax(0,0.8fr)_auto] md:gap-8 md:px-5 md:py-8">
              <span className={`font-mono text-xs text-muted transition-colors duration-500 group-hover:text-marigold`}>
                {String(i + 1).padStart(2, "0")}
              </span>

              <span className="flex min-w-0 items-center">
                {/* Preview: always shown on touch screens, grows in on hover with a mouse */}
                <span
                  className={`mr-4 block h-16 w-12 shrink-0 overflow-hidden transition-[width,margin,opacity] duration-700 ${ease} md:mr-0 md:h-[clamp(4.5rem,7vw,7rem)] md:w-0 md:opacity-0 md:group-hover:mr-6 md:group-hover:w-[clamp(3.5rem,5.5vw,5.5rem)] md:group-hover:opacity-100`}
                  aria-hidden
                >
                  <PatolaArt
                    seed={c.slug}
                    className={`h-full w-[clamp(3.5rem,5.5vw,5.5rem)] max-w-none scale-125 transition-transform duration-1000 ${ease} group-hover:scale-100`}
                  />
                </span>
                <span
                  className={`truncate font-display text-[clamp(2.2rem,5.2vw,5.5rem)] leading-[1.05] transition-colors duration-700 ${ease} group-hover:text-ivory group-hover:italic`}
                >
                  {c.name}
                </span>
              </span>

              <span className="hidden max-w-xs text-sm text-muted transition-colors duration-500 group-hover:text-ivory/70 md:block">
                {c.description}
              </span>

              <span className="flex items-center gap-3 font-mono text-[11px] tracking-[0.14em] text-muted uppercase transition-colors duration-500 group-hover:text-ivory">
                <span className="hidden sm:inline">
                  {c.count} {c.count === 1 ? "piece" : "pieces"}
                </span>
                <span className="relative grid h-9 w-9 place-items-center overflow-hidden rounded-full border border-current">
                  <span className={`transition-transform duration-500 ${ease} group-hover:translate-x-9`}>→</span>
                  <span className={`absolute -translate-x-9 transition-transform duration-500 ${ease} group-hover:translate-x-0`}>→</span>
                </span>
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
