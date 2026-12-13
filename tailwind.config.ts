import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#eefdf3",
          100: "#d6f9e1",
          200: "#aff1c6",
          300: "#79e4a4",
          400: "#3fcf7d",
          500: "#1ab35f",
          600: "#0f9150",
          700: "#107343",
          800: "#125b39",
          900: "#114b31",
        },
        ink: {
          50: "#f6f7f9",
          100: "#eceef2",
          200: "#d4d9e2",
          300: "#aeb7c7",
          400: "#8290a7",
          500: "#62718b",
          600: "#4c5972",
          700: "#3e485d",
          800: "#363e4f",
          900: "#303644",
        },
      },
      fontFamily: {
        sans: ["ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", "Helvetica", "Arial", "sans-serif"],
      },
      borderRadius: {
        xl: "0.9rem",
        "2xl": "1.25rem",
      },
    },
  },
  plugins: [],
};

export default config;
