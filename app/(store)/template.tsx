// Next.js remounts a template on every page change, so this wipe plays each time a shopper moves to a new page.
// It sits over the page instead of wrapping it in a transform, which would break position: fixed inside pages.
export default function StoreTemplate({ children }: { children: React.ReactNode }) {
  return (
    <>
      <span className="page-wipe" aria-hidden />
      {children}
    </>
  );
}
