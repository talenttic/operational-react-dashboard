/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#f0f2ff",
          100: "#e2e6ff",
          200: "#c6ceff",
          300: "#a7b3fb",
          400: "#7f8eef",
          500: "#6372e6",
          600: "#5766d6",
          700: "#4b59be",
        },
        ink: {
          900: "#3f4465",
          800: "#505679",
          700: "#61688c",
          500: "#8f96ab",
          400: "#a5abbb",
        },
        surface: {
          50: "#f3f4f8",
          100: "#eceef4",
          200: "#e3e6ef",
        },
      },
      fontFamily: {
        display: ['"Space Grotesk"', '"Avenir Next"', "ui-sans-serif", "system-ui", "sans-serif"],
        sans: ['"Manrope"', '"Segoe UI"', "ui-sans-serif", "system-ui", "sans-serif"],
      },
      boxShadow: {
        soft: "0 18px 42px rgba(35, 45, 93, 0.10)",
        float: "0 14px 26px rgba(86, 103, 219, 0.30)",
      },
    },
  },
  plugins: [require("@tailwindcss/forms")],
};
