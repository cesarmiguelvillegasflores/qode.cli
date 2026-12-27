import { DynamicBorder } from "@earendil-works/pi-coding-agent";
import type { ExtensionContext, Theme } from "@earendil-works/pi-coding-agent";
import { Container, Input, Spacer, Text } from "@earendil-works/pi-tui";
import type { Component, Focusable } from "@earendil-works/pi-tui";
import { QUESTION_VIEW } from "../../shared/question.ts";
import { escapeText } from "../../shared/text.ts";
import { texts } from "./texts.ts";

// Two boxes in the editor's place that pi does not have: waiting for something done outside,
// and writing a key without showing it.

function frame(theme: Theme, title: string, body: Component, keys: string) {
    const box = new Container();
    const border = () => new DynamicBorder((text) => theme.fg("border", text));
    box.addChild(border());
    box.addChild(new Spacer(1));
    box.addChild(new Text(theme.fg("accent", theme.bold(escapeText(title))), 1, 0));
    box.addChild(new Spacer(1));
    box.addChild(body);
    box.addChild(new Spacer(1));
    box.addChild(new Text(theme.fg("dim", keys), 1, 0));
    box.addChild(new Spacer(1));
    box.addChild(border());
    return box;
}

// Runs `work` while saying what is being waited for; Esc aborts its signal. What it `say`s
// replaces the text of the box.
export async function waitFor<T>(
    ctx: ExtensionContext,
    title: string,
    work: (signal: AbortSignal, say: (message: string) => void) => Promise<T>,
): Promise<T> {
    let failure: unknown;
    let failed = false;
    const reply = await ctx.ui.custom<T>((tui, theme, keys, done) => {
        const controller = new AbortController();
        const message = new Text("", 1, 0);
        const box = frame(theme, title, message, texts().cancelKey);
        work(controller.signal, (said) => {
            message.setText(escapeText(said));
            tui.requestRender();
        }).then(done, (error: unknown) => {
            failed = true;
            failure = error;
            done(undefined as T);
        });
        return Object.assign(box, {
            [QUESTION_VIEW]: true,
            handleInput: (data: string) => {
                if (keys.matches(data, "tui.select.cancel")) {
                    controller.abort();
                }
            },
        });
    });
    if (failed) {
        throw failure;
    }
    return reply;
}

// pi's input, drawn as dots. Empty if nothing was written; undefined if it was closed.
export function askSecret(ctx: ExtensionContext, title: string) {
    return ctx.ui.custom<string | undefined>((tui, theme, keys, done) => {
        const input = new Input({ prompt: "" });
        const hidden: Component = {
            render: () => [` ${"•".repeat(Math.min(input.getValue().length, 60))}${theme.inverse(" ")}`],
            invalidate() {},
        };
        const box = frame(theme, title, hidden, texts().secretKeys);
        return Object.assign(box, {
            [QUESTION_VIEW]: true,
            focused: false,
            handleInput: (data: string) => {
                if (keys.matches(data, "tui.select.cancel")) {
                    done(undefined);
                } else if (keys.matches(data, "tui.select.confirm") || data === "\n") {
                    done(input.getValue().trim());
                } else {
                    input.handleInput(data);
                    tui.requestRender();
                }
            },
        } satisfies Partial<Focusable> & Record<string | symbol, unknown>);
    });
}
