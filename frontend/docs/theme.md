# Theme

All design tokens are in **`app/styles/theme.css`**, declared once with Tailwind v4's
`@theme static`. Each token becomes:

- **utilities** — `bg-brand-500`, `text-heading`, `rounded-field`, `shadow-card`, `h-field`
- **a CSS variable** — `var(--color-brand-500)` for plain CSS or inline styles

Tailwind's default colour palette and font-size scale are switched off, so only
design-system values exist. A typo like `bg-blue-500` simply produces no style.

## Colours

| Group | Tokens |
| --- | --- |
| Brand (indigo) | `brand-50` … `brand-800` (primary `brand-500` #4318FF) |
| Navy / ink | `navy-500` … `navy-900` |
| Neutrals | `gray-50` … `gray-700`, `white`, `black` |
| Status | `green-100/500/600`, `red-100/500/600`, `amber-100/500/700`, `cyan-300/500`, `coral-400/500` |

### Semantic aliases — use these in components

| Token | Maps to | Used for |
| --- | --- | --- |
| `heading` | navy-500 | titles |
| `body` | navy-700 | running text |
| `muted` | gray-500 | placeholders, captions |
| `subtle` | gray-600 | secondary meta |
| `link` | brand-500 | links |
| `page` | gray-100 | app background |
| `card` | white | surfaces |
| `sunken` | gray-100 | inset panels |
| `field` | white | input background |
| `line` | gray-200 | dividers |
| `line-field` | gray-300 | input borders |
| `icon` | gray-700 | default icon colour |
| `focus` | brand @ 22% | focus rings (`ring-focus`) |

## Typography

Fonts: **Plus Jakarta Sans** (`font-display`, headings) and **DM Sans** (`font-body`,
default). Icons: **Material Symbols Rounded** via `<Icon />`. All are loaded in `root.tsx`.

Sizes: `text-2xs` 10 · `text-xs` 12 · `text-sm` 14 · `text-md` 16 · `text-lg` 18 ·
`text-h3` 20 · `text-h2` 24 · `text-h1` 28 · `text-display` 34 · `text-display-lg` 44.

**Presets** — one class sets font family, weight, size and line height together:

| Class | Spec | Use |
| --- | --- | --- |
| `type-display` | 800 34/1.15 display, tight | hero headline |
| `type-title` | 800 28/1.2 display, tight | page / panel title |
| `type-card-title` | 700 20/1.3 display | card headers |
| `type-metric` | 700 24/1.3 display | numbers |
| `type-body` | 400 14/1.5 body | paragraphs |
| `type-label` | 500 14/1.5 body | labels, links, buttons |
| `type-caption` | 400 12/1.5 body | hints, meta |
| `type-eyebrow` | 700 10/1.4 display, caps, 0.12em | "STEP 1 OF 2" |

## Shape, elevation, sizing, motion

- Radius: `rounded-xs` 6 · `sm` 8 · `md` 12 · `lg` 16 · `xl` 20 · `2xl` 24 · `3xl` 30 · `pill` · `card` 20 · `field` 14
- Shadow: `shadow-xs`, `sm`, `card`, `float`, `brand`, `brand-soft`, `success`, `danger`
- Control heights: `h-field` 48 · `h-control-sm` 36 · `h-control-md` 44 · `h-control-lg` 54
- Gradients: `bg-gradient-brand`, `bg-gradient-sheen` (the auth hero)
- Easing: `ease-out`, `ease-in-out`

## Re-skinning (e.g. dark mode)

Components only read semantic tokens, so a new theme is just new values for them:

```css
/* app/styles/theme.css, after @theme */
[data-theme="dark"] {
  --color-heading: #ffffff;
  --color-body: #e0e5f2;
  --color-page: var(--color-navy-900);
  --color-card: var(--color-navy-800);
  --color-field: var(--color-navy-800);
  --color-line: var(--color-navy-700);
  --color-line-field: var(--color-navy-600);
}
```

Then set `data-theme="dark"` on `<html>`. The design didn't include a dark theme, so none ships.

## Adding a token

1. Add it inside `@theme static` using the right namespace (`--color-*`, `--radius-*`,
   `--shadow-*`, `--spacing-*`, `--text-*`).
2. Use it as a utility (`bg-your-token`). Add it to `/ui` if it's a colour.
