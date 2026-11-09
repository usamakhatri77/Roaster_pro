import { useState } from "react";
import { Button, Dialog, IconButton, TextField } from "~/components/ui";
import { Loadable, workforceApi } from "~/features/workforce";
import { useAction } from "~/hooks/useAction";
import { useQuery } from "~/hooks/useQuery";
import { formatRange, addDays } from "~/lib/dates";
import { plural } from "~/lib/format";

export interface TemplatesDialogProps {
  open: boolean;
  from: string;
  days: number;
  onClose: () => void;
  /** After applying a template (the roster needs reloading). */
  onApplied: (message: string) => void;
}

/** Save the current period as a reusable pattern, or apply a saved one to it. */
export function TemplatesDialog({ open, from, days, onClose, onApplied }: TemplatesDialogProps) {
  const templates = useQuery(() => (open ? workforceApi.templates().then((r) => r.templates) : Promise.resolve([])), [open]);
  const [name, setName] = useState("");

  const save = useAction(async () => {
    await workforceApi.saveTemplate({ name: name.trim(), from, days });
    setName("");
    await templates.reload();
  });
  const apply = useAction(async (id: string) => {
    const { created } = await workforceApi.applyTemplate(id, from);
    onApplied(`${plural(created, "shift")} added from the template`);
  });
  const remove = useAction(async (id: string) => {
    await workforceApi.deleteTemplate(id);
    await templates.reload();
  });

  return (
    <Dialog open={open} onClose={onClose} title="Roster templates" description={`Current period: ${formatRange(from, addDays(from, days - 1))}`}>
      <div className="flex flex-col gap-6">
        <form
          className="flex flex-wrap items-start gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) void save.run();
          }}
        >
          <TextField label="Save this period as" placeholder="e.g. Spring fortnight" value={name} onValueChange={setName} className="min-w-[220px] flex-1" />
          <Button type="submit" size="md" leftIcon="bookmark" loading={save.pending} disabled={!name.trim()} className="mt-0.5">
            Save
          </Button>
        </form>

        <Loadable query={templates}>
          {(list) =>
            list.length ? (
              <ul className="flex flex-col gap-2.5">
                {list.map((t) => (
                  <li key={t.id} className="flex items-center gap-3 rounded-md bg-gray-100 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="type-label font-bold text-heading">{t.name}</div>
                      <div className="type-caption text-muted">
                        {plural(t.shiftCount, "shift")} · {t.days === 28 ? "4 weeks" : t.days === 14 ? "fortnight" : "week"}
                      </div>
                    </div>
                    <Button size="sm" variant="secondary" loading={apply.pending} onClick={() => void apply.run(t.id)}>
                      Apply here
                    </Button>
                    <IconButton icon="delete" label={`Delete ${t.name}`} size="sm" onClick={() => void remove.run(t.id)} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="type-body text-muted">No templates yet. Build a week you like, then save it here to reuse it.</p>
            )
          }
        </Loadable>
        <p className="type-caption text-muted">Applying adds the template's shifts as drafts. People who have left become open shifts.</p>
      </div>
    </Dialog>
  );
}
