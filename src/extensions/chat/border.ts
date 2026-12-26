import type { Theme } from "@earendil-works/pi-coding-agent";
import type { EditorComponent } from "@earendil-works/pi-tui";
import { dimsBorder } from "../../shared/roles.ts";

// The border color, and with it that of the panels and the logo, is always that of pi's default
// level: the current level only colors its name in the top bar.
const LEVEL = "medium";

// Pi changes the editor's border color with the thinking level and bash mode. Here it stays
// fixed, except in bash mode, which is worth telling apart. Besides, pi draws it with "─", the
// thinnest stroke of a terminal: to make it look thinner it can only be dimmed. Returns how to
// undo it.
export function dressBorder(editor: EditorComponent, topic: () => Theme) {
    // Whatever pi sets, to give it back.
    let base = editor.borderColor;
    if (!base) {
        return () => {};
    }
    const put = (property: PropertyDescriptor) =>
        Object.defineProperty(editor, "borderColor", {
            configurable: true,
            enumerable: true,
            ...property,
        });
    put({
        get: () => borderColorOf(topic(), inBashMode(editor)),
        set: (added: EditorComponent["borderColor"]) => (base = added),
    });
    return () => void put({ value: base, writable: true });
}

// As pi decides it. Comparing colors is not enough: in a theme, bash mode's can be that of some
// level.
function inBashMode(editor: EditorComponent) {
    return editor.getText().trimStart().startsWith("!");
}

function borderColorOf(theme: Theme, bash: boolean) {
    const color = bash ? theme.getBashModeBorderColor() : theme.getThinkingBorderColor(LEVEL);
    if (!dimsBorder(theme.name)) {
        return color;
    }
    // If it is already soft, like that of these levels, dimmed it nearly disappears.
    const soft = (["off", "minimal"] as const).some(
        (level) => theme.getThinkingBorderColor(level)("─") === color("─"),
    );
    return soft ? color : (text: string) => `\x1b[2m${color(text)}\x1b[22m`;
}
