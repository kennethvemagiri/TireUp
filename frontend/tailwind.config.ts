import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        primary: '#0a0a0a',
        bg: '#fafafa',
        card: '#ffffff',
        border: '#e5e5e5',
        muted: '#737373',
        secondary: '#525252',
        subtle: '#a3a3a3',
      },
      borderRadius: {
        card: '8px',
        btn: '6px',
      },
      maxWidth: {
        layout: '1400px',
      },
    },
  },
  plugins: [],
}

export default config
