import { mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isUnderway } from "../../shared/subagents.ts";
import type { Run } from "../../shared/subagents.ts";

// What is kept of each run, one file apiece next to the sessions of the subagents, so it can be
// seen another day and from other sessions.

const SUFFIX = ".run.json";

export interface Record {
    run: Run;
    task: string;
    report?: string | undefined;
    // The file of the subagent's session.
    file?: string | undefined;
    // The process that runs it.
    pid: number;
}

export function saveRecord(folder: string, record: Record) {
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    const path = join(folder, `${record.run.id}${SUFFIX}`);
    // Another process may be reading it.
    writeFileSync(`${path}.tmp`, JSON.stringify(record), { mode: 0o600 });
    renameSync(`${path}.tmp`, path);
}

export function countRecords(folder: string) {
    try {
        return readdirSync(folder).filter((name) => name.endsWith(SUFFIX)).length;
    } catch {
        return 0;
    }
}

function isAlive(pid: number) {
    try {
        process.kill(pid, 0);
        return true;
    } catch (error) {
        return (error as NodeJS.ErrnoException).code === "EPERM";
    }
}

/** A session's runs, in the order they started. One whose process ended without finishing was stopped. */
export function loadRecords(folder: string, alive = isAlive): Record[] {
    let names: string[];
    try {
        names = readdirSync(folder);
    } catch {
        return [];
    }
    const records = names.flatMap((name) => {
        if (!name.endsWith(SUFFIX)) {
            return [];
        }
        try {
            const record = JSON.parse(readFileSync(join(folder, name), "utf8")) as Record;
            if (typeof record.run?.id !== "string" || typeof record.run.agent !== "string") {
                return [];
            }
            // This process's own that are underway are in memory, not only here.
            if (isUnderway(record.run) && (record.pid === process.pid || !alive(record.pid))) {
                record.run.status = "stopped";
                record.run.endedAt = record.run.startedAt;
            }
            return [record];
        } catch {
            return [];
        }
    });
    return records.sort((a, b) => (a.run.startedAt ?? 0) - (b.run.startedAt ?? 0) || a.run.number - b.run.number);
}
