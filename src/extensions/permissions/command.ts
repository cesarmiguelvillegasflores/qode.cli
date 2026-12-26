// /permissions: las reglas guardadas de este proyecto, para quitar la que se elija.

import type { ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import { escapeLine } from "../../shared/text.ts";
import { projectPermissions, removeRule, permissionsPath } from "./saved.ts";
import { texts } from "./texts.ts";

export async function manage(ctx: ExtensionCommandContext) {
    const t = texts().rules;
    const path = permissionsPath();
    try {
        const theirs = projectPermissions(path, ctx.cwd);
        const rules = (["allow", "deny"] as const).flatMap((decision) =>
            (["bash", "tools"] as const).flatMap((kind) =>
                theirs[decision][kind].map((rule) => ({ decision, kind, rule })),
            ),
        );
        if (rules.length === 0) {
            ctx.ui.notify(t.noneOf, "info");
            return;
        }
        // Numeradas, para distinguir dos que se vean igual.
        const options = rules.map(
            ({ decision, rule }, i) => `${i + 1}. ${t[decision]} · ${escapeLine(rule)}`,
        );
        const chosen = rules[options.indexOf((await ctx.ui.select(t.title, options)) ?? "")];
        if (chosen) {
            removeRule(path, ctx.cwd, chosen);
            ctx.ui.notify(t.removedOne(escapeLine(chosen.rule)), "info");
        }
    } catch {
        ctx.ui.notify(t.damaged(path), "error");
    }
}
