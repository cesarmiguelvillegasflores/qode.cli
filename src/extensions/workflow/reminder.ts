import type { Theme } from "@earendil-works/pi-coding-agent";
import { getKeybindings, visibleWidth, wrapTextWithAnsi } from "@earendil-works/pi-tui";
import type { TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
import type { Content } from "../../shared/null/bubble.ts";
import { escapeText, trim } from "../../shared/text.ts";
import { texts } from "./texts.ts";

const WIDTH = 50;
const MARGIN = 3;

// What null says, inside its balloon, about a work that was left half done: two options.
export class Reminder implements Content {
    focused = false;
    readonly width = WIDTH;
    private readonly says: () => string;
    private readonly theme: Theme;
    private readonly onChoose: (resume: boolean) => void;
    // 0 continues it, 1 leaves it.
    private picked = 0;
    // The line of the drawing where the options start, for clicks.
    private optionsRow = 0;

    constructor(says: () => string, theme: Theme, onChoose: (resume: boolean) => void) {
        this.says = says;
        this.theme = theme;
        this.onChoose = onChoose;
    }

    draw(width: number, height: number) {
        const { resume, later } = texts().reminder;
        const inner = Math.max(1, width - 2 * MARGIN);
        const margin = " ".repeat(MARGIN);
        const line = (text: string) =>
            `${margin}${text}${" ".repeat(Math.max(0, inner - visibleWidth(text)))}${margin}`;
        const options = [resume, later].map((option, i) => {
            const text = trim(option, inner - 2, "end");
            return line(
                i === this.picked
                    ? this.theme.fg("accent", "▌ ") + this.theme.bold(this.theme.fg("text", text))
                    : `  ${this.theme.fg("muted", text)}`,
            );
        });
        const room = Math.max(1, height - options.length - 1);
        const said = wrapTextWithAnsi(escapeText(this.says()).replace(/\s+/g, " "), inner)
            .slice(0, room)
            .map((text) => line(this.theme.fg("text", text)));
        this.optionsRow = said.length + 1;
        return [...said, " ".repeat(width), ...options].slice(0, height);
    }

    handleInput(data: string) {
        const keys = getKeybindings();
        if (keys.matches(data, "tui.select.cancel")) {
            this.onChoose(false);
        } else if (keys.matches(data, "tui.select.confirm")) {
            this.onChoose(this.picked === 0);
        } else if (keys.matches(data, "tui.select.up") || keys.matches(data, "tui.select.down")) {
            this.picked = 1 - this.picked;
        }
    }

    handleMouse(event: TuiMouseEvent): TuiMouseEventResult | undefined {
        const option = event.y - this.optionsRow;
        if (event.button !== "left" || (option !== 0 && option !== 1)) {
            return undefined;
        }
        this.picked = option;
        if (event.type === "click") {
            this.onChoose(option === 0);
        }
        return { handled: true };
    }

    invalidate() {}
}
