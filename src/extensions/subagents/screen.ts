import { statSync } from "node:fs";
import { basename } from "node:path";
import { SessionManager } from "@earendil-works/pi-coding-agent";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import type { AgentMessage } from "@earendil-works/pi-agent-core";
import { strokeOf } from "../../shared/null/size.ts";
import { firstMessageOf, sessionTitle } from "../../shared/session.ts";
import type { Run } from "../../shared/subagents.ts";
import { findContainer, getTui, isEditor, noQuestions } from "../../shared/tui.ts";
import { makeTransparent } from "../../shared/transparency.ts";
import { sessionsFolder } from "./child.ts";
import { countRecords, loadRecords } from "./records.ts";
import type { Record } from "./records.ts";
import type { Store } from "./store.ts";
import { View } from "./view.ts";
import type { SessionRow } from "./view.ts";

// How long what was read from disk of another session is good for: it may be working in another
// terminal.
const FRESH = 2000;

export interface ScreenOptions {
    store: Store;
    initial?: string | undefined;
    open: (path: string) => void;
}

export function openScreen(ctx: ExtensionContext, { store, initial, open }: ScreenOptions) {
    const { sessionManager } = ctx;
    const current: SessionRow = {
        id: sessionManager.getSessionId(),
        path: sessionManager.getSessionFile() ?? "",
        project: basename(ctx.cwd) || ctx.cwd,
        title: sessionTitle(
            sessionManager.getSessionName(),
            firstMessageOf(sessionManager.getEntries()) ?? "",
        ),
        count: store.runs().length,
    };
    const read = createReader();
    const recordOf = (session: SessionRow, run: Run) =>
        session.id === current.id
            ? store.record(run.id)
            : read.records(session.id).find((record) => record.run.id === run.id);
    const tui = getTui(ctx);
    makeTransparent(tui);

    return ctx.ui.custom<void>(
        (tui, theme, _keys, terminate) => {
            const editor = findContainer(tui)?.children.find(isEditor);
            return new View({
                current,
                initial,
                sessions: async () =>
                    (await SessionManager.listAll())
                        .sort((a, b) => b.modified.getTime() - a.modified.getTime())
                        .map((session) => ({
                            id: session.id,
                            path: session.path,
                            project: basename(session.cwd) || session.cwd,
                            title: sessionTitle(session.name, session.firstMessage),
                            count: countRecords(sessionsFolder(session.id)),
                        })),
                runs: (session) =>
                    session.id === current.id
                        ? store.runs()
                        : read.records(session.id).map((record) => record.run),
                messages: (session, run) => {
                    if (!run) {
                        return session.id === current.id
                            ? messagesOf(sessionManager.getBranch())
                            : read.session(session.path);
                    }
                    return (
                        (session.id === current.id ? store.messages(run.id) : undefined) ??
                        read.session(recordOf(session, run)?.file)
                    );
                },
                report: (session, run) => recordOf(session, run)?.report,
                theme,
                stroke: strokeOf(process.env),
                now: Date.now,
                terminalRows: () => tui.terminal.rows,
                border: (text) => editor?.borderColor?.(text) ?? theme.fg("border", text),
                redraw: () => tui.requestRender(),
                close: () => terminate(),
                open: (session) => open(session.path),
            });
        },
        {
            overlay: true,
            overlayOptions: { anchor: "top-left", width: "100%", visible: noQuestions(tui) },
        },
    );
}

function messagesOf(entries: ReturnType<ExtensionContext["sessionManager"]["getBranch"]>): AgentMessage[] {
    return entries.flatMap((entry) => (entry.type === "message" ? [entry.message] : []));
}

// What is read from disk: the screen is drawn several times a second.
function createReader() {
    const records = new Map<string, { at: number; value: Record[] }>();
    const sessions = new Map<string, { modified: number; value: AgentMessage[] }>();
    return {
        records(id: string) {
            let known = records.get(id);
            if (!known || Date.now() - known.at > FRESH) {
                known = { at: Date.now(), value: loadRecords(sessionsFolder(id)) };
                records.set(id, known);
            }
            return known.value;
        },
        session(path: string | undefined): AgentMessage[] {
            if (!path) {
                return [];
            }
            try {
                const modified = statSync(path).mtimeMs;
                let known = sessions.get(path);
                if (!known || known.modified !== modified) {
                    known = { modified, value: messagesOf(SessionManager.open(path).getBranch()) };
                    sessions.set(path, known);
                }
                return known.value;
            } catch {
                return [];
            }
        },
    };
}
