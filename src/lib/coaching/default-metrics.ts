/**
 * The metric tiles a founder starts with.
 *
 * Seeded on a user's FIRST coaching session (not at signup), and only
 * when they have none at all. Adding an entry here therefore reaches
 * new users only — anyone who already has metrics keeps the set they
 * started with. scripts/backfill-default-metrics.ts exists for pushing
 * a new one out to existing users deliberately.
 *
 * Extracted from the create-session route so the list has one home and
 * the backfill can't drift from what new users get.
 */

export interface DefaultMetric {
  name: string;
  definition: string;
  format: "number" | "currency";
  isDefault: true;
  order: number;
}

export const DEFAULT_COACHING_METRICS: DefaultMetric[] = [
  {
    name: "Customer Count",
    definition: "Number of paying customers (signed contract, active subscription, etc.)",
    format: "number",
    isDefault: true,
    order: 0,
  },
  {
    name: "New Customers Added",
    definition: "Last Two Weeks",
    format: "number",
    isDefault: true,
    order: 1,
  },
  {
    name: "Customers Lost",
    definition: "Last Two Weeks",
    format: "number",
    isDefault: true,
    order: 2,
  },
  {
    name: "ARR",
    definition: "Annual Recurring Revenue — total annualized value of recurring contracts",
    format: "currency",
    isDefault: true,
    order: 3,
  },
  {
    name: "Opportunities in Pipeline",
    definition: "Currently Open",
    format: "number",
    isDefault: true,
    order: 4,
  },
  {
    name: "First Meetings with Good Potential Fit Prospects",
    definition: "Per Week Per Rep",
    format: "number",
    isDefault: true,
    order: 5,
  },
  {
    name: "Total Meetings with Good Potential Fit Prospects",
    definition: "Per Week Per Rep",
    format: "number",
    isDefault: true,
    order: 6,
  },
];
