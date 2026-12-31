export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ground: 'var(--ground)',
        surface: 'var(--surface)',
        'surface-sunk': 'var(--surface-sunk)',
        line: 'var(--line)',
        ink: 'var(--ink)',
        'ink-muted': 'var(--ink-muted)',
        action: 'var(--action)',
        verified: 'var(--verified)',
        'verified-tint': 'var(--verified-tint)',
        'ai-read': 'var(--ai-read)',
        'ai-read-tint': 'var(--ai-read-tint)',
        conflict: 'var(--conflict)',
        'conflict-tint': 'var(--conflict-tint)',
        missing: 'var(--missing)',
        'missing-tint': 'var(--missing-tint)',
      },
      fontFamily: {
        sans: ['"Archivo Variable"', 'system-ui', 'sans-serif'],
        serif: ['"Source Serif 4 Variable"', 'Georgia', 'serif'],
      },
      borderRadius: { field: '2px', dialog: '6px' },
    },
  },
  plugins: [],
};
