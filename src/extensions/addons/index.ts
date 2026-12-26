import { basename } from "node:path";
import { getAgentDir, getMarkdownTheme } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Markdown, isKeyRelease, isKeyRepeat, matchesKey } from "@earendil-works/pi-tui";
import { Browser } from "../../shared/browser.ts";
import { EDIT_EVENT } from "../../shared/files.ts";
import type { EditNotice } from "../../shared/files.ts";
import { LANGUAGE_EVENT } from "../../shared/language.ts";
import { ADDONS_EVENT, DOCS_EVENT } from "../../shared/screens.ts";
import type { AddonsNotice, AddonsSection, DocsNotice } from "../../shared/screens.ts";
import { ADDONS_KEY } from "../../shared/shortcuts.ts";
import { escapeLine } from "../../shared/text.ts";
import { makeTransparent } from "../../shared/transparency.ts";
import { findContainer, focusedComponent, getTui, isEditor, noQuestions } from "../../shared/tui.ts";
import { actionsOf, details, entries } from "./entries.ts";
import type { ActionId, Entry } from "./entries.ts";
import { BUNDLED_SKILLS, SKILL_CREATOR, hasOwnCreator, packageManager, readInventory } from "./inventory.ts";
import type { Inventory, Session } from "./inventory.ts";
import {
    addArguments,
    isServerName,
    remove,
    removeArguments,
    removedPath,
    runPi,
    setEnabled,
    setServerEnabled,
} from "./manage.ts";
import { texts } from "./texts.ts";

const LEARN: Record<AddonsSection, string> = { skills: "learn/skills", mcp: "learn/mcp", extensions: "learn/extensions" };

// Skills, MCP servers, packages and extensions in one screen (Alt+E, /qode:addons): what there
// is, and adding, turning off and removing. Everything it does, the user asks for in it.
export function addons(pi: ExtensionAPI) {
    let context: ExtensionContext | undefined;
    let isOpen = false;

    const where = (ctx: ExtensionContext) => ({
        cwd: ctx.cwd,
        agentDir: getAgentDir(),
        projectTrusted: ctx.isProjectTrusted(),
    });
    const session = (ctx: ExtensionContext): Session => ({
        ...where(ctx),
        commands: pi.getCommands(),
        tools: pi.getAllTools(),
        registered: pi.getMcpServers(),
    });

    // The skill creator comes with qode.cli, unless the user has one with the same name.
    pi.on("resources_discover", async (_event, ctx) => {
        try {
            return (await hasOwnCreator(where(ctx))) ? undefined : { skillPaths: [BUNDLED_SKILLS] };
        } catch {
            // Unreadable settings: pi already says so.
            return { skillPaths: [BUNDLED_SKILLS] };
        }
    });

    function screen(ctx: ExtensionContext, inventory: Inventory, list: Entry[], picked?: string, said?: string) {
        const current = getTui(ctx);
        makeTransparent(current);
        return ctx.ui.custom<Entry | undefined>(
            (tui, theme, _keys, terminate) => {
                const editor = findContainer(tui)?.children.find(isEditor);
                return new Browser<Entry>({
                    title: texts().title,
                    items: list,
                    content: (entry, width) =>
                        new Markdown(details(entry, inventory), 0, 0, getMarkdownTheme()).render(width),
                    picked,
                    note: said,
                    choose: (entry) => terminate(entry),
                    texts: texts(),
                    closeKeys: [ADDONS_KEY],
                    theme,
                    terminalRows: () => tui.terminal.rows,
                    border: (text) => editor?.borderColor?.(text) ?? theme.fg("border", text),
                    redraw: () => tui.requestRender(),
                    close: () => terminate(undefined),
                });
            },
            {
                overlay: true,
                overlayOptions: { anchor: "top-left", width: "100%", visible: noQuestions(current) },
            },
        );
    }

    async function open(ctx: ExtensionContext, { section }: AddonsNotice = {}) {
        if (ctx.mode !== "tui") {
            ctx.ui.notify(texts().interactiveOnly, "error");
            return;
        }
        if (isOpen) {
            return;
        }
        isOpen = true;
        try {
            let picked: string | undefined;
            let said: string | undefined;
            for (;;) {
                // Read again after each change.
                const inventory = await readInventory(session(ctx));
                const list = entries(inventory);
                picked ??= section && list.find((entry) => entry.section === section)?.id;
                for (const error of inventory.errors) {
                    ctx.ui.notify(escapeLine(error), "warning");
                }
                const entry = await screen(ctx, inventory, list, picked, said);
                if (!entry) {
                    return;
                }
                picked = entry.id;
                try {
                    const result = await act(ctx, entry);
                    if (result === "leave") {
                        return;
                    }
                    said = result;
                } catch (error) {
                    said = texts().failed(escapeLine(error instanceof Error ? error.message : String(error)));
                    ctx.ui.notify(said, "error");
                }
            }
        } finally {
            isOpen = false;
        }
    }

    // What to say on coming back to the screen, or "leave" not to come back.
    async function act(ctx: ExtensionContext, entry: Entry): Promise<string | undefined> {
        const t = texts();
        if (entry.kind === "add") {
            if (entry.add === "createSkill") {
                ctx.ui.setEditorText(`/skill:${SKILL_CREATOR} `);
                ctx.ui.notify(t.describe, "info");
                return "leave";
            }
            return entry.add === "addServer" ? addServer(ctx) : install(ctx);
        }
        const options = actionsOf(entry);
        const labels = options.map((id) => t.actions[id]);
        const chosen = await ctx.ui.select(entry.title, [...labels, t.actions.back]);
        const action = options[labels.indexOf(chosen ?? "")];
        return action === undefined ? undefined : run(ctx, entry, action);
    }

    async function run(ctx: ExtensionContext, entry: Exclude<Entry, { kind: "add" }>, action: ActionId) {
        const t = texts();
        if (action === "learn") {
            // This screen is closed, so that the documentation takes its place.
            isOpen = false;
            pi.events.emit(DOCS_EVENT, { page: LEARN[entry.section] } satisfies DocsNotice);
            return "leave";
        }
        if (entry.kind === "skill" && action === "use") {
            ctx.ui.setEditorText(`/skill:${entry.skill.name} `);
            return "leave";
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
            if (path) {
                pi.events.emit(EDIT_EVENT, { path } satisfies EditNotice);
            }
            return "leave";
        }
        if (action === "turnOn" || action === "turnOff") {
            const enabled = action === "turnOn";
            if (entry.kind === "server") {
                setServerEnabled(entry.server, enabled);
            } else if (entry.kind === "skill") {
                await setEnabled(where(ctx), "skills", entry.skill, enabled);
            } else if (entry.kind === "extension") {
                await setEnabled(where(ctx), "extensions", entry.extension, enabled);
            }
            return enabled ? t.done.turnedOn(entry.title) : t.done.turnedOff(entry.title);
        }
        if (entry.kind === "package") {
            const { source, scope } = entry.installed;
            const options = { local: scope === "project" };
            if (action === "update") {
                ctx.ui.notify(t.working(entry.title), "info");
                await packageManager(where(ctx)).manager.update(source);
                return t.done.updated(entry.title);
            }
            if (!(await ctx.ui.confirm(t.confirmRemove(entry.title), t.confirmRemovePackage))) {
                return undefined;
            }
            const { manager, settingsManager } = packageManager(where(ctx));
            await manager.removeAndPersist(source, options);
            await settingsManager.flush();
            return t.done.removed(entry.title);
        }
        if (entry.kind === "server") {
            if (!(await ctx.ui.confirm(t.confirmRemove(entry.title), t.confirmRemoveServer))) {
                return undefined;
            }
            await runPi(removeArguments(entry.server.name, entry.server.scope === "project"), ctx.cwd);
            return t.done.removed(entry.title);
        }
        const resource = entry.kind === "skill" ? entry.skill : entry.extension;
        const path = escapeLine(removedPath(resource));
        if (!(await ctx.ui.confirm(t.confirmRemove(entry.title), t.confirmMove(path)))) {
            return undefined;
        }
        return t.done.moved(escapeLine(basename(remove(resource, getAgentDir(), new Date()))));
    }

    // Where to save it: for every project or only for this one.
    async function askScope(ctx: ExtensionContext) {
        const { user, project } = texts().scopes;
        const chosen = await ctx.ui.select(texts().scopeQuestion, [user, project]);
        return chosen === undefined ? undefined : chosen === project;
    }

    async function install(ctx: ExtensionContext) {
        const t = texts();
        const source = (await ctx.ui.input(t.source, "npm:…"))?.trim();
        if (!source) {
            return undefined;
        }
        const local = await askScope(ctx);
        if (local === undefined || !(await ctx.ui.confirm(t.confirmInstall, t.confirmInstallText(escapeLine(source))))) {
            return undefined;
        }
        ctx.ui.notify(t.installing(escapeLine(source)), "info");
        const { manager, settingsManager } = packageManager(where(ctx));
        await manager.installAndPersist(source, { local });
        await settingsManager.flush();
        return t.done.installed(escapeLine(source));
    }

    async function addServer(ctx: ExtensionContext) {
        const t = texts();
        const name = (await ctx.ui.input(t.serverName, "filesystem"))?.trim();
        if (!name) {
            return undefined;
        }
        if (!isServerName(name)) {
            return t.badName;
        }
        const target = (await ctx.ui.input(t.serverTarget, "npx -y @modelcontextprotocol/server-filesystem ."))?.trim();
        if (!target) {
            return undefined;
        }
        const project = await askScope(ctx);
        if (project === undefined || !(await ctx.ui.confirm(t.confirmServer, t.confirmServerText(name, escapeLine(target))))) {
            return undefined;
        }
        await runPi(addArguments(name, target, project), ctx.cwd);
        return project && !ctx.isProjectTrusted() ? t.done.untrusted : t.done.added(name);
    }

    function register() {
        pi.registerCommand("qode:addons", {
            description: texts().description,
            handler: (args, ctx) => {
                const written = args.trim();
                return open(ctx, Object.hasOwn(LEARN, written) ? { section: written as AddonsSection } : {});
            },
        });
    }
    register();
    pi.events.on(LANGUAGE_EVENT, register);

    pi.events.on(ADDONS_EVENT, (data) => {
        if (context) {
            void open(context, data as AddonsNotice);
        }
    });

    pi.on("session_start", (_event, ctx) => {
        context = ctx;
        if (ctx.mode !== "tui") {
            return;
        }
        ctx.ui.onTerminalInput((data) => {
            if (isKeyRelease(data) || !matchesKey(data, ADDONS_KEY) || !isEditor(focusedComponent(getTui(ctx)))) {
                return undefined;
            }
            if (!isKeyRepeat(data)) {
                void open(ctx);
            }
            return { consume: true };
        });
    });
    pi.on("session_shutdown", () => {
        context = undefined;
    });
}
