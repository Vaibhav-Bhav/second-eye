import type { Config } from 'tailwindcss';

// Golden Premium brand palette — client-confirmed rollout, do not change.
// primary  = Burgundy  #3B062C  — main brand, buttons, active nav, headers
// accent   = Gold      #D4AF37  — CTAs, highlights, active states
// slate    = Slate     #3A4A52  — body text, secondary headings, borders
// surface  = Off-White #F5F2E8  — page & card backgrounds
// Must stay in sync with apps/admin/tailwind.config.ts.
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        'deep-burgundy': '#5A0A2B',
        'dark-burgundy': '#3D0324',
        'premium-gold': '#D4AF37',
        primary: {
          DEFAULT: '#3B062C', // Burgundy — buttons, active nav, headers, links
          hover: '#2D0421',   // derived darker shade for hover/pressed states
        },
        accent: {
          DEFAULT: '#D4AF37', // Gold — CTAs, highlights, active states
          hover: '#B8962A',   // darker gold for hover states
        },
        slate: {
          DEFAULT: '#3A4A52', // Slate — body text, secondary headings, card borders
          light: '#5C6E79',   // lighter slate for muted text
        },
        secondary: {
          DEFAULT: '#D4AF37', // Gold (aliased as secondary for CTA consistency)
          light: '#E4C96A',
          dark: '#B8962A',
        },
        cream: {
          light: '#F5F2E8',   // Global Page Background (Off-White)
          surface: '#F5F2E8', // Warm Surface / Card Background (Off-White)
          hover: '#EAE6D6',   // Elevated / Hover surface
          border: '#3A4A52',  // Border color — use with opacity (e.g. border-cream-border/20)
          input: '#EDE9DB',   // Input / Pill Fill
          accent: '#D4AF37',  // Cream Accent (matches gold accent)
        },
        surface: '#F5F2E8',   // alias to cream.surface for backwards compatibility
        neutral: {
          50: '#F5F2E8',
          100: '#EDE9DB',
          200: '#EAE6D6',
          300: '#D6D0BE',
          400: '#B0A899',
          500: '#8A8070',
          600: '#6B6255',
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
        display: ['"Playfair Display"', 'serif'],      // hero headlines, section titles
        sans: ['Inter', 'ui-sans-serif', 'system-ui'], // all UI, forms, body text, buttons
      },
      keyframes: {
        drawAndFill: {
          '0%': { strokeDashoffset: '100', fillOpacity: '0' },
          '35%': { strokeDashoffset: '0', fillOpacity: '0' },
          '45%': { strokeDashoffset: '0', fillOpacity: '1' },
          '55%': { strokeDashoffset: '0', fillOpacity: '1' },
          '65%': { strokeDashoffset: '0', fillOpacity: '0' },
          '100%': { strokeDashoffset: '100', fillOpacity: '0' },
        },
      },
      animation: {
        'draw-loop': 'drawAndFill 4s ease-in-out infinite',
      },
    },
  },
  plugins: [],
} satisfies Config;
