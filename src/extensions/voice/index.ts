import { accessSync, constants } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { isKeyRelease, isKeyRepeat, matchesKey, truncateToWidth } from "@earendil-works/pi-tui";
import { LANGUAGE_EVENT } from "../../shared/language.ts";
import { readSetting, settingsPath } from "../../shared/settings.ts";
import { VOICE_KEY, keyName } from "../../shared/shortcuts.ts";
import { escapeLine } from "../../shared/text.ts";
import { findContainer, focusedComponent, getTui, isEditor } from "../../shared/tui.ts";
import { wavFile } from "../../shared/wav.ts";
import { RATE, hasSound, record, recorderFor, secondsOf } from "./recorder.ts";
import type { Recording } from "./recorder.ts";
import { texts } from "./texts.ts";
import { run, transcriberFor } from "./transcriber.ts";
import type { Transcriber } from "./transcriber.ts";

const COMMAND = "qode:voice";
const WIDGET = "qode-voice";
// A recording that was forgotten ends by itself.
const LONGEST = 2 * 60_000;
// Shorter, it was a key pressed by mistake.
const SHORTEST = 0.3;

function has(command: string) {
    return (process.env["PATH"] ?? "").split(delimiter).some((folder) => {
        try {
            accessSync(join(folder, command), constants.X_OK);
            return true;
        } catch {
            return false;
        }
    });
}

export interface System {
    platform: NodeJS.Platform;
    has: typeof has;
    record: typeof record;
    run: typeof run;
}

const clock = (milliseconds: number) => {
    const seconds = Math.floor(milliseconds / 1000);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

// Dictation: Alt+M or /qode:voice records, the same again writes what was said in the chat, to
// be read before sending. What records and transcribes are programs of the computer.
export function voice(pi: ExtensionAPI, system: System = { platform: process.platform, has, record, run }) {
    let context: ExtensionContext | undefined;
    // What is going on, if anything.
    let recording: { capture: Recording; transcribe: Transcriber; timers: NodeJS.Timeout[] } | undefined;
    let isTranscribing = false;

    function show(ctx: ExtensionContext, line?: () => string) {
        if (!line) {
            ctx.ui.setWidget(WIDGET, undefined);
            return;
        }
        ctx.ui.setWidget(WIDGET, (_tui, theme) => ({
            invalidate() {},
            render: (width: number) => [truncateToWidth(` ${theme.fg("warning", line())}`, width)],
        }));
    }

    // Undefined, with how to get them, if something is missing.
    function tools(ctx: ExtensionContext) {
        const t = texts();
        const recorder = recorderFor(system.platform, system.has);
        const model = readSetting(settingsPath(), "voiceModel");
        const transcribe = transcriberFor({
            has: system.has,
            run: system.run,
            model: typeof model === "string" ? model : undefined,
        });
        if (recorder && transcribe) {
            return { recorder, transcribe };
        }
        const missing = [!recorder && t.recorder, !transcribe && t.transcriber].filter(Boolean).join(" · ");
        const steps = t.install[system.platform === "linux" || system.platform === "darwin" ? system.platform : "other"];
        ctx.ui.notify([t.missing(missing), ...steps].join("\n"), "warning");
        return undefined;
    }

    function start(ctx: ExtensionContext) {
        const ready = tools(ctx);
        if (!ready) {
            return;
        }
        const started = Date.now();
        const capture = system.record(ready.recorder, () => {
            cancel();
            ctx.ui.notify(texts().noRecorder, "error");
        });
        show(ctx, () => texts().recording(clock(Date.now() - started), keyName(VOICE_KEY)));
        const tui = getTui(ctx);
        const timers = [
            setInterval(() => tui.requestRender(), 500),
            setTimeout(() => void finish(ctx), LONGEST),
        ];
        recording = { capture, transcribe: ready.transcribe, timers };
    }

    // Ends the recording and gives it, if there is one.
    function take() {
        const current = recording;
        recording = undefined;
        current?.timers.forEach((timer) => clearTimeout(timer));
        return current;
    }

    function cancel() {
        const current = take();
        if (current) {
            void current.capture.stop();
            if (context) {
                show(context);
            }
        }
    }

    function write(ctx: ExtensionContext, text: string) {
        const editor = findContainer(getTui(ctx))?.children.find(isEditor);
        const before = ctx.ui.getEditorText();
        // Apart from what was already written.
        const spaced = before && !/\s$/.test(before) ? ` ${text}` : text;
        if (editor?.insertTextAtCursor) {
            editor.insertTextAtCursor(spaced);
        } else {
            ctx.ui.pasteToEditor(spaced);
        }
        getTui(ctx).requestRender();
    }

    async function finish(ctx: ExtensionContext) {
        const current = take();
        if (!current) {
            return;
        }
        isTranscribing = true;
        show(ctx, () => texts().transcribing);
        let folder: string | undefined;
        try {
            const samples = await current.capture.stop();
            let text = "";
            if (secondsOf(samples) >= SHORTEST && hasSound(samples)) {
                folder = await mkdtemp(join(tmpdir(), "qode-voice-"));
                const file = join(folder, "voice.wav");
                await writeFile(file, wavFile(samples, RATE));
                text = await current.transcribe(file, folder);
            }
            // Unless the session is already another one.
            if (context !== ctx) {
                return;
            }
            if (text) {
                write(ctx, text);
            } else {
                ctx.ui.notify(texts().silence, "warning");
            }
        } catch (error) {
            const reason = error instanceof Error ? error.message : String(error);
            if (context === ctx) {
                ctx.ui.notify(texts().failure(escapeLine(reason).slice(0, 300)), "error");
            }
        } finally {
            isTranscribing = false;
            if (context === ctx) {
                show(ctx);
            }
            if (folder) {
                await rm(folder, { recursive: true, force: true });
            }
        }
    }

    async function toggle(ctx: ExtensionContext) {
        if (ctx.mode !== "tui" || isTranscribing) {
            return;
        }
        if (recording) {
            await finish(ctx);
        } else {
            start(ctx);
        }
    }

    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        context = ctx;
        const tui = getTui(ctx);
        // Pi removes this listener with the session.
        ctx.ui.onTerminalInput((data) => {
            const isKey = matchesKey(data, VOICE_KEY);
            const isCancel = recording !== undefined && matchesKey(data, "escape");
            // In the menus the keys are theirs.
            if (!(isKey || isCancel) || isKeyRelease(data) || !isEditor(focusedComponent(tui))) {
                return undefined;
            }
            if (isCancel) {
                cancel();
            } else if (!isKeyRepeat(data)) {
                void toggle(ctx);
            }
            return { consume: true };
        });
    });
    pi.on("session_shutdown", () => {
        cancel();
        context = undefined;
    });

    function register() {
        pi.registerCommand(COMMAND, {
            description: texts().command,
            handler: async (_args, ctx) => toggle(ctx),
        });
    }
    register();
    pi.events.on(LANGUAGE_EVENT, register);
}
