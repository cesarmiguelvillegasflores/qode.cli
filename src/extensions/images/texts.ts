import { crearTextos } from "../../shared/language.ts";

export const textos = crearTextos({
    en: {
        marca: (numero: number) => `[Image ${numero}]`,
        sinSoporte: (modelo: string) =>
            `${modelo} can't see images: it was sent the path of the file. Choose another model with /model`,
        sinLeer: (marca: string) => `${marca} couldn't be read, so it was sent without it: paste it again`,
    },
    es: {
        marca: (numero) => `[Imagen ${numero}]`,
        sinSoporte: (modelo) =>
            `${modelo} no puede ver imágenes: se le envió la ruta del archivo. Elige otro modelo con /model`,
        sinLeer: (marca) => `No se pudo leer ${marca} y se envió sin ella: vuelve a pegarla`,
    },
});
