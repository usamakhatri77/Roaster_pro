# Alert · StatusMessage · IconTile

All three share the palette in `tones.ts`: `brand` · `success` · `danger` · `warning` · `neutral`.

## Alert — `Alert.tsx`

Inline message box.

```tsx
<Alert tone="success">Password updated.</Alert>
<Alert tone="danger" title="Couldn't sign in" action={<Button variant="text" size="sm">Retry</Button>}>
  Email or password is incorrect.
</Alert>
<Alert tone="brand" icon="science">Demo credentials: …</Alert>
```

| Prop | Notes |
| --- | --- |
| `tone` | default `brand` |
| `icon` | overrides the tone's icon; `null` hides it |
| `title`, `children`, `action` | all optional |

`danger` renders `role="alert"` (announced immediately); the others use `role="status"`.

For API errors not tied to a field, use `features/auth/components/FormError.tsx`:
`<FormError error={form.formError} />`.

## StatusMessage — `StatusMessage.tsx`

Full-panel outcome: "Check your inbox", "Email confirmed", "Link expired", 404…

```tsx
<StatusMessage
  icon="verified" tone="success" eyebrow="All set" title="Email confirmed"
  description="Your account is active."
  actions={<ButtonLink to="/login" fullWidth>Continue to sign in</ButtonLink>}
>
  {/* optional extra content between description and actions */}
</StatusMessage>
```

## IconTile — `IconTile.tsx`

The rounded icon square. `size="lg"` (64 px, default) or `"md"` (40 px).

```tsx
<IconTile icon="mark_email_read" />
<IconTile icon="error" tone="danger" size="md" />
```
