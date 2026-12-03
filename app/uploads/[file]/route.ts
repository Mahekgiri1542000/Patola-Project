import { readFile } from "fs/promises";
import path from "path";

const TYPES = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" } as const;

// Serves admin-uploaded images. The strict name check blocks path traversal.
export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const m = /^([a-f0-9]{32})\.(jpg|png|webp)$/.exec(file);
  if (!m) return new Response("Not found", { status: 404 });
  try {
    const data = await readFile(path.join(process.cwd(), "uploads", file));
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": TYPES[m[2] as keyof typeof TYPES],
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
