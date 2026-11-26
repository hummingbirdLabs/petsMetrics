import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      fontFamily: {
        display: [
          'var(--font-display)',
          'Fraunces',
          'Georgia',
          '"Songti SC"',
          '"Noto Serif SC"',
          '"SimSun"',
          'serif',
        ],
        body: [
          'var(--font-body)',
          'Inter',
          'system-ui',
          '-apple-system',
          '"PingFang SC"',
          '"Hiragino Sans GB"',
          '"Microsoft YaHei"',
          '"Noto Sans SC"',
          'sans-serif',
        ],
        mono: ['var(--font-mono)', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        paper: 'rgb(var(--paper) / <alpha-value>)',
        ink: 'rgb(var(--ink) / <alpha-value>)',
        forest: 'rgb(var(--forest) / <alpha-value>)',
        'forest-deep': 'rgb(var(--forest-deep) / <alpha-value>)',
        moss: 'rgb(var(--moss) / <alpha-value>)',
        clay: 'rgb(var(--clay) / <alpha-value>)',
        sand: 'rgb(var(--sand) / <alpha-value>)',
        line: 'rgb(var(--line) / <alpha-value>)',
        muted: 'rgb(var(--muted) / <alpha-value>)',
      },
      maxWidth: {
        content: '1120px',
        prose: '720px',
      },
    },
  },
  plugins: [],
};

export default config;
