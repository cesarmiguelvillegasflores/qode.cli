import {
    ExtensionEditorComponent,
    ExtensionInputComponent,
    ExtensionSelectorComponent,
} from "@earendil-works/pi-coding-agent";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Container } from "@earendil-works/pi-tui";
import type { Component, EditorComponent, TUI } from "@earendil-works/pi-tui";
import { QUESTION_VIEW } from "./question.ts";

// Pi only gives access to its TUI when creating a component: this overlay ends before being
// shown.
export function getTui(ctx: ExtensionContext): TUI {
    let foundOne: TUI | undefined;
    void ctx.ui.custom<void>(
        (tui, _theme, _keys, terminate) => {
            foundOne = tui;
            terminate();
            return { render: () => [], invalidate() {} };
        },
        { overlay: true },
    );
    return foundOne!;
}

// Pi's editor or that of another extension that extends it. It is recognized by its shape, as
// pi does: `instanceof` fails with the user's extensions.
export function isEditor(component: Component | null | undefined): component is EditorComponent {
    return (
        component != null &&
        "actionHandlers" in component &&
        "onSubmit" in component &&
        typeof component.onSubmit === "function"
    );
}

// `getFocusedComponent()` exists in pi's two TUIs, but not in the public type.
export function focusedComponent(tui: TUI) {
    return (
        (tui as TUI & { getFocusedComponent?(): Component | null }).getFocusedComponent?.() ?? null
    );
}

// Pi uses the same container for the whole life of the process.
const found = new WeakMap<TUI, Container>();

// The container where pi puts the editor and, in its place, each of its menus. With /reload it
// does not have the editor when the session starts: that is why it is remembered.
export function findContainer(tui: TUI) {
    const container =
        found.get(tui) ??
        tui.children.find(
            (child): child is Container => child instanceof Container && isEditor(child.children[0]),
        );
    if (container) {
        found.set(tui, container);
    }
    return container;
}

// What qode or another extension asks, as opposed to pi's menus.
export const isQuestion = (component: Component): component is Container =>
    component instanceof ExtensionSelectorComponent ||
    component instanceof ExtensionInputComponent ||
    component instanceof ExtensionEditorComponent ||
    QUESTION_VIEW in component;

// The question over which the user opened a screen, while it is open.
let covered: Component | undefined;

// Whether the key of a screen opens it: from the editor, or from a question.
export function canOpenScreen(tui: TUI) {
    const focus = focusedComponent(tui);
    return isEditor(focus) || (focus !== null && isQuestion(focus) && findContainer(tui)?.children.includes(focus) === true);
}

// Opens a screen, over the question waiting if there is one: it stays as it was underneath, and
// gets the keyboard back when the screen closes. `open` ends when the screen does.
export async function overQuestion<T>(tui: TUI, open: () => Promise<T>) {
    const previous = covered;
    covered = findContainer(tui)?.children.find((child) => !isEditor(child) && isQuestion(child)) ?? previous;
    try {
        return await open();
    } finally {
        covered = previous;
    }
}

// For the `visible` option of an overlay that takes the keyboard. If a question from the agent
// arrives, like a permission, pi puts it in the editor's place and focuses it: with the overlay
// in front, a key would answer it without it being seen. While it lasts, the overlay hides, and
// when it ends it comes back with its focus. Not over a question the user left to look at it.
export function noQuestions(tui: TUI) {
    return () => {
        const inPlace = findContainer(tui)?.children ?? [];
        const focusTarget = focusedComponent(tui);
        return (
            inPlace.some(isEditor) ||
            !inPlace.some((component) => component === focusTarget) ||
            (covered !== undefined && inPlace.includes(covered))
        );
    };
}

// Where pi draws the header and the conversation, above everything else.
export function findDocument(tui: TUI): Container | undefined {
    const [document] = tui.children;
    return document instanceof Container && document !== findContainer(tui) ? document : undefined;
}

// The rows below the editor: pi's footer, which can have one line or more, and whatever other
// extensions put there.
export function rowsBelowEditor(tui: TUI, width: number): number | undefined {
    const container = findContainer(tui);
    return container
        ? tui.children
              .slice(tui.children.indexOf(container) + 1)
              .reduce((total, child) => total + child.render(width).length, 0)
        : undefined;
}

// The rows before a component, counted from the start of the conversation. What pi puts above
// changes with its settings. It does not draw the component or what contains it, so it can call
// this itself while drawing.
export function rowsBefore(
    root: { children: Component[] },
    component: Component,
    width: number,
): number | undefined {
    let rows = 0;
    for (const child of root.children) {
        if (child === component) {
            return rows;
        }
        const inside =
            child instanceof Container ? rowsBefore(child, component, width) : undefined;
        if (inside !== undefined) {
            return rows + inside;
        }
        rows += child.render(width).length;
    }
    return undefined;
}

// How many rows of the conversation ended up above the screen. Each pi TUI says it its own way,
// and the common type does not have it.
export function scrolledRowCount(tui: TUI): number {
    const { viewportTop, captureRenderState } = tui as TUI & {
        viewportTop?: number;
        captureRenderState?(): { previousViewportTop: number };
    };
    return viewportTop ?? captureRenderState?.call(tui).previousViewportTop ?? 0;
}
