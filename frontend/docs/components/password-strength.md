# PasswordStrength

`app/components/ui/PasswordStrength.tsx` — four-bar meter plus a live rule checklist.

```tsx
<TextField label="Password" type="password" {...form.field("password")} />
<PasswordStrength password={form.values.password} />
```

| Prop | Type | Default |
| --- | --- | --- |
| `password` | `string` | — |
| `rules` | `{ label, test(p) }[]` | `PASSWORD_RULES` from `lib/validation.ts` |

**Score** = rules passed + 1 bonus point at 16+ characters. 0–1 red, 2 amber, 3+ green.

The default rules (12+ characters, a number, a symbol) are the same ones the API enforces
(`backend/src/lib/validators.js`). To change the policy, edit **both** files. The
meter and the `strongPassword()` validator follow automatically.
