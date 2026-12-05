import Link from "next/link";
import { notFound } from "next/navigation";
import { PriceLineChart } from "@/components/charts/PriceLineChart";
import { ChartDataTable } from "@/components/ui/ChartDataTable";
import { Change } from "@/components/ui/Change";
import { Breadcrumbs, SectionHeading, SourceNote } from "@/components/ui/Layout";
import { EmptyState, ErrorNotice } from "@/components/ui/States";
import { ApiError, getServer } from "@/lib/api";
import { monthLabel, num, pct, rm, shortDate, titleCase } from "@/lib/format";
import type { ProductDetail, RecentObservations } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  try {
    const detail = await getServer<ProductDetail>(`/products/${code}`);
    return { title: titleCase(detail.item.item) };
  } catch {
    return { title: "Product" };
  }
}

export default async function ProductPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!/^\d+$/.test(code)) notFound();

  let detail: ProductDetail;
  let recent: RecentObservations;
  try {
    [detail, recent] = await Promise.all([
      getServer<ProductDetail>(`/products/${code}`),
      getServer<RecentObservations>(`/prices/latest?item=${code}&limit=25`),
    ]);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    return (
      <div className="px-6 pb-24 md:px-10 xl:px-14">
        <Breadcrumbs items={[{ label: "Overview", href: "/" }, { label: "Price Explorer", href: "/explorer" }, { label: "Product" }]} />
        <ErrorNotice message={(error as Error).message} />
      </div>
    );
  }

  const { item, series, stats } = detail;
  const first = series[0];
  const latestPoint = series.find((p) => p.month === detail.month) ?? series[series.length - 1];
  const last = series[series.length - 1];

  return (
    <div className="px-6 pb-20 md:px-10 xl:px-14">
      <div className="pt-8">
        <Breadcrumbs
          items={[
            { label: "Overview", href: "/" },
            { label: "Price Explorer", href: "/explorer" },
            { label: titleCase(item.item) },
          ]}
        />
      </div>

      <header className="border-b border-line pb-9">
        <div className="grid gap-8 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-8">
            <p className="kicker text-primary">
              {titleCase(item.item_group)} · {titleCase(item.item_category)}
            </p>
            <h1 className="mt-3 max-w-[24ch] font-serif text-[clamp(2.1rem,3.8vw,3.4rem)] leading-[1.04] tracking-[-0.012em]">
              {titleCase(item.item)}
            </h1>
            <p className="mt-4 max-w-[64ch] text-[15px] leading-relaxed text-muted">
              Per {item.unit}. {num(stats.observations)} premise-level observations across{" "}
              {series.length} months, {monthLabel(first.month)} to {monthLabel(last.month)}. This is
              a record of observed retail prices, not a controlled price index.
            </p>
            <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-[12px]">
              <Link href={`/locations?item=${item.item_code}`} className="font-medium text-primary link-underline">
                Compare states →
              </Link>
              <Link href={`/forecast?item=${item.item_code}`} className="text-muted link-underline">
                Forecast this series
              </Link>
              <Link href={`/anomalies?item=${item.item_code}`} className="text-muted link-underline">
                Check unusual observations
              </Link>
            </div>
          </div>

          <aside className="lg:col-span-4 lg:border-l lg:border-line lg:pl-8">
            <p className="kicker">Latest monthly mean</p>
            <p className="num mt-2 text-[38px] leading-none tracking-[-0.02em]">{rm(detail.latest_price)}</p>
            <p className="mt-1 text-[11px] text-muted">
              {monthLabel(latestPoint.month)} · {num(latestPoint.n_obs)} observations · per {item.unit}
            </p>
            <dl className="mt-5 space-y-2 border-t border-line pt-4 text-[12px]">
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-muted">Change vs year earlier</dt>
                <dd>
                  {detail.change_yoy_pct === null ? (
                    <span className="text-muted">Not available</span>
                  ) : (
                    <Change value={detail.change_yoy_pct}>{pct(detail.change_yoy_pct)}</Change>
                  )}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-muted">Latest premise record</dt>
                <dd className="num">{shortDate(detail.latest_observation_date)}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-muted">Months covered</dt>
                <dd className="num">{series.length}</dd>
              </div>
            </dl>
          </aside>
        </div>
      </header>

      <section className="mt-12">
        <SectionHeading
          index="01"
          title="Observed price history"
          description="National monthly mean of every matching premise observation. Hover for the month and value; open the data table for the exact figures."
        />
        <figure className="mt-6 border border-line bg-surface p-4 md:p-5">
          <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-serif text-[16px]">Monthly mean observation</p>
            <p className="kicker">RM / {item.unit}</p>
          </div>
          <PriceLineChart
            points={series.map((p) => ({ label: monthLabel(p.month), price: p.avg_price, n_obs: p.n_obs }))}
            height={360}
            ariaLabel={`National monthly mean observed price of ${item.item}, from ${monthLabel(first.month)} to ${monthLabel(last.month)}.`}
          />
          <figcaption className="mt-3 border-t border-line pt-2">
            <SourceNote>
              PriceCatcher premise-level observations, averaged by month. Shaded area is the line,
              not a confidence interval.
            </SourceNote>
          </figcaption>
          <ChartDataTable
            caption={`Monthly mean, minimum and maximum observed price for ${item.item}`}
            columns={["Month", "Mean RM", "Lowest record", "Highest record", "Observations"]}
            rows={series.map((p) => [
              monthLabel(p.month),
              p.avg_price.toFixed(2),
              p.min_price.toFixed(2),
              p.max_price.toFixed(2),
              num(p.n_obs),
            ])}
          />
        </figure>

        <dl className="mt-6 grid grid-cols-2 gap-px border border-line bg-line md:grid-cols-4">
          {[
            { label: `${series.length}-month mean`, value: rm(stats.mean) },
            { label: "Lowest monthly mean", value: rm(stats.min) },
            { label: "Highest monthly mean", value: rm(stats.max) },
            {
              label: "Monthly volatility",
              value: stats.volatility_pct === null ? "—" : `${stats.volatility_pct.toFixed(2)}%`,
              note: "standard deviation of month-on-month change",
            },
            { label: "Lowest single record", value: rm(stats.min_observation_price) },
            { label: "Highest single record", value: rm(stats.max_observation_price) },
            { label: "Observations", value: num(stats.observations) },
            { label: "Months covered", value: num(series.length) },
          ].map((cell) => (
            <div key={cell.label} className="bg-surface px-4 py-4">
              <dt className="kicker">{cell.label}</dt>
              <dd className="num mt-1.5 text-[18px]">{cell.value}</dd>
              {"note" in cell && cell.note && (
                <p className="mt-1 text-[9.5px] leading-tight text-muted">{cell.note}</p>
              )}
            </div>
          ))}
        </dl>
        <p className="mt-2 text-[10.5px] leading-relaxed text-muted">
          Lowest and highest single records are kept as published and can include data-entry
          errors. Use{" "}
          <Link href={`/anomalies?item=${item.item_code}`} className="text-primary link-underline">
            Anomaly Watch
          </Link>{" "}
          to inspect them against their local range.
        </p>
      </section>

      <section className="mt-14">
        <SectionHeading
          index="02"
          title="Latest premise observations"
          description={`The most recent raw records for this product, one per premise and day. Latest collection: ${shortDate(recent.latest_date)}.`}
        >
          <Link href={`/anomalies?item=${item.item_code}`} className="text-[12px] font-medium text-primary link-underline">
            Inspect for anomalies →
          </Link>
        </SectionHeading>
        {recent.observations.length === 0 ? (
          <div className="mt-6">
            <EmptyState
              title="No recent records in the observation window"
              message="This product has historical monthly data but no premise-level records in the recent observation window."
            />
          </div>
        ) : (
          <div className="scroll-thin mt-6 overflow-x-auto border border-line bg-surface">
            <table className="w-full min-w-[680px] border-collapse text-[12.5px]">
              <caption className="sr-only">Recent premise-level observations</caption>
              <thead>
                <tr className="border-b border-line-strong">
                  {["Date", "Premise", "District", "State", "Type", "Price"].map((h, i) => (
                    <th
                      key={h}
                      scope="col"
                      className={`whitespace-nowrap px-4 py-2.5 text-[9.5px] font-semibold uppercase tracking-[0.11em] text-muted ${
                        i === 5 ? "text-right" : "text-left"
                      }`}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {recent.observations.map((o, i) => (
                  <tr key={`${o.premise}-${o.date}-${i}`} className="border-b border-line/70 last:border-0 hover:bg-paper/70">
                    <td className="num whitespace-nowrap px-4 py-2 text-muted">{shortDate(o.date)}</td>
                    <td className="px-4 py-2 text-ink">{titleCase(o.premise)}</td>
                    <td className="px-4 py-2 capitalize text-muted">{o.district.toLowerCase()}</td>
                    <td className="whitespace-nowrap px-4 py-2 text-muted">{o.state}</td>
                    <td className="whitespace-nowrap px-4 py-2 capitalize text-muted">
                      {o.premise_type.toLowerCase()}
                    </td>
                    <td className="num whitespace-nowrap px-4 py-2 text-right text-ink">{rm(o.price)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
