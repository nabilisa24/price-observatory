import { PageHeader } from "@/components/ui/Layout";
import { ErrorNotice } from "@/components/ui/States";
import { BasketWorkbench } from "@/components/basket/BasketWorkbench";
import { getServer } from "@/lib/api";

export const dynamic = "force-dynamic";

export const metadata = { title: "Grocery Basket" };

type Candidate = { item_code: number; item: string; unit: string; observations: number };

export default async function BasketPage() {
  let suggestions: Candidate[];
  try {
    const res = await getServer<{ items: Candidate[] }>("/anomalies/candidates");
    suggestions = res.items;
  } catch (error) {
    return (
      <div className="px-6 pb-24 md:px-10 xl:px-14">
        <PageHeader kicker="Grocery Basket · 06" title="What does a basket actually cost?" />
        <div className="mt-8">
          <ErrorNotice message={(error as Error).message} />
        </div>
      </div>
    );
  }

  return (
    <div className="px-6 pb-20 md:px-10 xl:px-14">
      <PageHeader
        kicker="Grocery Basket · 06"
        title="The same groceries, priced where you live."
        lede="Add products and quantities, then compare the estimated basket total across states. Totals use the latest complete month and only products that were actually observed in that state. A missing product is never priced at zero."
        aside={
          <div className="border-l-2 border-primary pl-4">
            <p className="kicker">Method</p>
            <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
              Basket total = Σ(product unit mean × quantity). Each line contributes a state-level
              monthly mean with its observation count attached.
            </p>
          </div>
        }
      />

      <div className="mt-8">
        <BasketWorkbench suggestions={suggestions} />
      </div>

      <section className="mt-14 border-t border-line-strong pt-5">
        <h2 className="font-serif text-[22px]">How a basket total is built</h2>
        <div className="mt-4 grid gap-6 text-[12.5px] leading-relaxed text-muted md:grid-cols-3">
          <div>
            <p className="kicker mb-1.5">Compatible units</p>
            <p>
              Products are used at their recorded PriceCatcher unit. Quantities multiply that unit
              price, so a 5 kg bag and a 1 kg bag are never silently treated as interchangeable.
            </p>
          </div>
          <div>
            <p className="kicker mb-1.5">Recent observations</p>
            <p>
              Totals use the latest complete month. Products with no observation in a state that
              month are reported as missing and excluded from the total.
            </p>
          </div>
          <div>
            <p className="kicker mb-1.5">Incomplete baskets</p>
            <p>
              A state with missing products is ranked after complete baskets. Its total covers fewer
              products, so it is comparable only with the same incomplete set.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
