import { ButtonLink, StatusMessage } from "~/components/ui";
import { pageTitle } from "~/config/brand";

export const meta = () => [{ title: pageTitle("Page not found") }];

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-[440px] flex-col justify-center px-4 py-16">
      <StatusMessage
        icon="explore_off"
        tone="neutral"
        eyebrow="404"
        title="Page not found"
        description="The page you're looking for doesn't exist or has moved."
        actions={<ButtonLink to="/">Go to start</ButtonLink>}
      />
    </main>
  );
}
