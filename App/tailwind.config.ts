import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        surface: "var(--surface)",
        "surface-raised": "var(--surface-raised)",
        "surface-border": "var(--surface-border)",
        foreground: "var(--foreground)",
        "foreground-muted": "var(--foreground-muted)",
        accent: "var(--accent)",
        "accent-hover": "var(--accent-hover)",
        "alert-red": "var(--alert-red)",
        "alert-amber": "var(--alert-amber)",
        // Stitch design system tokens
        "surface-dim": "#051424",
        "surface-container-lowest": "#010f1f",
        "surface-container-low": "#0d1c2d",
        "surface-container": "#122131",
        "surface-container-high": "#1c2b3c",
        "surface-container-highest": "#273647",
        "primary-container": "#2563eb",
        "on-primary-container": "#eeefff",
        "primary-soft": "#b4c5ff",
        "secondary-emerald": "#4edea3",
        "secondary-container": "#00a572",
        "tertiary-red": "#db0228",
        "on-surface": "#d4e4fa",
        "on-surface-variant": "#c3c6d7",
        "outline-border": "#8d90a0",
        "outline-variant": "#434655",
      },
    },
  },
  plugins: [],
};

export default config;

