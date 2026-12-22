import fs from "node:fs";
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
  configPath: string | undefined;
  options: ts.CompilerOptions;
  rootNames: string[];
  program?: ts.Program;
}

/**
 * Keeps one TypeScript program per tsconfig, overlays unsaved editor text on top of the disk,
 * and returns TypeTangle explanations for one file at a time. No VS Code imports: unit-testable.
 */
export class Session {
  /** @param libDir directory holding lib.*.d.ts. Needed when the bundle runs away from node_modules/typescript. */
  constructor(private libDir?: string) {}

  private overlay = new Map<string, string>();
  private sourceFiles = new Map<string, { text: string; sf: ts.SourceFile }>();
  private projects = new Map<string, Project>();

  setText(fileName: string, text: string | undefined) {
    const key = path.resolve(fileName);
    if (text === undefined) this.overlay.delete(key);
    else this.overlay.set(key, text);
  }

  /** Call when a tsconfig changes or files are added/removed. */
  reset() {
    this.projects.clear();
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
    const key = configPath ?? "<loose>";
    let project = this.projects.get(key);
    if (!project) {
      if (configPath) {
        const read = ts.readConfigFile(configPath, ts.sys.readFile);
        const parsed = ts.parseJsonConfigFileContent(read.config ?? {}, ts.sys, path.dirname(configPath), undefined, configPath);
        project = { configPath, options: { ...parsed.options, noEmit: true }, rootNames: parsed.fileNames };
      } else {
        project = { configPath: undefined, options: LOOSE_OPTIONS, rootNames: [] };
      }
      this.projects.set(key, project);
    }
    return project;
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
      const cached = this.sourceFiles.get(abs);
      if (cached && cached.text === text) return cached.sf; // reuse unchanged files: this is what makes re-checks fast
      const sf = ts.createSourceFile(f, text, languageVersion, true);
      this.sourceFiles.set(abs, { text, sf });
      return sf;
    };
    const roots = new Set(project.rootNames);
    roots.add(file);
    const program = ts.createProgram([...roots], project.options, host, project.program);
    project.program = program;
    return program;
  }
}
