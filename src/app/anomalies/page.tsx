import { PageHeader } from "@/components/ui/Layout";
import { ErrorNotice } from "@/components/ui/States";
import { AnomalyWorkbench } from "@/components/anomalies/AnomalyWorkbench";
import { getServer } from "@/lib/api";
import type { AnomalyResponse } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata = { title: "Anomaly Watch" };

type Candidate = { item_code: number; item: string; unit: string; observations: number };

export default async function AnomaliesPage({
  searchParams,
}: {
  searchParams: Promise<{ item?: string }>;
}) {
  const params = await searchParams;
  let candidates: Candidate[];
  try {
    const res = await getServer<{ items: Candidate[] }>("/anomalies/candidates");
    candidates = res.items;
  } catch (error) {
    return (
      <div className="px-6 pb-24 md:px-10 xl:px-14">
        <PageHeader kicker="Anomaly Watch · 05" title="Unusual observations, examined carefully." />
        <div className="mt-8">
          <ErrorNotice message={(error as Error).message} />
        </div>
      </div>
    );
  }

  const requested = Number(params.item);
  const initialItem = candidates.find((c) => c.item_code === requested) ?? candidates[0];

  let initial: AnomalyResponse;
  try {
    initial = await getServer<AnomalyResponse>(`/anomalies?item=${initialItem.item_code}&method=iqr&window=30`);
  } catch (error) {
    return (
      <div className="px-6 pb-24 md:px-10 xl:px-14">
        <PageHeader kicker="Anomaly Watch · 05" title="Unusual observations, examined carefully." />
        <div className="mt-8">
          <ErrorNotice message={(error as Error).message} />
        </div>
      </div>
    );
  }

  return (
    <div className="px-6 pb-20 md:px-10 xl:px-14">
      <PageHeader
        kicker="Anomaly Watch · 05"
        title="Outliers are questions, not verdicts."
        lede="This page flags observations that sit unusually far from what was recorded for the same product in the same state. It is a screening tool for investigation. A flag does not mean manipulation, error or wrongdoing — only that an observation is worth a second look."
        aside={
          <div className="border-l-2 border-negative/50 pl-4">
            <p className="kicker">Wording matters</p>
            <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
              Every row is labelled a <span className="text-ink">potential unusual observation</span>.
              The platform does not, and cannot, infer intent from a price outlier.
            </p>
          </div>
        }
      />

      <div className="mt-8">
        <AnomalyWorkbench candidates={candidates} initialItem={initialItem} initial={initial} />
      </div>
    </div>
  );
}
