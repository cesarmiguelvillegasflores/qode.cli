import { readFile, readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { parseSessionEntries, parseSkillBlock } from "@earendil-works/pi-coding-agent";
import type { SessionMessageEntry } from "@earendil-works/pi-coding-agent";

// What was sent in the project's saved sessions, as it was typed.

// The most pi's editor keeps.
export const MOST = 100;
// The most sessions read, so that an old project does not delay the start.
const MOST_SESSIONS = 50;

// A message as it would be typed again, if the user sent it.
function typed(message: SessionMessageEntry["message"]) {
    if (message.role === "bashExecution") {
        return `${message.excludeFromContext ? "!!" : "!"}${message.command}`;
    }
    if (message.role !== "user") {
        return "";
    }
    const { content } = message;
    const text =
        typeof content === "string"
            ? content
            : content.flatMap((part) => (part.type === "text" ? [part.text] : [])).join("\n");
    // A skill is saved with all its instructions.
    const skill = parseSkillBlock(text);
    return (skill ? [`/skill:${skill.name}`, skill.userMessage].filter(Boolean).join(" ") : text).trim();
}

/** The last prompts of the sessions of `cwd` kept in `folder`, from the oldest to the newest. */
export async function recentPrompts(folder: string, cwd: string): Promise<string[]> {
    const names = await readdir(folder).catch((): string[] => []);
    const sessions = await Promise.all(
        names
            .filter((name) => name.endsWith(".jsonl"))
            .map(async (name) => {
                const path = join(folder, name);
                return { path, changed: await stat(path).then((file) => file.mtimeMs, () => 0) };
            }),
    );
    sessions.sort((a, b) => b.changed - a.changed);

    // Each prompt once, with when it was last sent.
    const sent = new Map<string, number>();
    for (const { path } of sessions.slice(0, MOST_SESSIONS)) {
        if (sent.size >= MOST) {
            break;
        }
        const entries = parseSessionEntries(await readFile(path, "utf8").catch(() => ""));
        const header = entries[0];
        // A folder given with --session-dir may hold those of other projects.
        if (header?.type !== "session" || header.cwd !== cwd) {
            continue;
        }
        for (const entry of entries) {
            if (entry.type !== "message") {
                continue;
            }
            const text = typed(entry.message);
            if (text) {
                sent.set(text, Math.max(entry.message.timestamp, sent.get(text) ?? 0));
            }
        }
    }
    return [...sent]
        .sort((a, b) => a[1] - b[1])
        .slice(-MOST)
        .map(([text]) => text);
}
