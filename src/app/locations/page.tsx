import { PageHeader } from "@/components/ui/Layout";
import { ErrorNotice } from "@/components/ui/States";
import { LocationWorkbench } from "@/components/locations/LocationWorkbench";
import { getServer } from "@/lib/api";
import type { ItemOption, LocationComparison } from "@/lib/types";
import { monthLabel } from "@/lib/format";
import { pickDefaultItem } from "@/lib/items";

export const dynamic = "force-dynamic";

export const metadata = { title: "Location Comparison" };

export default async function LocationsPage({
  searchParams,
}: {
  searchParams: Promise<{ item?: string }>;
}) {
  const params = await searchParams;
  let options: ItemOption[];
  try {
    const res = await getServer<{ items: ItemOption[] }>("/products/options");
    options = res.items;
  } catch (error) {
    return (
      <div className="px-6 pb-24 md:px-10 xl:px-14">
        <PageHeader kicker="Location Comparison · 03" title="The same product, in different places." />
        <div className="mt-8">
          <ErrorNotice message={(error as Error).message} />
        </div>
      </div>
    );
  }

  const requested = Number(params.item);
  // Continue the Overview lead story on the comparison page.
  const initialItem = pickDefaultItem(options, requested, "TIMUN");

  let initial: LocationComparison;
  try {
    initial = await getServer<LocationComparison>(`/locations/compare?item=${initialItem.item_code}`);
  } catch (error) {
    return (
      <div className="px-6 pb-24 md:px-10 xl:px-14">
        <PageHeader
          kicker="Location Comparison · 03"
          title="The same product, in different places."
          lede={`No state-level observations could be loaded for ${initialItem.item}.`}
        />
        <div className="mt-8">
          <ErrorNotice message={(error as Error).message} />
        </div>
      </div>
    );
  }

  return (
    <div className="px-6 pb-20 md:px-10 xl:px-14">
      <PageHeader
        kicker="Location Comparison · 03"
        title="The same product, in different places."
        lede="Select one product and one month. Each state's mean observation is compared with the national mean for the identical product, unit and period — with the observation count shown beside every figure."
        aside={
          <div className="border-l-2 border-primary pl-4">
            <p className="kicker">Reference period</p>
            <p className="mt-1 font-serif text-[22px] leading-tight">{monthLabel(initial.month)}</p>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
              State means are unweighted across premises. They describe the observed sample, not the
              whole state.
            </p>
          </div>
        }
      />

      <div className="mt-8">
        <LocationWorkbench options={options} initialItem={initialItem} initial={initial} />
      </div>

      <section className="mt-14 border-t border-line-strong pt-5">
        <h2 className="font-serif text-[22px]">Comparison rules</h2>
        <div className="mt-4 grid gap-6 text-[12.5px] leading-relaxed text-muted md:grid-cols-3">
          <div>
            <p className="kicker mb-1.5">Same definition</p>
            <p>
              Only the same product code and unit are compared. Different package sizes, grades or
              preparation states are not merged.
            </p>
          </div>
          <div>
            <p className="kicker mb-1.5">Same period</p>
            <p>
              All locations use the same month. A state with no observations for the period is left
              out rather than filled with another month&apos;s price.
            </p>
          </div>
          <div>
            <p className="kicker mb-1.5">Evidence visible</p>
            <p>
              Observation counts and premise counts sit next to each mean. Sparse means are
              indicative and should not be read as the price every consumer pays.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
