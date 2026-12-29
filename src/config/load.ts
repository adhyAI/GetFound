import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import YAML from "yaml";
import { ConfigSchema, type Config } from "./schema.js";

export const CONFIG_FILE = "getfound.config.yaml";
export const DATA_DIR = ".getfound";

/**
 * The folder holding getfound.config.yaml. Resolution: GETFOUND_ROOT env (set this for Claude Desktop /
 * other MCP hosts that don't start the server in your project), else walk up from cwd.
 */
export function projectRoot(cwd = process.env.GETFOUND_ROOT || process.cwd()): string {
  let dir = cwd;
  for (;;) {
    if (fs.existsSync(path.join(dir, CONFIG_FILE))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return cwd;
    dir = parent;
  }
}

export function configPath(root = projectRoot()): string {
  return path.join(root, CONFIG_FILE);
}

export function dataDir(root = projectRoot()): string {
  const d = path.join(root, DATA_DIR);
  fs.mkdirSync(d, { recursive: true });
  return d;
}

export function homeDir(): string {
  const d = path.join(os.homedir(), ".getfound");
  fs.mkdirSync(d, { recursive: true });
  return d;
}

export function loadConfig(root = projectRoot()): Config {
  const p = configPath(root);
  if (!fs.existsSync(p)) {
    throw new Error(`No ${CONFIG_FILE} found in ${root}. Run \`getfound init\` first.`);
  }
  const raw = YAML.parse(fs.readFileSync(p, "utf8"));
  const parsed = ConfigSchema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join(".") || "(root)"}: ${i.message}`).join("\n");
    throw new Error(`Invalid ${CONFIG_FILE}:\n${issues}`);
  }
  return parsed.data;
}

export function saveConfig(cfg: Config, root = projectRoot()): string {
  const p = configPath(root);
  const header = `# GetFound configuration — https://github.com/adhyAI/GetFound
# Edit freely. Changing topics/tags/brands re-maps stored answers at read time (history is never rewritten).
`;
  fs.writeFileSync(p, header + YAML.stringify(cfg), "utf8");
  return p;
}

export function configExists(root = process.env.GETFOUND_ROOT || process.cwd()): boolean {
  return fs.existsSync(path.join(root, CONFIG_FILE));
}
