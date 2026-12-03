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
}: {
  seed: string;
  /** Force a colour palette (0 maroon & marigold, 1 peacock & rose, 2 black-red, 3 indigo, 4 rani pink, 5 mehendi) */
  palette?: number;
  label?: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const h = hash(seed);
  const [bg, a, light, accent] = PALETTES[(palette ?? h) % PALETTES.length];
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
export function ProductImage({ src, name, seed, className = "" }: { src?: string; name: string; seed?: string; className?: string }) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={name} className={`object-cover ${className}`} loading="lazy" />;
  }
  return <PatolaArt seed={seed ?? name} label={name} className={className} />;
}
