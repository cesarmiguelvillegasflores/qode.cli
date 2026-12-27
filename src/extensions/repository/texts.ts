import { createTexts } from "../../shared/language.ts";

export const texts = createTexts({
    en: {
        offer: (folder: string) => `This project has no git. Create it in ${folder}?`,
    },
    es: {
        offer: (folder) => `Este proyecto no tiene git. ¿Crearlo en ${folder}?`,
    },
});
