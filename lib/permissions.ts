/*
  Staff permissions. A role (AdminRole) holds a list of these keys; "*" means Super Admin (everything).
  Shared by the server (checks) and the admin screens (menu, role editor), so no server-only imports here.

  Managing staff and roles is deliberately not a permission: only Super Admins can do it, so no role can
  ever be edited into giving itself more access.
*/

export const PERMISSIONS = [
  { key: "dashboard", label: "Dashboard", hint: "Sales figures, revenue and the overview page" },
  { key: "orders", label: "Orders", hint: "View orders, change status, shipping and tracking" },
  { key: "returns", label: "Returns & refunds", hint: "Approve, reject and refund returns and cancellations" },
  { key: "coupons", label: "Coupons & offers", hint: "Discount codes, and automatic offers like buy-one-get-one" },
  { key: "shipping", label: "Shipping", hint: "Countries delivered to, delivery charges and times" },
  { key: "payments", label: "Payments", hint: "Switch payment methods on or off and set their limits (gateway keys: Super Admins only)" },
  { key: "products", label: "Products & stock", hint: "Add, edit and remove products, prices and stock" },
  { key: "categories", label: "Categories", hint: "Collections shown in the shop and menu" },
  { key: "customers", label: "Customers", hint: "Customer list with emails and order counts" },
  { key: "chat", label: "Live chat", hint: "Read and answer customer chats, see sent photos" },
  { key: "blog", label: "Blog", hint: "Write, edit, publish and delete blog posts" },
  { key: "messages", label: "Email & SMS", hint: "Notification settings and test messages" },
  { key: "languages", label: "Languages", hint: "Add languages and edit translations" },
  { key: "security", label: "Security log", hint: "Sign-ins, blocked requests and the audit trail" },
] as const;

export type Permission = (typeof PERMISSIONS)[number]["key"];
export const PERMISSION_KEYS = PERMISSIONS.map((p) => p.key) as Permission[];
export const SUPER = "*";

/** Starter roles, created once (see ensureRoles). Super Admin is locked; the others can be edited or deleted. */
export const STARTER_ROLES: { name: string; description: string; permissions: string[]; system?: boolean }[] = [
  { name: "Super Admin", description: "Everything, including staff and roles.", permissions: [SUPER], system: true },
  { name: "Product Keeper", description: "Looks after the catalogue: products, prices, stock and categories.", permissions: ["products", "categories"] },
  { name: "Order Manager", description: "Handles orders, shipping, returns and customer chat.", permissions: ["dashboard", "orders", "returns", "customers", "chat"] },
  { name: "Blog Editor", description: "Writes and publishes blog posts.", permissions: ["blog"] },
];

export function parsePermissions(json: string | null | undefined): string[] {
  try {
    const v = JSON.parse(json ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export const isSuper = (perms: readonly string[]) => perms.includes(SUPER);
export const can = (perms: readonly string[], p: Permission) => isSuper(perms) || perms.includes(p);

/** Admin sections, in menu order, with the permission each needs. */
export const SECTIONS: { href: string; perm: Permission | "super" }[] = [
  { href: "/admin", perm: "dashboard" },
  { href: "/admin/orders", perm: "orders" },
  { href: "/admin/returns", perm: "returns" },
  { href: "/admin/coupons", perm: "coupons" },
  { href: "/admin/offers", perm: "coupons" },
  { href: "/admin/shipping", perm: "shipping" },
  { href: "/admin/payments", perm: "payments" },
  { href: "/admin/products", perm: "products" },
  { href: "/admin/categories", perm: "categories" },
  { href: "/admin/customers", perm: "customers" },
  { href: "/admin/chat", perm: "chat" },
  { href: "/admin/blog", perm: "blog" },
  { href: "/admin/messages", perm: "messages" },
  { href: "/admin/languages", perm: "languages" },
  { href: "/admin/security", perm: "security" },
  { href: "/admin/staff", perm: "super" },
  { href: "/admin/roles", perm: "super" },
];

export const allowed = (perms: readonly string[], perm: Permission | "super") => (perm === "super" ? isSuper(perms) : can(perms, perm));

/** Where a staff member lands: their first section, or a "no access yet" page. */
export const homeFor = (perms: readonly string[]) => SECTIONS.find((s) => allowed(perms, s.perm))?.href ?? "/admin/no-access";
