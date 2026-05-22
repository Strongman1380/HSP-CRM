/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'sans-serif'],
      },
      colors: {
        brand: {
          50: '#e0ffe0',
          100: '#ccffcc',
          500: '#00ff41',
          600: '#00cc33',
          700: '#009926',
          900: '#0a0f0a',
        },
        amber: {
          50:  '#e0ffe0',
          100: '#ccffcc',
          200: '#99ff99',
          300: '#66ff66',
          400: '#39ff14',
          500: '#00ff41',
          600: '#00cc33',
          700: '#009926',
          800: '#006619',
          900: '#003d0f',
          950: '#001a06',
        },
        blue: {
          50:  '#e0fff5',
          100: '#b3ffe0',
          200: '#80ffcc',
          300: '#4dffbb',
          400: '#00ffaa',
          500: '#00cc88',
          600: '#009966',
          700: '#006644',
          800: '#004d33',
          900: '#003322',
          950: '#001a11',
        },
      },
    },
  },
  plugins: [],
}
