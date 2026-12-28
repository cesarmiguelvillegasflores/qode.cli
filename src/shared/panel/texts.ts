import { createTexts } from "../language.ts";

export const texts = createTexts({
    en: { more: (rows: number) => `${rows} more` },
    es: { more: (rows) => `${rows} más` },
});
