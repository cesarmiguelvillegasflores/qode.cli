import { DynamicBorder } from "@earendil-works/pi-coding-agent";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { Container, Input, Spacer, Text, visibleWidth } from "@earendil-works/pi-tui";
import type { Focusable, KeybindingsManager } from "@earendil-works/pi-tui";
import { QUESTION_VIEW } from "../../shared/question.ts";
import { escapeLine, escapeText } from "../../shared/text.ts";
import { texts } from "./texts.ts";
import type { Option } from "./tool.ts";

// The label with which an option is shown: the first is the one the model recommends.
export function shownLabel({ label }: Option, index: number) {
    const tag = index === 0 && !/recommended|recomendad/i.test(label) ? ` ${texts().recommended}` : "";
    return { label: escapeLine(label), tag };
}

export interface QuestionViewSettings {
    question: string;
    options: readonly Option[];
    theme: () => Theme;
    keys: Pick<KeybindingsManager, "matches">;
    done: (reply: string | undefined) => void;
    // Ctrl+O, as in pi's selectors.
    expandTools?: () => void;
}

// The question in the editor's place, like pi's selector, but the last row is written in
// directly: pi's can only open a second box for that.
export class QuestionView extends Container implements Focusable {
    readonly [QUESTION_VIEW] = true;
    focused = false;
    #selected = 0;
    readonly #settings: QuestionViewSettings;
    readonly #input: Input;

    constructor(settings: QuestionViewSettings) {
        super();
        this.#settings = settings;
        const { question, theme } = settings;
        this.#input = new Input({
            prompt: "",
            placeholder: texts().own,
            placeholderStyle: (text) => theme().fg("muted", text),
        });
        const border = () => new DynamicBorder((text) => theme().fg("border", text));
        this.addChild(border());
        this.addChild(new Spacer(1));
        this.addChild(new Text(theme().fg("accent", theme().bold(escapeText(question))), 1, 0));
        this.addChild(new Spacer(1));
        this.addChild({ render: (width) => this.#rows(width), invalidate() {} });
        this.addChild(new Spacer(1));
        this.addChild(new Text(theme().fg("dim", texts().keys), 1, 0));
        this.addChild(new Spacer(1));
        this.addChild(border());
    }

    // The row after the options.
    get #writing() {
        return this.#selected === this.#settings.options.length;
    }

    #rows(width: number) {
        const { options, theme } = this.#settings;
        const marker = (index: number) => (index === this.#selected ? "→ " : "  ");
        const color = (index: number) => (index === this.#selected ? "accent" : "text");
        const rows = options.flatMap((option, i) => {
            const { label, tag } = shownLabel(option, i);
            const detail = option.description ? ` · ${escapeLine(option.description)}` : "";
            const line =
                theme().fg(color(i), `${marker(i)}${i + 1}. ${label}`) +
                theme().fg("success", tag) +
                theme().fg(color(i), detail);
            return new Text(line, 1, 0).render(width);
        });

        const last = options.length;
        const start = ` ${marker(last)}${last + 1}. `;
        const room = Math.max(1, width - visibleWidth(start) - 1);
        this.#input.focused = this.focused && this.#writing;
        const written = escapeLine(this.#input.getValue());
        const field = this.#writing
            ? this.#input.render(room)[0]!
            : new Text(theme().fg(written ? "text" : "muted", written || texts().own), 0, 0).render(room)[0]!;
        return [...rows, theme().fg(color(last), start) + field];
    }

    handleInput(data: string) {
        const { keys, options, done, expandTools } = this.#settings;
        const confirms = keys.matches(data, "tui.select.confirm") || data === "\n";
        // In the field, the letters that move pi's lists are only letters.
        const up = keys.matches(data, "tui.select.up") || (!this.#writing && data === "k");
        const down = keys.matches(data, "tui.select.down") || (!this.#writing && data === "j");

        if (keys.matches(data, "tui.select.cancel")) {
            done(undefined);
        } else if (keys.matches(data, "app.tools.expand" as never)) {
            expandTools?.();
        } else if (up) {
            this.#selected = Math.max(0, this.#selected - 1);
        } else if (down) {
            this.#selected = Math.min(options.length, this.#selected + 1);
        } else if (this.#writing) {
            const written = this.#input.getValue().trim();
            if (!confirms) {
                this.#input.handleInput(data);
            } else if (written) {
                done(written);
            }
        } else if (confirms) {
            done(options[this.#selected]!.label);
        }
    }
}
