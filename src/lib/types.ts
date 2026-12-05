export type DataStatus = {
  dataset: string;
  publisher: string;
  source_url: string;
  license: string;
  processed_at: string | null;
  latest_observation_date: string | null;
  months: string[];
  complete_months: string[];
  latest_complete_month: string;
  latest_month_is_partial: boolean;
  products: number;
  premises: number;
  states: number;
  observations: number;
  observations_latest_month: number;
  monitored_items_latest_month: number;
};

export type SeriesPoint = {
  month: string;
  avg_price: number;
  min_price: number;
  max_price: number;
  n_obs: number;
  n_premises?: number;
  label?: string;
};

export type Mover = {
  item_code: number;
  item: string;
  unit: string;
  item_group: string;
  item_category: string;
  latest_price: number;
  reference_price: number;
  latest_obs: number;
  reference_obs: number;
  change_pct: number;
  change_abs: number;
};

export type StatePrice = {
  state: string;
  avg_price: number;
  min_price: number;
  max_price: number;
  n_obs: number;
  n_premises: number;
  difference_pct: number | null;
  difference_abs: number | null;
};

export type ItemOption = {
  item_code: number;
  item: string;
  unit: string;
  item_group: string;
  months?: number;
  observations?: number;
};

export type Overview = {
  status: DataStatus;
  period: {
    latest_complete_month: string;
    reference_month: string;
    comparison: string;
    months_included: number;
  };
  metrics: {
    products: number;
    premises: number;
    states: number;
    observations: number;
    average_price: number;
    average_price_definition: string;
  };
  headline: (Mover & { series: SeriesPoint[] }) | null;
  index: { month: string; mean_item_price: number; items: number; value: number; label: string }[];
  movers: { increases: Mover[]; decreases: Mover[] };
  geography: {
    item_code: number | null;
    item: { item: string; unit: string } | null;
    month: string;
    states: StatePrice[];
    national: {
      avg_price: number;
      min_price: number;
      max_price: number;
      n_obs: number;
      n_premises: number;
    } | null;
  };
  latest_observations: {
    date: string;
    price: number;
    previous_price: number | null;
    item: string;
    unit: string;
    premise: string;
    state: string;
    district: string;
    premise_type: string;
    change_pct: number | null;
    change_abs: number | null;
  }[];
};

export type ProductRow = {
  item_code: number;
  item: string;
  unit: string;
  item_group: string;
  item_category: string;
  latest_price: number | null;
  observations: number | null;
  change_pct?: number | null;
  national_price?: number | null;
  difference_pct?: number | null;
};

export type ProductList = {
  month: string;
  reference_month: string;
  state: string | null;
  items: ProductRow[];
  total: number;
  page: number;
  page_size: number;
  pages: number;
};

export type ProductDetail = {
  item: { item_code: number; item: string; unit: string; item_group: string; item_category: string };
  month: string;
  latest_observation_date: string | null;
  latest_price: number;
  series: SeriesPoint[];
  stats: {
    mean: number;
    median: number;
    sd: number;
    min: number;
    max: number;
    n: number;
    volatility_pct: number | null;
    observations: number;
    min_observation_price: number;
    max_observation_price: number;
  };
  change_yoy_pct: number | null;
  change_yoy_month: string | null;
};

export type RecentObservation = {
  date: string;
  price: number;
  premise: string;
  state: string;
  district: string;
  premise_type: string;
};

export type RecentObservations = {
  item: { item: string; unit: string };
  observations: RecentObservation[];
  latest_date: string | null;
};

export type TrendResponse = {
  item_code: number;
  state: string | null;
  granularity: "monthly" | "weekly" | "daily";
  points: { period: string; label: string; price: number; n_obs: number }[];
};

export type LocationComparison = {
  item_code: number;
  item: { item: string; unit: string };
  month: string;
  states: StatePrice[];
  national: {
    avg_price: number;
    min_price: number;
    max_price: number;
    n_obs: number;
    n_premises: number;
  } | null;
  available_months: { month: string; n_obs: number }[];
};

export type ForecastResponse = {
  available: boolean;
  reason?: string;
  item: { item: string; unit: string };
  state: string | null;
  generated_at?: string;
  history: { month: string; label: string; price: number; n_obs: number }[];
  forecast?: {
    month: string;
    label: string;
    predicted_price: number;
    lower_interval: number;
    upper_interval: number;
  }[];
  model?: string;
  model_family?: string;
  model_version?: string;
  library_versions?: Record<string, string>;
  training_period?: { start: string; end: string; months: number };
  backtest?: {
    test_size_months: number;
    train_size_months: number;
    metrics: {
      model: string;
      family: string;
      mae: number;
      rmse: number;
      mape: number | null;
      eligible: boolean;
      note: string | null;
    }[];
  };
  skipped_models?: { model: string; reason: string }[];
  interval_note?: string;
  trend_slope_per_month?: number;
};

export type Anomaly = {
  date: string;
  price: number;
  premise_code: number;
  premise: string;
  state: string;
  district: string;
  premise_type: string;
  state_median: number;
  lower_bound: number;
  upper_bound: number;
  score: number;
  score_label: string;
  context_observations: number;
};

export type AnomalyResponse = {
  available: boolean;
  reason?: string;
  item?: { item_code: number; item: string; unit: string; item_group: string };
  method?: "iqr" | "zscore" | "isolation_forest";
  window_days?: number;
  period?: { start: string; end: string };
  observations_considered?: number;
  flagged_total?: number;
  direction?: { high: number; low: number };
  states_covered?: number;
  observations: Anomaly[];
  caveat?: string;
};

export type BasketResponse = {
  month: string;
  reference_state: string;
  reference_note: string;
  results: {
    state: string;
    total: number;
    items_covered: number;
    items_expected: number;
    complete: boolean;
    missing: { item_code: number; item: string | null; unit: string | null }[];
    lines: {
      item_code: number;
      item: string;
      unit: string;
      quantity: number;
      unit_price: number;
      line_total: number;
      observations: number;
      premises: number;
    }[];
    difference_pct: number | null;
  }[];
};
