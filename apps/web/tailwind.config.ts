import type { Config } from 'tailwindcss';

// Brand palette per PRD/Master doc §5 — client-confirmed, do not change.
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#3D0324', // deep wine — buttons, active nav, headers, links
          hover: '#2A0219',   // derived darker shade for hover/pressed states
        },
        secondary: {
          DEFAULT: '#A9927D', // warm taupe — secondary actions, borders, badges
          light: '#C7B7A6',   // derived lighter tint for subtle fills
        },
        surface: '#F2F4F3', // near-white page background — never pure #FFFFFF for large surfaces
      },
      fontFamily: {
        display: ['"Playfair Display"', 'serif'], // hero headlines, section titles — echoes wordmark
        sans: ['Inter', 'ui-sans-serif', 'system-ui'], // all UI, forms, body text, buttons
      },
    },
  },
  plugins: [],
} satisfies Config;
