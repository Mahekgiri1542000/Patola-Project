"use client";

import { useState } from "react";

type Point = { date: string; revenue: number; orders: number };

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const compact = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });
const day = (d: string) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

/** Single-series daily revenue bars. One hue (brand maroon), so no legend: the title names it. */
export function RevenueChart({ data }: { data: Point[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 760, H = 240, padL = 48, padB = 24, padT = 12;
  const innerW = W - padL - 8, innerH = H - padB - padT;
  const max = Math.max(1, ...data.map((d) => d.revenue));
  const nice = Math.pow(10, Math.floor(Math.log10(max))) / 2;
  const top = Math.ceil(max / nice) * nice;
  const slot = innerW / data.length;
  const barW = Math.max(2, slot - 2); // 2px gap between bars
  const ticks = [0, 0.5, 1].map((t) => t * top);
  const y = (v: number) => padT + innerH - (v / top) * innerH;

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Daily revenue, last 30 days" onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={W - 8} y1={y(t)} y2={y(t)} stroke="#e6d9c4" strokeWidth="1" />
            <text x={padL - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#6f655c">{t === 0 ? "0" : `₹${compact.format(t)}`}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const x = padL + i * slot + 1;
          const h = (d.revenue / top) * innerH;
          const r = Math.min(4, barW / 2, h);
          const base = padT + innerH;
          return (
            <g key={d.date} onMouseEnter={() => setHover(i)}>
              {/* hit target: full column, bigger than the bar */}
              <rect x={padL + i * slot} y={padT} width={slot} height={innerH} fill="transparent" />
              {h > 0 && (
                <path
                  d={`M${x} ${base} V${base - h + r} Q${x} ${base - h} ${x + r} ${base - h} H${x + barW - r} Q${x + barW} ${base - h} ${x + barW} ${base - h + r} V${base} Z`}
                  fill={hover === null || hover === i ? "#6b0f1a" : "#6b0f1a59"}
                />
              )}
              {(i === data.length - 1 || (i % 7 === 0 && data.length - 1 - i >= 4)) && (
                <text x={x + barW / 2} y={H - 6} textAnchor="middle" fontSize="11" fill="#6f655c">{day(d.date)}</text>
              )}
            </g>
          );
        })}
      </svg>
      {hover !== null && (
        <div
          className="pointer-events-none absolute -translate-x-1/2 border border-line bg-paper px-3 py-2 font-mono text-xs shadow-lg"
          style={{ left: `${((padL + hover * slot + slot / 2) / W) * 100}%`, top: 0 }}
        >
          <p className="font-medium">{day(data[hover].date)}</p>
          <p>{inr.format(data[hover].revenue)} · {data[hover].orders} {data[hover].orders === 1 ? "order" : "orders"}</p>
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
