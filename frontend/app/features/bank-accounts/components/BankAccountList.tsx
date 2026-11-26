import { Badge, Icon } from "~/components/ui";
import type { BankAccount } from "../api";

const splitLabel = (a: BankAccount) => {
  if (a.splitType === "remainder") return "Remainder";
  if (a.splitType === "percentage") return `${a.splitValue}%`;
  return `$${a.splitValue.toFixed(2)} fixed`;
};

export function BankAccountList({ accounts, onRequestChange }: { accounts: BankAccount[]; onRequestChange?: (type: "add" | "update" | "remove", index?: number) => void }) {
  if (!accounts.length) {
    return <p className="type-caption text-muted">No bank accounts on file.</p>;
  }

  return (
    <div className="flex flex-col">
      {accounts.map((a) => (
        <div key={a.index} className="flex items-center gap-3 border-b border-line py-3 last:border-b-0">
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-md bg-brand-50 text-brand-500">
            <Icon name="account_balance" size={20} filled />
          </span>
          <div className="min-w-0 flex-1">
            <div className="type-label font-bold text-heading">
              {a.accountName || "Account"} {a.isPrimary && <Badge tone="brand">Primary</Badge>}
            </div>
            <div className="type-caption text-muted">{a.bsb} •••• {a.last4} · {splitLabel(a)}</div>
          </div>
          {onRequestChange && (
            <button type="button" onClick={() => onRequestChange("update", a.index)} className="text-muted hover:text-heading">
              <Icon name="edit" size={18} />
            </button>
          )}
        </div>
      ))}
      {onRequestChange && (
        <button type="button" onClick={() => onRequestChange("add")} className="mt-2 flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-brand-500 hover:bg-brand-50">
          <Icon name="add" size={18} /> Add another account
        </button>
      )}
    </div>
  );
}
