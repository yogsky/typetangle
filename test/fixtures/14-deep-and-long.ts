// Deep nesting, long names and long types: siblings are grouped and long names wrap instead of pushing the types away.

interface Settings {
  workspace: {
    editor: {
      formatting: { tabWidth: number; useTabs: boolean; endOfLine: "lf" | "crlf" };
      cursor: { style: "line" | "block"; blink: boolean };
    };
    search: { exclude: string[]; followSymlinks: boolean };
  };
  account: { id: number; plan: { tier: "free" | "pro"; seats: number; renewsAt: Date } };
}

declare const stored: {
  workspace: {
    editor: {
      formatting: { tabWidth: string; useTabs: boolean; endOfLine: string };
      cursor: { style: "line" | "underline"; blink: number };
    };
    search: { exclude: string; followSymlinks: boolean };
  };
  account: { id: string; plan: { tier: "free" | "team"; seats: number | undefined; renewsAt: string } };
};

export const settings: Settings = stored;

interface OrganizationPreferences {
  organizationDisplayNameForInvoicesAndLegalDocuments: string;
  automaticallyArchiveInactiveProjectsAfterDays: number;
  resolveNotificationChannels: <T extends string>(topic: T, fallback?: ReadonlyArray<T>) => ReadonlyMap<T, Set<string>>;
}

declare const loaded: {
  organizationDisplayNameForInvoicesAndLegalDocuments: string | null;
  automaticallyArchiveInactiveProjectsAfterDays: `${number}d` | "never" | undefined;
  resolveNotificationChannels: (topic: number) => string[];
};

export const preferences: OrganizationPreferences = loaded;
