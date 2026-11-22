/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        navy: { 900: '#0b1a2e', 800: '#122440', 700: '#1b3357' },
        brand: { 50: '#ecfdf3', 100: '#d1fae0', 500: '#16a34a', 600: '#15803d' },
      },
    },
  },
  plugins: [],
}
