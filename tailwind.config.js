/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
        latex: ['"STIX Two Text"', '"EB Garamond"', '"Times New Roman"', 'Georgia', 'serif'],
      },
      colors: {
        studio: {
          emerald: '#10b981',
          teal: '#0d9488',
          slate: '#0f172a',
        },
      },
    },
  },
  plugins: [],
};
