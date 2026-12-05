import { PageHeader } from "@/components/ui/Layout";
import { ErrorNotice } from "@/components/ui/States";
import { ForecastWorkbench } from "@/components/forecast/ForecastWorkbench";
import { getServer } from "@/lib/api";
import type { ForecastResponse, ItemOption } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata = { title: "Price Forecast" };

export default async function ForecastPage({
  searchParams,
}: {
  searchParams: Promise<{ item?: string }>;
}) {
  const params = await searchParams;
  let options: ItemOption[];
  let states: { state: string }[];
  try {
    const [optionData, locationData] = await Promise.all([
      getServer<{ items: ItemOption[] }>("/products/options"),
      getServer<{ states: { state: string }[] }>("/locations/states"),
    ]);
    options = optionData.items;
    states = locationData.states;
  } catch (error) {
    return (
      <div className="px-6 pb-24 md:px-10 xl:px-14">
        <PageHeader kicker="Price Forecast · 04" title="Where might prices go next?" />
        <div className="mt-8">
          <ErrorNotice message={(error as Error).message} />
        </div>
      </div>
    );
  }

  const requested = Number(params.item);
  const initialItem =
    options.find((o) => o.item_code === requested) ??
    options.find((o) => (o.months ?? 0) >= 14) ??
    options[0];

  let initial: ForecastResponse;
  try {
    initial = await getServer<ForecastResponse>(`/forecast?item=${initialItem.item_code}&horizon=6`);
  } catch (error) {
    return (
      <div className="px-6 pb-24 md:px-10 xl:px-14">
        <PageHeader kicker="Price Forecast · 04" title="Where might prices go next?" />
        <div className="mt-8">
          <ErrorNotice message={(error as Error).message} />
        </div>
      </div>
    );
  }

  return (
    <div className="px-6 pb-20 md:px-10 xl:px-14">
      <PageHeader
        kicker="Price Forecast · 04"
        title="A projection, not a promise."
        lede="Each forecast is a statistically fitted estimate of the next few monthly means, selected and scored by a chronological backtest against simple baselines. Observed history and estimated future are drawn differently, and every error metric is shown."
        aside={
          <div className="border-l-2 border-warning/60 pl-4">
            <p className="kicker">Read this first</p>
            <ul className="mt-2 space-y-2 text-[11.5px] leading-relaxed text-muted">
              <li>Estimates are not observed market prices.</li>
              <li>Models are scored on the most recent months, never randomly.</li>
              <li>
                PriceCatcher covers surveilled items, not the full consumer basket or official
                inflation.
              </li>
            </ul>
          </div>
        }
      />

      <div className="mt-8">
        <ForecastWorkbench
          options={options}
          states={states}
          initialItem={initialItem}
          initial={initial}
        />
      </div>

      <section className="mt-14 border-t border-line-strong pt-5">
        <h2 className="font-serif text-[22px]">Model notes</h2>
        <div className="mt-4 grid gap-6 text-[12.5px] leading-relaxed text-muted md:grid-cols-3">
          <div>
            <p className="kicker mb-1.5">Baselines first</p>
            <p>
              Seasonal naive (same month last year), last value and a linear trend are compared. A
              more complex model is only worth using if it beats these baselines on held-out months.
            </p>
          </div>
          <div>
            <p className="kicker mb-1.5">Chronological validation</p>
            <p>
              The final three months are withheld from fitting and predicted in order. Metrics come
              from those predictions, so no future information leaks into training.
            </p>
          </div>
          <div>
            <p className="kicker mb-1.5">Uncertainty</p>
            <p>
              The interval is ±1.96 × backtest RMSE. It reflects how wrong the selected model was on
              recent months, not every source of future uncertainty.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
