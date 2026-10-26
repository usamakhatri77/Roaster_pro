# Basics — Icon · IconButton · TextLink · BrandLockup · Card · Spinner

## Icon
```tsx
<Icon name="calendar_month" />              // 20px outlined
<Icon name="verified" size={18} filled className="text-brand-500" />
```
Material Symbols Rounded. Browse names at fonts.google.com/icons. Icons are `aria-hidden`,
so pair them with visible text or use `IconButton`.

## IconButton
```tsx
<IconButton icon="close" label="Close dialog" onClick={close} />
<IconButton icon="add" label="Add shift" variant="subtle" size="lg" />
```
`label` is required: it becomes `aria-label` and the tooltip. Variants: `ghost` (default),
`subtle`, `primary`. Sizes: `sm` 32 · `md` 40 · `lg` 48.

## TextLink
```tsx
<TextLink to="/forgot-password">Forgot password?</TextLink>
```
A React Router `Link` in brand colour. Use a plain `<a>` for external URLs.

## BrandLockup
```tsx
<BrandLockup />        // on light backgrounds
<BrandLockup onDark /> // on the gradient
```
Reads name and icon from `config/brand.ts`. Swap the icon tile for an `<img>` there once a
real logo exists.

## Card
```tsx
<Card padding="lg">…</Card>   // sm 16 · md 20 (default) · lg 24
```
White surface, `rounded-card` (20px), `shadow-card`.

## Spinner / FullPageSpinner
```tsx
<Spinner className="text-brand-500" />
<FullPageSpinner />   // route-level loading (auth guards, hydration)
```
Both have a screen-reader label (`label` prop, default "Loading").
