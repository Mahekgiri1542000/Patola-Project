// Lightweight application firewall run in middleware on every request.
// It inspects the URL, query string and user agent. Request bodies are protected
// separately: zod validation, Prisma parameterised queries and React output escaping.
import type { NextRequest } from "next/server";

const RULES: [string, RegExp][] = [
  ["sqli", /(\bunion\b[\s\S]{0,40}\bselect\b|\bor\b\s+['"]?\d+['"]?\s*=\s*['"]?\d+|;\s*(drop|delete|truncate|alter|insert|update)\s|\bsleep\s*\(\s*\d|\bbenchmark\s*\(|information_schema|\bxp_cmdshell\b|'\s*--)/i],
  ["xss", /(<\s*script|javascript\s*:|vbscript\s*:|\bon(error|load|mouseover|focus|click)\s*=|<\s*iframe|<\s*object|<\s*embed|document\.cookie)/i],
  ["traversal", /(\.\.\/|\.\.\\|\/etc\/(passwd|shadow)|\bboot\.ini\b|\bwin\.ini\b)/i],
  ["cmd-injection", /(\$\(|[;|]\s*(cat|ls|wget|curl|bash|sh|nc|powershell)\b)/i],
  ["null-byte", /\x00/],
];

const BLOCKED_PATHS = /^\/(wp-admin|wp-login\.php|xmlrpc\.php|\.env|\.git|\.aws|phpmyadmin|cgi-bin|vendor\/phpunit|server-status)/i;
const BAD_AGENTS = /(sqlmap|nikto|nmap|masscan|acunetix|nessus|wpscan|dirbuster|gobuster|havij|zgrab|nuclei)/i;

export function getIp(req: NextRequest) {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown"
  );
}

/** Returns the rule name that matched, or null if the request is clean. */
export function inspectRequest(req: NextRequest): string | null {
  const blocked = (process.env.FIREWALL_BLOCKED_IPS || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (blocked.includes(getIp(req))) return "ip-blocklist";

  const { pathname, search } = req.nextUrl;
  if (BLOCKED_PATHS.test(pathname)) return "probe-path";
  if (BAD_AGENTS.test(req.headers.get("user-agent") || "")) return "scanner-agent";
  if (pathname.length + search.length > 2048) return "oversized-url";

  let target: string;
  try {
    target = decodeURIComponent((pathname + search).replace(/\+/g, " "));
  } catch {
    return "bad-encoding";
  }
  try {
    // decode a second time to catch double-encoded payloads (ignore if not decodable)
    target += " " + decodeURIComponent(target);
  } catch {}
  for (const [name, re] of RULES) if (re.test(target)) return name;
  return null;
}
