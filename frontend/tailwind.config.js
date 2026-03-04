/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/**/*.{js,jsx,ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        bg: {
          DEFAULT: '#050B0A',
          surface: '#0C1614',
          highlight: '#13201D',
        },
        primary: {
          DEFAULT: '#22C55E',
          glow: '#4ADE80',
          dim: '#15803D',
        },
        secondary: {
          DEFAULT: '#06B6D4',
          glow: '#22D3EE',
          dim: '#0E7490',
        },
        accent: {
          DEFAULT: '#EAB308',
          glow: '#FACC15',
        },
        txt: {
          primary: '#F0FDF4',
          secondary: '#94A3B8',
          muted: '#475569',
        },
      },
      fontFamily: {
        heading: ['Unbounded', 'sans-serif'],
        body: ['Rajdhani', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
    },
  },
  plugins: [],
}
