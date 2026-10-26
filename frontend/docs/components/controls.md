# Checkbox · SegmentedControl · Stepper

## Checkbox — `Checkbox.tsx`

```tsx
<Checkbox label="Keep me signed in" checked={remember} onCheckedChange={setRemember} />
<Checkbox label={<>I agree to the <a href="/terms">terms</a></>} {...form.checkbox("agree")} />
```

| Prop | Type | Notes |
| --- | --- | --- |
| `label` | `ReactNode` | may contain links |
| `checked` / `onCheckedChange` | `boolean` / `(checked) => void` | native `onChange` also works |
| `error` | `string` | message under the box |

## SegmentedControl — `SegmentedControl.tsx`

Pill switch between a few modes. Rendered as a `tablist`, and the arrow keys move the selection.

```tsx
<SegmentedControl
  label="Sign in as"
  value={mode}
  onChange={setMode}
  options={[
    { value: "staff", label: "Staff", icon: "work" },
    { value: "employee", label: "Employee", icon: "badge" },
  ]}
/>
```

`value` is generic, so `onChange` gets your union type back.

## Stepper — `Stepper.tsx`

```tsx
<Stepper steps={["Your details", "Contact and tax"]} current={step} />
```

- `current` is zero-based. Earlier steps show a check.
- Below `sm`, only the current step's label is shown, to save width.
- Marked up as an `<ol>` with `aria-current="step"`.
