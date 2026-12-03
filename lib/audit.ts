import "server-only";
import { prisma } from "./db";
import { getClientIp } from "./auth";

export async function audit(action: string, opts: { userId?: string | null; detail?: string } = {}) {
  try {
    await prisma.auditLog.create({
      data: {
        action,
        userId: opts.userId ?? null,
        detail: opts.detail?.slice(0, 500),
        ip: await getClientIp(),
      },
    });
  } catch (e) {
    console.error("audit log failed", e);
  }
}
