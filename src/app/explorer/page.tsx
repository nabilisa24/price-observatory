import Link from "next/link";
import { Change } from "@/components/ui/Change";
import { PageHeader, SectionHeading } from "@/components/ui/Layout";
import { EmptyState, ErrorNotice } from "@/components/ui/States";
import { getServer } from "@/lib/api";
import { monthLabel, num, pct, rm, titleCase } from "@/lib/format";
import type { ProductList, ProductRow } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata = { title: "Price Explorer" };

type Search = {
  q?: string;
  category?: string;
  state?: string;
  sort?: string;
  page?: string;
  empty?: string;
  month?: string;
};

const SORTS = [
  { value: "name", label: "Product name (A–Z)" },
  { value: "price_asc", label: "Mean price, lowest first" },
  { value: "price_desc", label: "Mean price, highest first" },
  { value: "change_desc", label: "Largest annual increase" },
];

function paramsFor(search: Search, page: number) {
  const sp = new URLSearchParams();
  if (search.q) sp.set("q", search.q);
  if (search.category) sp.set("category", search.category);
  if (search.state) sp.set("state", search.state);
  if (search.sort && search.sort !== "name") sp.set("sort", search.sort);
  if (search.empty === "1") sp.set("empty", "1");
  if (search.month) sp.set("month", search.month);
  if (page > 1) sp.set("page", String(page));
  const qs = sp.toString();
  return qs ? `/explorer?${qs}` : "/explorer";
}

const th = "whitespace-nowrap px-4 py-2.5 text-[9.5px] font-semibold uppercase tracking-[0.11em] text-muted";

export default async function ExplorerPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const search = await searchParams;
  const page = Math.max(1, Number(search.page) || 1);
  const sort = search.sort ?? "name";

  let data: ProductList;
  let categories: { group_name: string; items: number }[];
  let states: { state: string; premises: number }[];
  let months: string[] = [];
  try {
    const [list, cats, locs, status] = await Promise.all([
      (async () => {
        const query = new URLSearchParams({
          page: String(page),
          page_size: "20",
          sort,
        });
        if (search.empty === "1") query.set("include_empty", "true");
        if (search.month) query.set("month", search.month);
        if (search.q) query.set("q", search.q);
        if (search.category) query.set("category", search.category);
        if (search.state) query.set("state", search.state);
        return getServer<ProductList>(`/products?${query.toString()}`);
      })(),
      getServer<{ categories: { group_name: string; items: number }[] }>("/products/categories"),
      getServer<{ states: { state: string; premises: number }[] }>("/locations/states"),
      getServer<{ complete_months: string[] }>("/data/status"),
    ]);
    data = list;
    categories = cats.categories;
    states = locs.states;
    months = status.complete_months;
  } catch (error) {
    return (
      <div className="px-6 pb-24 md:px-10 xl:px-14">
        <PageHeader
          kicker="Price Explorer"
          title="Search the price records."
          lede="Find a product, narrow by category or state, and open its observation history."
        />
        <div className="mt-8">
          <ErrorNotice message={(error as Error).message} />
        </div>
      </div>
    );
  }

  const activeFilters = [
    search.q ? { label: `Search: “${search.q}”`, href: paramsFor({ ...search, q: undefined }, 1) } : null,
    search.category
      ? { label: `Category: ${titleCase(search.category)}`, href: paramsFor({ ...search, category: undefined }, 1) }
      : null,
    search.state
      ? { label: `State: ${search.state}`, href: paramsFor({ ...search, state: undefined }, 1) }
      : null,
  ].filter(Boolean) as { label: string; href: string }[];

  const start = data.total === 0 ? 0 : (data.page - 1) * data.page_size + 1;
  const end = Math.min(data.total, data.page * data.page_size);
  const pages = Array.from({ length: data.pages }, (_, i) => i + 1).filter(
    (p) => p === 1 || p === data.pages || Math.abs(p - data.page) <= 1,
  );

  return (
    <div className="px-6 pb-20 md:px-10 xl:px-14">
      <PageHeader
        kicker="Price Explorer · 02"
        title="Every product, and the price it was actually sold at."
        lede="Search the PriceCatcher item lookup, narrow by category or state, and inspect the premise-level observations behind each mean. Prices are compared only within the same product and unit."
      />

      <form action="/explorer" method="get" className="mt-8">
        <div className="grid gap-3 border border-line bg-surface p-4 md:grid-cols-12 md:items-end md:gap-4">
          <div className="md:col-span-3">
            <label htmlFor="q" className="kicker mb-1.5 block">
              Search products
            </label>
            <input
              id="q"
              name="q"
              type="search"
              defaultValue={search.q ?? ""}
              placeholder="e.g. rice, chicken, cooking oil"
              className="w-full border border-line-strong bg-surface px-3 py-2 text-[13px] placeholder:text-muted focus:border-primary"
            />
          </div>
          <div className="md:col-span-3">
            <label htmlFor="category" className="kicker mb-1.5 block">
              Category
            </label>
            <select
              id="category"
              name="category"
              defaultValue={search.category ?? ""}
              className="w-full border border-line-strong bg-surface px-2 py-2 text-[13px] focus:border-primary"
            >
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c.group_name} value={c.group_name}>
                  {titleCase(c.group_name)} ({c.items})
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <label htmlFor="state" className="kicker mb-1.5 block">
              State
            </label>
            <select
              id="state"
              name="state"
              defaultValue={search.state ?? ""}
              className="w-full border border-line-strong bg-surface px-2 py-2 text-[13px] focus:border-primary"
            >
              <option value="">All Malaysia</option>
              {states.map((s) => (
                <option key={s.state} value={s.state}>
                  {s.state}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-4">
            <label htmlFor="sort" className="kicker mb-1.5 block">
              Sort
            </label>
            <div className="flex gap-2">
              <select
                id="sort"
                name="sort"
                defaultValue={sort}
                className="min-w-0 flex-1 border border-line-strong bg-surface px-2 py-2 text-[13px] focus:border-primary"
              >
                {SORTS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="shrink-0 whitespace-nowrap bg-primary px-3 py-2 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-paper hover:bg-primary/90"
              >
                Apply
              </button>
            </div>
          </div>
          <div className="flex flex-col gap-3 md:col-span-12 md:flex-row md:items-center md:justify-between">
            <label className="flex items-center gap-2 text-[11px] text-muted">
              <input
                type="checkbox"
                name="empty"
                value="1"
                defaultChecked={search.empty === "1"}
                className="h-3.5 w-3.5 accent-[#183D32]"
              />
              Include products with no observation in this month
            </label>
            <div className="flex items-center gap-2">
              <label htmlFor="month" className="kicker whitespace-nowrap">
                Month
              </label>
              <select
                id="month"
                name="month"
                defaultValue={data.month}
                className="w-[150px] border border-line-strong bg-surface px-2 py-1.5 text-[12px] focus:border-primary"
              >
                {[...months].reverse().map((m) => (
                  <option key={m} value={m}>
                    {monthLabel(m)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </form>

      <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px] text-muted" aria-live="polite">
        <span>
          {num(data.total)} products {search.empty === "1" ? "in the item lookup" : "with observations"}{" "}
          · showing {num(start)}–{num(end)} · mean observations for {monthLabel(data.month)}
          {search.state ? ` in ${search.state}` : ", all Malaysia"}
        </span>
        {activeFilters.map((f) => (
          <Link
            key={f.label}
            href={f.href}
            className="inline-flex items-center gap-1 border border-line-strong bg-surface px-2 py-0.5 text-ink hover:border-primary hover:text-primary"
          >
            {f.label}
            <span aria-hidden="true">×</span>
            <span className="sr-only">Remove filter</span>
          </Link>
        ))}
        {activeFilters.length > 0 && (
          <Link href="/explorer" className="underline underline-offset-2 hover:text-primary">
            Reset all
          </Link>
        )}
      </div>

      <div className="mt-5">
        {data.items.length === 0 ? (
          <EmptyState
            title="No products match these filters"
            message="No PriceCatcher item matches the search, category and state combination. Try a broader search term or clear the filters."
          >
            <Link href="/explorer" className="text-[12px] font-medium text-primary link-underline">
              Clear filters
            </Link>
          </EmptyState>
        ) : (
          <div className="scroll-thin overflow-x-auto border border-line bg-surface">
            <table className="w-full min-w-[800px] border-collapse text-[12.5px]">
              <caption className="sr-only">Monitored products with their mean observed price</caption>
              <thead>
                <tr className="border-b border-line-strong">
                  <th scope="col" className={`${th} text-left`}>Product</th>
                  <th scope="col" className={`${th} text-left`}>Category</th>
                  <th scope="col" className={`${th} text-left`}>Unit</th>
                  <th scope="col" className={`${th} text-right`}>Mean price</th>
                  <th scope="col" className={`${th} text-right`}>
                    vs {monthLabel(data.reference_month)}
                  </th>
                  <th scope="col" className={`${th} text-right`}>Observations</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((row: ProductRow) => (
                  <tr key={row.item_code} className="border-b border-line/70 last:border-0 hover:bg-paper/70">
                    <td className="max-w-[280px] px-4 py-2.5">
                      <Link
                        href={`/explorer/${row.item_code}`}
                        className="block truncate font-medium text-ink hover:text-primary"
                      >
                        {titleCase(row.item)}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-muted">
                      {titleCase(row.item_category)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-muted">{row.unit}</td>
                    <td className="num whitespace-nowrap px-4 py-2.5 text-right text-ink">
                      {rm(row.latest_price)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right">
                      {row.change_pct === null || row.change_pct === undefined ? (
                        <span className="text-muted">—</span>
                      ) : (
                        <Change value={row.change_pct}>{pct(row.change_pct)}</Change>
                      )}
                    </td>
                    <td className="num whitespace-nowrap px-4 py-2.5 text-right text-muted">
                      {num(row.observations)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {data.pages > 1 && (
        <nav aria-label="Pagination" className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[11px] text-muted">
            Page {data.page} of {data.pages}
          </p>
          <div className="flex flex-wrap items-center gap-1">
            <Link
              href={paramsFor(search, Math.max(1, data.page - 1))}
              aria-disabled={data.page === 1}
              className={`border border-line-strong px-3 py-1.5 text-[11px] ${
                data.page === 1
                  ? "pointer-events-none text-muted/40"
                  : "text-ink hover:border-primary hover:text-primary"
              }`}
            >
              ← Previous
            </Link>
            {pages.map((p, i) => {
              const previous = pages[i - 1];
              return (
                <span key={p} className="flex items-center gap-1">
                  {previous && p - previous > 1 && <span className="px-1 text-muted">…</span>}
                  <Link
                    href={paramsFor(search, p)}
                    aria-current={p === data.page ? "page" : undefined}
                    className={`num border px-2.5 py-1.5 text-[11px] ${
                      p === data.page
                        ? "border-primary bg-primary text-paper"
                        : "border-line-strong text-ink hover:border-primary hover:text-primary"
                    }`}
                  >
                    {p}
                  </Link>
                </span>
              );
            })}
            <Link
              href={paramsFor(search, Math.min(data.pages, data.page + 1))}
              aria-disabled={data.page === data.pages}
              className={`border border-line-strong px-3 py-1.5 text-[11px] ${
                data.page === data.pages
                  ? "pointer-events-none text-muted/40"
                  : "text-ink hover:border-primary hover:text-primary"
              }`}
            >
              Next →
            </Link>
          </div>
        </nav>
      )}

      <div className="mt-14">
        <SectionHeading
          index="Note"
          title="What this table does and does not say"
          description="A mean observation pools every premise that reported the same item and unit in the month. It does not weight by sales volume, and it does not adjust for differences in quality, location or outlet type."
        />
        <p className="mt-3 text-[10.5px] leading-relaxed text-muted">
          Source: PriceCatcher, Ministry of Domestic Trade and DOSM, via data.gov.my (CC BY 4.0).
          These are retail observations, not official inflation statistics.
        </p>
      </div>
    </div>
  );
}
