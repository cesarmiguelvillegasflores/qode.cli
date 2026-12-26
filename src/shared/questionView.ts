import { DynamicBorder } from "@earendil-works/pi-coding-agent";
import type { ExtensionContext, Theme } from "@earendil-works/pi-coding-agent";
import { Container, Input, Spacer, Text, visibleWidth } from "@earendil-works/pi-tui";
import type { Focusable, KeybindingsManager } from "@earendil-works/pi-tui";
import { createTexts } from "./language.ts";
import { QUESTION_VIEW } from "./question.ts";
import { escapeLine, escapeText } from "./text.ts";

// A question with options and a row to write in: the ones of ask_user and the approval of a plan.

export const viewTexts = createTexts({
    en: {
        own: "Write your own answer…",
        recommended: "(recommended)",
        keys: "↑↓ move  enter send  esc cancel",
        keysMultiple: "↑↓ move  space/enter mark  esc cancel",
        send: "Send",
    },
    es: {
        own: "Escribe tu propia respuesta…",
        recommended: "(recomendado)",
        keys: "↑↓ moverse  enter enviar  esc cancelar",
        keysMultiple: "↑↓ moverse  espacio/enter marcar  esc cancelar",
        send: "Enviar",
    },
});

export interface Option {
    label: string;
    description?: string;
}

// The label with which an option is shown: the first is the one the model recommends.
export function shownLabel({ label }: Option, index: number, hasRecommended = true) {
    const isTagged = hasRecommended && index === 0 && !/recommended|recomendad/i.test(label);
    const tag = isTagged ? ` ${viewTexts().recommended}` : "";
    return { label: escapeLine(label), tag };
}

// The answer when several options can be marked: those, and what was written, in one line.
export function joinAnswers(options: readonly Option[], marked: ReadonlySet<number>, written: string) {
    const chosen = options.filter((_, i) => marked.has(i)).map(({ label }) => label);
    return [...chosen, ...(written ? [written] : [])].join("; ");
}

export interface QuestionViewSettings {
    question: string;
    options: readonly Option[];
    // Several can be marked, and they are sent from a last row.
    multiple?: boolean | undefined;
    // Whether the first one is shown as the recommended one.
    recommended?: boolean | undefined;
    // What the row to write in says while it is empty.
    own?: string | undefined;
    theme: () => Theme;
    keys: Pick<KeybindingsManager, "matches">;
    done: (reply: string | undefined) => void;
    // Ctrl+O, as in pi's selectors.
    expandTools?: () => void;
}

// The question in the editor's place, like pi's selector, but the row after the options is
// written in directly: pi's can only open a second box for that. With several answers each row
// has a box to mark and one more row sends them.
export class QuestionView extends Container implements Focusable {
    readonly [QUESTION_VIEW] = true;
    focused = false;
    #selected = 0;
    readonly #marked = new Set<number>();
    readonly #settings: QuestionViewSettings;
    readonly #input: Input;

    constructor(settings: QuestionViewSettings) {
        super();
        this.#settings = settings;
        const { question, theme } = settings;
        this.#input = new Input({
            prompt: "",
            placeholder: this.#own,
            placeholderStyle: (text) => theme().fg("muted", text),
        });
        const border = () => new DynamicBorder((text) => theme().fg("border", text));
        this.addChild(border());
        this.addChild(new Spacer(1));
        this.addChild(new Text(theme().fg("accent", theme().bold(escapeText(question))), 1, 0));
        this.addChild(new Spacer(1));
        this.addChild({ render: (width) => this.#rows(width), invalidate() {} });
        this.addChild(new Spacer(1));
        this.addChild(new Text(theme().fg("dim", settings.multiple ? viewTexts().keysMultiple : viewTexts().keys), 1, 0));
        this.addChild(new Spacer(1));
        this.addChild(border());
    }

    get #own() {
        return this.#settings.own ?? viewTexts().own;
    }

    // With several answers, the row after the written one.
    get #sending() {
        return this.#selected === this.#settings.options.length + 1;
    }

    get #written() {
        return this.#input.getValue().trim();
    }

    // The row after the options.
    get #writing() {
        return this.#selected === this.#settings.options.length;
    }

    #rows(width: number) {
        const { options, theme, multiple } = this.#settings;
        const marker = (index: number) => (index === this.#selected ? "→ " : "  ");
        const color = (index: number) => (index === this.#selected ? "accent" : "text");
        const box = (on: boolean) => (multiple ? `[${on ? "✓" : " "}] ` : "");
        const rows = options.flatMap((option, i) => {
            const { label, tag } = shownLabel(option, i, this.#settings.recommended);
            const detail = option.description ? ` · ${escapeLine(option.description)}` : "";
            const line =
                theme().fg(color(i), `${marker(i)}${i + 1}. ${box(this.#marked.has(i))}${label}`) +
                theme().fg("success", tag) +
                theme().fg(color(i), detail);
            return new Text(line, 1, 0).render(width);
        });

        const last = options.length;
        const start = ` ${marker(last)}${last + 1}. ${box(this.#written !== "")}`;
        const room = Math.max(1, width - visibleWidth(start) - 1);
        this.#input.focused = this.focused && this.#writing;
        const written = escapeLine(this.#input.getValue());
        const field = this.#writing
            ? this.#input.render(room)[0]!
            : new Text(theme().fg(written ? "text" : "muted", written || this.#own), 0, 0).render(room)[0]!;
        rows.push(theme().fg(color(last), start) + field);
        if (multiple) {
            const send = theme().bold(`${marker(last + 1)}${viewTexts().send}`);
            rows.push(...new Text(theme().fg(color(last + 1), send), 1, 0).render(width));
        }
        return rows;
    }

    handleInput(data: string) {
        const { keys, options, multiple, done, expandTools } = this.#settings;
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
            this.#selected = Math.min(options.length + (multiple ? 1 : 0), this.#selected + 1);
        } else if (this.#writing) {
            if (!confirms) {
                this.#input.handleInput(data);
            } else if (multiple) {
                // On to sending, or to marking more.
                this.#selected++;
            } else if (this.#written) {
                done(this.#written);
            }
        } else if (!confirms && !(multiple && data === " ")) {
            return;
        } else if (!multiple) {
            done(options[this.#selected]!.label);
        } else if (this.#sending) {
            // With nothing marked or written it is not an answer.
            const reply = joinAnswers(options, this.#marked, this.#written);
            if (reply) {
                done(reply);
            }
        } else if (!this.#marked.delete(this.#selected)) {
            this.#marked.add(this.#selected);
        }
    }
}

export type Asked = Omit<QuestionViewSettings, "theme" | "keys" | "done" | "expandTools">;

// The question in the editor's place. Undefined if the user closed it.
export async function showQuestion(
    ui: Pick<ExtensionContext["ui"], "custom" | "theme" | "getToolsExpanded" | "setToolsExpanded">,
    asked: Asked,
    signal?: AbortSignal,
    // What the terminal is told the user is wanted for.
    kind: "question" | "permission" = "question",
): Promise<string | undefined> {
    if (signal?.aborted) {
        return undefined;
    }
    let abort = () => {};
    const reply = await ui.custom<string | undefined>(
        (tui, _theme, keys, done) => {
            abort = () => done(undefined);
            signal?.addEventListener("abort", abort, { once: true });
            const view = new QuestionView({
                ...asked,
                theme: () => ui.theme,
                keys,
                done,
                expandTools: () => ui.setToolsExpanded(!ui.getToolsExpanded()),
            });
            // Pi does not redraw by itself after a key that the view handles.
            const handle = view.handleInput.bind(view);
            view.handleInput = (data) => {
                handle(data);
                tui.requestRender();
            };
            return view;
        },
        // The terminal can tell the user that an answer is awaited.
        { blocked: { kind, message: escapeLine(asked.question) } },
    );
    signal?.removeEventListener("abort", abort);
    return reply;
}
