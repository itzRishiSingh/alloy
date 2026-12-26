/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: ['selector', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        alloy: {
          base: 'var(--bg-base)',
          surface: 'var(--bg-surface)',
          elevated: 'var(--bg-elevated)',
          border: 'var(--border-subtle)',
          'border-strong': 'var(--border-strong)',
          text: 'var(--text-primary)',
          muted: 'var(--text-secondary)',
          dim: 'var(--text-tertiary)',
          amber: 'var(--accent)',
          'amber-warm': 'var(--accent-warm)',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      boxShadow: {
        'alloy-sm': 'var(--shadow-sm)',
        'alloy-md': 'var(--shadow-md)',
        'alloy-amber': '0 0 24px -4px rgba(245, 158, 11, 0.35)',
        'alloy-amber-lg': '0 0 36px -4px rgba(251, 146, 60, 0.45)',
      },
    },
  },
  plugins: [],
};
