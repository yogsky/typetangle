// `Session` was regrouped: the profile is under `user` now, and both expiry times are under `expires`.

interface Session {
  user: { id: number; displayName: string; avatarUrl: string };
  expires: { access: number; refresh: number };
}

type SessionResult = { ok: true; session: Session } | { ok: false; error: { code: string; message: string } };

export const greeting = (session: Session) => `Welcome back, ${session.displayName}`;

export const avatar = (session: Session) => ({ src: session.avatarUrl, alt: session.displayName });

export function needsRefresh({ accessExpires, refreshExpires }: Session, now: number) {
  return accessExpires < now && refreshExpires > now;
}

// Signing in can fail, and then there is no session.
export function signIn(result: SessionResult) {
  localStorage.setItem("session", JSON.stringify(result.session));
}
