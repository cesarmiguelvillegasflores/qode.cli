import type { State } from "./state.ts";
import type { Info, LessonStep } from "./lessons.ts";
import { lessonTexts } from "./lesson-texts.ts";

// Lo que dice null cuando el usuario abre una pantalla que el paso actual no
// esperaba: la comenta y, al cerrarla, la lección sigue donde estaba.
export function reaction(step: LessonStep, info: Info, status: State): string | undefined {
    const { screen } = status;
    if (screen === "chat" || (step.onScreens ?? ["chat"]).includes(screen)) {
        return undefined;
    }
    const text = lessonTexts().reactions[screen];
    return typeof text === "function" ? text(info) : text;
}
