import { createTexts } from "../../shared/language.ts";

export const texts = createTexts({
    en: {
        title: "Tasks",
        counter: (doneOnes: number, total: number) => `${doneOnes} of ${total}`,
    },
    es: {
        title: "Tareas",
        counter: (doneOnes, total) => `${doneOnes} de ${total}`,
    },
});
