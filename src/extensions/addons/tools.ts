import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import type { BrowserItem } from "../../shared/browser.ts";
import { escapeLine, escapeText, trim } from "../../shared/text.ts";
import { toolPrefix } from "./inventory.ts";
import type { texts } from "./texts.ts";

// The tools a server gives, as rows of a screen. All of it is the server's own text, so it is
// escaped; so is what it says about only reading.

export interface ToolRow extends BrowserItem {
    markdown: () => string;
    // The first thing it says it does, in one line.
    summary: string;
}

// Columns of a summary.
const SUMMARY = 100;

type Tool = ReturnType<ExtensionAPI["getAllTools"]>[number];
type Words = ReturnType<typeof texts>["toolList"];

function parameters(schema: unknown, t: Words) {
    const { properties = {}, required = [] } = (schema ?? {}) as {
        properties?: Record<string, { type?: unknown; description?: unknown }>;
        required?: unknown[];
    };
    return Object.entries(properties).map(([name, each]) => {
        const kind = [each?.type, required.includes(name) ? t.required : undefined]
            .filter((word) => typeof word === "string")
            .join(", ");
        const said = typeof each?.description === "string" ? `: ${escapeLine(each.description.replace(/\s+/g, " ").trim())}` : "";
        return `- **${escapeLine(name)}**${kind ? ` (${escapeLine(kind)})` : ""}${said}`;
    });
}

const firstSentence = (description: string) => description.replace(/\s+/g, " ").trim().split(/(?<=\.) /)[0]!;

export function toolRows(server: string, tools: readonly Tool[], t: Words): ToolRow[] {
    const prefix = toolPrefix(server);
    const theirs = tools.filter(({ name, exposure }) => name.startsWith(prefix) && exposure !== "hidden");
    // Without any saying so, they are not told apart.
    const isMarked = theirs.some(({ annotations }) => annotations?.readOnlyHint !== undefined);
    const groupOf = (tool: Tool) => (!isMarked ? t.all : tool.annotations?.readOnlyHint ? t.onlyRead : t.changing);
    const order = [t.all, t.onlyRead, t.changing];
    return theirs
        .map((tool): ToolRow => {
            const name = escapeLine(tool.name.slice(prefix.length));
            return {
                id: tool.name,
                group: groupOf(tool),
                title: name,
                summary: trim(escapeLine(firstSentence(tool.description)), SUMMARY, "end"),
                markdown: () => {
                    const asked = parameters(tool.parameters, t);
                    return [
                        `# ${name}`,
                        escapeText(tool.description),
                        `## ${t.parameters}`,
                        asked.length > 0 ? asked.join("\n") : t.none,
                    ].join("\n\n");
                },
            };
        })
        .sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group) || a.title.localeCompare(b.title));
}

// All of them in a list, by groups, to go under what the screen says of the server.
export function toolList(server: string, tools: readonly Tool[], t: Words) {
    const groups = Map.groupBy(toolRows(server, tools, t), ({ group }) => group);
    return [...groups]
        .map(([group, rows]) => {
            const lines = rows.map(({ title, summary }) => `- **${title}**: ${summary}`);
            return `## ${group} (${rows.length})\n\n${lines.join("\n")}`;
        })
        .join("\n\n");
}
