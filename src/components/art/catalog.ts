/**
 * The illustration catalogue: one entry per file in `public/illustrations`.
 *
 * Dimensions are the SVG viewBox, declared here so every <img> reserves its box
 * and the layout does not shift when the artwork decodes (CLS = 0).
 * Artwork is decorative: it never carries information that exists only as a
 * picture, and every asset is described in its own <title>/<desc>.
 */
export const ILLUSTRATIONS = {
  // --- botanical / environmental -----------------------------------------
  "sidebar-botanical": { width: 320, height: 560 },
  "leaf-cluster": { width: 240, height: 180 },
  "airflow-waves": { width: 400, height: 160 },
  "soft-nature-texture": { width: 600, height: 400 },
  // --- Mumbai ------------------------------------------------------------
  "mumbai-skyline": { width: 1200, height: 240 },
  "mumbai-cityscape": { width: 900, height: 280 },
  "city-horizon": { width: 1200, height: 120 },
  // --- people ------------------------------------------------------------
  "family-walking": { width: 400, height: 280 },
  "person-walking": { width: 240, height: 280 },
  "family-outdoors": { width: 400, height: 300 },
  "community-people": { width: 400, height: 240 },
  // --- indoor ------------------------------------------------------------
  "indoor-room": { width: 400, height: 300 },
  "home-airflow": { width: 400, height: 240 },
  "air-purifier": { width: 160, height: 220 },
  "window-ventilation": { width: 260, height: 200 },
  "indoor-plants": { width: 200, height: 220 },
  // --- transport ---------------------------------------------------------
  "transport-walking": { width: 240, height: 120 },
  "transport-bicycle": { width: 240, height: 120 },
  "transport-scooter": { width: 240, height: 120 },
  "transport-bus": { width: 240, height: 120 },
  "transport-metro": { width: 240, height: 120 },
  "transport-car": { width: 240, height: 120 },
  "metro-train-scene": { width: 400, height: 200 },
  // --- community ---------------------------------------------------------
  "community-buildings": { width: 400, height: 240 },
  "cleaner-school-run": { width: 400, height: 260 },
  "community-clean-air": { width: 400, height: 240 },
  // --- AI identity -------------------------------------------------------
  "ai-mist": { width: 400, height: 240 },
  "ai-copilot-mark": { width: 96, height: 96 },
  "ai-explanation-visual": { width: 320, height: 200 },
} as const;

export type IllustrationName = keyof typeof ILLUSTRATIONS;
