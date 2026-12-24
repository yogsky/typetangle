// Callback parameters are checked the other way round: Actual is what your callback accepts, Expected is what it will be given.

interface MemberEvents {
  onRoleChanged: (event: { memberId: string; before: string[]; after: string[] }) => Promise<void>;
  onRemoved: (memberId: string | undefined) => void;
}

// `memberId` arrives as a string, `changes` never arrives, and the result has to be a promise.
export const events: MemberEvents = {
  onRoleChanged: (event: { memberId: number; changes: Record<string, boolean> }) => {},
  onRemoved: (memberId: string) => {},
};

// A generic caller: the listener has to accept every `T extends string`, not a number.
declare const onTopic: (topic: number) => void;
export const listen: <T extends string>(topic: T) => void = onTopic;

// A callback that is handed a callback turns round twice, so the usual reading applies again.
declare const withRetry: (run: (attempt: { count: string }) => void) => void;
export const schedule: (run: (attempt: { count: number }) => void) => void = withRetry;
