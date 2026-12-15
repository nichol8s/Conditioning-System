/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        vertex: {
          bg: "#090d16",
          surface: "#0f172a",
          panel: "#151e32",
          border: "#23304a",
          accent: "#06b6d4",
          ok: "#10b981",
          warn: "#f59e0b",
          crit: "#ef4444",
          muted: "#64748b",
        },
      },
      fontFamily: {
        sans: ["Inter", "Segoe UI", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "Consolas", "monospace"],
      },
    },
  },
  plugins: [],
};
