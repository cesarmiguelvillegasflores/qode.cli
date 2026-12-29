import { ExtensionInputComponent, ExtensionSelectorComponent } from "@earendil-works/pi-coding-agent";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import type { Component, Focusable, TUI, TuiMouseEvent } from "@earendil-works/pi-tui";
import { Panel } from "../../shared/panel/panel.ts";
import { findContainer, getTui, isEditor, noQuestions } from "../../shared/tui.ts";

// The screen's menus and boxes, in a panel over it. Those of pi take the editor's place, in the
// chat, where the agent may be working.

const WIDTH = 78;

type Custom = ExtensionContext["ui"]["custom"];
type Menu = Component & Partial<Focusable>;

function inPanel(tui: TUI, menu: Menu, custom: ExtensionContext["ui"]["theme"], theme: () => ExtensionContext["ui"]["theme"]) {
    const editor = findContainer(tui)?.children.find(isEditor);
    const panel = new Panel({
        menu,
        getsClosed: true,
        topic: theme,
        border: (text) => editor?.borderColor?.(text) ?? custom.fg("border", text),
        terminalRows: () => tui.terminal.rows,
    });
    return {
        get focused() {
            return menu.focused ?? false;
        },
        set focused(value: boolean) {
            menu.focused = value;
        },
        render: (width: number) => panel.render(width),
        invalidate: () => menu.invalidate(),
        handleInput(data: string) {
            menu.handleInput?.(data);
            tui.requestRender();
        },
        handleMouse: (event: TuiMouseEvent) => panel.handleMouse(event),
    };
}

// The same context, with its dialogs centered.
export function overScreen(ctx: ExtensionContext): ExtensionContext {
    const custom = (<T>(factory: Parameters<Custom>[0], options?: Parameters<Custom>[1]) => {
        if (options?.overlay) {
            return ctx.ui.custom<T>(factory as never, options);
        }
        const tui = getTui(ctx);
        return ctx.ui.custom<T>(
            async (screen, theme, keys, done) => {
                const menu = await factory(screen, theme, keys, done as never);
                return inPanel(screen, menu, theme, () => ctx.ui.theme);
            },
            { overlay: true, overlayOptions: { anchor: "center", width: WIDTH, visible: noQuestions(tui) } },
        );
    }) as Custom;
    const select = (title: string, choices: string[]) =>
        custom<string | undefined>(
            (tui, _theme, _keys, done) =>
                new ExtensionSelectorComponent(title, choices, done, () => done(undefined), { tui }),
        );
    const ui = Object.create(ctx.ui, {
        custom: { value: custom },
        select: { value: select },
        confirm: { value: async (title: string, message: string) => (await select(`${title}\n${message}`, ["Yes", "No"])) === "Yes" },
        input: {
            value: (title: string, placeholder?: string) =>
                custom<string | undefined>(
                    (tui, _theme, _keys, done) =>
                        new ExtensionInputComponent(title, placeholder, done, () => done(undefined), { tui }),
                ),
        },
    }) as ExtensionContext["ui"];
    return Object.create(ctx, { ui: { value: ui } }) as ExtensionContext;
}

// Keeps a closed screen in view, and with the keyboard, while its menus and what they do are
// open: a stray Esc would otherwise reach the chat and stop the agent. Returns how to take it
// away.
export function keepScreen(ctx: ExtensionContext, screen: Component | undefined) {
    if (!screen) {
        return () => {};
    }
    const tui = getTui(ctx);
    const overlay = tui.showOverlay(
        { render: (width) => screen.render(width), invalidate: () => screen.invalidate(), handleInput() {} },
        { anchor: "top-left", width: "100%", visible: noQuestions(tui) },
    );
    return () => overlay.hide();
}
