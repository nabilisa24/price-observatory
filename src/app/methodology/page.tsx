import Link from "next/link";
import { PageHeader } from "@/components/ui/Layout";
import { ErrorNotice } from "@/components/ui/States";
import { getServer } from "@/lib/api";
import { monthLabel, num, shortDate } from "@/lib/format";
import type { DataStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata = { title: "Methodology & Data" };

type Sources = {
  sources: {
    source_name: string;
    dataset_name: string;
    source_url: string;
    description: string;
    license: string;
    attribution: string;
    coverage: string;
    last_updated: string | null;
  }[];
  processing: {
    ingested_months: string[];
    processed_at: string | null;
    invalid_prices_rejected: boolean;
    duplicate_rule: string;
    aggregation: string;
    excluded_unknown_item_observations: string | null;
  };
};

const SECTIONS = [
  ["sources", "Sources & attribution"],
  ["limits", "What this data can and cannot say"],
  ["processing", "Processing"],
  ["aggregation", "Aggregation"],
  ["missing", "Missing data"],
  ["forecast", "Forecasting method"],
  ["anomaly", "Anomaly detection"],
  ["basket", "Basket method"],
  ["privacy", "Privacy & scope"],
  ["access", "Accessibility"],
];

export default async function MethodologyPage() {
  let sources: Sources | null = null;
  let status: DataStatus | null = null;
  const errors: string[] = [];
  try {
    sources = await getServer<Sources>("/data/sources");
  } catch (error) {
    errors.push((error as Error).message);
  }
  try {
    status = await getServer<DataStatus>("/data/status");
  } catch (error) {
    errors.push((error as Error).message);
  }

  return (
    <div className="px-6 pb-20 md:px-10 xl:px-14">
      <PageHeader
        kicker="Methodology & Data · 07"
        title="Show the working."
        lede="Every figure on this site is derived from published PriceCatcher records. This page documents where the data comes from, how it is cleaned and aggregated, how forecasts and anomalies are produced, and where the limits are."
      />

      {errors.length > 0 && (
        <div className="mt-6">
          <ErrorNotice
            title="Live dataset metadata is unavailable"
            message={errors[0]}
            hint="The methodology below is still accurate; live counts and processing timestamps require the analytics service."
          />
        </div>
      )}

      <div className="mt-10 grid gap-12 lg:grid-cols-12">
        <aside className="lg:col-span-3">
          <nav aria-label="On this page" className="lg:sticky lg:top-8">
            <p className="kicker border-b border-line pb-2">On this page</p>
            <ol className="mt-3 space-y-1.5 text-[12px]">
              {SECTIONS.map(([id, label], i) => (
                <li key={id}>
                  <a href={`#${id}`} className="flex gap-3 text-muted hover:text-primary">
                    <span className="num text-[10px] text-muted">{String(i + 1).padStart(2, "0")}</span>
                    {label}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        </aside>

        <div className="space-y-14 lg:col-span-9">
          <section id="sources" className="scroll-mt-8">
            <h2 className="border-t border-line-strong pt-4 font-serif text-[26px]">Sources &amp; attribution</h2>
            <p className="mt-3 max-w-[78ch] text-[13.5px] leading-relaxed text-muted">
              PriceCatcher observations are collected and verified by groundstaff and published by
              data.gov.my. Retail price observations are not the Consumer Price Index and are not a
              substitute for official inflation statistics.
            </p>
            <div className="mt-5 space-y-3">
              {sources?.sources.map((s) => (
                <article key={s.dataset_name} className="border border-line bg-surface p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-[14px] font-medium text-ink">{s.dataset_name}</h3>
                    <a
                      href={s.source_url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] text-primary link-underline"
                    >
                      {s.source_url.replace("https://", "")} ↗
                    </a>
                  </div>
                  <p className="mt-1 text-[11.5px] text-muted">{s.source_name}</p>
                  <p className="mt-2 text-[12.5px] leading-relaxed text-muted">{s.description}</p>
                  <dl className="mt-3 grid gap-x-6 gap-y-1.5 border-t border-line pt-2 text-[11px] sm:grid-cols-3">
                    <div>
                      <dt className="text-muted">Licence</dt>
                      <dd className="text-ink">{s.license}</dd>
                    </div>
                    <div>
                      <dt className="text-muted">Coverage used here</dt>
                      <dd className="num text-ink">{s.coverage ?? "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-muted">Data through</dt>
                      <dd className="num text-ink">
                        {s.last_updated ? shortDate(s.last_updated) : "Reference only"}
                      </dd>
                    </div>
                  </dl>
                  <p className="mt-2 text-[10.5px] leading-relaxed text-muted">
                    {s.attribution}
                  </p>
                </article>
              ))}
            </div>
            {status && (
              <dl className="mt-4 grid grid-cols-2 gap-px border border-line bg-line sm:grid-cols-4">
                {[
                  ["Latest observation", shortDate(status.latest_observation_date)],
                  ["Latest complete month", monthLabel(status.latest_complete_month)],
                  ["Months ingested", num(status.months.length)],
                  ["Valid observations", num(status.observations)],
                ].map(([label, value]) => (
                  <div key={label} className="bg-surface px-3 py-3">
                    <dt className="kicker">{label}</dt>
                    <dd className="num mt-1 text-[13px]">{value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </section>

          <section id="limits" className="scroll-mt-8">
            <h2 className="border-t border-line-strong pt-4 font-serif text-[26px]">
              What this data can and cannot say
            </h2>
            <div className="mt-4 grid gap-6 md:grid-cols-2">
              <div>
                <p className="kicker mb-2">It can show</p>
                <ul className="space-y-1.5 text-[12.5px] leading-relaxed text-muted">
                  <li>High-frequency price changes for specific surveilled items.</li>
                  <li>Differences between states and premises for the same item code and unit.</li>
                  <li>Observations that sit far outside their local comparison range.</li>
                  <li>Backtested projections from baselines, ARIMA and gated ML candidates.</li>
                </ul>
              </div>
              <div>
                <p className="kicker mb-2">It cannot show</p>
                <ul className="space-y-1.5 text-[12.5px] leading-relaxed text-muted">
                  <li>Official inflation. Use DOSM&apos;s CPI for that.</li>
                  <li>The price every consumer pays, or sales-weighted averages.</li>
                  <li>Intent, illegality or manipulation behind any outlier.</li>
                  <li>Prices for shops or products outside the PriceCatcher frame.</li>
                </ul>
              </div>
            </div>
            <p className="mt-4 max-w-[80ch] border-l-2 border-olive pl-3 text-[12px] leading-relaxed text-muted">
              data.gov.my&apos;s own caveat applies: the dataset is collected for price surveillance
              and is excellent for high-frequency analysis of specific items in specific locations.
              Inflation surveillance needs a different, representative design.
            </p>
          </section>

          <section id="processing" className="scroll-mt-8">
            <h2 className="border-t border-line-strong pt-4 font-serif text-[26px]">Processing</h2>
            <ol className="mt-4 space-y-3 text-[12.5px] leading-relaxed text-muted">
              <li>
                <span className="num mr-2 text-[10px] text-muted">01</span>
                Monthly PriceCatcher CSV files and the item and premise lookup tables are downloaded
                from data.gov.my. The raw files are retained unchanged in{" "}
                <code className="border border-line bg-surface px-1 text-[11px]">data/raw</code>.
              </li>
              <li>
                <span className="num mr-2 text-[10px] text-muted">02</span>
                Observation dates are normalised to ISO <code className="num text-[11px]">YYYY-MM-DD</code>;
                prices are cast to numbers. Non-positive or unparseable prices are rejected and never
                silently defaulted.
              </li>
              <li>
                <span className="num mr-2 text-[10px] text-muted">03</span>
                Exact duplicate rows on (date, premise, item, price) are removed before aggregation.
                Item and premise codes are resolved through the official lookup tables.
              </li>
              <li>
                <span className="num mr-2 text-[10px] text-muted">04</span>
                Currency is kept in Malaysian Ringgit (RM) with the source precision. No conversion,
                deflation or imputation is applied to observed prices.
              </li>
              <li>
                <span className="num mr-2 text-[10px] text-muted">05</span>
                Observations whose item code has no name or unit in the official lookup are excluded
                from every aggregate. They stay in the unchanged raw CSVs and are counted in the
                processing record; a product that cannot be defined cannot be compared.
              </li>
            </ol>
            {sources && (
              <p className="mt-3 text-[11px] leading-relaxed text-muted">
                {sources.processing.duplicate_rule} Last processing run:{" "}
                <span className="num">{shortDate(sources.processing.processed_at)}</span>. Months
                ingested: <span className="num">{sources.processing.ingested_months.join(", ")}</span>.
                {sources.processing.excluded_unknown_item_observations
                  ? ` ${Number(
                      sources.processing.excluded_unknown_item_observations,
                    ).toLocaleString("en-MY")} observations were excluded for undefined item codes.`
                  : ""}
              </p>
            )}
          </section>

          <section id="aggregation" className="scroll-mt-8">
            <h2 className="border-t border-line-strong pt-4 font-serif text-[26px]">Aggregation</h2>
            <dl className="mt-4 space-y-4">
              {[
                [
                  "Monthly mean observation",
                  "The unweighted arithmetic mean of every valid premise-level price for one product code, unit and month. Observation counts accompany every mean.",
                ],
                [
                  "State mean",
                  "The unweighted mean of premise observations for one product in one state and month. Premises are not weighted by size, sales or population.",
                ],
                [
                  "National mean",
                  "Every valid observation nationally for the product and month, pooled across premises and states. States with more premises therefore contribute more observations.",
                ],
                [
                  "Mean observed item price",
                  "The observation-weighted mean of all premise-level prices recorded in a month, used only as a compact headline metric. It is not an index and is affected by the item mix.",
                ],
                [
                  "Composition-stable index",
                  "For the wider-basket chart, only products observed in every complete month are kept. The mean of their monthly means is indexed to 100 in the first month.",
                ],
                [
                  "Year-on-year change",
                  "(current month mean − same month last year mean) ÷ same month last year mean × 100. Values without a comparable prior-year month are not shown.",
                ],
              ].map(([term, definition]) => (
                <div key={term} className="grid gap-1 border-b border-line pb-3 md:grid-cols-[200px_1fr] md:gap-6">
                  <dt className="text-[12.5px] font-medium text-ink">{term}</dt>
                  <dd className="text-[12.5px] leading-relaxed text-muted">{definition}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section id="missing" className="scroll-mt-8">
            <h2 className="border-t border-line-strong pt-4 font-serif text-[26px]">Missing data</h2>
            <p className="mt-3 max-w-[80ch] text-[12.5px] leading-relaxed text-muted">
              Missing products are not imputed. A state with no observation for a product is excluded
              from that product&apos;s ranking. A basket line with no observation is excluded from the
              total and reported as missing. Partial months are labelled and excluded from
              month-on-month or year-on-year comparisons. Series with fewer than 14 monthly points
              are not forecast, and machine-learning candidates need 24 training months before they
              can be selected.
            </p>
            <p className="mt-3 max-w-[80ch] text-[12.5px] leading-relaxed text-muted">
              Where a mean rests on few observations, the count is shown next to it. This is
              deliberately visible rather than hidden behind a single number.
            </p>
          </section>

          <section id="forecast" className="scroll-mt-8">
            <h2 className="border-t border-line-strong pt-4 font-serif text-[26px]">Forecasting method</h2>
            <p className="mt-3 max-w-[80ch] text-[12.5px] leading-relaxed text-muted">
              Models are fitted to the monthly national or state mean series. Candidates are seasonal
              naive (same month one year earlier), last observed value, linear trend (OLS), ARIMA(1,1,0)
              via statsmodels, a random forest (scikit-learn) and XGBoost. The machine-learning models
              use lagged price features and recursive multi-step prediction.
            </p>
            <p className="mt-3 max-w-[80ch] text-[12.5px] leading-relaxed text-muted">
              Evaluation is strictly chronological: the final months are withheld, predicted in order,
              and scored with MAE, RMSE and MAPE. No random split is used and no future value enters
              training. The eligible candidate with the lowest backtest MAE is selected for the
              displayed projection. The prediction interval is ±1.96 × its backtest RMSE.
            </p>
            <p className="mt-3 max-w-[80ch] text-[12.5px] leading-relaxed text-muted">
              With fewer than 24 monthly points, machine-learning candidates are reported for
              transparency but marked as limited history and cannot be selected: a handful of lagged
              observations is not enough to train them responsibly. The current PriceCatcher window
              therefore selects an explainable baseline or ARIMA.
            </p>
          </section>

          <section id="anomaly" className="scroll-mt-8">
            <h2 className="border-t border-line-strong pt-4 font-serif text-[26px]">Anomaly detection</h2>
            <p className="mt-3 max-w-[80ch] text-[12.5px] leading-relaxed text-muted">
              Three server-side methods are available. The interquartile range method flags
              observations below Q1 − 1.5 × IQR or above Q3 + 1.5 × IQR for the same product and
              state. The z-score method flags observations at or beyond three standard deviations from
              the state mean. Isolation Forest (scikit-learn, 2% contamination) scores each price
              within its product/state window and flags outliers that also fall outside the robust
              range. Every method also requires at least a 15% deviation from the state median.
              Comparisons use a 7, 30 or 90 day window.
            </p>
            <p className="mt-3 max-w-[80ch] border-l-2 border-negative/50 pl-3 text-[12.5px] leading-relaxed text-muted">
              A statistical outlier is not evidence of price manipulation, illegality or data error.
              Differences in package size, grade, outlet type, promotions, local supply and data entry
              can all produce an unusual observation. Each flagged row is labelled a potential unusual
              observation and links to its source record for inspection.
            </p>
          </section>

          <section id="basket" className="scroll-mt-8">
            <h2 className="border-t border-line-strong pt-4 font-serif text-[26px]">Basket method</h2>
            <p className="mt-3 max-w-[80ch] text-[12.5px] leading-relaxed text-muted">
              Basket total = Σ(product unit mean observed price × quantity). Unit means come from the
              latest complete month for each state. Products with no observation in a state that month
              are excluded and reported as missing; they are never treated as zero-priced. States
              with incomplete baskets are ranked separately from complete ones.
            </p>
          </section>

          <section id="privacy" className="scroll-mt-8">
            <h2 className="border-t border-line-strong pt-4 font-serif text-[26px]">Privacy &amp; scope</h2>
            <p className="mt-3 max-w-[80ch] text-[12.5px] leading-relaxed text-muted">
              The application has no accounts, no tracking cookies, no contact forms and no payment
              processing. It does not collect personal data. The only stored data is the published
              PriceCatcher dataset and its derived aggregates on the host running the API.
            </p>
            <p className="mt-3 max-w-[80ch] text-[12.5px] leading-relaxed text-muted">
              No government crest, logo or official branding is used. This is an independent
              analytical interface, not an official product of KPDN, DOSM or data.gov.my, and it does
              not replace the Consumer Price Index. Source attribution is retained wherever the data
              appears.
            </p>
          </section>

          <section id="access" className="scroll-mt-8">
            <h2 className="border-t border-line-strong pt-4 font-serif text-[26px]">Accessibility</h2>
            <p className="mt-3 max-w-[80ch] text-[12.5px] leading-relaxed text-muted">
              Navigation is keyboard operable with visible focus. Every chart has a text alternative
              and an expandable data table. Price direction is conveyed with a glyph and a text label
              as well as colour. Motion respects <code className="text-[11px]">prefers-reduced-motion</code>,
              tables can scroll horizontally, and layouts reflow to a single column on small screens.
            </p>
          </section>

          <section className="border-t border-line-strong pt-5">
            <p className="text-[10.5px] leading-relaxed text-muted">
              Attribution: Malaysia Open Data (data.gov.my), Ministry of Domestic Trade and
              Department of Statistics Malaysia. PriceCatcher is published under CC BY 4.0. This
              interface is an independent analytical layer and is not an official government product.
            </p>
            <p className="mt-3">
              <Link href="/" className="text-[12px] font-medium text-primary link-underline">
                ← Back to the Overview
              </Link>
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
