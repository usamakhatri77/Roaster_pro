# TextField

`app/components/ui/TextField.tsx` — outlined input with the label sitting on the top border.

```tsx
<TextField label="Work email" type="email" leftIcon="mail" placeholder="name@company.com"
           value={email} onValueChange={setEmail} error={emailError} />

// With useForm — `field()` supplies name, value, error and onValueChange:
<TextField label="Password" type="password" leftIcon="lock" {...form.field("password")} />
```

## Props

| Prop | Type | Notes |
| --- | --- | --- |
| `label` | `string` | floating label, linked with `htmlFor` |
| `leftIcon` | icon name | |
| `rightSlot` | `ReactNode` | units, buttons… Replaces the password toggle if given |
| `helpText` | `ReactNode` | shown under the field |
| `error` | `string` | red border + message (replaces `helpText`), sets `aria-invalid` |
| `onValueChange` | `(value: string) => void` | the native `onChange` also works |
| `revealable` | `boolean` (default `true`) | show/hide toggle on `type="password"` |
| `ref` | `Ref<HTMLInputElement>` | React 19 ref prop |
| `className` | | applied to the wrapper (layout only) |
| …rest | native `<input>` props | `name`, `autoComplete`, `inputMode`, `maxLength`, `autoFocus`… |

## Accessibility

- Label → input via `htmlFor`/`id` (auto-generated with `useId`).
- Hint and error are linked with `aria-describedby`.
- Always set `autoComplete` (`username`, `current-password`, `new-password`, `one-time-code`…) so password managers work.

## Recipes

```tsx
// Digits only (PIN / OTP)
<TextField label="PIN" type="password" inputMode="numeric" maxLength={6}
           {...form.field("pin")}
           onValueChange={(v) => form.setValue("pin", v.replace(/\D/g, "").slice(0, 6))} />

// Unit on the right
<TextField label="Hours" rightSlot={<span className="type-caption text-muted">hrs</span>} />
```
