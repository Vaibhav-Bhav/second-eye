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
          DEFAULT: '#3B0A21', // deep wine — buttons, active nav, headers, links
          hover: '#2A0219',   // derived darker shade for hover/pressed states
        },
        secondary: {
          DEFAULT: '#A9927D', // warm taupe (Brand Cream)
          light: '#C7B7A6',
          dark: '#786350',
        },
        cream: {
          light: '#FAF7F2',    // Global Page Background
          surface: '#F2ECE4',  // Warm Surface / Card Background
          hover: '#E5DCCE',    // Elevated / Hover Cream
          border: '#D8CBB9',   // Soft Border / Divider
          input: '#EFE7DC',    // Input / Pill Fill
          accent: '#A9927D',   // Cream Accent (matches secondary)
        },
        surface: '#F2ECE4', // alias to cream.surface for backwards compatibility
        neutral: {
          50: '#FAF7F2',
          100: '#EFE7DC',
          200: '#E5DCCE',
          300: '#D8CBB9',
          400: '#C7B7A6',
          500: '#A9927D',
          600: '#786350',
          900: '#1E1A1C',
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
