import { existsSync } from "node:fs";
import type { AgentMessage } from "@earendil-works/pi-agent-core";
import { isUnderway } from "../../shared/subagents.ts";
import type { Run } from "../../shared/subagents.ts";
import { loadRecords, saveRecord } from "./records.ts";
import type { Record } from "./records.ts";
import { newRun } from "./run.ts";
import type { Child } from "./run.ts";

// This session's runs, kept on disk when they start and when they end.
export class Store {
    private folder: string | undefined;
    private records = new Map<string, Record>();
    private readonly children = new Map<string, Child>();
    private readonly saved = new Map<string, string>();
    private readonly announce: (runs: Run[]) => void;

    constructor(announce: (runs: Run[]) => void) {
        this.announce = announce;
    }

    /** Reads what a session had. */
    open(folder: string) {
        this.folder = folder;
        this.records = new Map(loadRecords(folder).map((record) => [record.run.id, record]));
        this.children.clear();
        this.saved.clear();
        this.changed();
    }

    add(agent: string, title: string, task: string, now: number): Run {
        const number =
            Math.max(0, ...this.runs().filter((run) => run.agent === agent).map((run) => run.number)) + 1;
        const run = newRun(agent, number, title, `${now}-${agent}-${number}`);
        this.records.set(run.id, { run, task, pid: process.pid });
        this.changed(run);
        return run;
    }

    attach(run: Run, child: Child) {
        this.children.set(run.id, child);
        const record = this.records.get(run.id);
        if (record) {
            record.file = child.file;
        }
    }

    /** It ended: its conversation is let go, since the screen reads it from its file. */
    finish(run: Run, report: string) {
        const record = this.records.get(run.id);
        // One stopped before its first reply has no file.
        if (record?.file && existsSync(record.file)) {
            this.children.delete(run.id);
        }
        if (record) {
            record.report = report;
            this.saved.delete(run.id);
            this.changed(run);
        }
    }

    // Also tells the others, with copies: they keep them until the next notice.
    changed(run?: Run) {
        const record = run && this.records.get(run.id);
        // On each change of status: what it does in between is only in memory.
        if (record && this.folder && this.saved.get(record.run.id) !== record.run.status) {
            this.saved.set(record.run.id, record.run.status);
            try {
                saveRecord(this.folder, record);
            } catch {
                // Without the history, the task goes on.
            }
        }
        this.announce(this.runs().map((each) => ({ ...each })));
    }

    runs(): Run[] {
        return [...this.records.values()].map((record) => record.run);
    }

    record(id: string) {
        return this.records.get(id);
    }

    /** Its conversation, while it runs or if it has no file. */
    messages(id: string): readonly AgentMessage[] | undefined {
        return this.children.get(id)?.messages?.();
    }

    get isBusy() {
        return this.runs().some(isUnderway);
    }
}
