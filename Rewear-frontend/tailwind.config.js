/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/**/*.{js,jsx,ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: {
          DEFAULT: "#FAF8F5",
          subtle: "#F3EFE8",
          card: "#FFFFFF",
          muted: "#EAE4DA",
        },
        charcoal: {
          DEFAULT: "#1C1E1C",
          soft: "#4A4E49",
          muted: "#6F746E",
        },
        forest: {
          DEFAULT: "#1B4332",
          hover: "#143326",
          light: "#2D6A4F",
          tint: "#EAF2EE",
          sage: "#D8E5DD",
        },
        stone: {
          border: "#E5DFD5",
          dark: "#CFC7BA",
        },
        terracotta: {
          DEFAULT: "#B45339",
          tint: "#F9ECE8",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "sans-serif"],
        display: ["Manrope", "Inter", "system-ui", "sans-serif"],
      },
      boxShadow: {
        editorial: "0 1px 2px rgba(28, 30, 28, 0.04), 0 8px 24px rgba(28, 30, 28, 0.04)",
        "editorial-hover": "0 4px 12px rgba(28, 30, 28, 0.06), 0 18px 36px rgba(27, 67, 50, 0.08)",
      },
    },
  },
  plugins: [],
};
