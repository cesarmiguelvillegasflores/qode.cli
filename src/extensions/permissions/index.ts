import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { LANGUAGE_EVENT } from "../../shared/language.ts";
import { INITIAL_MODE, currentMode } from "../../shared/mode.ts";
import { PERMISSION_EVENT } from "../../shared/permission.ts";
import type { PermissionNotice } from "../../shared/permission.ts";
import { runsCommands } from "../../shared/shell.ts";
import { escapeLine } from "../../shared/text.ts";
import { denies, readFlag, allows } from "./allowed.ts";
import { manage } from "./command.ts";
import { decide } from "./decision.ts";
import type { Classroom } from "./decision.ts";
import { readPermissions, allowAlways, permissionsPath } from "./saved.ts";
import type { RuleList } from "./saved.ts";
import { rulesFor } from "./rules.ts";
import { hideSensitive } from "./sensitive.ts";
import { createRequestInfo } from "./request.ts";
import { texts } from "./texts.ts";

// Lo más largo que se ofrece guardar: una regla que no se lee entera en la
// opción no se sabe qué permite.
const MAX_RULE = 80;

// Qué se recordaría al permitir siempre; undefined si no se ofrece. Las
// ediciones no: para eso está el modo auto.
function rememberable(classroom: Classroom, tool: string, input: unknown) {
    let kind: keyof RuleList;
    let rules: string[];
    if (runsCommands(tool)) {
        kind = "bash";
        rules = rulesFor((input as { command: string }).command);
    } else if (classroom === "other") {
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

export function permissions(pi: ExtensionAPI) {
    // Pi vuelve a ejecutar esta función con /new, /resume, /fork y /reload, así
    // que los permisos de sesión no pasan de una sesión a otra.
    const session: RuleList = { bash: [], tools: [] };
    // write y edit comparten el suyo.
    let files = false;
    let flag = readFlag(undefined);

    pi.registerFlag("allow", {
        description: 'Allow without asking, comma separated: "edit", commands ("npm test *") or MCP tools',
        type: "string",
    });
    pi.on("session_start", (_e, ctx) => {
        flag = readFlag(pi.getFlag("allow"));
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

    pi.on("tool_call", async (e, ctx) => {
        const { classroom, question, detail } = createRequestInfo(e, ctx.cwd);
        const saved = readPermissions(permissionsPath(), ctx.cwd);
        // Lo prohibido gana a todo.
        if (saved && denies(saved.deny, e)) {
            return { block: true, reason: texts().denied };
        }
        // Sin interfaz no se puede cambiar de modo ni preguntar.
        const decision = decide(classroom, ctx.hasUI ? currentMode() : INITIAL_MODE);

        if (decision === "allow") {
            return;
        }
        if (decision === "block") {
            return { block: true, reason: texts().inPlan };
        }

        const isEdit = e.toolName === "write" || e.toolName === "edit";
        const always = decision === "always-ask";

        // Ninguna regla salta lo que siempre pregunta.
        if (!always) {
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

        // Los mismos para preguntar y para reconocer la respuesta.
        const { once, session: inSession, block, rejected, alwaysHere } = texts();
        const rule = always ? undefined : rememberable(classroom, e.toolName, e.input);
        const forever = rule && alwaysHere(rule.names);
        const announce = (status: PermissionNotice["status"]) =>
            pi.events.emit(PERMISSION_EVENT, { status, tool: e.toolName } satisfies PermissionNotice);
        announce("question");
        let reply: string | undefined;
        try {
            reply = await ctx.ui.select(
                `${question}\n\n${detail}`,
                always
                    ? [once, block]
                    : [once, inSession, ...(forever ? [forever] : []), block],
                {
                    blockedKind: "permission",
                    ...(ctx.signal && { signal: ctx.signal }),
                },
            );
        } finally {
            announce("answered");
        }

        const save = forever !== undefined && reply === forever;
        if (reply === inSession || save) {
            if (isEdit) {
                files = true;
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
            // Incluye Esc y la cancelación de la petición.
            return { block: true, reason: rejected };
        }
    });

    // Buscar es libre, pero no es otra forma de leer un .env sin permiso. Si el
    // usuario permitió buscar justo en él, se deja como está.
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
