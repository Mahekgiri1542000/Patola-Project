"use client";

import { useState } from "react";

type Point = { date: string; revenue: number; orders: number };

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const compact = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });
const day = (d: string) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

const MAROON = "#7a1a22";

/**
 * Daily revenue as an area: one series in brand maroon, so the card title names it and there is no legend.
 * Hover anywhere on the plot for a crosshair and the day's revenue and order count.
 */
export function RevenueChart({ data }: { data: Point[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 800, H = 260, padL = 52, padR = 12, padB = 26, padT = 14;
  const innerW = W - padL - padR, innerH = H - padB - padT;
  const max = Math.max(1, ...data.map((d) => d.revenue));
  const step = Math.pow(10, Math.floor(Math.log10(max))) / 2;
  const top = Math.ceil(max / step) * step;
  const n = data.length;
  const x = (i: number) => padL + (n === 1 ? innerW / 2 : (i / (n - 1)) * innerW);
  const y = (v: number) => padT + innerH - (v / top) * innerH;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * top);

  const line = data.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(d.revenue).toFixed(1)}`).join(" ");
  const area = `${line} L${x(n - 1)} ${padT + innerH} L${x(0)} ${padT + innerH} Z`;
  const labelEvery = Math.ceil(n / 6);

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.round(((px - padL) / innerW) * (n - 1));
    setHover(Math.max(0, Math.min(n - 1, i)));
  };

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full touch-none select-none"
        role="img"
        aria-label={`Daily revenue, last ${n} days`}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
      >
        <defs>
          <linearGradient id="rev-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={MAROON} stopOpacity="0.22" />
            <stop offset="100%" stopColor={MAROON} stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} stroke="#e8dcc8" strokeWidth="1" strokeDasharray={t === 0 ? undefined : "3 4"} />
            <text x={padL - 10} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#6e645a">{t === 0 ? "0" : `₹${compact.format(t)}`}</text>
          </g>
        ))}
        {data.map((d, i) =>
          i % labelEvery === 0 || i === n - 1 ? (
            <text key={d.date} x={x(i)} y={H - 6} textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"} fontSize="11" fill="#6e645a">
              {day(d.date)}
            </text>
          ) : null,
        )}
        <path d={area} fill="url(#rev-fill)" className="adm-area" />
        <path d={line} fill="none" stroke={MAROON} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" pathLength={1} className="adm-line" />
        {hover !== null && (
          <g pointerEvents="none">
            <line x1={x(hover)} x2={x(hover)} y1={padT} y2={padT + innerH} stroke="#17120f" strokeOpacity="0.25" strokeWidth="1" />
            <circle cx={x(hover)} cy={y(data[hover].revenue)} r="5" fill={MAROON} stroke="#fffdf8" strokeWidth="2" />
          </g>
        )}
      </svg>
      {hover !== null && (
        <div
          className="pointer-events-none absolute top-0 z-10 rounded-xl border border-line bg-paper px-3 py-2 text-xs shadow-[0_12px_30px_-12px_rgb(23_18_15/0.35)]"
          style={{
            left: `${(x(hover) / W) * 100}%`,
            transform: `translateX(${hover > n * 0.7 ? "calc(-100% - 12px)" : "12px"})`,
          }}
        >
          <p className="text-muted">{day(data[hover].date)}</p>
          <p className="mt-0.5 text-[15px] font-semibold tabular-nums">{inr.format(data[hover].revenue)}</p>
          <p className="text-muted">{data[hover].orders} {data[hover].orders === 1 ? "order" : "orders"}</p>
        </div>
      )}
      <table className="sr-only">
        <caption>Daily revenue</caption>
        <thead><tr><th>Date</th><th>Revenue</th><th>Orders</th></tr></thead>
        <tbody>{data.map((d) => <tr key={d.date}><td>{d.date}</td><td>{d.revenue}</td><td>{d.orders}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

/** A tiny trend line for a KPI tile. Decorative: the tile's number and change carry the meaning. */
export function Sparkline({ values, className = "" }: { values: number[]; className?: string }) {
  const W = 120, H = 36;
  const max = Math.max(1, ...values);
  const n = values.length;
  const pts = values.map((v, i) => [(i / Math.max(1, n - 1)) * W, H - 3 - (v / max) * (H - 6)] as const);
  const line = pts.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)} ${py.toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} preserveAspectRatio="none" aria-hidden>
      <path d={`${line} L${W} ${H} L0 ${H} Z`} fill={MAROON} fillOpacity="0.08" />
      <path d={line} fill="none" stroke={MAROON} strokeWidth="1.6" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
