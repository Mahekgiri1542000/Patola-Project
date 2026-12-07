const STYLES: Record<string, string> = {
  PENDING: "bg-marigold-soft text-[#7a5300]",
  CONFIRMED: "bg-teal-soft text-teal",
  SHIPPED: "bg-[#e6ebf7] text-[#2c3e7a]",
  DELIVERED: "bg-[#e3f1e6] text-[#1f6b35]",
  CANCELLED: "bg-[#ece7e3] text-muted line-through",
  UNPAID: "bg-[#f8e6e4] text-[#7d1b1b]",
  PAID: "bg-[#e3f1e6] text-[#1f6b35]",
  REFUNDED: "bg-[#ece7e3] text-muted",
  PARTLY_REFUNDED: "bg-[#e6ebf7] text-[#2c3e7a]",
  REQUESTED: "bg-marigold-soft text-[#7a5300]",
  APPROVED: "bg-teal-soft text-teal",
  RECEIVED: "bg-[#e6ebf7] text-[#2c3e7a]",
  REJECTED: "bg-[#f8e6e4] text-[#7d1b1b]",
  ACTIVE: "bg-[#e3f1e6] text-[#1f6b35]",
  PAUSED: "bg-[#ece7e3] text-muted",
  EXPIRED: "bg-[#ece7e3] text-muted",
  SCHEDULED: "bg-[#e6ebf7] text-[#2c3e7a]",
  "USED UP": "bg-[#ece7e3] text-muted",
};

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  return (
    <span className={`status-badge inline-flex items-center gap-1.5 px-2 py-1 font-mono text-[10px] tracking-[0.1em] uppercase ${STYLES[status] ?? "bg-sand"}`}>
      <span className="h-1 w-1 rounded-full bg-current" aria-hidden />
      {label ?? status.toLowerCase().replace(/_/g, " ")}
    </span>
  );
}
