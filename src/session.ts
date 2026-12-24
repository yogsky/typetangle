import path from "node:path";
import ts from "typescript";
import { explainAll, type Explained } from "./explain.ts";

/** Fallback when a file is not covered by any tsconfig. */
const LOOSE_OPTIONS: ts.CompilerOptions = {
  strict: true,
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  jsx: ts.JsxEmit.ReactJSX,
  skipLibCheck: true,
  noEmit: true,
};

interface Project {
  options: ts.CompilerOptions;
  rootNames: string[];
  program?: ts.Program;
  /** Parsed files. Per project: how a file is parsed and bound depends on the options. */
  sourceFiles: Map<string, { text: string; sf: ts.SourceFile }>;
}

/** Each keeps a whole program in memory; the one used longest ago is dropped past this many. */
const MAX_PROJECTS = 4;

/**
 * Keeps one TypeScript program per tsconfig, overlays unsaved editor text on top of the disk,
 * and returns TypeTangle explanations for one file at a time. No VS Code imports: unit-testable.
 */
export class Session {
  /** @param libDir directory holding lib.*.d.ts. Needed when the bundle runs away from node_modules/typescript. */
  constructor(private libDir?: string) {}

  private overlay = new Map<string, string>();
  private configs = new Map<string, ts.ParsedCommandLine>();
  private projects = new Map<string, Project>();

  setText(fileName: string, text: string | undefined) {
    const key = path.resolve(fileName);
    if (text === undefined) this.overlay.delete(key);
    else this.overlay.set(key, text);
  }

  /** Call when a tsconfig changes or files are added/removed. */
  reset() {
    this.projects.clear();
    this.configs.clear();
  }

  explain(fileName: string): Explained[] {
    return this.analyze(fileName).explained;
  }

  /** Explanations plus how many errors TypeScript reports in the file, so "nothing to show" can be told apart from "no errors". */
  analyze(fileName: string): { explained: Explained[]; errors: number } {
    const file = path.resolve(fileName);
    const project = this.projectFor(file);
    const program = this.rebuild(project, file);
    const sf = program.getSourceFile(file);
    if (!sf) return { explained: [], errors: 0 };
    const errors = program.getSyntacticDiagnostics(sf).length + program.getSemanticDiagnostics(sf).length;
    return { explained: explainAll(program, sf), errors };
  }

  private projectFor(file: string): Project {
    const configPath = ts.findConfigFile(path.dirname(file), ts.sys.fileExists, "tsconfig.json");
    const parsed = configPath ? this.configFor(configPath, file) : undefined;
    const key = parsed?.path ?? "<loose>";
    const project = this.projects.get(key) ?? {
      options: parsed ? { ...parsed.config.options, noEmit: true } : LOOSE_OPTIONS,
      rootNames: parsed?.config.fileNames ?? [],
      sourceFiles: new Map(),
    };
    this.projects.delete(key);
    this.projects.set(key, project); // last used, last in line
    if (this.projects.size > MAX_PROJECTS) this.projects.delete(this.projects.keys().next().value!);
    return project;
  }

  private readConfig(configPath: string): ts.ParsedCommandLine {
    let config = this.configs.get(configPath);
    if (!config) {
      const read = ts.readConfigFile(configPath, ts.sys.readFile);
      config = ts.parseJsonConfigFileContent(read.config ?? {}, ts.sys, path.dirname(configPath), undefined, configPath);
      this.configs.set(configPath, config);
    }
    return config;
  }

  /**
   * The config whose files include this one. Often `tsconfig.json` has no files itself and only refers to the real ones
   * (Vite's `tsconfig.app.json`); its own options, not even `strict`, are then not the project's.
   */
  private configFor(configPath: string, file: string): { path: string; config: ts.ParsedCommandLine } {
    const seen = new Set<string>();
    const all: { path: string; config: ts.ParsedCommandLine }[] = [];
    const collect = (at: string) => {
      if (seen.has(at) || !ts.sys.fileExists(at)) return;
      seen.add(at);
      const config = this.readConfig(at);
      all.push({ path: at, config });
      for (const ref of config.projectReferences ?? []) collect(ts.resolveProjectReferencePath(ref));
    };
    collect(configPath);
    // A file too new to be listed goes with the first config that has any.
    return all.find((c) => c.config.fileNames.some((f) => path.resolve(f) === file)) ?? all.find((c) => c.config.fileNames.length) ?? all[0]!;
  }

  private rebuild(project: Project, file: string): ts.Program {
    const host = ts.createCompilerHost(project.options, true);
    if (this.libDir) {
      const dir = this.libDir;
      host.getDefaultLibLocation = () => dir;
      host.getDefaultLibFileName = (o) => path.join(dir, ts.getDefaultLibFileName(o));
    }
    const realGet = host.getSourceFile.bind(host);
    const realRead = host.readFile.bind(host);
    const realExists = host.fileExists.bind(host);
    host.readFile = (f) => this.overlay.get(path.resolve(f)) ?? realRead(f);
    host.fileExists = (f) => this.overlay.has(path.resolve(f)) || realExists(f);
    host.getSourceFile = (f, languageVersion, ...rest) => {
      const abs = path.resolve(f);
      const text = this.overlay.get(abs) ?? ts.sys.readFile(abs);
      if (text === undefined) return realGet(f, languageVersion, ...rest);
      const cached = project.sourceFiles.get(abs);
      if (cached && cached.text === text) return cached.sf; // reuse unchanged files: this is what makes re-checks fast
      const sf = ts.createSourceFile(f, text, languageVersion, true);
      project.sourceFiles.set(abs, { text, sf });
      return sf;
    };
    const roots = new Set(project.rootNames);
    roots.add(file);
    const program = ts.createProgram([...roots], project.options, host, project.program);
    project.program = program;
    return program;
  }
}
