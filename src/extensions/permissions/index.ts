import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { LANGUAGE_EVENT } from "../../shared/language.ts";
import { HEADLESS_MODE, currentMode } from "../../shared/mode.ts";
import { PERMISSION_EVENT } from "../../shared/permission.ts";
import type { PermissionNotice } from "../../shared/permission.ts";
import { runsCommands } from "../../shared/shell.ts";
import type { Guard, GuardOptions } from "../../shared/subagents.ts";
import { escapeLine } from "../../shared/text.ts";
import { denies, readFlag, allows } from "./allowed.ts";
import { manage } from "./command.ts";
import { check } from "./check.ts";
import type { Host } from "./check.ts";
import { decide, isCoverable } from "./decision.ts";
import type { Classroom } from "./decision.ts";
import { readPermissions, allowAlways, permissionsPath } from "./saved.ts";
import type { RuleList } from "./saved.ts";
import { isAllowedPath } from "./paths.ts";
import { rulesFor } from "./rules.ts";
import { hideSensitive } from "./sensitive.ts";
import { createRequestInfo } from "./request.ts";
import { texts } from "./texts.ts";

// The longest that is offered to save: with a rule that cannot be read whole in the option, one
// does not know what it allows.
const MAX_RULE = 80;

// What would be remembered when always allowing; undefined if not offered. Edits are not: that
// is what auto mode is for.
function rememberable(classroom: Classroom, tool: string, input: unknown) {
    let kind: keyof RuleList;
    let rules: string[];
    if (runsCommands(tool)) {
        kind = "bash";
        rules = rulesFor((input as { command: string }).command);
    } else if (classroom === "other" || classroom === "webFetch") {
        kind = "tools";
        rules = [tool];
    } else {
        return undefined;
    }
    const names = rules.join(", ");
    return names.length <= MAX_RULE && escapeLine(names) === names
        ? { kind, rules, names }
        : undefined;
}

// What is allowed without asking: with --allow, and for this session. The session and its
// subagents share it.
interface Memory {
    session: RuleList;
    // write and edit share theirs.
    files: boolean;
    flag: ReturnType<typeof readFlag>;
    // Actions auto mode has blocked in a row, and in all.
    blocked: number;
    total: number;
    // Set when the session starts.
    host?: Host;
}

const emptyMemory = (): Memory => ({
    session: { bash: [], tools: [] },
    files: false,
    flag: readFlag(undefined),
    blocked: 0,
    total: 0,
});

// After this many blocks in a row auto mode asks: the agent may be going round in circles, or
// the reviewer be wrong.
export const BLOCK_LIMIT = 3;
// And after this many in the session, however far apart.
export const TOTAL_LIMIT = 20;

// The session has no limits of its own; a subagent has those of its kind.
type Limits = Pick<GuardOptions, "announce" | "paths"> & Partial<Pick<GuardOptions, "access">>;

// Why a subagent cannot make this call whatever the user allows; undefined if it can ask.
function beyond({ access, paths = [] }: Limits, classroom: Classroom, tool: string, input: unknown, project: string) {
    const isEdit = tool === "write" || tool === "edit";
    if (access === "check") {
        return isEdit || classroom === "work" ? texts().editsNothing : undefined;
    }
    if (access !== "write") {
        return undefined;
    }
    if (isEdit) {
        const path = String((input as { path?: unknown }).path ?? "");
        return isAllowedPath(path, paths, project) ? undefined : texts().notItsPath(paths.join(", "));
    }
    return decide(classroom, "plan") === "block" ? texts().runsNothing : undefined;
}

// Asks, allows or blocks each call.
function guard(pi: ExtensionAPI, memory: () => Memory, limits: Limits) {
    const { access, announce } = limits;
    const readOnly = access === "read";
    pi.on("tool_call", async (e, ctx) => {
        const { classroom, question, detail } = createRequestInfo(e, ctx.cwd);
        const saved = readPermissions(permissionsPath(), ctx.cwd);
        // What is forbidden beats everything.
        if (saved && denies(saved.deny, e)) {
            return { block: true, reason: texts().denied };
        }
        const limit = beyond(limits, classroom, e.toolName, e.input, ctx.cwd);
        if (limit) {
            return { block: true, reason: limit };
        }
        // Without an interface neither the mode can be changed nor can it ask. What only reads
        // is decided as in plan mode, which changes nothing.
        const decision = decide(classroom, readOnly ? "plan" : ctx.hasUI ? currentMode() : HEADLESS_MODE);

        if (decision === "allow") {
            return;
        }
        if (decision === "block") {
            return { block: true, reason: readOnly ? texts().onlyReads : texts().inPlan };
        }

        const isEdit = e.toolName === "write" || e.toolName === "edit";
        const reviewed = decision === "review";
        // In auto mode, what manual mode would always ask for is reviewed every time.
        const always = reviewed ? !isCoverable(classroom) : decision === "always-ask";

        // No rule skips what always asks.
        if (!always) {
            const { session, files, flag } = memory();
            const allowed =
                (saved !== undefined &&
                    (allows(saved.allow, e) ||
                        allows(flag.list, e) ||
                        (classroom === "edit" && flag.edit))) ||
                allows(session, e) ||
                (isEdit && files);
            if (allowed) {
                return;
            }
        }
        if (!ctx.hasUI) {
            return { block: true, reason: texts().noUi(e.toolName) };
        }

        // Why the user is asked in auto mode.
        let why = "";
        if (reviewed) {
            const state = memory();
            const host = state.host ?? { pi, ctx };
            // Only a subagent's context is not the session the user sees.
            const subagent = limits.access === undefined ? undefined : ctx;
            const verdict = await check(host, { tool: e.toolName, input: e.input }, ctx.signal, subagent);
            if (ctx.signal?.aborted) {
                return { block: true, reason: texts().rejected };
            }
            if (verdict?.allow) {
                state.blocked = 0;
                return;
            }
            if (verdict) {
                state.blocked++;
                state.total++;
            }
            if (verdict && state.blocked < BLOCK_LIMIT && state.total < TOTAL_LIMIT) {
                const reason = escapeLine(verdict.reason);
                host.ctx.ui.notify(texts().autoBlocked(e.toolName, reason), "warning");
                return { block: true, reason: texts().autoReason(reason) };
            }
            why = verdict ? texts().autoStopped(escapeLine(verdict.reason)) : texts().autoUnchecked;
        }

        // The same ones to ask and to recognize the answer.
        const { once, session: inSession, block, rejected, alwaysHere } = texts();
        const rule = always ? undefined : rememberable(classroom, e.toolName, e.input);
        const forever = rule && alwaysHere(rule.names);
        announce("question", e.toolName);
        let reply: string | undefined;
        try {
            reply = await ctx.ui.select(
                [why, question, detail].filter(Boolean).join("\n\n"),
                always
                    ? [once, block]
                    : [once, inSession, ...(forever ? [forever] : []), block],
                {
                    blockedKind: "permission",
                    ...(ctx.signal && { signal: ctx.signal }),
                },
            );
        } finally {
            announce("answered", e.toolName);
        }
        if (reviewed) {
            const state = memory();
            state.blocked = 0;
            state.total %= TOTAL_LIMIT;
        }

        const save = forever !== undefined && reply === forever;
        if (reply === inSession || save) {
            const { session } = memory();
            if (isEdit) {
                memory().files = true;
            } else if (runsCommands(e.toolName)) {
                session.bash.push(...rulesFor((e.input as { command: string }).command));
            } else {
                session.tools.push(e.toolName);
            }
            if (save && rule) {
                try {
                    allowAlways(permissionsPath(), ctx.cwd, rule.kind, rule.rules);
                } catch {
                    ctx.ui.notify(texts().rules.unsaved(permissionsPath()), "warning");
                }
            }
        } else if (reply !== once) {
            // Includes Esc and the cancellation of the request.
            return { block: true, reason: rejected };
        }
    });

    // Searching is free, but it is not another way to read a .env without permission. If the
    // user allowed searching right in it, it is left as it is.
    pi.on("tool_result", (e, ctx) => {
        if (e.toolName !== "grep" || createRequestInfo(e, ctx.cwd).classroom === "secrets") {
            return;
        }
        const found = new Set<string>();
        const content = e.content.map((part) => {
            const clean = part.type === "text" ? hideSensitive(part.text) : undefined;
            clean?.files.forEach((file) => found.add(file));
            return clean ? { type: "text" as const, text: clean.text } : part;
        });
        if (found.size > 0) {
            content.push({ type: "text", text: texts().hiddenOnes([...found].join(", ")) });
            return { content };
        }
    });
}

export function createPermissions() {
    let memory = emptyMemory();

    function extension(pi: ExtensionAPI) {
        // Pi runs this function again with /new, /resume, /fork and /reload, so session
        // permissions do not pass from one session to another.
        memory = emptyMemory();

        pi.registerFlag("allow", {
            description: 'Allow without asking, comma separated: "edit", commands ("npm test *") or MCP tools',
            type: "string",
        });
        pi.on("session_start", (_e, ctx) => {
            memory.host = { pi, ctx };
            memory.flag = readFlag(pi.getFlag("allow"));
            if (ctx.hasUI && !readPermissions(permissionsPath(), ctx.cwd)) {
                ctx.ui.notify(texts().rules.damaged(permissionsPath()), "warning");
            }
        });

        function register() {
            pi.registerCommand("permissions", {
                description: texts().rules.description,
                handler: (_args, ctx) => manage(ctx),
            });
        }
        register();
        pi.events.on(LANGUAGE_EVENT, register);

        guard(pi, () => memory, {
            announce: (status, tool) => pi.events.emit(PERMISSION_EVENT, { status, tool } satisfies PermissionNotice),
        });
    }

    // For a subagent: the same permissions, plus its own limits.
    const forSubagent: Guard = (options) => (pi) => guard(pi, () => memory, options);

    return { extension, forSubagent };
}

export const permissions = (pi: ExtensionAPI) => createPermissions().extension(pi);
