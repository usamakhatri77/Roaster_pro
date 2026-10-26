import { useState, type ReactNode } from "react";
import { Alert, Button, Icon, StatusMessage } from "~/components/ui";
import { useCountdown } from "~/hooks/useCountdown";

export interface EmailSentPanelProps {
  email: string;
  title?: string;
  /** What the link in the email does, e.g. "activate your account". */
  purpose: string;
  /** Hours or minutes the link stays valid, as display text ("24 hours"). */
  validFor: string;
  onResend: () => Promise<unknown>;
  cooldownSeconds?: number;
  footer?: ReactNode;
}

/** "Check your inbox" screen with a rate-limited resend button. Used after sign-up and forgot-password. */
export function EmailSentPanel({ email, title = "Check your inbox", purpose, validFor, onResend, cooldownSeconds = 30, footer }: EmailSentPanelProps) {
  const [secondsLeft, restart] = useCountdown(cooldownSeconds);
  const [sending, setSending] = useState(false);
  const [sentAgain, setSentAgain] = useState(false);

  const resend = async () => {
    setSending(true);
    try {
      await onResend();
      setSentAgain(true);
      restart(cooldownSeconds);
    } finally {
      setSending(false);
    }
  };

  return (
    <StatusMessage
      icon="mark_email_read"
      eyebrow="Almost done"
      title={title}
      description={
        <>
          We sent a link to <strong className="break-all text-heading">{email}</strong>. Open it within {validFor} to {purpose}.
        </>
      }
      actions={
        <>
          <Button fullWidth leftIcon="refresh" onClick={resend} loading={sending} disabled={secondsLeft > 0}>
            {secondsLeft > 0 ? `Resend email in ${secondsLeft}s` : "Resend email"}
          </Button>
          {footer}
        </>
      }
    >
      <ul className="flex flex-col gap-3 rounded-md bg-gray-100 px-5 py-[18px]">
        <li className="flex items-center gap-2.5 type-label text-body">
          <Icon name="inbox" size={18} className="text-brand-500" />
          Not there? Check spam or promotions.
        </li>
        <li className="flex items-center gap-2.5 type-label text-body">
          <Icon name="schedule" size={18} className="text-brand-500" />
          Emails can take a couple of minutes.
        </li>
      </ul>
      {sentAgain && <Alert tone="success">New link sent.</Alert>}
    </StatusMessage>
  );
}
