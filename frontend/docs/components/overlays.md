# SelectField · Dialog · Toast

## SelectField — `SelectField.tsx`

A native `<select>` styled like `TextField` (so mobile pickers and keyboard behaviour stay
native). Works with `form.field()` from `useForm`.

```tsx
<SelectField label="Outlet" options={[{ value: "cbd", label: "Sydney CBD" }]} {...form.field("outlet")} />
<SelectField variant="pill" label="Outlet" leftIcon="storefront" value={v} onValueChange={setV} options={…} />
```
`variant="pill"` is the compact toolbar look (the header's outlet picker); its label is
visually hidden but still read by screen readers.

## Dialog — `Dialog.tsx`

Modal on the native `<dialog>`: the browser handles focus trapping and the backdrop. Escape,
the close button and a backdrop click all call `onClose`. Content mounts only while open, so
forms inside reset naturally.

```tsx
<Dialog
  open={open} onClose={() => setOpen(false)} size="sm"   // sm 420 · md 560 (default) · lg 760
  title="Query timesheet" description="Aisha Rahman · Mon 14 Sep"
  footer={<><Button variant="secondary" onClick={close}>Cancel</Button><Button>Send</Button></>}
>
  …
</Dialog>
```
To submit a form from the footer, give the form an `id` and the button `type="submit" form="<id>"`.

## Toast — `Toast.tsx`

`<ToastProvider>` is mounted once in `root.tsx`. Anywhere below it:

```tsx
const toast = useToast();
toast("Roster published — 8 employees notified");   // success by default
toast("Couldn't save", "danger");                     // any Tone
```
Toasts stack bottom-right (max 3) and disappear after ~3 s. `danger` toasts use `role="alert"`.
For button actions, `useAction` (hooks/useAction.ts) already turns API errors into toasts.
