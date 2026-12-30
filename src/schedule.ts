/**
 * `getfound schedule`: the daily run as a scheduler entry. Print by default, `--install` previews
 * then writes it. The scheduled command is `getfound daily --cwd <project>`, which runs `run`,
 * then `doctor --engines`, logging to .getfound/logs/run-<date>.log (30-day retention).
 *
 *   win32   schtasks /Create … /TR "\"node\" \"cli.js\" daily --cwd \"C:\proj\""
 *   darwin  ~/Library/LaunchAgents/com.getfound.daily.plist  (launchctl load)
 *   linux   crontab line
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export type Platform = "win32" | "darwin" | "linux";

export interface ScheduleSpec {
  platform: Platform;
  hour: number;
  minute?: number;
  cwd: string;
  nodePath: string;
  cliPath: string;
  taskName?: string;
}

export const TASK_NAME = "GetFound daily run";
export const PLIST_LABEL = "com.getfound.daily";

/** cmd.exe-style quoting for one schtasks /TR argument component: wrap in quotes, escape inner quotes. */
export const quoteWin = (s: string) => `\\"${s.replace(/"/g, '\\"')}\\"`;
/** POSIX single-quote: 'it'\''s' */
export const quotePosix = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
/** XML text escaping for plist strings. */
export const xmlEscape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const hhmm = (h: number, m = 0) => `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;

export interface Rendered {
  /** what a person would type / the file that is written */
  preview: string;
  /** how --install performs it */
  install: { kind: "exec"; cmd: string; args: string[] } | { kind: "plist"; file: string; content: string } | { kind: "crontab"; line: string };
  warnings: string[];
}

export function renderSchedule(s: ScheduleSpec): Rendered {
  const warnings = [
    "The machine must be awake and you signed in at that time; a closed laptop lid skips the day.",
    "The GetFound Chrome profile must not be open in another window when the run starts.",
    `Output goes to ${path.join(s.cwd, ".getfound", "logs", "run-<date>.log")}; \`getfound doctor\` flags the last 7 runs.`,
  ];
  const minute = s.minute ?? 0;
  if (s.platform === "win32") {
    const tr = `${quoteWin(s.nodePath)} ${quoteWin(s.cliPath)} daily --cwd ${quoteWin(s.cwd)}`;
    const args = ["/Create", "/F", "/SC", "DAILY", "/ST", hhmm(s.hour, minute), "/TN", s.taskName ?? TASK_NAME, "/TR", tr];
    return { preview: `schtasks ${args.map((a) => (/\s/.test(a) && !a.startsWith("\\\"") ? `"${a}"` : a)).join(" ")}`, install: { kind: "exec", cmd: "schtasks", args }, warnings };
  }
  if (s.platform === "darwin") {
    const file = path.join(os.homedir(), "Library", "LaunchAgents", `${PLIST_LABEL}.plist`);
    const logDir = path.join(s.cwd, ".getfound", "logs");
    const content = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${PLIST_LABEL}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${xmlEscape(s.nodePath)}</string>
    <string>${xmlEscape(s.cliPath)}</string>
    <string>daily</string>
    <string>--cwd</string>
    <string>${xmlEscape(s.cwd)}</string>
  </array>
  <key>WorkingDirectory</key><string>${xmlEscape(s.cwd)}</string>
  <key>StartCalendarInterval</key>
  <dict><key>Hour</key><integer>${s.hour}</integer><key>Minute</key><integer>${minute}</integer></dict>
  <key>StandardOutPath</key><string>${xmlEscape(path.join(logDir, "launchd.out.log"))}</string>
  <key>StandardErrorPath</key><string>${xmlEscape(path.join(logDir, "launchd.err.log"))}</string>
</dict>
</plist>
`;
    return { preview: `${file}:\n${content}then: launchctl unload ${quotePosix(file)} 2>/dev/null; launchctl load ${quotePosix(file)}`, install: { kind: "plist", file, content }, warnings };
  }
  const line = `${minute} ${s.hour} * * * cd ${quotePosix(s.cwd)} && ${quotePosix(s.nodePath)} ${quotePosix(s.cliPath)} daily --cwd ${quotePosix(s.cwd)} # getfound-daily`;
  return { preview: `(crontab -l 2>/dev/null | grep -v '# getfound-daily'; echo ${quotePosix(line)}) | crontab -`, install: { kind: "crontab", line }, warnings };
}

export function currentPlatform(): Platform {
  return process.platform === "win32" ? "win32" : process.platform === "darwin" ? "darwin" : "linux";
}

/** Perform the install. Returns a one-line result; throws with the tool's stderr on failure. */
export function installSchedule(r: Rendered): string {
  if (r.install.kind === "exec") {
    const p = spawnSync(r.install.cmd, r.install.args, { encoding: "utf8" });
    if (p.error) throw p.error;
    if (p.status !== 0) throw new Error(`${r.install.cmd} exited ${p.status}: ${(p.stderr || p.stdout || "").trim().slice(0, 500)}`);
    return (p.stdout || "").trim() || "task created";
  }
  if (r.install.kind === "plist") {
    fs.mkdirSync(path.dirname(r.install.file), { recursive: true });
    fs.writeFileSync(r.install.file, r.install.content);
    spawnSync("launchctl", ["unload", r.install.file], { encoding: "utf8" });
    const p = spawnSync("launchctl", ["load", r.install.file], { encoding: "utf8" });
    if (p.status !== 0) throw new Error(`launchctl load exited ${p.status}: ${(p.stderr || "").trim().slice(0, 500)}`);
    return `wrote and loaded ${r.install.file}`;
  }
  const cur = spawnSync("crontab", ["-l"], { encoding: "utf8" });
  const existing = cur.status === 0 ? cur.stdout.split("\n").filter((l) => l && !l.includes("# getfound-daily")) : [];
  const next = [...existing, r.install.line].join("\n") + "\n";
  const p = spawnSync("crontab", ["-"], { input: next, encoding: "utf8" });
  if (p.status !== 0) throw new Error(`crontab exited ${p.status}: ${(p.stderr || "").trim().slice(0, 500)}`);
  return "crontab updated";
}
