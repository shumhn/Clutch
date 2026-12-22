import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "#070b12",
        surface: "#0e1520",
        "surface-2": "#141e2d",
        "surface-3": "#1c2a3e",
        fg: "#f8fafc",
        muted: "#94a3b8",
        faint: "#64748b",
        up: "#34d399",
        "up-strong": "#10b981",
        down: "#ff6b4a",
        "down-strong": "#f05232",
        accent: "#22d3ee",
        "accent-strong": "#06b6d4",
        warn: "#fbbf24",
        background: "hsl(var(--background))",
        card: "hsl(var(--card))",
        popover: "hsl(var(--popover))",
        "muted-foreground": "hsl(var(--muted-foreground))",
        foreground: "hsl(var(--foreground))",
        border: "hsl(var(--border))",
        primary: "hsl(var(--primary))",
        "primary-foreground": "hsl(var(--primary-foreground))",
        ring: "hsl(var(--ring))",
      },
      fontFamily: {
        sans: ["var(--font-outfit)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["var(--font-jetbrains)", "ui-monospace", "monospace"],
        display: ["var(--font-display-face)", "ui-sans-serif", "system-ui", "sans-serif"],
        sub: ["var(--font-subhead)", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      borderRadius: {
        card: "26px",
        lg: "var(--radius)",
        xl: "calc(var(--radius) + 4px)",
      },
    },
  },
  plugins: [],
};
export default config;
