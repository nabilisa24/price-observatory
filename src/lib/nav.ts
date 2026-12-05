export type NavItem = {
  href: string;
  label: string;
  index: string;
  hint: string;
};

export const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Analysis",
    items: [
      { href: "/", label: "Overview", index: "01", hint: "The current state of retail prices" },
      { href: "/explorer", label: "Price Explorer", index: "02", hint: "Search products and inspect history" },
      { href: "/locations", label: "Location Comparison", index: "03", hint: "Compare one product across states" },
      { href: "/forecast", label: "Price Forecast", index: "04", hint: "Evaluate and project price trends" },
      { href: "/anomalies", label: "Anomaly Watch", index: "05", hint: "Inspect unusual observations" },
      { href: "/basket", label: "Grocery Basket", index: "06", hint: "Cost a basket across locations" },
    ],
  },
  {
    label: "Reference",
    items: [
      { href: "/methodology", label: "Methodology & Data", index: "07", hint: "Sources, processing and limits" },
    ],
  },
];

export const NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);
