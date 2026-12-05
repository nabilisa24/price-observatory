"use client";

import { useState } from "react";
import { buttonClass, inputClass } from "@/components/ui/Controls";
import { EmptyState, ErrorNotice } from "@/components/ui/States";
import { getClient, postClient } from "@/lib/api";
import { monthLabel, num, pct, rm, titleCase } from "@/lib/format";
import type { BasketResponse, ProductList } from "@/lib/types";

type BasketLine = { item_code: number; item: string; unit: string; quantity: number };
type Candidate = { item_code: number; item: string; unit: string; observations: number };

export function BasketWorkbench({ suggestions }: { suggestions: Candidate[] }) {
  const [lines, setLines] = useState<BasketLine[]>([]);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ProductList["items"] | null>(null);
  const [searching, setSearching] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [basket, setBasket] = useState<BasketResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function add(line: { item_code: number; item: string; unit: string }) {
    setBasket(null);
    setError(null);
    setResults(null);
    setQuery("");
    setLines((current) => {
      if (current.some((l) => l.item_code === line.item_code)) {
        setNotice(`${titleCase(line.item)} is already in the basket — quantity increased.`);
        return current.map((l) =>
          l.item_code === line.item_code ? { ...l, quantity: Math.min(100, l.quantity + 1) } : l,
        );
      }
      setNotice(`${titleCase(line.item)} added to the basket.`);
      return [...current, { ...line, quantity: 1 }];
    });
  }

  function setQuantity(code: number, quantity: number) {
    setBasket(null);
    setLines((current) =>
      current.map((l) => (l.item_code === code ? { ...l, quantity: Math.max(0.1, quantity) } : l)),
    );
  }

  function remove(code: number) {
    setBasket(null);
    setLines((current) => current.filter((l) => l.item_code !== code));
  }

  async function search(e: React.FormEvent) {
    e.preventDefault();
    if (query.trim().length < 2) {
      setError("Enter at least two characters to search products.");
      return;
    }
    setSearching(true);
    setError(null);
    try {
      const res = await getClient<ProductList>(
        `/products?q=${encodeURIComponent(query.trim())}&page_size=8`,
      );
      setResults(res.items);
      if (res.items.length === 0) {
        setNotice(`No monitored product matches “${query.trim()}”.`);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSearching(false);
    }
  }

  async function compare() {
    if (lines.length === 0) {
      setError("Add at least one product before comparing.");
      return;
    }
    setComparing(true);
    setError(null);
    try {
      const res = await postClient<BasketResponse>("/basket/compare", {
        items: lines.map((l) => ({ item_code: l.item_code, quantity: l.quantity })),
      });
      setBasket(res);
      setNotice(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setComparing(false);
    }
  }

  const completeResults = basket?.results.filter((r) => r.complete) ?? [];
  const cheapest = completeResults[0] ?? basket?.results[0];

  return (
    <div className="grid gap-8 lg:grid-cols-12">
      {/* Builder */}
      <div className="lg:col-span-5">
        <div className="border border-line bg-surface p-5">
          <p className="kicker">1 · Build the basket</p>
          <form onSubmit={search} className="mt-3 flex gap-2">
            <label htmlFor="basket-search" className="sr-only">
              Search products to add
            </label>
            <input
              id="basket-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search rice, milk, eggs…"
              className={inputClass}
            />
            <button type="submit" className={`${buttonClass} shrink-0`} disabled={searching}>
              {searching ? "Searching…" : "Search"}
            </button>
          </form>

          {results && results.length > 0 && (
            <ul className="mt-3 max-h-60 overflow-y-auto border border-line">
              {results.map((r) => (
                <li key={r.item_code} className="flex items-center justify-between gap-3 border-b border-line/70 px-3 py-2 last:border-0">
                  <span className="min-w-0">
                    <span className="block truncate text-[12.5px] text-ink">{titleCase(r.item)}</span>
                    <span className="num block text-[10.5px] text-muted">
                      {rm(r.latest_price)} / {r.unit}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => add(r)}
                    className="shrink-0 border border-line-strong px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-primary hover:border-primary"
                  >
                    Add
                  </button>
                </li>
              ))}
            </ul>
          )}

          {lines.length === 0 ? (
            <div className="mt-4 border-t border-line pt-4">
              <p className="text-[11.5px] text-muted">
                A basket needs at least one product. Start with a commonly observed item:
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {suggestions.slice(0, 6).map((s) => (
                  <button
                    key={s.item_code}
                    type="button"
                    onClick={() => add(s)}
                    className="border border-line-strong px-2 py-1 text-[10.5px] text-ink hover:border-primary hover:text-primary"
                  >
                    + {titleCase(s.item)}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <ul className="mt-4 list-rule border-t border-line">
              {lines.map((line) => (
                <li key={line.item_code} className="flex items-center gap-3 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12.5px] text-ink">{titleCase(line.item)}</span>
                    <span className="block text-[10.5px] text-muted">per {line.unit}</span>
                  </span>
                  <label className="flex items-center gap-1.5">
                    <span className="sr-only">Quantity of {line.item}</span>
                    <input
                      type="number"
                      min={0.1}
                      max={100}
                      step={0.5}
                      value={line.quantity}
                      onChange={(e) => setQuantity(line.item_code, Number(e.target.value))}
                      className="num w-16 border border-line-strong bg-surface px-2 py-1 text-right text-[12px] focus:border-primary"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => remove(line.item_code)}
                    className="text-[10.5px] uppercase tracking-[0.06em] text-muted underline underline-offset-2 hover:text-negative"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}

          <button
            type="button"
            onClick={compare}
            disabled={comparing || lines.length === 0}
            className="mt-4 w-full bg-primary px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-paper hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {comparing ? "Comparing locations…" : `Compare basket across locations (${lines.length})`}
          </button>
          {notice && (
            <p role="status" className="mt-2 text-[10.5px] leading-relaxed text-muted">
              {notice}
            </p>
          )}
        </div>
      </div>

      {/* Results */}
      <div className="lg:col-span-7">
        {error && (
          <div className="mb-4">
            <ErrorNotice title="The comparison could not run" message={error} />
          </div>
        )}
        {!basket ? (
          <EmptyState
            title="Build a basket, then compare"
            message="Each state's total uses the latest complete month. A product with no observation in a state is left out of that state's total and reported as missing — never treated as free."
          />
        ) : (
          <>
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line-strong pb-2">
              <p className="kicker">2 · Basket totals · {monthLabel(basket.month)}</p>
              <p className="text-[10.5px] text-muted">
                Reference: lowest complete basket in {basket.reference_state}
              </p>
            </div>

            <ul className="list-rule">
              {basket.results.map((state) => (
                <li key={state.state} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3">
                  <span className="flex min-w-0 items-baseline gap-2">
                    <span className="text-[13px] text-ink">{state.state}</span>
                    {!state.complete && (
                      <span className="border border-warning/50 px-1.5 py-0.5 text-[9px] uppercase tracking-[0.06em] text-warning-ink">
                        {state.items_expected - state.items_covered} missing
                      </span>
                    )}
                  </span>
                  <span className="flex items-baseline gap-4">
                    <span className="text-[10.5px] text-muted">
                      {state.items_covered}/{state.items_expected} products
                    </span>
                    {state.difference_pct !== null && state.complete && (
                      <span className="num w-[52px] text-right text-[10.5px] text-muted">
                        {pct(state.difference_pct)}
                      </span>
                    )}
                    <span className="num w-[86px] text-right text-[14px] text-ink">{rm(state.total)}</span>
                  </span>
                </li>
              ))}
            </ul>

            {cheapest && (
              <div className="mt-6 border border-line bg-surface p-5">
                <p className="kicker">Basket contents · {cheapest.state}</p>
                <div className="scroll-thin mt-3 overflow-x-auto">
                  <table className="w-full min-w-[440px] border-collapse text-[12px]">
                    <caption className="sr-only">
                      Products, quantities and contributing observations for {cheapest.state}
                    </caption>
                    <thead>
                      <tr className="border-b border-line">
                        <th scope="col" className="py-1.5 pr-3 text-left text-[9.5px] uppercase tracking-[0.1em] text-muted">Product</th>
                        <th scope="col" className="px-2 py-1.5 text-right text-[9.5px] uppercase tracking-[0.1em] text-muted">Qty</th>
                        <th scope="col" className="px-2 py-1.5 text-right text-[9.5px] uppercase tracking-[0.1em] text-muted">Unit mean</th>
                        <th scope="col" className="px-2 py-1.5 text-right text-[9.5px] uppercase tracking-[0.1em] text-muted">Line total</th>
                        <th scope="col" className="pl-2 py-1.5 text-right text-[9.5px] uppercase tracking-[0.1em] text-muted">Obs.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cheapest.lines.map((line) => (
                        <tr key={line.item_code} className="border-b border-line/60 last:border-0">
                          <td className="py-1.5 pr-3 text-ink">
                            {titleCase(line.item)}
                            <span className="ml-1 text-[10px] text-muted">/{line.unit}</span>
                          </td>
                          <td className="num px-2 py-1.5 text-right">{line.quantity}</td>
                          <td className="num px-2 py-1.5 text-right text-muted">{rm(line.unit_price)}</td>
                          <td className="num px-2 py-1.5 text-right text-ink">{rm(line.line_total)}</td>
                          <td className="num py-1.5 pl-2 text-right text-muted">{num(line.observations)}</td>
                        </tr>
                      ))}
                      <tr className="border-t border-line-strong">
                        <td className="py-2 text-[11px] uppercase tracking-[0.08em] text-muted" colSpan={3}>
                          Basket total
                        </td>
                        <td className="num py-2 text-right text-[14px] text-ink">{rm(cheapest.total)}</td>
                        <td />
                      </tr>
                    </tbody>
                  </table>
                </div>
                {cheapest.missing.length > 0 && (
                  <p className="mt-3 text-[10.5px] leading-relaxed text-warning-ink">
                    Missing in {cheapest.state}: {cheapest.missing.map((m) => titleCase(m.item ?? "")).join(", ")}.
                    The total is incomplete and is ranked separately.
                  </p>
                )}
                <p className="mt-3 border-t border-line pt-2 text-[10.5px] leading-relaxed text-muted">
                  Basket total = Σ(unit mean observed price × quantity). Unit means are state-level
                  monthly means from PriceCatcher; lines with no observation are excluded, not zero.
                  Source: data.gov.my / Ministry of Domestic Trade and DOSM (CC BY 4.0).
                </p>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
