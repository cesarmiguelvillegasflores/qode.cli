import type { State } from "./state.ts";
import type { Info, LessonStep } from "./lessons.ts";
import { lessonTexts } from "./lesson-texts.ts";

// What null says when the user opens a screen the current step did not expect: it comments on
// it and, on closing it, the lesson goes on where it was.
export function reaction(step: LessonStep, info: Info, status: State): string | undefined {
    const { screen } = status;
    if (screen === "chat" || (step.onScreens ?? ["chat"]).includes(screen)) {
        return undefined;
    }
    const text = lessonTexts().reactions[screen];
    return typeof text === "function" ? text(info) : text;
}
