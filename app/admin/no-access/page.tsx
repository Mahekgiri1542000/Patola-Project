import { requireAdmin } from "@/lib/auth";

export const metadata = { title: "No access yet" };

// Staff whose role has no sections (or who have no role yet) land here.
export default async function NoAccess() {
  const me = await requireAdmin();
  return (
    <div className="card max-w-xl p-8">
      <h1 className="text-4xl text-maroon">No sections yet</h1>
      <p className="mt-3 text-sm leading-relaxed text-muted">
        You're signed in as staff{me.roleName ? <> with the role <strong className="text-ink">{me.roleName}</strong></> : null}, but it doesn't include
        any part of the admin yet. Ask a Super Admin to give your role the sections you need.
      </p>
    </div>
  );
}
