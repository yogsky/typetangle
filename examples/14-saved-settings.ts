// Editor settings are kept in the browser. People come back with the ones an older version saved: one theme instead of a light and
// a dark one, auto-save as a switch, and the excluded folders as one line of text.

interface Settings {
  appearance: { theme: { light: string; dark: string }; fontSize: number };
  workspace: {
    editor: { tabSize: number; autoSave: "off" | "onBlur" | "afterDelay" };
    search: { exclude: string[]; matchCase: boolean };
  };
}

interface SettingsV1 {
  appearance: { theme: string; fontSize: number };
  workspace: {
    editor: { tabSize: number; autoSave: boolean };
    search: { exclude: string; matchCase: boolean };
  };
}

const defaults: Settings = {
  appearance: { theme: { light: "paper", dark: "midnight" }, fontSize: 14 },
  workspace: {
    editor: { tabSize: 2, autoSave: "afterDelay" },
    search: { exclude: ["node_modules", "dist"], matchCase: false },
  },
};

function readSaved(): SettingsV1 | undefined {
  const saved = localStorage.getItem("settings");
  return saved ? JSON.parse(saved) : undefined;
}

export function loadSettings(): Settings {
  const saved = readSaved();
  if (!saved) return defaults;
  return saved;
}
