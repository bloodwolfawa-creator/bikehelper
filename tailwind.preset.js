/**
 * BikeHelper Tailwind Preset — v1.0
 * ---------------------------------------------------------------------------
 * 合入方式（Tailwind v3）：
 *   // tailwind.config.js
 *   import bikehelperPreset from './design/tailwind.preset.js'
 *   export default {
 *     presets: [bikehelperPreset],
 *     content: ['./index.html', './src/**\/*.{ts,tsx}'],
 *   }
 *
 * 约定：Tailwind 只负责"用哪个 token"，不负责"token 是什么"。
 * 所有颜色必须写成 `bh-*` 语义名，禁止出现 `bg-red-500` / `text-[#xxxxxx]`
 * 这类直写色值 —— 安全警示体系靠色相语义隔离，一旦直写就失效。
 */

/** 把 tokens.css 里的 :root 变量映射成 Tailwind 颜色键 */
const cssVar = (name) => `var(${name})`

export default {
  theme: {
    extend: {
      colors: {
        bh: {
          canvas: cssVar('--bh-graphite-900'),
          graphite: {
            950: cssVar('--bh-graphite-950'),
            900: cssVar('--bh-graphite-900'),
            850: cssVar('--bh-graphite-850'),
            800: cssVar('--bh-graphite-800'),
            750: cssVar('--bh-graphite-750'),
            700: cssVar('--bh-graphite-700'),
            600: cssVar('--bh-graphite-600'),
            500: cssVar('--bh-graphite-500'),
            400: cssVar('--bh-graphite-400'),
          },
          steel: {
            100: cssVar('--bh-steel-100'),
            200: cssVar('--bh-steel-200'),
            300: cssVar('--bh-steel-300'),
            400: cssVar('--bh-steel-400'),
            500: cssVar('--bh-steel-500'),
            600: cssVar('--bh-steel-600'),
            700: cssVar('--bh-steel-700'),
          },
          text: {
            1: cssVar('--bh-text-1'),
            2: cssVar('--bh-text-2'),
            3: cssVar('--bh-text-3'),
            disabled: cssVar('--bh-text-disabled'),
          },
          /* 交互青 */
          accent: cssVar('--bh-accent'),
          'accent-strong': cssVar('--bh-accent-strong'),
          'accent-soft': cssVar('--bh-accent-soft'),
          'accent-border': cssVar('--bh-accent-border'),
          /* 3D 作业目标橙 */
          target: cssVar('--bh-target'),
          'target-soft': cssVar('--bh-target-soft'),
          'target-border': cssVar('--bh-target-border'),
          /* 三语义警示：命名即语义，禁止互换 */
          danger: cssVar('--bh-alert-danger'),
          'danger-text': cssVar('--bh-alert-danger-text'),
          'danger-bg': cssVar('--bh-alert-danger-bg'),
          'danger-border': cssVar('--bh-alert-danger-border'),
          carbon: cssVar('--bh-alert-carbon'),
          'carbon-text': cssVar('--bh-alert-carbon-text'),
          'carbon-bg': cssVar('--bh-alert-carbon-bg'),
          'carbon-border': cssVar('--bh-alert-carbon-border'),
          pro: cssVar('--bh-alert-pro'),
          'pro-text': cssVar('--bh-alert-pro-text'),
          'pro-bg': cssVar('--bh-alert-pro-bg'),
          'pro-border': cssVar('--bh-alert-pro-border'),
          note: cssVar('--bh-alert-note'),
          'note-bg': cssVar('--bh-alert-note-bg'),
          'note-border': cssVar('--bh-alert-note-border'),
        },
      },
      borderColor: {
        hairline: cssVar('--bh-hairline'),
        'hairline-strong': cssVar('--bh-hairline-strong'),
        'hairline-subtle': cssVar('--bh-hairline-subtle'),
      },
      fontFamily: {
        sans: ['var(--bh-font-sans)'],
        mono: ['var(--bh-font-mono)'],
      },
      fontSize: {
        'bh-2xs': ['0.6875rem', { lineHeight: '1.35' }],
        'bh-xs': ['0.75rem', { lineHeight: '1.45' }],
        'bh-sm': ['0.8125rem', { lineHeight: '1.5' }],
        'bh-base': ['0.875rem', { lineHeight: '1.65' }],
        'bh-md': ['1rem', { lineHeight: '1.6' }],
        'bh-lg': ['1.25rem', { lineHeight: '1.35' }],
        'bh-xl': ['1.5rem', { lineHeight: '1.25' }],
        'bh-2xl': ['2rem', { lineHeight: '1.1' }],
      },
      borderRadius: {
        'bh-xs': cssVar('--bh-radius-xs'),
        'bh-sm': cssVar('--bh-radius-sm'),
        'bh-md': cssVar('--bh-radius-md'),
        'bh-lg': cssVar('--bh-radius-lg'),
      },
      boxShadow: {
        'bh-1': cssVar('--bh-shadow-1'),
        'bh-2': cssVar('--bh-shadow-2'),
        'bh-3': cssVar('--bh-shadow-3'),
        'bh-hud': cssVar('--bh-shadow-hud'),
        'bh-glow-accent': cssVar('--bh-glow-accent'),
        'bh-glow-target': cssVar('--bh-glow-target'),
      },
      spacing: {
        'bh-1': cssVar('--bh-space-1'),
        'bh-2': cssVar('--bh-space-2'),
        'bh-3': cssVar('--bh-space-3'),
        'bh-4': cssVar('--bh-space-4'),
        'bh-5': cssVar('--bh-space-5'),
        'bh-6': cssVar('--bh-space-6'),
        'bh-8': cssVar('--bh-space-8'),
        'bh-10': cssVar('--bh-space-10'),
        topbar: cssVar('--bh-topbar-h'),
        panel: cssVar('--bh-panel-w'),
      },
      transitionTimingFunction: {
        mech: cssVar('--bh-ease-mech'),
        snap: cssVar('--bh-ease-snap'),
      },
      transitionDuration: {
        'bh-1': cssVar('--bh-dur-1'),
        'bh-2': cssVar('--bh-dur-2'),
        'bh-3': cssVar('--bh-dur-3'),
      },
      zIndex: {
        canvas: '0',
        overlay: '10',
        hud: '20',
        panel: '30',
        topbar: '40',
        popover: '50',
        banner: '60',
        toast: '70',
      },
      backdropBlur: {
        bh: '18px',
        'bh-strong': '28px',
      },
    },
  },
  plugins: [],
}

/* ---------------------------------------------------------------------------
 * 常用组合速查（写成 @apply 时的推荐类串）
 *
 * 工程数值：      font-mono tabular-nums text-bh-text-1
 * 磨砂面板：      rounded-bh-lg border border-hairline bg-bh-graphite-800/70
 *                 backdrop-blur-bh shadow-bh-2
 * 主按钮：        rounded-bh-md border border-bh-accent-border bg-bh-accent-soft
 *                 text-cyan-300 hover:bg-bh-accent-soft-strong
 * 安全红线块：    rounded-bh-md border border-bh-danger-border border-l-[3px]
 *                 border-l-bh-danger bg-bh-danger-bg
 * 碳纤维警告块：  border-bh-carbon-border border-l-bh-carbon bg-bh-carbon-bg
 * 专业边界块：    border-bh-pro-border border-l-bh-pro bg-bh-pro-bg
 *                 + .bh-hatch
 * ------------------------------------------------------------------------- */
