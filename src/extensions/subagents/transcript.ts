import type { AgentMessage } from "@earendil-works/pi-agent-core";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { wrapTextWithAnsi } from "@earendil-works/pi-tui";
import { escapeLine, escapeText } from "../../shared/text.ts";
import { texts } from "./texts.ts";

// A conversation as lines, for the subagents' screen: what was asked, what was said, each tool
// with the start of its result and the changes of each edit.

// Lines of a result and of a change.
const RESULT_LINES = 8;
const DIFF_LINES = 60;
// More of one text would take too long to wrap.
const MAX_TEXT = 40_000;

interface Part {
    type: string;
    text?: string;
    name?: string;
    arguments?: Record<string, unknown>;
}

const textOf = (content: unknown) =>
    typeof content === "string"
        ? content
        : Array.isArray(content)
          ? (content as Part[]).map((part) => (part.type === "text" ? part.text : "")).join("\n").trim()
          : "";

function wrap(text: string, width: number) {
    return wrapTextWithAnsi(escapeText(text.slice(0, MAX_TEXT)).replace(/\t/g, "    "), width);
}

function looksLikeDiff(text: string) {
    return text.startsWith("diff --git") || /^@@ .* @@/m.test(text);
}

function paintDiff(line: string, theme: Theme) {
    const color = line.startsWith("+") ? "toolDiffAdded" : line.startsWith("-") ? "toolDiffRemoved" : "toolDiffContext";
    return theme.fg(color, line);
}

function cut(lines: string[], most: number, theme: Theme) {
    return lines.length <= most
        ? lines
        : [...lines.slice(0, most), theme.fg("dim", texts().more(lines.length - most))];
}

export function drawMessage(message: AgentMessage, width: number, theme: Theme): string[] {
    const { role, content } = message as { role: string; content: unknown };
    if (role === "user") {
        const text = textOf(content);
        return text ? ["", theme.fg("accent", theme.bold(texts().task)), ...wrap(text, width)] : [];
    }
    if (role === "assistant") {
        return (content as Part[]).flatMap((part) => {
            if (part.type === "text" && part.text?.trim()) {
                return ["", ...wrap(part.text.trim(), width).map((line) => theme.fg("text", line))];
            }
            if (part.type !== "toolCall") {
                return [];
            }
            const { command, pattern, path } = part.arguments ?? {};
            const what = [command, pattern, path].find((value) => typeof value === "string") as string | undefined;
            const title = `${escapeLine(part.name ?? "")} ${escapeLine(what ?? "")}`.trim();
            return ["", ...wrapTextWithAnsi(`${theme.fg("accent", "●")} ${theme.fg("toolTitle", title)}`, width)];
        });
    }
    if (role === "toolResult") {
        const { details, isError } = message as { details?: { diff?: unknown }; isError?: boolean };
        if (typeof details?.diff === "string") {
            return cut(wrap(details.diff, width - 2), DIFF_LINES, theme).map((line) => `  ${paintDiff(line, theme)}`);
        }
        const text = textOf(content);
        if (!text) {
            return [];
        }
        const isDiff = !isError && looksLikeDiff(text);
        const lines = cut(wrap(text, width - 2), isDiff ? DIFF_LINES : RESULT_LINES, theme);
        return lines.map((line) => `  ${isDiff ? paintDiff(line, theme) : theme.fg(isError ? "error" : "muted", line)}`);
    }
    return [];
}

/** Draws whole conversations, keeping what was already drawn of each message. */
export function createTranscript() {
    let drawn = new WeakMap<AgentMessage, string[]>();
    let drawnFor = "";

    return (messages: readonly AgentMessage[], width: number, theme: Theme, isLive: boolean) => {
        const key = `${width} ${theme.name} ${texts().task}`;
        if (key !== drawnFor) {
            drawn = new WeakMap();
            drawnFor = key;
        }
        return messages.flatMap((message, i) => {
            // The one being written changes without being another.
            const isGrowing = isLive && i === messages.length - 1;
            let lines = isGrowing ? undefined : drawn.get(message);
            if (!lines) {
                lines = drawMessage(message, width, theme);
                drawn.set(message, lines);
            }
            return lines;
        });
    };
}
