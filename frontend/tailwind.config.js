/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#0d1117',
        surface: '#161b22',
        border: '#30363d',
        green: { DEFAULT: '#26a641', light: '#3fb950' },
        red: { DEFAULT: '#da3633', light: '#f85149' },
        yellow: { DEFAULT: '#d29922', light: '#e3b341' },
        blue: { DEFAULT: '#388bfd', light: '#79c0ff' },
      },
    },
  },
  plugins: [],
};
