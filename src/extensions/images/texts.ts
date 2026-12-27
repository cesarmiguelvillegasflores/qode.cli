import { createTexts } from "../../shared/language.ts";

export const texts = createTexts({
    en: {
        marker: (num: number) => `[Image ${num}]`,
        unsupported: (model: string) =>
            `${model} can't see images: it was sent the path of the file. Choose another model with /model`,
        unread: (marker: string) => `${marker} couldn't be read, so it was sent without it: paste it again`,
    },
    es: {
        marker: (num) => `[Imagen ${num}]`,
        unsupported: (model) =>
            `${model} no puede ver imágenes: se le envió la ruta del archivo. Elige otro modelo con /model`,
        unread: (marker) => `No se pudo leer ${marker} y se envió sin ella: vuelve a pegarla`,
    },
});
