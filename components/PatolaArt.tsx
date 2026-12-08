// Generated double-ikat style artwork, shown when a product has no photo yet.
import { useId } from "react";

const PALETTES = [
  ["#6b0f1a", "#e0a526", "#faf5ec", "#0f5257"], // maroon & marigold
  ["#0f5257", "#c97a7e", "#faf5ec", "#e0a526"], // peacock & rose
  ["#1e1a17", "#b3202c", "#faf5ec", "#e0a526"], // classic black-red
  ["#2c3e7a", "#e0a526", "#faf5ec", "#c0392b"], // indigo & mustard
  ["#8c1d5a", "#2e7d4f", "#fbe9c8", "#e0a526"], // rani pink & green
  ["#3d5a1e", "#d9822b", "#faf5ec", "#6b0f1a"], // mehendi & saffron
];

// Colour words in product names and the admin "Colour" field, matched in the order they appear:
// the first is the ground of the cloth, the second the motif, the third the small accent.
const COLOURS: [RegExp, string][] = [
  [/maroon|wine|burgundy/, "#6b0f1a"],
  [/peacock|teal/, "#0f5257"],
  [/indigo|navy/, "#2c3e7a"],
  [/rani|magenta|pink/, "#b8205f"],
  [/mehendi|olive/, "#55661f"],
  [/mustard/, "#c8961c"],
  [/marigold|yellow|haldi/, "#e3a21a"],
  [/saffron|orange/, "#d9732b"],
  [/\bgold/, "#d4a640"],
  [/black/, "#1e1a17"],
  [/\bred\b|\blal\b/, "#b3202c"],
  [/green/, "#2e7d4f"],
  [/blue/, "#1f5f9e"],
  [/purple|violet/, "#5b2a6e"],
  [/ivory|white|cream|off-white/, "#faf5ec"],
];
const LIGHT = new Set(["#faf5ec", "#e3a21a", "#d4a640", "#c8961c"]);

/** The colours named in a text, in order, without repeats. */
function coloursIn(text: string) {
  const s = text.toLowerCase();
  return COLOURS.map(([re, hex]) => ({ hex, at: s.search(re) }))
    .filter((c) => c.at >= 0)
    .sort((a, b) => a.at - b.at)
    .map((c) => c.hex)
    .filter((hex, i, all) => all.indexOf(hex) === i);
}

/** A palette [ground, motif, light, accent] that matches the colours a product is sold as. */
export function paletteFromText(text?: string | null): string[] | null {
  const found = text ? coloursIn(text) : [];
  if (!found.length) return null;
  const [ground, motif, extra] = found;
  const light = LIGHT.has(ground) ? "#6b0f1a" : "#faf5ec";
  return [ground, motif && motif !== light ? motif : LIGHT.has(ground) ? "#6b0f1a" : "#e0a526", light, extra ?? (LIGHT.has(ground) ? "#0f5257" : "#e0a526")];
}

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function PatolaArt({
  seed,
  label,
  className = "",
  style,
  palette,
  colors,
  alt = false,
}: {
  seed: string;
  /** Words naming the cloth's colours ("Maroon & gold"); wins over `palette` and the seed. */
  colors?: string | null;
  /** The reverse side: ground and motif colours swapped (the second picture on product cards). */
  alt?: boolean;
  /** Force a colour palette (0 maroon & marigold, 1 peacock & rose, 2 black-red, 3 indigo, 4 rani pink, 5 mehendi) */
  palette?: number;
  label?: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const h = hash(seed);
  const chosen = paletteFromText(colors) ?? PALETTES[(palette ?? h) % PALETTES.length];
  const [bg, a, light, accent] = alt ? [chosen[1], chosen[0], chosen[2], chosen[3]] : chosen;
  // Unique per instance: the same product can appear twice on a page (e.g. menu + grid),
  // and a duplicate id would make one copy point at the other's (possibly hidden) pattern.
  const id = `p${h}-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const size = 36 + (h % 3) * 6;
  const m = size / 2;
  return (
    <svg viewBox="0 0 300 400" className={className} style={style} role="img" aria-label={label ?? "Patola pattern"} preserveAspectRatio="xMidYMid slice">
      <defs>
        <pattern id={id} width={size} height={size} patternUnits="userSpaceOnUse">
          <rect width={size} height={size} fill={bg} />
          <path d={`M${m} 2 L${size - 2} ${m} L${m} ${size - 2} L2 ${m} Z`} fill="none" stroke={a} strokeWidth="3" strokeDasharray="4 2" />
          <path d={`M${m} ${m - 7} L${m + 7} ${m} L${m} ${m + 7} L${m - 7} ${m} Z`} fill={light} />
          <rect x={m - 2} y={m - 2} width="4" height="4" fill={accent} />
          <rect x="0" y="0" width="3" height="3" fill={light} />
        </pattern>
      </defs>
      <rect width="300" height="400" fill={`url(#${id})`} />
      {/* pallu borders */}
      <rect y="0" width="300" height="26" fill={a} />
      <rect y="26" width="300" height="6" fill={light} />
      <rect y="368" width="300" height="6" fill={light} />
      <rect y="374" width="300" height="26" fill={a} />
      {Array.from({ length: 15 }).map((_, i) => (
        <g key={i}>
          <path d={`M${i * 20 + 10} 5 l8 8 l-8 8 l-8 -8z`} fill={bg} />
          <path d={`M${i * 20 + 10} 379 l8 8 l-8 8 l-8 -8z`} fill={bg} />
        </g>
      ))}
    </svg>
  );
}

/** `seed` should be stable (the slug): the name is translated, and the drawn pattern must not change with the language. */
/** Without a photo, the drawn pattern takes its colours from `color` (the product's colour field), else from the name. */
export function ProductImage({ src, name, seed, color, className = "" }: { src?: string; name: string; seed?: string; color?: string | null; className?: string }) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={name} className={`object-cover ${className}`} loading="lazy" />;
  }
  return <PatolaArt seed={seed ?? name} colors={paletteFromText(color) ? color : `${seed ?? ""} ${name}`} label={name} className={className} />;
}
