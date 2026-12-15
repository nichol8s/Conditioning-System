/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        vx: {
          black: "#000000",
          bg: "#080808",
          surface: "#111111",
          elevated: "#161616",
          border: "#242424",
          borderHover: "#363636",
          text: "#F5F5F5",
          secondary: "#A3A3A3",
          muted: "#737373",
          accent: "#00E5B0",
          accentDim: "rgba(0, 229, 176, 0.12)",
          ok: "#22C55E",
          warn: "#FFB547",
          crit: "#FF4545",
        },
      },
      fontFamily: {
        sans: ["Inter", "Segoe UI", "system-ui", "sans-serif"],
        display: ["Space Grotesk", "Inter", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "Consolas", "monospace"],
      },
    },
  },
  plugins: [],
};
