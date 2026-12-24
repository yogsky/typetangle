// The error banner was written when the only errors were network failures. The API client now also returns what the server says.

interface ErrorBannerProps {
  error: { message: string };
  onRetry: () => void;
}

function ErrorBanner({ error, onRetry }: ErrorBannerProps) {
  return (
    <div role="alert">
      {error.message} <button onClick={onRetry}>Try again</button>
    </div>
  );
}

type ApiError =
  | { type: "network"; message: string }
  | { type: "validation"; message: string[] } // one per invalid field
  | { type: "server"; message: { code: string; detail: string } };

export function SaveStatus({ error, onRetry }: { error: ApiError | null; onRetry: () => void }) {
  if (!error) return <p>All changes saved</p>;
  return <ErrorBanner error={error} onRetry={onRetry} />;
}

/** Read out by screen readers. */
function announce(message: string) {
  document.getElementById("announcements")?.replaceChildren(message);
}

export const announceError = (error: ApiError) => announce(error.message);
