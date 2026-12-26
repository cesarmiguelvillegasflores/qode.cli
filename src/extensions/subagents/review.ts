import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseFrontmatter } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI, ExtensionCommandContext, MessageRenderer } from "@earendil-works/pi-coding-agent";
import { Box, Text } from "@earendil-works/pi-tui";
import { SUBAGENT_TOOL } from "../../shared/subagents.ts";
import { escapeLine } from "../../shared/text.ts";
import { texts } from "./texts.ts";

// /qode:review asks the model for a review by the four reviewers, as the skill says. It is sent
// as a message, so it also works with the workflow and its skills turned off.

const SKILL = fileURLToPath(new URL("../../../odd/skills/qode-review/SKILL.md", import.meta.url));
export const REVIEW_MESSAGE = "qode-review";

interface Details {
    scope: string;
}

export function reviewMessage(scope: string) {
    const { body } = parseFrontmatter(readFileSync(SKILL, "utf8"));
    const what = scope ? `\n\nThe user asks to review: ${scope}` : "";
    return {
        customType: REVIEW_MESSAGE,
        content: `The user asked for a review.${what}\n\n${body.trim()}`,
        display: true,
        details: { scope } satisfies Details,
    };
}

/** Returns what registers the command, to do it again when the language changes. */
export function reviewCommand(pi: ExtensionAPI) {
    const draw: MessageRenderer<Details> = (message, _options, theme) => {
        const scope = message.details?.scope;
        const box = new Box(1, 1, (text) => theme.bg("customMessageBg", text));
        const title = theme.fg("accent", theme.bold(texts().review.title));
        box.addChild(new Text(scope ? `${title} ${theme.fg("text", escapeLine(scope))}` : title, 0, 0));
        return box;
    };
    pi.registerMessageRenderer(REVIEW_MESSAGE, draw);

    async function handler(args: string, ctx: ExtensionCommandContext) {
        const t = texts().review;
        if (!pi.getActiveTools().includes(SUBAGENT_TOOL)) {
            ctx.ui.notify(t.unavailable, "warning");
        } else if (!ctx.isIdle()) {
            ctx.ui.notify(t.busy, "warning");
        } else {
            pi.sendMessage(reviewMessage(args.trim()), { triggerTurn: true });
        }
    }

    return () => pi.registerCommand("qode:review", { description: texts().review.command, handler });
}
