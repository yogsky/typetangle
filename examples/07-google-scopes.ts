// After a security review, the app may only ask Google for the narrowest scopes. Two integrations still ask for more.

type ApprovedScope =
  | "https://www.googleapis.com/auth/calendar.events.readonly"
  | "https://www.googleapis.com/auth/drive.file"
  | "https://www.googleapis.com/auth/userinfo.email";

interface Integration {
  name: string;
  scopes: ApprovedScope[];
}

function consentUrl(clientId: string, integration: Integration) {
  const query = new URLSearchParams({ client_id: clientId, response_type: "code", scope: integration.scopes.join(" ") });
  return `https://accounts.google.com/o/oauth2/v2/auth?${query}`;
}

const integrations: Record<"calendar" | "drive" | "signIn", Integration> = {
  calendar: { name: "Meeting reminders", scopes: ["https://www.googleapis.com/auth/calendar.events"] },
  drive: { name: "Attach from Drive", scopes: ["https://www.googleapis.com/auth/drive.readonly"] },
  signIn: { name: "Sign in with Google", scopes: ["https://www.googleapis.com/auth/userinfo.email"] },
};

export const connectCalendar = (clientId: string) => consentUrl(clientId, integrations.calendar);
