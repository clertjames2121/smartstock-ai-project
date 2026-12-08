/** @type {import('tailwindcss').Config} */
// Design tokens for the "Soft Sage" UI (cream paper, forest-green ink, sage accents, terracotta for urgent items).
// The old token names (navy, brand, slate, red ...) are kept and re-colored, so pages that were not restyled yet still match.
// Contrast notes (WCAG AA, 4.5:1 for text): slate-400 and up are safe on white AND on the cream page background;
// brand-500 is a darker sage than the design file (#7A9A7E) because white text on that sage is only about 3:1.
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Figtree', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        serif: ['"DM Serif Display"', 'Georgia', 'serif'],
      },
      colors: {
        // New names
        paper: { DEFAULT: '#faf7f2', 2: '#f3eee6' }, // page background, soft panels
        ink: '#23332a', // forest-green "black": text and the sidebar
        line: '#e8e1d5', // thin sand borders
        muted: '#5e6b61', // secondary text (5.2:1 on cream)
        sand: '#d9d2c3', // light text on the dark sidebar
        fog: '#b8b0a0', // small captions on the dark sidebar
        sage: { 50: '#f5f7f3', 100: '#e9f0e8', 300: '#8fae93', 500: '#7a9a7e' },
        terracotta: { 50: '#fcf5f1', 100: '#f6e9e3', 500: '#c97b5a', 700: '#914d36' },

        // Old names, new colors
        navy: { 900: '#23332a', 800: '#2d3e34', 700: '#304137' }, // sidebar and login panel
        brand: { 50: '#edf3ec', 100: '#e9f0e8', 500: '#4f7556', 600: '#3f6347' }, // primary green (buttons, active, "ok")
        slate: {
          50: '#f7f3ec', 100: '#f3eee6', 200: '#e8e1d5', 300: '#d9d2c3', 400: '#65726a',
          500: '#5e6b61', 600: '#4a5a50', 700: '#34463b', 800: '#23332a', 900: '#1a261f',
        },
        red: { 50: '#fcf5f1', 100: '#f6e9e3', 500: '#c97b5a', 600: '#a64b33', 700: '#914d36' }, // urgent / error
        orange: { 50: '#f8f1e3', 100: '#f2e7ce', 500: '#aa8d61', 600: '#855d21', 700: '#6b4a1a' }, // warning (ochre)
        blue: { 50: '#eef3f1', 100: '#e1eae6', 500: '#4d7a6b', 600: '#3c6657' }, // info
      },
      borderRadius: { lg: '12px', xl: '14px', '2xl': '16px' },
      boxShadow: {
        // "sm" is what every white card uses: a soft shadow plus a thin sand border.
        sm: '0 6px 24px rgba(53,65,57,.035), 0 0 0 1px #e8e1d5',
        xl: '0 16px 45px rgba(53,74,58,.12)',
      },
    },
  },
  plugins: [],
}
