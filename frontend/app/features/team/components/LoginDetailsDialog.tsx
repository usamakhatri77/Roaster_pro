import { Alert, Button, Dialog, DetailList } from "~/components/ui";
import type { EmployeeLogin } from "../api";

/** Shows an employee's portal login once, after adding them or resetting their PIN. */
export function LoginDetailsDialog({ login, name, onClose }: { login: EmployeeLogin | null; name: string; onClose: () => void }) {
  const copy = () => void navigator.clipboard?.writeText(`Company: ${login?.company}\nEmployee ID: ${login?.employeeId}\nPIN: ${login?.pin}`);
  return (
    <Dialog
      open={Boolean(login)}
      onClose={onClose}
      size="sm"
      title={`${name}'s portal login`}
      description="Give these to them in person. The PIN is shown only this once."
      footer={
        <>
          <Button variant="secondary" size="md" leftIcon="content_copy" onClick={copy}>
            Copy
          </Button>
          <Button size="md" onClick={onClose}>
            Done
          </Button>
        </>
      }
    >
      {login && (
        <div className="flex flex-col gap-4">
          <DetailList
            items={[
              { label: "Company identifier", value: login.company },
              { label: "Employee ID", value: login.employeeId },
              { label: "PIN", value: <span className="tracking-[0.3em]">{login.pin}</span> },
            ]}
          />
          <Alert tone="warning" icon="lock">
            We don't store the PIN in a readable form. If it's lost, reset it from their profile.
          </Alert>
        </div>
      )}
    </Dialog>
  );
}
