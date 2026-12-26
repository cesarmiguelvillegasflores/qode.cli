import { readFileSync } from "node:fs";
import type { BrowserItem } from "../../shared/browser.ts";
import type { AddonsSection } from "../../shared/screens.ts";
import { escapeLine, escapeText } from "../../shared/text.ts";
import { isOwn } from "./manage.ts";
import type { Extension, Inventory, Package, Server, Skill } from "./inventory.ts";
import { texts } from "./texts.ts";

// The rows of the screen and what each one says on the right.

export type AddId = "createSkill" | "installSkill" | "storeServer" | "addServer" | "installPackage";

export type Entry = BrowserItem & { section: AddonsSection } & (
        | { kind: "skill"; skill: Skill }
        | { kind: "server"; server: Server }
        | { kind: "package"; installed: Package }
        | { kind: "extension"; extension: Extension }
        | { kind: "add"; add: AddId }
    );

const note = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(" · ") || undefined;

// Each section ends with how to add to it.
export function entries({ skills, servers, packages, extensions }: Inventory): Entry[] {
    const t = texts();
    const add = (section: AddonsSection, id: AddId): Entry => ({
        id: `add:${id}`,
        section,
        group: t.groups[section],
        title: t.add[id],
        kind: "add",
        add: id,
    });
    const row = (section: AddonsSection, id: string, title: string, detail: string | undefined) => ({
        id,
        section,
        group: t.groups[section],
        title: escapeLine(title),
        ...(detail && { detail: escapeLine(detail) }),
    });
    return [
        ...skills.map((skill): Entry => ({
            ...row("skills", `skill:${skill.path}`, skill.name, note(!skill.enabled && t.off, skill.scope === "builtin" && t.builtin)),
            kind: "skill",
            skill,
        })),
        add("skills", "createSkill"),
        add("skills", "installSkill"),
        ...servers.map((server): Entry => ({
            ...row(
                "mcp",
                `server:${server.name}`,
                server.name,
                !server.enabled ? t.off : server.tools > 0 ? t.tools(server.tools) : t.notConnected,
            ),
            kind: "server",
            server,
        })),
        add("mcp", "storeServer"),
        add("mcp", "addServer"),
        ...packages.map((installed): Entry => ({
            ...row("extensions", `package:${installed.scope}:${installed.source}`, installed.source, undefined),
            kind: "package",
            installed,
        })),
        ...extensions
            // Those of a package are listed with it.
            .filter(({ source }) => source === undefined)
            .map((extension): Entry => ({
                ...row("extensions", `extension:${extension.path}`, extension.name, note(!extension.enabled && t.off)),
                kind: "extension",
                extension,
            })),
        add("extensions", "installPackage"),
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
                    ...(server.enabled ? [line("MCP", server.tools > 0 ? t.tools(server.tools) : t.notConnected)] : []),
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

export type ActionId = "use" | "turnOn" | "turnOff" | "remove" | "update" | "edit" | "openFile" | "learn" | "signIn" | "signOut";

// What can be done with each one.
export function actionsOf(entry: Entry): ActionId[] {
    switch (entry.kind) {
        case "add":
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
                ...(entry.server.file && entry.server.url && entry.server.enabled
                    ? (["signIn", ...(entry.server.key ? [] : (["signOut"] as const))] as const)
                    : []),
                ...(entry.server.file
                    ? ([entry.server.enabled ? "turnOff" : "turnOn", "openFile", "remove"] as const)
                    : []),
                "learn",
            ];
        case "package":
            return ["update", "remove", "learn"];
        case "extension":
            return [
                ...(isOwn(entry.extension)
                    ? ([entry.extension.enabled ? "turnOff" : "turnOn", "edit", "remove"] as const)
                    : []),
                "learn",
            ];
    }
}
