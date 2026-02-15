/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{vue,js,ts}"],
  theme: {
    fontFamily: {
      sans: ["Inter", "system-ui", "-apple-system", "sans-serif"],
      mono: ["JetBrains Mono", "Fira Code", "Consolas", "monospace"],
    },
    extend: {
      colors: {
        surface: {
          950: "#08080a",
          900: "#0f0f13",
          850: "#131318",
          800: "#18181e",
          750: "#1c1c24",
          700: "#22222c",
          600: "#2a2a36",
          500: "#3a3a48",
        },
        accent: {
          purple: "#a855f7",
          "purple-light": "#c084fc",
          "purple-dim": "#7c3aed",
          "purple-glow": "#a855f740",
          gold: "#f59e0b",
          "gold-light": "#fbbf24",
          "gold-dim": "#d97706",
        },
      },
      boxShadow: {
        glow: "0 0 20px rgba(168, 85, 247, 0.15)",
        "glow-gold": "0 0 20px rgba(245, 158, 11, 0.15)",
        card: "0 1px 3px rgba(0, 0, 0, 0.4), 0 0 0 1px rgba(255, 255, 255, 0.03)",
      },
      backgroundImage: {
        "gradient-purple": "linear-gradient(135deg, #a855f7 0%, #7c3aed 100%)",
        "gradient-gold": "linear-gradient(135deg, #fbbf24 0%, #f59e0b 50%, #c084fc 100%)",
        "gradient-card": "linear-gradient(180deg, rgba(168, 85, 247, 0.05) 0%, transparent 100%)",
      },
    },
  },
  plugins: [],
};
