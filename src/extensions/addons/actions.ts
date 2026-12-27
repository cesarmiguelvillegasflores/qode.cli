import { basename } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { EDIT_EVENT } from "../../shared/files.ts";
import type { EditNotice } from "../../shared/files.ts";
import { DOCS_EVENT } from "../../shared/screens.ts";
import type { AddonsSection, DocsNotice } from "../../shared/screens.ts";
import { escapeLine } from "../../shared/text.ts";
import { isGitHub } from "./connect.ts";
import { actionsOf } from "./entries.ts";
import type { ActionId, AddId, Entry } from "./entries.ts";
import { installSource } from "./install.ts";
import { SKILL_CREATOR, packageManager } from "./inventory.ts";
import type { Inventory } from "./inventory.ts";
import { removeKey } from "./keys.ts";
import { remove, removeArguments, removedPath, setEnabled, setServerEnabled } from "./manage.ts";
import { runPi, runPiOrFail } from "./run.ts";
import { addServer, addValue, askProject, connect, withGitHub } from "./servers.ts";
import { browse } from "./screen.ts";
import { texts } from "./texts.ts";
import { toolRows } from "./tools.ts";

// What Enter does on what the user has and on the other ways to add.

// What to say on coming back to the screen, or not to come back and what to do then.
export type Outcome = string | undefined | { leave: () => void };

const LEARN: Record<AddonsSection, string> = { skills: "learn/skills", mcp: "learn/mcp", extensions: "learn/extensions" };

const leave = (then = () => {}): Outcome => ({ leave: then });

const where = (ctx: ExtensionContext) => ({
    cwd: ctx.cwd,
    agentDir: getAgentDir(),
    projectTrusted: ctx.isProjectTrusted(),
});

export async function add(ctx: ExtensionContext, id: AddId, inventory: Inventory): Promise<Outcome> {
    const t = texts();
    if (id === "createSkill") {
        ctx.ui.setEditorText(`/skill:${SKILL_CREATOR} `);
        ctx.ui.notify(t.describe, "info");
        return leave();
    }
    if (id === "addServer") {
        return addServer(ctx, { servers: inventory.servers });
    }
    const source = (await ctx.ui.input(t.source, "npm:…"))?.trim();
    if (!source) {
        return undefined;
    }
    const local = await askProject(ctx);
    return local === undefined ? undefined : installSource(ctx, source, local);
}

// Its actions, asked for in a list.
export async function choose(
    pi: ExtensionAPI,
    ctx: ExtensionContext,
    section: AddonsSection,
    entry: Entry,
): Promise<Outcome> {
    const t = texts();
    const options = actionsOf(entry);
    const labels = options.map((id) => t.actions[id]);
    const chosen = await ctx.ui.select(entry.title, [...labels, t.actions.back]);
    const action = options[labels.indexOf(chosen ?? "")];
    return action === undefined ? undefined : run(pi, ctx, section, entry, action);
}

async function run(
    pi: ExtensionAPI,
    ctx: ExtensionContext,
    section: AddonsSection,
    entry: Entry,
    action: ActionId,
): Promise<Outcome> {
    const t = texts();
    if (action === "learn") {
        // This screen is closed first, so that the documentation takes its place.
        return leave(() => pi.events.emit(DOCS_EVENT, { page: LEARN[section] } satisfies DocsNotice));
    }
    if (entry.kind === "skill" && action === "use") {
        ctx.ui.setEditorText(`/skill:${entry.skill.name} `);
        return leave();
    }
    if (action === "edit" || action === "openFile") {
        const path =
            entry.kind === "skill"
                ? entry.skill.path
                : entry.kind === "extension"
                  ? entry.extension.path
                  : entry.kind === "server"
                    ? entry.server.file
                    : undefined;
        return leave(() => {
            if (path) {
                pi.events.emit(EDIT_EVENT, { path } satisfies EditNotice);
            }
        });
    }
    if (action === "turnOn" || action === "turnOff") {
        const enabled = action === "turnOn";
        if (entry.kind === "server") {
            setServerEnabled(entry.server, enabled);
        } else if (entry.kind === "skill") {
            await setEnabled(where(ctx), "skills", entry.skill, enabled);
        } else if (entry.kind === "extension") {
            await setEnabled(where(ctx), "extensions", entry.extension, enabled);
        } else if (entry.kind === "plugin") {
            for (const part of entry.parts.filter((each) => each.enabled !== enabled)) {
                await setEnabled(where(ctx), "extensions", part, enabled);
            }
        }
        const done = entry.kind === "server" ? t.server : t.done;
        return enabled ? done.turnedOn(entry.title) : done.turnedOff(entry.title);
    }
    if (entry.kind === "plugin" && action === "parts") {
        const names = entry.parts.map(({ name }) => escapeLine(name));
        const chosen = await ctx.ui.select(entry.title, [...names, t.actions.back]);
        const extension = entry.parts[names.indexOf(chosen ?? "")];
        const title = chosen ?? "";
        return extension && choose(pi, ctx, section, { ...entry, kind: "extension", title, extension, isPart: true });
    }
    if (entry.kind === "server" && action === "tools") {
        await showTools(pi, ctx, entry.server.name);
        return undefined;
    }
    if (entry.kind === "server") {
        return runServer(ctx, entry, action);
    }
    if (entry.kind === "package") {
        const { source, scope } = entry.installed;
        const { manager, settingsManager } = packageManager(where(ctx));
        if (action === "update") {
            ctx.ui.notify(t.working(entry.title), "info");
            await manager.update(source);
            return t.done.updated(entry.title);
        }
        if (!(await ctx.ui.confirm(t.confirmRemove(entry.title), t.confirmRemovePackage))) {
            return undefined;
        }
        await manager.removeAndPersist(source, { local: scope === "project" });
        await settingsManager.flush();
        return t.done.removed(entry.title);
    }
    if (entry.kind !== "skill" && entry.kind !== "extension") {
        return undefined;
    }
    const resource = entry.kind === "skill" ? entry.skill : entry.extension;
    const path = escapeLine(removedPath(resource));
    if (!(await ctx.ui.confirm(t.confirmRemove(entry.title), t.confirmMove(path)))) {
        return undefined;
    }
    return t.done.moved(escapeLine(basename(remove(resource, getAgentDir(), new Date()))));
}

async function showTools(pi: ExtensionAPI, ctx: ExtensionContext, server: string) {
    const t = texts().toolList;
    const items = toolRows(server, pi.getAllTools(), t);
    const title = t.title(escapeLine(server), items.length);
    await browse(ctx, { title, items, markdown: (item) => item.markdown(), texts: t, lookOnly: true });
}

async function runServer(ctx: ExtensionContext, entry: Entry & { kind: "server" }, action: ActionId): Promise<Outcome> {
    const t = texts();
    const { name, url, scope, key } = entry.server;
    const project = scope === "project";
    const scoped = project ? ["-l"] : [];
    const server = { name, url, project, hasKey: key };
    if (action === "signIn") {
        return isGitHub(url) ? withGitHub(ctx, server) : connect(ctx, server);
    }
    if (action === "addValue") {
        return addValue(ctx, server, t.server.unchanged(name));
    }
    if (action === "signOut") {
        await runPiOrFail(["mcp", "logout", name, ...scoped], { cwd: ctx.cwd });
        return t.server.signedOut(name);
    }
    if (!(await ctx.ui.confirm(t.confirmRemove(entry.title), t.confirmRemoveServer))) {
        return undefined;
    }
    if (url) {
        // Its sign-in would stay saved. It is no error if there is none.
        await runPi(["mcp", "logout", name, ...scoped], { cwd: ctx.cwd });
    }
    await runPiOrFail(removeArguments(name, project), { cwd: ctx.cwd });
    removeKey(getAgentDir(), name);
    return t.server.removed(entry.title);
}
