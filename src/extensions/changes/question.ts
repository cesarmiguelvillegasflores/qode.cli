import type { Theme } from "@earendil-works/pi-coding-agent";
import { Input, getKeybindings, visibleWidth } from "@earendil-works/pi-tui";
import type { TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
import type { Content } from "../../shared/null/bubble.ts";
import { trim } from "../../shared/text.ts";
import { texts } from "./texts.ts";

const MARGIN = 2;

export interface Options {
    theme: Theme;
    send: (question: string) => void;
    close: () => void;
}

// El globo de null con un campo, para preguntarle por lo que acaba de explicar.
export class Question implements Content {
    readonly width = 52;
    private readonly options: Options;
    private readonly field: Input;

    constructor(options: Options) {
        this.options = options;
        this.field = new Input({
            prompt: options.theme.fg("accent", "› "),
            placeholder: texts().write,
            placeholderStyle: (text) => options.theme.fg("muted", text),
        });
    }

    get focused() {
        return this.field.focused;
    }

    set focused(value: boolean) {
        this.field.focused = value;
    }

    draw(width: number, height: number) {
        const { theme } = this.options;
        const margin = Math.min(MARGIN, Math.floor(width / 4));
        const inside = Math.max(1, width - 2 * margin);
        const line = (text = "") =>
            " ".repeat(margin) + text + " ".repeat(Math.max(0, width - margin - visibleWidth(text)));
        const t = texts();
        const field = line(this.field.render(inside)[0] ?? "");
        const help = line(theme.fg("dim", trim(t.questionHelp, inside, "end")));
        return height < 5 ? [field, help] : [line(), field, line(), help];
    }

    handleInput(data: string) {
        const keys = getKeybindings();
        if (keys.matches(data, "tui.select.cancel")) {
            this.options.close();
        } else if (keys.matches(data, "tui.select.confirm")) {
            const question = this.field.getValue().trim();
            if (question !== "") {
                this.options.send(question);
            }
        } else {
            this.field.handleInput(data);
        }
    }

    handleMouse(_event: TuiMouseEvent): TuiMouseEventResult {
        return { handled: true };
    }
}
