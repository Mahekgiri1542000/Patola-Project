import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { SHIPMENT_LABELS, formatDateTime, formatINR } from "@/lib/format";
import { StatusBadge } from "@/components/StatusBadge";
import { OrderStatusForm } from "@/components/admin/OrderStatusForm";
import { ShipmentEventForm, ShipmentForm } from "@/components/admin/ShipmentForms";
import { ReturnUpdateForm } from "@/components/admin/ReturnUpdateForm";
import { deleteShipmentEvent } from "../../actions";
import { requirePermission } from "@/lib/auth";
import { countryName } from "@/lib/shipping-rates";
import { PAY_LABEL } from "@/lib/payments";

export const metadata = { title: "Order" };

export default async function AdminOrder({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("orders");
  const { id } = await params;
  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      items: { include: { product: { select: { id: true, stock: true } } } },
      user: { select: { id: true, email: true, createdAt: true, _count: { select: { orders: true } } } },
      shipmentEvents: { orderBy: { occurredAt: "desc" } },
      returns: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!order) notFound();

  return (
    <div className="space-y-6">
      <Link href="/admin/orders" className="text-sm text-muted hover:text-maroon">← Orders</Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-4xl text-maroon">{order.orderNumber}</h1>
        <StatusBadge status={order.status} />
        <StatusBadge status={order.paymentStatus} />
      </div>
      <p className="text-sm text-muted">Placed {formatDateTime(order.createdAt)} · updated {formatDateTime(order.updatedAt)}</p>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <section className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-sand/50 text-left text-xs tracking-wider text-muted uppercase">
                <tr><th className="p-3">Item</th><th className="p-3">SKU</th><th className="p-3 text-right">Price</th><th className="p-3 text-right">Qty</th><th className="p-3 text-right">Line total</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {order.items.map((i) => (
                  <tr key={i.id}>
                    <td className="p-3">{i.product ? <Link href={`/admin/products/${i.product.id}`} className="hover:text-maroon">{i.name}</Link> : i.name}</td>
                    <td className="p-3 text-muted">{i.sku}</td>
                    <td className="p-3 text-right tabular-nums">{formatINR(i.price)}</td>
                    <td className="p-3 text-right tabular-nums">{i.quantity}</td>
                    <td className="p-3 text-right font-medium tabular-nums">{formatINR(i.price * i.quantity)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="text-sm">
                <tr><td colSpan={4} className="p-3 text-right text-muted">Subtotal</td><td className="p-3 text-right tabular-nums">{formatINR(order.subtotal)}</td></tr>
                {order.discount > 0 && (
                  <tr>
                    <td colSpan={4} className="p-3 text-right text-muted">
                      Coupon {order.couponId ? <Link href={`/admin/coupons/${order.couponId}`} className="font-mono text-teal underline">{order.couponCode}</Link> : <span className="font-mono">{order.couponCode}</span>}
                    </td>
                    <td className="p-3 text-right text-teal tabular-nums">−{formatINR(order.discount)}</td>
                  </tr>
                )}
                {order.offerDiscount > 0 && (
                  <tr>
                    <td colSpan={4} className="p-3 text-right text-muted">
                      Offer {order.offerId ? <Link href={`/admin/offers/${order.offerId}`} className="text-teal underline">{order.offerName}</Link> : order.offerName}
                    </td>
                    <td className="p-3 text-right text-teal tabular-nums">−{formatINR(order.offerDiscount)}</td>
                  </tr>
                )}
                <tr><td colSpan={4} className="p-3 text-right text-muted">Shipping</td><td className="p-3 text-right tabular-nums">{order.shipping ? formatINR(order.shipping) : "Free"}</td></tr>
                <tr className="font-semibold"><td colSpan={4} className="p-3 text-right">Total</td><td className="p-3 text-right tabular-nums">{formatINR(order.total)}</td></tr>
              </tfoot>
            </table>
          </section>
          {order.notes && <section className="card p-5 text-sm"><h2 className="mb-1 font-display text-lg text-maroon">Customer note</h2><p>{order.notes}</p></section>}

          {order.returns.length > 0 && (
            <section className="card space-y-5 p-5">
              <h2 className="font-display text-lg text-maroon">Returns &amp; refunds</h2>
              {order.returns.map((r) => (
                <div key={r.id} className="space-y-3 border-t border-line pt-4 first:border-0 first:pt-0">
                  <div className="flex flex-wrap items-center gap-3 text-sm">
                    <StatusBadge status={r.status} />
                    <span className="font-medium">{r.type === "CANCEL" ? "Cancellation" : "Return"}: {r.reason}</span>
                    <span className="text-xs text-muted">{formatDateTime(r.createdAt)}</span>
                  </div>
                  {r.details && <p className="bg-sand/40 p-3 text-sm">{r.details}</p>}
                  <ReturnUpdateForm key={`${r.status}-${r.restocked}-${r.refundAmount}`} r={r} orderTotal={order.total} />
                </div>
              ))}
            </section>
          )}

          <section className="card space-y-4 p-5">
            <h2 className="font-display text-lg text-maroon">Tracking timeline</h2>
            {order.shipmentEvents.length === 0 ? (
              <p className="text-sm text-muted">No tracking yet. Add the courier and AWB number to mark it shipped.</p>
            ) : (
              <ol className="divide-y divide-line text-sm">
                {order.shipmentEvents.map((e) => (
                  <li key={e.id} className="flex items-start justify-between gap-4 py-2.5">
                    <div>
                      <p className="font-medium">{SHIPMENT_LABELS[e.status] ?? e.status}{e.location && <span className="font-normal text-muted"> · {e.location}</span>}</p>
                      {e.note && <p className="text-muted">{e.note}</p>}
                      <p className="text-xs text-muted">{formatDateTime(e.occurredAt)} · {e.source === "WEBHOOK" ? "courier feed" : "added by staff"}</p>
                    </div>
                    <form action={deleteShipmentEvent}><input type="hidden" name="id" value={e.id} /><button className="text-xs text-muted hover:text-maroon" title="Remove this update">Remove</button></form>
                  </li>
                ))}
              </ol>
            )}
            {order.status !== "CANCELLED" && order.trackingNumber && <div className="border-t border-line pt-4"><ShipmentEventForm id={order.id} /></div>}
          </section>
        </div>

        <div className="space-y-6">
          <section className="card p-5">
            <h2 className="mb-3 font-display text-lg text-maroon">Update order</h2>
            {/* key: remount when status changes elsewhere (tracking, returns) so the selects never show stale values */}
            <OrderStatusForm key={`${order.status}-${order.paymentStatus}`} id={order.id} status={order.status} paymentStatus={order.paymentStatus} />
          </section>
          {order.status !== "CANCELLED" && (
            <section className="card p-5">
              <h2 className="mb-3 font-display text-lg text-maroon">Shipment</h2>
              <ShipmentForm key={`${order.courier}-${order.trackingNumber}-${order.trackingUrl}`} id={order.id} courier={order.courier} trackingNumber={order.trackingNumber} trackingUrl={order.trackingUrl} />
            </section>
          )}
          <section className="card space-y-1 p-5 text-sm">
            <h2 className="mb-2 font-display text-lg text-maroon">Customer</h2>
            <p className="font-medium">{order.name}</p>
            <p><a href={`mailto:${order.email}`} className="text-teal underline">{order.email}</a></p>
            <p><a href={`tel:${order.phone}`} className="text-teal underline">{order.phone}</a></p>
            {order.user && <p className="pt-2 text-xs text-muted">{order.user._count.orders} orders since {formatDateTime(order.user.createdAt)}</p>}
          </section>
          <section className="card p-5 text-sm">
            <h2 className="mb-2 font-display text-lg text-maroon">Ship to</h2>
            <p className="whitespace-pre-line">{order.address}<br />{order.city}{order.state && `, ${order.state}`} {order.pincode}<br /><span className="font-medium">{countryName(order.country)}</span></p>
            {order.shippingZone && <p className="mt-2 text-muted">Shipping zone: {order.shippingZone}</p>}
            <p className="mt-1 text-muted">Payment: {PAY_LABEL[order.paymentMethod] ?? order.paymentMethod}</p>
            {order.gatewayPaymentId && (
              <p className="mt-1 text-xs text-muted">
                Razorpay payment <span className="font-mono text-ink select-all">{order.gatewayPaymentId}</span>{order.paidAt && <> · paid {formatDateTime(order.paidAt)}</>}
                {" · "}<a href={`https://dashboard.razorpay.com/app/payments/${encodeURIComponent(order.gatewayPaymentId)}`} target="_blank" rel="noopener noreferrer" className="text-teal underline">open in Razorpay</a> (refunds are issued there)
              </p>
            )}
            {order.paymentMethod === "RAZORPAY" && order.paymentStatus === "UNPAID" && order.status !== "CANCELLED" && (
              <p className="mt-2 rounded-lg bg-marigold-soft p-2 text-xs text-[#7a5300]">Online payment not completed yet. The customer can pay from their order page; it&apos;s marked paid automatically when Razorpay confirms it. Don&apos;t ship it before then.</p>
            )}
            {order.paymentMethod === "LINK" && order.paymentStatus === "UNPAID" && (
              <p className="mt-2 rounded-lg bg-marigold-soft p-2 text-xs text-[#7a5300]">International order: send the customer a secure payment link for {formatINR(order.total)} by email, then set Payment to Paid before shipping.</p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
