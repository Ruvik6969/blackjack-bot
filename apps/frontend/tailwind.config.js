import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

/**
 * Tailwind maps onto the CSS custom properties declared in src/index.css, so the
 * colour system has exactly one source of truth and the chart palette and the UI
 * palette can never drift apart.
 *
 * The content globs are absolute on purpose: Tailwind resolves relative globs against
 * the working directory, so a dev server started from anywhere but this folder would
 * silently match no files and strip every class out of the stylesheet.
 *
 * @type {import('tailwindcss').Config}
 */
export default {
  content: [join(here, 'index.html'), join(here, 'src/**/*.{ts,tsx}')],
  theme: {
    extend: {
      colors: {
        surface: {
          0: 'var(--surface-0)',
          1: 'var(--surface-1)',
          2: 'var(--surface-2)',
          3: 'var(--surface-3)',
          4: 'var(--surface-4)',
        },
        accent: {
          DEFAULT: 'var(--accent)',
          soft: 'var(--accent-soft)',
          deep: 'var(--accent-deep)',
          contrast: 'var(--accent-contrast)',
        },
        act: {
          go: 'var(--act-go)',
          stop: 'var(--act-stop)',
          push: 'var(--act-push)',
          split: 'var(--act-split)',
          fold: 'var(--act-fold)',
        },
        ink: {
          DEFAULT: 'var(--text-primary)',
          secondary: 'var(--text-secondary)',
          muted: 'var(--text-muted)',
        },
        series: {
          1: 'var(--series-1)',
          2: 'var(--series-2)',
          3: 'var(--series-3)',
          4: 'var(--series-4)',
          neutral: 'var(--series-neutral)',
          negative: 'var(--series-negative)',
        },
        status: {
          good: 'var(--status-good)',
          warning: 'var(--status-warning)',
          serious: 'var(--status-serious)',
          critical: 'var(--status-critical)',
        },
        hairline: {
          DEFAULT: 'var(--hairline)',
          strong: 'var(--hairline-strong)',
        },
        grid: 'var(--grid)',
        tg: 'var(--tg-accent)',
      },
      fontFamily: {
        sans: ['var(--tg-font)', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
      borderRadius: {
        card: '20px',
      },
      boxShadow: {
        e1: 'var(--elev-1)',
        e2: 'var(--elev-2)',
        e3: 'var(--elev-3)',
      },
      keyframes: {
        'fade-up': {
          from: { opacity: '0', transform: 'translateY(6px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'pop-in': {
          '0%': { opacity: '0', transform: 'scale(0.88)' },
          '60%': { transform: 'scale(1.03)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        /* A card being dealt: it arrives from above and settles. */
        deal: {
          '0%': { opacity: '0', transform: 'translateY(-14px) rotate(-6deg) scale(0.9)' },
          '70%': { transform: 'translateY(1px) rotate(1deg) scale(1.02)' },
          '100%': { opacity: '1', transform: 'translateY(0) rotate(0) scale(1)' },
        },
        /* Draws attention to a recommendation without ever looping forever. */
        'pulse-once': {
          '0%': { boxShadow: '0 0 0 0 var(--accent-glow)' },
          '100%': { boxShadow: '0 0 0 14px rgba(0, 0, 0, 0)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        'slide-up': {
          from: { transform: 'translateY(100%)' },
          to: { transform: 'translateY(0)' },
        },
      },
      animation: {
        'fade-up': 'fade-up var(--dur) var(--spring)',
        'pop-in': 'pop-in 200ms var(--spring)',
        deal: 'deal 320ms var(--spring)',
        'pulse-once': 'pulse-once 700ms var(--ease)',
        shimmer: 'shimmer 1.4s linear infinite',
        'slide-up': 'slide-up 280ms var(--spring)',
      },
    },
  },
  plugins: [],
};
