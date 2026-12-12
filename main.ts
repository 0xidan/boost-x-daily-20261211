// Entry record auditor for boost-x-daily-20261211-2000.
//
// POSTS.json names up to four posts on X. The same post can be written
// several ways (x.com or twitter.com, with or without a www./mobile.
// host, or the /i/web/status/ shape), so each address is first reduced
// to the pair it really names: the account handle and the numeric id.
// The auditor then walks the list once and collects every fault it can
// see locally: an address that names no post, a post listed twice under
// different spellings, posts from more than one account, a post by
// @makefunai itself, or more than four posts. A clean list is copied to
// the output directory exactly as written and the program exits 0; a
// faulty list exits 1 and copies nothing.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const botDir = process.env.MAKEFUN_BOT_DIR ?? ".";
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const sourcePath = join(botDir, "POSTS.json");

type Named = { handle: string; id: string; raw: string };

function parseAddress(raw: string): Named | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/^(www\.|mobile\.)/, "");
  if (host !== "x.com" && host !== "twitter.com") return null;
  const parts = url.pathname.split("/").filter((p) => p.length > 0);
  // Shapes: /<handle>/status/<id> and /i/web/status/<id>
  if (parts.length === 3 && parts[1] === "status" && /^\d+$/.test(parts[2])) {
    return { handle: parts[0].toLowerCase(), id: parts[2], raw };
  }
  if (
    parts.length === 4 &&
    parts[0] === "i" &&
    parts[1] === "web" &&
    parts[2] === "status" &&
    /^\d+$/.test(parts[3])
  ) {
    return { handle: "", id: parts[3], raw };
  }
  return null;
}

const faults: string[] = [];
const bytes = readFileSync(sourcePath);
let data: unknown;
try {
  data = JSON.parse(bytes.toString("utf8"));
} catch {
  console.error("POSTS.json is not valid JSON");
  process.exit(1);
}

const list =
  data !== null && typeof data === "object" && Array.isArray((data as { posts?: unknown }).posts)
    ? ((data as { posts: unknown[] }).posts as unknown[])
    : null;
if (list === null) {
  console.error('POSTS.json must be {"posts": [...]} in list form');
  process.exit(1);
}
if (list.length > 4) faults.push(`list names ${list.length} posts, more than four`);

const named: Named[] = [];
for (const item of list) {
  if (typeof item !== "string") {
    faults.push(`entry is not an address string: ${JSON.stringify(item)}`);
    continue;
  }
  const parsed = parseAddress(item);
  if (parsed === null) faults.push(`address names no post: ${item}`);
  else named.push(parsed);
}

const seen = new Set<string>();
for (const post of named) {
  if (seen.has(post.id)) faults.push(`post ${post.id} is named twice`);
  seen.add(post.id);
  if (post.handle === "makefunai") faults.push(`post ${post.id} is by @makefunai itself`);
}
const handles = new Set(named.map((p) => p.handle).filter((h) => h !== ""));
if (handles.size > 1) faults.push(`posts come from more than one account: ${[...handles].join(", ")}`);

if (faults.length > 0) {
  for (const fault of faults) console.error(fault);
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "POSTS.json"), bytes);
const account = handles.size === 1 ? ` from @${[...handles][0]}` : "";
console.log(`ok: ${named.length} post(s) named${account}, list copied byte for byte`);
