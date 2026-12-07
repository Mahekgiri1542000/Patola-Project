import { Fragment, type ReactNode } from "react";

/*
  Blog post text → page. Simple formatting only, built as React elements (never raw HTML), so a post
  can't inject scripts. Used by the public post page and the editor's live preview.

    ## Heading        ### Smaller heading
    **bold**  *italic*  [link text](https://… or /shop)
    - list item       1. numbered item
    > quote
    ![description](/uploads/….jpg or https://…)   on its own line
    Blank line = new paragraph.
*/

const SAFE_LINK = /^(https:\/\/|mailto:|\/(?!\/))/i; // https, mailto, or a page on this site (not //evil.com)
const SAFE_IMAGE = /^(\/uploads\/[a-f0-9]{32}\.(jpg|png|webp)|https:\/\/[^\s"'<>]+)$/;

function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  // **bold**, *italic*, [text](url)
  const re = /\*\*([^*]+)\*\*|\*([^*\s][^*]*)\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const k = `${key}-${i++}`;
    if (m[1]) out.push(<strong key={k}>{m[1]}</strong>);
    else if (m[2]) out.push(<em key={k}>{m[2]}</em>);
    else if (SAFE_LINK.test(m[4])) {
      const external = /^https:/i.test(m[4]);
      out.push(
        <a key={k} href={m[4]} className="text-maroon underline underline-offset-4 hover:text-ink" {...(external && { target: "_blank", rel: "noopener nofollow" })}>
          {m[3]}
        </a>,
      );
    } else out.push(m[3]); // unsafe link: keep the words, drop the link
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function BlogBody({ body }: { body: string }) {
  const blocks = body.replace(/\r\n?/g, "\n").split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  return (
    <div className="space-y-6 text-[17px] leading-[1.8] text-ink/85">
      {blocks.map((block, b) => {
        const key = `b${b}`;
        const lines = block.split("\n");
        if (block.startsWith("### ")) return <h3 key={key} className="pt-2 font-display text-2xl leading-tight text-ink">{inline(block.slice(4), key)}</h3>;
        if (block.startsWith("## ")) return <h2 key={key} className="pt-4 font-display text-[2rem] leading-tight text-ink">{inline(block.slice(3), key)}</h2>;
        const img = /^!\[([^\]]*)\]\(([^)\s]+)\)$/.exec(block);
        if (img) {
          return SAFE_IMAGE.test(img[2]) ? (
            <figure key={key} className="my-8">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img[2]} alt={img[1]} loading="lazy" className="w-full bg-sand object-cover" />
              {img[1] && <figcaption className="mt-2 text-center text-sm text-muted">{img[1]}</figcaption>}
            </figure>
          ) : null;
        }
        if (lines.every((l) => /^[-*] /.test(l))) {
          return (
            <ul key={key} className="list-disc space-y-1.5 pl-6 marker:text-maroon">
              {lines.map((l, i) => <li key={i}>{inline(l.slice(2), `${key}-${i}`)}</li>)}
            </ul>
          );
        }
        if (lines.every((l) => /^\d+[.)] /.test(l))) {
          return (
            <ol key={key} className="list-decimal space-y-1.5 pl-6 marker:text-maroon">
              {lines.map((l, i) => <li key={i}>{inline(l.replace(/^\d+[.)] /, ""), `${key}-${i}`)}</li>)}
            </ol>
          );
        }
        if (lines.every((l) => l.startsWith(">"))) {
          return (
            <blockquote key={key} className="border-l-2 border-marigold pl-6 font-display text-2xl italic leading-snug text-maroon">
              {lines.map((l, i) => <Fragment key={i}>{i > 0 && <br />}{inline(l.replace(/^>\s?/, ""), `${key}-${i}`)}</Fragment>)}
            </blockquote>
          );
        }
        return (
          <p key={key}>
            {lines.map((l, i) => <Fragment key={i}>{i > 0 && <br />}{inline(l, `${key}-${i}`)}</Fragment>)}
          </p>
        );
      })}
    </div>
  );
}

/** About 200 words a minute, at least one. */
export const readMinutes = (body: string) => Math.max(1, Math.round(body.split(/\s+/).filter(Boolean).length / 200));
