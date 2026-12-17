import { createHash, randomBytes } from "node:crypto";
import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
  unlinkSync,
  readdirSync,
} from "node:fs";
import { join } from "node:path";
export const week = 7 * 86400000;
type Entry = { text: string; expires: number };
export function visitorKey(token: string) {
  return createHash("sha256").update(token).digest("hex") + ".json";
}
export function trialStore(root: string) {
  const dir = join(root, "visitors");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  function access(key: string, text = "", now = Date.now()) {
    if (!/^[a-f0-9]{64}\.json$/.test(key)) throw Error("Invalid visitor");
    const path = join(dir, key);
    let rows: Entry[] = [];
    try {
      rows = JSON.parse(readFileSync(path, "utf8"));
    } catch (e: any) {
      if (e.code !== "ENOENT") throw e;
    }
    const entries = rows.filter((row) => row.expires > now);
    let used = entries.reduce((n, row) => n + Buffer.byteLength(row.text), 0);
    const bytes = Buffer.byteLength(text);
    const full = used + bytes > 1024;
    if (bytes && !full) {
      entries.push({ text, expires: now + week });
      used += bytes;
    }
    if (!entries.length && rows.length) unlinkSync(path);
    else if (entries.length !== rows.length || (bytes && !full)) {
      const tmp = path + "." + randomBytes(12).toString("hex");
      writeFileSync(tmp, JSON.stringify(entries), { flag: "wx", mode: 0o600 });
      renameSync(tmp, path);
    }
    return { entries, used, full };
  }
  function purge(now = Date.now()) {
    for (const name of readdirSync(dir))
      if (/^[a-f0-9]{64}\.json$/.test(name)) {
        try {
          access(name, "", now);
        } catch {
          console.error("访客记录清理失败");
        }
      }
  }
  return { access, purge };
}
