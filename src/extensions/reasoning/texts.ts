import { createTexts } from "../../shared/language.ts";

export const texts = createTexts({
    en: {
        noModel: "There's no model yet: connect one with /login",
        noLevels: (model: string) => `${model} doesn't let you choose how much it thinks`,
    },
    es: {
        noModel: "Todavía no hay un modelo: conecta uno con /login",
        noLevels: (model) => `${model} no deja elegir cuánto piensa`,
    },
});
