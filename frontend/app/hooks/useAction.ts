import { useCallback, useState } from "react";
import { useToast } from "~/components/ui";
import { ApiError } from "~/lib/api";

/**
 * Wraps a button action: tracks `pending` and shows API errors as a toast, so screens don't
 * repeat try/catch blocks.
 *
 *   const publish = useAction(async () => { const r = await rosterApi.publish(p); toast(`${r.published} shifts published`); });
 *   <Button loading={publish.pending} onClick={() => publish.run()}>Publish</Button>
 *
 * `run` resolves to `true` when the action succeeded.
 */
export function useAction<A extends unknown[]>(action: (...args: A) => Promise<unknown>) {
  const toast = useToast();
  const [pending, setPending] = useState(false);

  const run = useCallback(
    async (...args: A) => {
      setPending(true);
      try {
        await action(...args);
        return true;
      } catch (e) {
        toast(e instanceof ApiError ? e.message : "Something went wrong. Please try again.", "danger");
        return false;
      } finally {
        setPending(false);
      }
    },
    [action, toast],
  );

  return { run, pending };
}
