// A small archive for dates before the retained society_points snapshot.
// These are individual published findings, never inputs to Studio's 0–10 index.
// Keep publication dates separate from the survey month. Server imports only.
import type { Region, Theme } from "./sources";

export type Trend = "better" | "worse" | "steady" | "mixed";
type Release = {
  region: Region;
  publisher: string;
  url: string;
  period: string;
  published: string;
  findings: Partial<Record<Theme, [Trend, string]>>;
};

export const releases: Release[] = [
  {
    region: "US",
    publisher: "New York Fed",
    url: "https://www.newyorkfed.org/newsevents/news/research/2026/20261109.html",
    period: "2026-10-01",
    published: "2026-11-09",
    findings: {
      jobs: [
        "mixed",
        "People saw a higher risk of losing their job (13.9%) and better odds of finding another (46.5%).",
      ],
      prices: ["steady", "Median inflation expected over the next year held at 3.9%."],
      affordability: [
        "worse",
        "The average chance people gave themselves of missing a minimum debt payment within three months rose to 13.8%.",
      ],
      wellbeing: ["steady", "Households’ outlook for their finances a year ahead barely changed."],
    },
  },
  {
    region: "US",
    publisher: "New York Fed",
    url: "https://www.newyorkfed.org/newsevents/news/research/2026/20261207",
    period: "2026-11-01",
    published: "2026-12-07",
    findings: {
      jobs: [
        "mixed",
        "People saw a higher risk of losing their own job (15.4%), yet put lower odds on a rise in national unemployment.",
      ],
      prices: ["better", "Median inflation expected over the next year fell from 3.9% to 3.5%."],
      affordability: [
        "better",
        "The average chance people gave themselves of missing a minimum debt payment within three months fell to 12.4%.",
      ],
      wellbeing: ["better", "Households were more optimistic about their finances a year ahead."],
    },
  },
  {
    region: "EU",
    publisher: "European Central Bank",
    url: "https://www.ecb.europa.eu/press/pr/date/2026/html/ecb.pr261023~a3d201c97c.en.html",
    period: "2026-09-01",
    published: "2026-10-23",
    findings: {
      jobs: [
        "worse",
        "Euro area consumers raised their estimate of unemployment a year ahead from 11.0% to 11.3%.",
      ],
      prices: ["worse", "Euro area consumers expected 3.1% inflation over the next year, up from 3.0%."],
      affordability: [
        "better",
        "Expected income growth in the euro area rose from 1.0% to 1.1% before inflation.",
      ],
    },
  },
  {
    region: "EU",
    publisher: "European Central Bank",
    url: "https://www.ecb.europa.eu/press/pr/date/2026/html/ecb.pr261127~2e53af695e.en.html",
    period: "2026-10-01",
    published: "2026-11-27",
    findings: {
      jobs: [
        "better",
        "Euro area consumers lowered their estimate of unemployment a year ahead from 11.3% to 11.0%.",
      ],
      prices: ["worse", "Euro area consumers expected 3.5% inflation over the next year, up from 3.1%."],
      affordability: [
        "worse",
        "Expected income growth in the euro area fell from 1.1% to 0.6% before inflation.",
      ],
    },
  },
  {
    region: "EU",
    publisher: "European Commission",
    url: "https://economy-finance.ec.europa.eu/document/download/1e455a38-643d-44ad-81dd-e71f6c17d3a1_en?filename=Flash_consumer_2026_10_en.pdf",
    period: "2026-10-01",
    published: "2026-10-22",
    findings: {
      wellbeing: ["worse", "The EU’s preliminary consumer confidence reading fell 1.2 points to −17.3."],
    },
  },
  {
    region: "EU",
    publisher: "European Commission",
    url: "https://economy-finance.ec.europa.eu/document/download/5c0a0ea5-f96e-461f-90df-794ad7da8645_en?filename=Flash_consumer_2026_11_en.pdf",
    period: "2026-11-01",
    published: "2026-11-20",
    findings: {
      wellbeing: [
        "better",
        "The EU’s preliminary consumer confidence reading rose 0.8 points to −16.5, still below its long-term average.",
      ],
    },
  },
];
