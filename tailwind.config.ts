import type { Config } from 'tailwindcss';
import plugin from 'tailwindcss/plugin';

const config: Config = {
  // No hover on touch screens, where it would stay on after a tap
  future: { hoverOnlyWhenSupported: true },
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './lib/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    // A phone on its side is as wide as a tablet, but too low for its layout. Raw queries: no max-md or max-lg.
    screens: {
      sm: '640px',
      md: { raw: '(min-width: 768px) and (min-height: 500px)' },
      lg: { raw: '(min-width: 1024px) and (min-height: 500px)' },
    },
    extend: {
      // ── Palette ─────────────────────────────────────────────────────────
      colors: {
        // Backgrounds — void is also the ocean on the map
        void:     '#0B1219',
        base:     '#0E161F',
        surface:  '#121B25',
        elevated: '#1A2531',
        overlay:  '#1F2C3A',

        // Red pen of the circled figures, apart from the reds of the scale
        pen: '#FF3344',

        // Borders
        'border-subtle':  '#202D3B',
        'border-default': '#2C3C4E',
        'border-strong':  '#3D5066',
        'border-accent':  '#4C9AF2',

        // Text — muted stays above 5:1 on surface and elevated
        'text-primary':   '#EAF0F6',
        'text-secondary': '#B4C3D2',
        'text-muted':     '#8397AC',
        'text-inverse':   '#0B1219',

        // Accent
        'accent-blue':     '#5CA4F5',
        'accent-blue-dim': '#1F5A9E',

        // Score / weather bands — keep in sync with BAND_COLORS in lib/scoring.ts
        'score-excellent': '#129E84',
        'score-good':      '#7ACB9C',
        'score-fair':      '#F0CB57',
        'score-poor':      '#F0863A',
        'score-critical':  '#DB3F49',
        'score-nodata':    '#1E2A37',
      },

      // ── Typography ────────────────────────────────────────────────────────
      fontFamily: {
        sans: ['var(--font-inter)', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        mono: ['var(--font-jetbrains-mono)', 'Fira Code', 'monospace'],
      },

      fontSize: {
        '2xs': ['11px', { lineHeight: '1.4', fontWeight: '400' }],
        xs:    ['12px', { lineHeight: '1.45', fontWeight: '400' }],
        sm:    ['13px', { lineHeight: '1.5', fontWeight: '400' }],
        base:  ['14px', { lineHeight: '1.6', fontWeight: '400' }],
        md:    ['16px', { lineHeight: '1.4', fontWeight: '500' }],
        lg:    ['18px', { lineHeight: '1.3', fontWeight: '600' }],
        xl:    ['22px', { lineHeight: '1.2', fontWeight: '700' }],
        '2xl': ['28px', { lineHeight: '1.1', fontWeight: '700' }],
        '3xl': ['40px', { lineHeight: '1.0', fontWeight: '800' }],
      },

      // ── Spacing ───────────────────────────────────────────────────────────
      spacing: {
        '1': '4px',
        '2': '8px',
        '3': '12px',
        '4': '16px',
        '6': '24px',
        '8': '32px',
        '12': '48px',
      },

      // ── Border radius ─────────────────────────────────────────────────────
      borderRadius: {
        none: '0',
        sm:   '4px',
        md:   '8px',
        lg:   '12px',
        xl:   '16px',
        full: '999px',
      },

      // ── Box shadows ───────────────────────────────────────────────────────
      boxShadow: {
        xs:     '0 1px 2px rgba(0,0,0,0.4)',
        sm:     '0 2px 8px rgba(0,0,0,0.5)',
        md:     '0 4px 16px rgba(0,0,0,0.6), 0 1px 3px rgba(0,0,0,0.4)',
        lg:     '0 8px 32px rgba(0,0,0,0.7), 0 2px 8px rgba(0,0,0,0.5)',
        accent: '0 0 0 1px #4C9AF2',
      },

      // ── Transitions ───────────────────────────────────────────────────────
      transitionDuration: {
        fast:    '100',
        default: '200',
        slow:    '350',
        spring:  '400',
      },

      transitionTimingFunction: {
        spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
      },

      // ── Keyframes & animations ────────────────────────────────────────────
      keyframes: {
        'slide-in-right': {
          '0%':   { transform: 'translateX(100%)', opacity: '0' },
          '100%': { transform: 'translateX(0)',    opacity: '1' },
        },
        'slide-in-up': {
          '0%':   { transform: 'translateY(100%)', opacity: '0' },
          '100%': { transform: 'translateY(0)',    opacity: '1' },
        },
        'slide-in-left': {
          '0%':   { transform: 'translateX(-100%)', opacity: '0' },
          '100%': { transform: 'translateX(0)',     opacity: '1' },
        },
        'fade-in': {
          '0%':   { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'toast-in': {
          '0%':   { transform: 'translateY(8px)', opacity: '0' },
          '100%': { transform: 'translateY(0)',   opacity: '1' },
        },
      },

      animation: {
        'slide-in-right': 'slide-in-right 200ms ease-out',
        'slide-in-up':    'slide-in-up 250ms ease-out',
        'slide-in-left':  'slide-in-left 200ms ease-out',
        'fade-in':        'fade-in 200ms ease-out',
        'toast-in':       'toast-in 150ms ease-out',
      },
    },
  },
  // Inside an interface that is wide and low; see lib/orientation.ts
  plugins: [plugin(({ addVariant }) => addVariant('low', '[data-low] &'))],
};

export default config;
