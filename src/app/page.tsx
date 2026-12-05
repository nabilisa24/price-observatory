import Link from "next/link";
import { PriceLineChart } from "@/components/charts/PriceLineChart";
import { Geography } from "@/components/overview/Geography";
import { LatestObservations } from "@/components/overview/LatestObservations";
import { PriceMovement } from "@/components/overview/PriceMovement";
import { ChartDataTable } from "@/components/ui/ChartDataTable";
import { Change } from "@/components/ui/Change";
import { SectionHeading, SourceNote } from "@/components/ui/Layout";
import { ErrorNotice } from "@/components/ui/States";
import { getServer } from "@/lib/api";
import { compact, monthLabel, num, pct, rm, shortDate, titleCase, todayLabel } from "@/lib/format";
import type { ItemOption, LocationComparison, Overview } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Overview",
};

function DataLedger({ overview }: { overview: Overview }) {
  const { status, period } = overview;
  return (
    <div>
      <div className="flex items-baseline justify-between border-b border-line-strong pb-2">
        <p className="kicker">Data ledger</p>
        <p className="kicker">Latest release</p>
      </div>
      <dl className="mt-1 list-rule text-[12px]">
        {[
          ["Latest observation", shortDate(status.latest_observation_date)],
          ["Latest complete month", monthLabel(period.latest_complete_month)],
          ["Coverage", `${period.months_included} complete months`],
          ["Products monitored", num(status.products)],
          ["Premises observed", num(status.premises)],
          ["Valid observations", num(status.observations)],
          ["Last ingest", shortDate(status.processed_at)],
        ].map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-4 py-2">
            <dt className="text-muted">{label}</dt>
            <dd className="num text-right text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      {status.latest_month_is_partial && (
        <p className="mt-3 border-l-2 border-warning/60 pl-3 text-[10.5px] leading-relaxed text-muted">
          {monthLabel(status.months[status.months.length - 1])} is still being collected. All
          comparisons use the latest complete month, {monthLabel(period.latest_complete_month)}.
        </p>
      )}
    </div>
  );
}

function MetricStrip({ overview }: { overview: Overview }) {
  const { metrics, status } = overview;
  const cells = [
    {
      label: "Products monitored",
      value: num(metrics.products),
      note: "distinct items in the item lookup",
    },
    {
      label: "Premises observed",
      value: num(metrics.premises),
      note: `in ${monthLabel(overview.period.latest_complete_month)} · ${metrics.states} states`,
    },
    {
      label: "Mean observed price",
      value: rm(metrics.average_price),
      note: `all observations, ${monthLabel(overview.period.latest_complete_month)}`,
    },
    {
      label: "Observations",
      value: compact(metrics.observations),
      note: `${compact(status.observations_latest_month)} in the latest month`,
    },
  ];
  return (
    <section aria-label="Key metrics" className="mt-12 border-y border-line-strong">
      <div className="grid grid-cols-2 divide-line lg:grid-cols-4 lg:divide-x">
        {cells.map((cell, i) => (
          <div
            key={cell.label}
            className={`py-5 lg:px-6 ${i < 2 ? "border-b border-line lg:border-b-0" : ""} ${
              i % 2 === 0 ? "pr-4 lg:pl-0" : "border-l border-line pl-4 lg:border-l-0"
            }`}
          >
            <p className="kicker">{cell.label}</p>
            <p className="num mt-2 text-[27px] leading-none tracking-[-0.02em] text-ink md:text-[30px]">
              {cell.value}
            </p>
            <p className="mt-2 text-[10.5px] leading-snug text-muted">{cell.note}</p>
          </div>
        ))}
      </div>
      <p className="border-t border-line py-2 text-[10.5px] text-muted">
        Mean observed price is the observation-weighted mean of every premise-level price recorded
        in {monthLabel(overview.period.latest_complete_month)}. It is not a cost-of-living index.
      </p>
    </section>
  );
}

export default async function OverviewPage() {
  let overview: Overview;
  let options: ItemOption[];
  try {
    const [overviewData, optionData] = await Promise.all([
      getServer<Overview>("/overview"),
      getServer<{ items: ItemOption[] }>("/products/options"),
    ]);
    overview = overviewData;
    options = optionData.items;
  } catch (error) {
    return (
      <div className="px-6 pb-24 md:px-10 xl:px-14">
        <header className="border-b border-line pb-8 pt-10 md:pt-12">
          <p className="kicker">Overview</p>
          <h1 className="mt-3 max-w-[20ch] font-serif text-[clamp(2.4rem,4.4vw,3.8rem)] leading-[1.02] tracking-[-0.015em]">
            Understanding the changing cost of everyday essentials.
          </h1>
        </header>
        <div className="mt-10 max-w-[70ch]">
          <ErrorNotice
            title="PriceCatcher observations are not loaded"
            message={
              (error as Error)?.message ??
              "The analytics service could not be reached. Start FastAPI on port 8000 and reload."
            }
            hint={
              <span className="num block text-[11px] leading-relaxed">
                1. npm run api<br />
                2. python etl/download.py &amp;&amp; python etl/ingest.py (first run)
              </span>
            }
          />
        </div>
      </div>
    );
  }

  const { status, period, metrics, headline, index, movers, geography } = overview;
  const referencePoint = headline?.series.find((p) => p.month === period.reference_month);
  const headlineIsUp = (headline?.change_pct ?? 0) > 0;

  const initialGeo: LocationComparison | null =
    geography.item && geography.item_code
      ? {
          item_code: geography.item_code,
          item: geography.item,
          month: geography.month,
          states: geography.states,
          national: geography.national,
          available_months: [],
        }
      : null;
  const geoOption = options.find((o) => o.item_code === geography.item_code) ?? null;

  const headlineOption: ItemOption | null = headline
    ? {
        item_code: headline.item_code,
        item: headline.item,
        unit: headline.unit,
        item_group: headline.item_group,
      }
    : null;

  return (
    <div className="px-6 pb-20 md:px-10 xl:px-14">
      {/* Masthead */}
      <header className="pt-9 md:pt-11">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 border-b border-ink/25 pb-3">
          <p className="kicker text-ink/70">Overview · Malaysia</p>
          <p className="kicker normal-case tracking-[0.06em]">{todayLabel()}</p>
        </div>

        <div className="mt-9 grid gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-8">
            <p className="kicker text-primary">Retail price intelligence</p>
            <h1 className="mt-4 max-w-[19ch] font-serif text-[clamp(2.5rem,4.9vw,4.15rem)] leading-[1.01] tracking-[-0.018em]">
              Understanding the changing cost of everyday essentials.
            </h1>
            <p className="mt-6 max-w-[60ch] text-[16.5px] leading-[1.55] text-muted md:text-[17.5px]">
              A living record of {num(metrics.products)} products priced at {num(metrics.premises)}{" "}
              premises, built from {compact(metrics.observations)} verified retail observations.
              Investigate the movements, compare the places, and check the evidence yourself.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2 text-[12px]">
              <Link href="/explorer" className="font-medium text-primary link-underline">
                Search the price records
              </Link>
              <Link href="/methodology" className="text-muted link-underline">
                How the figures are calculated
              </Link>
            </div>
          </div>
          <aside className="lg:col-span-4 lg:border-l lg:border-line lg:pl-8">
            <DataLedger overview={overview} />
          </aside>
        </div>
      </header>

      <MetricStrip overview={overview} />

      {/* 01 — The lead */}
      {headline && headlineOption ? (
        <section className="mt-16">
          <SectionHeading
            index="01"
            title="The lead"
            description={`The largest change among products with at least 500 observations in both ${monthLabel(
              period.reference_month,
            )} and ${monthLabel(period.latest_complete_month)}.`}
          />
          <div className="mt-8 grid gap-8 lg:grid-cols-12 lg:gap-10">
            <div className="lg:col-span-4">
              <p className="kicker text-primary">
                {headlineIsUp ? "Largest annual increase" : "Largest annual decrease"}
              </p>
              <h3 className="mt-3 font-serif text-[30px] leading-[1.12] tracking-[-0.01em] md:text-[34px]">
                {titleCase(headline.item)} is{" "}
                <span className={headlineIsUp ? "text-negative" : "text-positive"}>
                  {Math.abs(headline.change_pct).toFixed(1)}%
                </span>{" "}
                {headlineIsUp ? "more expensive" : "cheaper"} than a year ago.
              </h3>
              <p className="mt-4 text-[14px] leading-[1.65] text-muted">
                The national mean observation for this product moved from{" "}
                <strong className="font-medium text-ink">{rm(headline.reference_price)}</strong> per{" "}
                {headline.unit} in {monthLabel(period.reference_month)} to{" "}
                <strong className="font-medium text-ink">{rm(headline.latest_price)}</strong> in{" "}
                {monthLabel(period.latest_complete_month)} — {pct(headline.change_pct)} in retail
                observations. This is not the official inflation rate.
              </p>

              <dl className="mt-6 grid grid-cols-3 gap-3 border-y border-line py-4">
                <div>
                  <dt className="kicker">Observed</dt>
                  <dd className="num mt-1.5 text-[15px]">{rm(headline.latest_price)}</dd>
                </div>
                <div>
                  <dt className="kicker">Year change</dt>
                  <dd className="mt-1.5 text-[15px]">
                    <Change value={headline.change_pct}>{pct(headline.change_pct)}</Change>
                  </dd>
                </div>
                <div>
                  <dt className="kicker">Observations</dt>
                  <dd className="num mt-1.5 text-[15px]">{num(headline.latest_obs)}</dd>
                </div>
              </dl>

              <p className="mt-4 text-[10.5px] leading-relaxed text-muted">
                Observations are pooled across premise types. A mean observation can move with the
                mix of premises surveyed as well as with prices.
              </p>

              <Link
                href={`/explorer/${headline.item_code}`}
                className="mt-5 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-primary link-underline"
              >
                Investigate {titleCase(headline.item).toLowerCase()}
                <span aria-hidden="true">→</span>
              </Link>
            </div>

            <figure className="border border-line bg-surface p-4 md:p-5 lg:col-span-8">
              <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-serif text-[16px] leading-snug">
                  {titleCase(headline.item)} · national mean observation
                </p>
                <p className="kicker">RM / {headline.unit}</p>
              </div>
              <PriceLineChart
                points={headline.series.map((p) => ({
                  label: p.label ?? monthLabel(p.month),
                  price: p.avg_price,
                  n_obs: p.n_obs,
                }))}
                height={356}
                ariaLabel={`National mean observed price of ${headline.item} from ${monthLabel(
                  headline.series[0].month,
                )} to ${monthLabel(
                  headline.series[headline.series.length - 1].month,
                )}, ending at RM ${headline.latest_price.toFixed(2)} per ${headline.unit}.`}
              />
              <figcaption className="mt-3 border-t border-line pt-2">
                <SourceNote>
                  PriceCatcher monthly mean of premise-level observations.{" "}
                  {referencePoint ? `${monthLabel(period.reference_month)} reference, ` : ""}
                  {shortDate(status.latest_observation_date)} latest record.
                </SourceNote>
              </figcaption>
              <ChartDataTable
                caption={`${headline.item} monthly mean observed price`}
                columns={["Month", "RM", "Observations"]}
                rows={headline.series.map((p) => [
                  monthLabel(p.month),
                  p.avg_price.toFixed(2),
                  num(p.n_obs),
                ])}
              />
            </figure>
          </div>

          {/* Movers */}
          <div className="mt-10 grid border-t border-line md:grid-cols-2">
            <div className="py-6 md:pr-10">
              <p className="kicker">Largest annual increases</p>
              <ul className="mt-3 list-rule">
                {movers.increases.map((m) => (
                  <li key={m.item_code}>
                    <Link
                      href={`/explorer/${m.item_code}`}
                      className="flex items-baseline justify-between gap-4 py-2.5 hover:bg-paper/70"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-[13px] text-ink">
                          {titleCase(m.item)}
                        </span>
                        <span className="block text-[10.5px] text-muted">
                          {titleCase(m.item_group)} · per {m.unit} ·{" "}
                          {rm(m.reference_price)} → {rm(m.latest_price)}
                        </span>
                      </span>
                      <Change value={m.change_pct}>{pct(m.change_pct)}</Change>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div className="border-t border-line py-6 md:border-l md:border-t-0 md:pl-10">
              <p className="kicker">Largest annual decreases</p>
              <ul className="mt-3 list-rule">
                {movers.decreases.map((m) => (
                  <li key={m.item_code}>
                    <Link
                      href={`/explorer/${m.item_code}`}
                      className="flex items-baseline justify-between gap-4 py-2.5 hover:bg-paper/70"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-[13px] text-ink">
                          {titleCase(m.item)}
                        </span>
                        <span className="block text-[10.5px] text-muted">
                          {titleCase(m.item_group)} · per {m.unit} ·{" "}
                          {rm(m.reference_price)} → {rm(m.latest_price)}
                        </span>
                      </span>
                      <Change value={m.change_pct}>{pct(m.change_pct)}</Change>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      ) : null}

      {/* 02 — Wider basket */}
      {index.length > 2 && (
        <section className="mt-16">
          <SectionHeading
            index="02"
            title="The wider basket"
            description={`The mean price of the ${index[index.length - 1].items} products observed in every complete month, indexed to 100 in ${monthLabel(
              index[0].month,
            )}. A composition-stable way to read the direction of everyday prices.`}
          />
          <div className="mt-6 border border-line bg-surface p-4 md:p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-serif text-[16px]">Mean observed item price, indexed</p>
              <p className="num text-[12px] text-muted">
                {monthLabel(index[0].month)} = 100 · latest {index[index.length - 1].value.toFixed(1)}
              </p>
            </div>
            <PriceLineChart
              points={index.map((p) => ({ label: p.label, price: p.value }))}
              height={230}
              ariaLabel={`Index of the mean observed price of ${
                index[index.length - 1].items
              } products present in every month, from ${monthLabel(index[0].month)} to ${monthLabel(
                index[index.length - 1].month,
              )}. Latest index value ${index[index.length - 1].value.toFixed(1)}.`}
              showArea={false}
              yDigits={1}
            />
            <p className="mt-3 border-t border-line pt-2 text-[10.5px] leading-relaxed text-muted">
              The index averages the monthly mean observed price of each product, then rescales the
              series. It is sensitive to the item mix; read it as a direction, not an inflation
              measure.
            </p>
          </div>
        </section>
      )}

      {/* 03 — Price movement */}
      {headline && headlineOption && (
        <section className="mt-16">
          <SectionHeading
            index="03"
            title="Price movement"
            description="Choose a product, window and aggregation to trace what was actually observed. Monthly values pool every premise; weekly and daily values are national."
          />
          <div className="mt-6">
            <PriceMovement
              options={options}
              initialItem={headlineOption}
              initialPoints={headline.series.map((p) => ({
                period: p.month,
                label: p.label ?? monthLabel(p.month),
                price: p.avg_price,
                n_obs: p.n_obs,
              }))}
            />
          </div>
        </section>
      )}

      {/* 04 — Geography */}
      {initialGeo && geoOption && (
        <section className="mt-16">
          <SectionHeading
            index="04"
            title="Where prices differ"
            description={`The same product, the same month, different states. Select a product and compare each state's mean observation with the national mean for ${monthLabel(
              geography.month,
            )}.`}
          />
          <div className="mt-6">
            <Geography options={options} initialItem={geoOption} initial={initialGeo} />
          </div>
        </section>
      )}

      {/* 05 — Latest observations */}
      <section className="mt-16">
        <SectionHeading
          index="05"
          title="Latest observations"
          description={`Individual premise-level records from the most recent collection day, ${shortDate(
            status.latest_observation_date,
          )}. Sort the columns to inspect the raw evidence.`}
        >
          <Link href="/explorer" className="text-[12px] font-medium text-primary link-underline">
            Open Price Explorer →
          </Link>
        </SectionHeading>
        <div className="mt-6">
          <LatestObservations rows={overview.latest_observations} />
        </div>
      </section>

      <footer className="mt-16 border-t border-line-strong pt-5 text-[10.5px] leading-relaxed text-muted">
        <p className="max-w-[90ch]">
          Source: <span className="text-ink">PriceCatcher</span>, Ministry of Domestic Trade and
          Department of Statistics Malaysia, published on{" "}
          <a
            href={status.source_url}
            className="link-underline hover:text-primary"
            rel="noreferrer"
            target="_blank"
          >
            data.gov.my
          </a>{" "}
          under CC BY 4.0. Processed {shortDate(status.processed_at)}. Price observations are not
          official inflation statistics; see{" "}
          <Link href="/methodology" className="link-underline hover:text-primary">
            Methodology &amp; Data
          </Link>{" "}
          for definitions and limitations.
        </p>
        <p className="mt-3 font-serif text-[13px] italic text-muted">
          Evidence first. Clarity always. Design with purpose.
        </p>
      </footer>
    </div>
  );
}
