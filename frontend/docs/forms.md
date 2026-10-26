# Forms: `useForm` + validation rules

Every form in the app is built the same way:

```tsx
import { useForm } from "~/hooks/useForm";
import { createValidator, required, isEmail } from "~/lib/validation";

const validate = createValidator<{ email: string; remember: boolean }>({
  email: [required("Enter your work email."), isEmail()],
});

function Example() {
  const form = useForm({ email: "", remember: true }, validate);

  const submit = form.handleSubmit(async (values) => {
    await api.post("/thing", values); // an ApiError thrown here is handled for you
  });

  return (
    <form noValidate onSubmit={submit}>
      <FormError error={form.formError} />
      <TextField label="Email" {...form.field("email")} />
      <Checkbox label="Remember me" {...form.checkbox("remember")} />
      <Button type="submit" loading={form.submitting}>Save</Button>
    </form>
  );
}
```

## What `useForm` does

| Returns | |
| --- | --- |
| `values`, `setValue(key, v)` | state; `setValue` clears that field's error and the banner |
| `field(key)` | `{ name, value, error, onValueChange }` → spread onto `TextField` |
| `checkbox(key)` | `{ name, checked, error, onCheckedChange }` → spread onto `Checkbox` |
| `handleSubmit(onValid, validator?)` | validates, sets `submitting`, runs `onValid` |
| `errors`, `setErrors` | field errors |
| `formError`, `setFormError` | an `ApiError` with no field errors, for a banner |
| `submitting`, `reset()` | |

Server errors are merged automatically. The API answers `{ code, message, fields? }`:
- **with `fields`** → shown inline under the matching inputs
- **without** → `formError` (render with `<FormError />`)

**Multi-step forms** use one `useForm` and pass a validator per step:
`form.handleSubmit(next, validateStep1)` (see `routes/auth/signup.tsx`).

## Rules — `lib/validation.ts`

| Rule | |
| --- | --- |
| `required(msg?)` | non-empty string / truthy value |
| `isEmail(msg?)` | |
| `isUrl(msg?)` | optional-friendly: empty passes |
| `matches(regex, msg)` | empty passes — combine with `required` |
| `sameAs(key, msg)` | confirm-password style |
| `strongPassword(msg?)` | the `PASSWORD_RULES` policy |
| `tfn(msg?)` | Australian TFN checksum |
| `auPhone(msg?)` | 10-digit AU number, accepts +61 |

The first failing rule per field wins. A custom rule is just a function:

```ts
const notDisposable: Rule = (v) => (String(v).endsWith("@mailinator.com") ? "Use a work email." : undefined);
```

Business rules (`strongPassword`, `tfn`, `auPhone`) mirror the API's
`src/lib/validators.js`. The API always re-validates, so the client copy is only for fast feedback.
