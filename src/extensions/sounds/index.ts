import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { ASK_EVENT } from "../../shared/ask.ts";
import { LANGUAGE_EVENT } from "../../shared/language.ts";
import { PERMISSION_EVENT } from "../../shared/permission.ts";
import type { PermissionNotice } from "../../shared/permission.ts";
import { readSetting, saveSetting, settingsPath } from "../../shared/settings.ts";
import { escapeLine } from "../../shared/text.ts";
import { getTui } from "../../shared/tui.ts";
import { wav } from "./chimes.ts";
import type { Chime } from "./chimes.ts";
import { play, run } from "./player.ts";
import { texts } from "./texts.ts";

const COMMAND = "qode:sound";
const SETTING = "sound";
// The same one twice in a row would only be noise.
const GAP = 1000;

// The file of a sound, written if it is missing or an older one.
function fileOf(chime: Chime) {
    const folder = join(getAgentDir(), "qode-sounds");
    const path = join(folder, `${chime}.wav`);
    const data = wav(chime);
    let kept: Buffer | undefined;
    try {
        kept = readFileSync(path);
    } catch {
        // Not written yet.
    }
    if (!kept?.equals(data)) {
        mkdirSync(folder, { recursive: true });
        writeFileSync(path, data);
    }
    return path;
}

// A sound when the agent asks for a permission, asks something or finishes, so there is no
// need to watch it. /qode:sound turns them off.
export function sounds(pi: ExtensionAPI) {
    let context: ExtensionContext | undefined;
    const last: Partial<Record<Chime, number>> = {};
    const isOn = () => readSetting(settingsPath(), SETTING) !== false;

    async function sound(chime: Chime) {
        const ctx = context;
        const now = Date.now();
        if (!ctx || !isOn() || now - (last[chime] ?? 0) < GAP) {
            return;
        }
        last[chime] = now;
        const system = { platform: process.platform, env: process.env, run };
        const played = await (async () => play(fileOf(chime), system))().catch(() => false);
        // Unless the session is already another one.
        if (!played && context === ctx) {
            getTui(ctx).terminal.write("\x07");
        }
    }

    pi.on("session_start", (_e, ctx) => {
        context = ctx.mode === "tui" ? ctx : undefined;
    });
    pi.on("session_shutdown", () => {
        context = undefined;
    });
    pi.on("agent_settled", ({ aborted }) => {
        // Who aborted it is looking.
        if (!aborted) {
            void sound("done");
        }
    });
    pi.events.on(PERMISSION_EVENT, (data) => {
        if ((data as PermissionNotice).status === "question") {
            void sound("ask");
        }
    });
    pi.events.on(ASK_EVENT, () => void sound("ask"));

    function register() {
        pi.registerCommand(COMMAND, {
            description: texts().command,
            handler: async (args, ctx) => {
                const wanted = args.trim().toLowerCase();
                const on = wanted === "on" || (wanted !== "off" && !isOn());
                try {
                    saveSetting(settingsPath(), SETTING, on);
                } catch (error) {
                    ctx.ui.notify(texts().failure(escapeLine(String(error))), "error");
                    return;
                }
                ctx.ui.notify(on ? texts().on : texts().off, "info");
                // So it is heard how it sounds.
                await sound("done");
            },
        });
    }
    register();
    pi.events.on(LANGUAGE_EVENT, register);
}
