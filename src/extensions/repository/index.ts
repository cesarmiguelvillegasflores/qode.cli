import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { abbreviateFolder } from "../../shared/folder.ts";
import { git } from "../../shared/git.ts";
import { offerRepository } from "../../shared/offerRepository.ts";
import { realPath } from "../../shared/paths.ts";
import { canBeCreated } from "../../shared/repository.ts";
import { readSetting, saveSetting, settingsPath } from "../../shared/settings.ts";
import { escapeLine } from "../../shared/text.ts";
import { CHAT_EVENT } from "../../shared/zones.ts";
import type { ChatNotice } from "../../shared/zones.ts";
import { texts } from "./texts.ts";

// The folders where the user said "Not now": they are not asked again.
const DECLINED = "noRepository";

// Offers to create git, once per folder, when qode.cli is opened in a project without it.
export function repository(pi: ExtensionAPI) {
    const path = settingsPath();
    let context: ExtensionContext | undefined;
    let isDue = false;
    let chatIsOpen = true;

    const declined = () => {
        const saved = readSetting(path, DECLINED);
        return Array.isArray(saved) ? saved.filter((folder) => typeof folder === "string") : [];
    };

    async function offer() {
        const ctx = context;
        if (!ctx || !isDue) {
            return;
        }
        const run = (command: string, args: string[], options: { cwd: string; timeout: number }) => pi.exec(command, args, options);
        const hasGit = (await git(run, ctx.cwd, ["--version"])) !== undefined;
        // Not over the cover, a turn or what is being typed: it waits for the next chance.
        if (context !== ctx || !isDue || !hasGit || !chatIsOpen || !ctx.isIdle() || ctx.ui.getEditorText() !== "") {
            return;
        }
        isDue = false;
        const folder = realPath(ctx.cwd);
        const answer = await offerRepository(pi, ctx, texts().offer(escapeLine(abbreviateFolder(ctx.cwd))));
        if (answer === "declined") {
            saveSetting(path, DECLINED, [...declined(), folder]);
        }
    }

    const tryIt = () => {
        void offer().catch((error: unknown) => {
            context?.ui.notify(escapeLine(error instanceof Error ? error.message : String(error)), "error");
        });
    };

    pi.on("session_start", (event, ctx) => {
        context = ctx;
        // The first run has the welcome tour.
        isDue =
            event.reason === "startup" &&
            ctx.mode === "tui" &&
            readSetting(path, "tourSeen") === true &&
            !declined().includes(realPath(ctx.cwd)) &&
            canBeCreated(ctx.cwd);
        tryIt();
    });
    pi.on("session_shutdown", () => {
        context = undefined;
    });
    pi.events.on(CHAT_EVENT, (data) => {
        chatIsOpen = (data as ChatNotice).status === "open";
        if (chatIsOpen) {
            tryIt();
        }
    });
    pi.on("agent_settled", tryIt);
}
