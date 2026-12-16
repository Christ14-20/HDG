/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          red: '#FD0002',
          'red-deep': '#B30715',
          burgundy: '#4C0B14',
        },
        ink: '#101319',
        slate: {
          dark: '#1E242D',
          DEFAULT: '#474F61',
          light: '#7A8CA9',
        },
        canvas: '#101319',
        surface: '#1E242D',
        'surface-raised': '#252C37',
      },
      boxShadow: {
        card: '0 10px 28px rgba(16, 19, 25, 0.06)',
      },
    },
  },
  plugins: [],
}
