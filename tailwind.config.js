/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        forest: { DEFAULT: '#003526', deep: '#002219', lift: '#0b4836' },
        cream: { DEFAULT: '#ffd6a0', soft: '#ffe6c4' },
        bark: { DEFAULT: '#593c2d', deep: '#3d271c' },
        sage: '#acbd86',
      },
      fontFamily: { sans: ['"Figtree Variable"', 'Helvetica Neue', 'Arial', 'sans-serif'] },
    },
  },
};
