import type { Config } from 'tailwindcss';

// Brand palette per PRD/Master doc §5 — client-confirmed, do not change.
// Extended with semantic tokens, neutral scale, and status colors per the
// admin build brief. Must stay in sync with apps/admin/tailwind.config.ts.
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
          DEFAULT: '#A9927D', // warm taupe — decorative only, fails WCAG AA as text (2.96:1)
          light: '#C7B7A6',   // derived lighter tint for subtle fills
          dark: '#786350',    // 5.68:1 contrast — use for anything with text on/in it
        },
        surface: '#F2F4F3', // near-white page background — never pure #FFFFFF for large surfaces
        neutral: {
          50: '#F8F7F7',
          300: '#C3BBC0',
          600: '#61565D',  // muted text, secondary labels
          900: '#1E1A1C',  // body text, headings
        },
        success: {
          DEFAULT: '#1E7B45',
          light: '#EFF6F2',
        },
        error: {
          DEFAULT: '#B3261E',
          light: '#FAF0EF',
        },
        warning: {
          DEFAULT: '#B45309',
          light: '#FAF3EE',
        },
      },
      fontFamily: {
        display: ['"Playfair Display"', 'serif'],     // hero headlines, section titles — echoes wordmark
        sans: ['Inter', 'ui-sans-serif', 'system-ui'], // all UI, forms, body text, buttons
      },
    },
  },
  plugins: [],
} satisfies Config;
