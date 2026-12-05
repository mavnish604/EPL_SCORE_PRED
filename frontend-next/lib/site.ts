export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://lapausa.live"
).replace(/\/+$/, "");

export const SITE_NAME = "lapausa";

export const SITE_TITLE =
  "lapausa — Football Match Forecasts, xG & Player Rankings";

export const SITE_DESCRIPTION =
  "Matchweek predictions, expected goals (xG), Poisson scoreline probabilities, projected league tables, and nine-position player rankings for Premier League, La Liga, and UEFA Champions League.";

export const OG_IMAGE = {
  url: "/og-image.jpg",
  width: 916,
  height: 488,
  alt: "lapausa — Matchday intelligence, xG forecasts & player rankings",
};

export const SITE_KEYWORDS = [
  "lapausa",
  "football match predictions",
  "Premier League predictions",
  "La Liga predictions",
  "Champions League predictions",
  "expected goals",
  "xG football analytics",
  "Poisson football model",
  "projected league standings",
  "football player rankings",
  "European XI",
  "soccer match forecasts",
];
