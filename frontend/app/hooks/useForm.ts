import { useCallback, useState, type FormEvent } from "react";
import { ApiError } from "~/lib/api";
import type { Errors } from "~/lib/validation";

/**
 * Minimal form state for every form in the app.
 *
 *   const form = useForm({ email: "", remember: true }, validate);
 *   <form onSubmit={form.handleSubmit(async (v) => api.post("/x", v))}>
 *     <TextField label="Email" {...form.field("email")} />
 *     <Checkbox label="Remember me" {...form.checkbox("remember")} />
 *     <Button type="submit" loading={form.submitting}>Save</Button>
 *   </form>
 *
 * - Client errors come from `validate`; server errors come from `ApiError.fields`.
 * - An `ApiError` without field errors lands in `form.formError` for a banner.
 * - Editing a field clears that field's error and the banner.
 */
export function useForm<T extends object>(initialValues: T, validate?: (values: T) => Errors<T>) {
  const [values, setValues] = useState<T>(initialValues);
  const [errors, setErrors] = useState<Errors<T>>({});
  const [formError, setFormError] = useState<ApiError | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const setValue = useCallback(<K extends keyof T>(key: K, value: T[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => (e[key] ? { ...e, [key]: undefined } : e));
    setFormError(null);
  }, []);

  /** Props for <TextField />. */
  const field = <K extends keyof T>(key: K) => ({
    name: String(key),
    value: String(values[key] ?? ""),
    error: errors[key],
    onValueChange: (value: string) => setValue(key, value as T[K]),
  });

  /** Props for <Checkbox />. */
  const checkbox = <K extends keyof T>(key: K) => ({
    name: String(key),
    checked: Boolean(values[key]),
    error: errors[key],
    onCheckedChange: (checked: boolean) => setValue(key, checked as T[K]),
  });

  /** Runs `validator` (defaults to the form's), then `onValid`. Pass a validator per wizard step. */
  const handleSubmit =
    (onValid: (values: T) => unknown | Promise<unknown>, validator = validate) =>
    async (event?: FormEvent) => {
      event?.preventDefault();
      const clientErrors = validator?.(values) ?? {};
      if (Object.values(clientErrors).some(Boolean)) {
        setErrors(clientErrors);
        return;
      }
      setSubmitting(true);
      setFormError(null);
      try {
        await onValid(values);
      } catch (err) {
        if (!(err instanceof ApiError)) throw err;
        if (err.fields && Object.keys(err.fields).length) setErrors((e) => ({ ...e, ...err.fields }));
        else setFormError(err);
      } finally {
        setSubmitting(false);
      }
    };

  const reset = (next: Partial<T> = {}) => {
    setValues({ ...initialValues, ...next });
    setErrors({});
    setFormError(null);
  };

  return { values, errors, setErrors, formError, setFormError, submitting, setValue, field, checkbox, handleSubmit, reset };
}
