/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/**/*.{js,jsx,ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: {
          DEFAULT: "#FAF8F4",
          subtle: "#F2EDE4",
          card: "#FFFFFF",
          muted: "#EAE3D7",
        },
        charcoal: {
          DEFAULT: "#191917",
          soft: "#4A4944",
          muted: "#78756E",
        },
        forest: {
          DEFAULT: "#1B3B2E",
          hover: "#132A20",
          light: "#2C5544",
          tint: "#EEF3F0",
          sage: "#D6E0DA",
        },
        olive: {
          DEFAULT: "#6B705C",
          light: "#8D927D",
          tint: "#F1F2EC",
        },
        line: {
          DEFAULT: "#E4DDD0",
          strong: "#C9C0B1",
        },
        stone: {
          border: "#E4DDD0",
          dark: "#C9C0B1",
        },
        terracotta: {
          DEFAULT: "#8E4A36",
          tint: "#F7ECE8",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "sans-serif"],
        serif: ['"Cormorant Garamond"', "Georgia", "serif"],
        display: ['"Cormorant Garamond"', "Georgia", "serif"],
      },
      boxShadow: {
        editorial: "0 1px 2px rgba(25, 25, 23, 0.03)",
        "editorial-hover": "0 8px 24px rgba(25, 25, 23, 0.05)",
      },
    },
  },
  plugins: [],
};
