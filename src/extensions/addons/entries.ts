import { readFileSync } from "node:fs";
import type { BrowserItem } from "../../shared/browser.ts";
import type { AddonsSection } from "../../shared/screens.ts";
import { escapeLine, escapeText } from "../../shared/text.ts";
import { isOwn } from "./manage.ts";
import type { StoreRow } from "./store/shelf.ts";
import type { Extension, Inventory, Package, Server, Skill } from "./inventory.ts";
import { texts } from "./texts.ts";
import { sourceName } from "../../shared/plugins.ts";

// The rows of the screen and what each one says on the right.

export type AddId = "createSkill" | "installSkill" | "addServer" | "installPackage";

export type Entry = BrowserItem &
    (
        | { kind: "skill"; skill: Skill }
        | { kind: "server"; server: Server }
        // Several extensions that are one plugin.
        | { kind: "plugin"; name: string; parts: Extension[] }
        | { kind: "package"; installed: Package }
        | { kind: "extension"; extension: Extension; isPart?: boolean }
        // Something of the store, not there yet.
        | { kind: "store"; row: StoreRow }
        | { kind: "search"; help: string }
        | { kind: "add"; add: AddId }
    );

const note = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(" · ") || undefined;

const ADD: Record<AddonsSection, AddId[]> = {
    skills: ["createSkill", "installSkill"],
    mcp: ["addServer"],
    extensions: ["installPackage"],
};

// What the user has of a section.
function mine(section: AddonsSection, { skills, servers, packages, extensions }: Inventory): Entry[] {
    const t = texts();
    const row = (id: string, title: string, detail: string | undefined) => ({
        id,
        group: t.mine[section],
        title: escapeLine(title),
        ...(detail && { detail: escapeLine(detail) }),
    });
    switch (section) {
        case "skills":
            return skills.map((skill): Entry => ({
                ...row(`skill:${skill.path}`, skill.name, note(!skill.enabled && t.off, skill.scope === "builtin" && t.builtin)),
                kind: "skill",
                skill,
            }));
        case "mcp":
            return servers.map((server): Entry => ({
                ...row(
                    `server:${server.name}`,
                    server.name,
                    !server.enabled ? t.off : server.state === "ready" ? t.tools(server.tools) : t.notReady[server.state],
                ),
                kind: "server",
                server,
            }));
        case "extensions":
            return [
                ...packages.map((installed): Entry => ({
                    ...row(`package:${installed.scope}:${installed.source}`, sourceName(installed.source), undefined),
                    kind: "package",
                    installed,
                })),
                ...[...pluginsOf(extensions)].map(([id, parts]): Entry => {
                    const name = parts[0]!.plugin;
                    const off = parts.filter(({ enabled }) => !enabled).length;
                    if (parts.length === 1) {
                        const extension = parts[0]!;
                        return {
                            ...row(`extension:${extension.path}`, name, note(off > 0 && t.off)),
                            kind: "extension",
                            extension,
                        };
                    }
                    const detail = note(t.pieces(parts.length), off === parts.length && t.off);
                    return { ...row(`plugin:${id}`, name, detail), kind: "plugin", name, parts };
                }),
            ];
    }
}

// The extensions of the user's own, by the plugin they make up. Those of a package are listed
// with it.
function pluginsOf(extensions: readonly Extension[]) {
    const plugins = new Map<string, Extension[]>();
    for (const extension of extensions.filter(({ source }) => source === undefined)) {
        const id = `${extension.scope}:${extension.plugin}`;
        plugins.set(id, [...(plugins.get(id) ?? []), extension]);
    }
    return plugins;
}

export interface Store {
    rows: StoreRow[];
    search: { title: string; help: string };
    // Showing what was searched, without the rest.
    searched: boolean;
}

// The rows of one screen: what there is, what can be got, and the other ways to add.
export function entries(section: AddonsSection, inventory: Inventory, store: Store): Entry[] {
    const t = texts();
    const group = t.more;
    return [
        ...(store.searched ? [] : mine(section, inventory)),
        ...store.rows.map((row): Entry => ({ ...row, kind: "store", row })),
        { id: "search", group, title: store.search.title, kind: "search", help: store.search.help },
        ...ADD[section].map((id): Entry => ({ id: `add:${id}`, group, title: t.add[id], kind: "add", add: id })),
    ];
}

const HEADER = /^---\n[^]*?\n---\n/;

function skillBody(path: string) {
    try {
        return readFileSync(path, "utf8").replace(/\r\n/g, "\n").replace(HEADER, "").trim();
    } catch {
        return "";
    }
}

// What an entry says, in Markdown. What comes from files is escaped.
export function details(entry: Entry, inventory: Inventory): string {
    const t = texts();
    const line = (label: string, value: string) => `- **${label}:** ${value}`;
    const code = (value: string) => `\`${escapeLine(value).replaceAll("`", "'")}\``;
    const state = (enabled: boolean) => line(t.state, enabled ? t.on : t.off);
    switch (entry.kind) {
        case "add":
            return `# ${entry.title.replace(/^\+ /, "")}\n\n${t.help[entry.add]}`;
        case "search":
            return `# ${entry.title.replace(/^\+ /, "")}\n\n${entry.help}`;
        case "store":
            return entry.row.markdown();
        case "skill": {
            const { skill } = entry;
            return [
                `# ${entry.title}`,
                escapeText(skill.description),
                [line(t.where, t.scopes[skill.scope]), state(skill.enabled), line(t.file, code(skill.path))].join("\n"),
                skill.source ? t.fromPackage(escapeLine(skill.source)) : "",
                t.enter,
                "---",
                escapeText(skillBody(skill.path)),
            ].join("\n\n");
        }
        case "server": {
            const { server } = entry;
            return [
                `# ${entry.title}`,
                [
                    line(t.where, t.scopes[server.scope]),
                    state(server.enabled),
                    line(t.command, code(server.target)),
                    ...(server.file ? [line(t.file, code(server.file))] : []),
                    ...(server.enabled
                        ? [line("MCP", server.state === "ready" ? t.tools(server.tools) : t.notReady[server.state])]
                        : []),
                ].join("\n"),
                t.enter,
            ].join("\n\n");
        }
        case "package": {
            const { installed } = entry;
            const own = (list: { name: string; source?: string | undefined }[]) =>
                list.filter(({ source }) => source === installed.source).map(({ name }) => `- ${escapeLine(name)}`);
            const skills = own(inventory.skills);
            const extensions = own(inventory.extensions);
            return [
                `# ${entry.title}`,
                [line(t.where, t.scopes[installed.scope]), ...(installed.path ? [line(t.file, code(installed.path))] : [])].join("\n"),
                skills.length > 0 ? `## ${t.groups.skills}\n\n${skills.join("\n")}` : "",
                extensions.length > 0 ? `## ${t.groups.extensions}\n\n${extensions.join("\n")}` : "",
                t.enter,
            ].join("\n\n");
        }
        case "plugin": {
            const { name, parts } = entry;
            const each = parts.map((part) => {
                const off = part.enabled ? "" : ` (${t.off})`;
                return `- **${escapeLine(part.name)}**${off}: ${code(part.path)}`;
            });
            return [
                `# ${escapeLine(name)}`,
                line(t.where, t.scopes[parts[0]!.scope]),
                t.enter,
                `## ${t.brings}`,
                each.join("\n"),
            ].join("\n\n");
        }
        case "extension": {
            const { extension } = entry;
            return [
                `# ${entry.title}`,
                [
                    line(t.where, t.scopes[extension.scope]),
                    state(extension.enabled),
                    line(t.file, code(extension.path)),
                ].join("\n"),
                t.enter,
            ].join("\n\n");
        }
    }
}

export type ActionId = "use" | "turnOn" | "turnOff" | "remove" | "update" | "edit" | "openFile" | "learn" | "signIn" | "signOut" | "addValue" | "tools" | "parts";

// What can be done with each one.
export function actionsOf(entry: Entry): ActionId[] {
    switch (entry.kind) {
        case "add":
        case "search":
        case "store":
            return [];
        case "skill": {
            const { skill } = entry;
            const own = isOwn(skill);
            return [
                ...(skill.enabled ? (["use"] as const) : []),
                ...(own ? ([skill.enabled ? "turnOff" : "turnOn", "edit", "remove"] as const) : []),
                "learn",
            ];
        }
        case "server":
            return [
                ...(entry.server.state === "ready" && entry.server.enabled ? (["tools"] as const) : []),
                ...(entry.server.file && entry.server.url && entry.server.enabled
                    ? (["signIn", ...(entry.server.key ? [] : (["signOut"] as const))] as const)
                    : []),
                ...(entry.server.file
                    ? (["addValue", entry.server.enabled ? "turnOff" : "turnOn", "openFile", "remove"] as const)
                    : []),
                "learn",
            ];
        case "package":
            return ["update", "remove", "learn"];
        case "plugin":
            // None is removed: a plugin without one of its pieces may break.
            return [
                ...(entry.parts.some(({ enabled }) => enabled) ? (["turnOff"] as const) : []),
                ...(entry.parts.some(({ enabled }) => !enabled) ? (["turnOn"] as const) : []),
                "parts",
                "learn",
            ];
        case "extension":
            return [
                ...(isOwn(entry.extension)
                    ? ([
                          entry.extension.enabled ? "turnOff" : "turnOn",
                          "edit",
                          ...(entry.isPart ? [] : (["remove"] as const)),
                      ] as const)
                    : []),
                "learn",
            ];
    }
}
