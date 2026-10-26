# Button & ButtonLink

`app/components/ui/Button.tsx`

```tsx
import { Button, ButtonLink, buttonStyles } from "~/components/ui";

<Button onClick={save}>Save</Button>
<Button type="submit" fullWidth rightIcon="arrow_forward" loading={form.submitting}>Continue</Button>
<Button variant="secondary" leftIcon="arrow_back" onClick={back}>Back</Button>
<Button tone="danger" variant="secondary" leftIcon="delete">Delete</Button>
<ButtonLink to="/login" variant="subtle">Sign in</ButtonLink>
```

## Props

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `variant` | `"primary" \| "secondary" \| "subtle" \| "text"` | `"primary"` | solid · outline · tinted · bare |
| `tone` | `"brand" \| "success" \| "danger"` | `"brand"` | colour family |
| `size` | `"sm" \| "md" \| "lg"` | `"lg"` | 36 / 44 / 54 px tall |
| `shape` | `"pill" \| "rounded"` | `"pill"` | |
| `fullWidth` | `boolean` | `false` | |
| `leftIcon` / `rightIcon` | Material Symbols name | — | |
| `loading` | `boolean` | `false` | spinner replaces the label; button is disabled and `aria-busy` |
| `type` | native | `"button"` | set `"submit"` inside forms |
| …rest | native `<button>` props | | |

`ButtonLink` takes the same style props plus React Router `LinkProps` (`to`, `replace`, …).

`buttonStyles(opts)` returns the class string, for rare cases where something else must
look like a button.

## Behaviour

- Hover darkens and lifts (brand shadow) — disabled buttons don't react.
- Press scales to 98 %.
- The default `type="button"` prevents accidental form submits.
