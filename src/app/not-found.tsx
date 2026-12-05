import Link from "next/link";

export default function NotFound() {
  return (
    <div className="px-6 pb-24 md:px-10 xl:px-14">
      <div className="max-w-[62ch] border-t border-line-strong pt-8">
        <p className="kicker">404 · Page not found</p>
        <h1 className="mt-3 font-serif text-[clamp(2rem,4vw,3rem)] leading-tight">
          There is no observation here.
        </h1>
        <p className="mt-3 text-[13.5px] leading-relaxed text-muted">
          The page or product you asked for does not exist in this dataset. Product pages use the
          PriceCatcher item code; search the item lookup to find the right one.
        </p>
        <div className="mt-6 flex flex-wrap gap-4 text-[12px]">
          <Link href="/" className="font-medium text-primary link-underline">
            Back to Overview
          </Link>
          <Link href="/explorer" className="text-muted link-underline">
            Search Price Explorer
          </Link>
        </div>
      </div>
    </div>
  );
}
