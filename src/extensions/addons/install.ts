import { getAgentDir } from "@earendil-works/pi-coding-agent";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { escapeLine } from "../../shared/text.ts";
import { packageManager } from "./inventory.ts";
import { texts } from "./texts.ts";

// Installs a package of pi, once the user has confirmed it: it runs third-party code.
export async function installSource(ctx: ExtensionContext, source: string, local: boolean) {
    const t = texts();
    const shown = escapeLine(source);
    if (!(await ctx.ui.confirm(t.confirmInstall, t.confirmInstallText(shown)))) {
        return undefined;
    }
    ctx.ui.notify(t.installing(shown), "info");
    const { manager, settingsManager } = packageManager({
        cwd: ctx.cwd,
        agentDir: getAgentDir(),
        projectTrusted: ctx.isProjectTrusted(),
    });
    await manager.installAndPersist(source, { local });
    await settingsManager.flush();
    return t.done.installed(shown);
}
