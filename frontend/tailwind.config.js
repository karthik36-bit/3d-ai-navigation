/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        background: "#090d16",
        surface: "#111827",
        panel: "#151f32",
        border: "#223049",
        accent: {
          DEFAULT: "#38bdf8",
          foreground: "#04121f",
        },
      },
    },
  },
  plugins: [],
};
