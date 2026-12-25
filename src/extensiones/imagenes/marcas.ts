import { basename, dirname } from "node:path";
import type { SessionEntry } from "@earendil-works/pi-coding-agent";

// Las dos formas de `textos().marca`: el idioma puede cambiar con una ya escrita.
const MARCA = /\[(?:Image|Imagen) (\d+)\]/g;
const AL_FINAL = /\[(?:Image|Imagen) (\d+)\]$/;
// Como llama Pi al archivo donde guarda la imagen pegada.
const PEGADA = /^pi-clipboard-[\da-f-]{36}\.\w+$/;

/** Si lo que se va a escribir en el chat es la ruta de una imagen que Pi acaba de guardar. */
export function esImagenPegada(texto: string, temporal: string) {
    return dirname(texto) === temporal && PEGADA.test(basename(texto));
}

/** Los números de las imágenes que nombra un texto, en orden y sin repetir. */
export function marcasDe(texto: string) {
    return [...new Set(Array.from(texto.matchAll(MARCA), ([, numero]) => Number(numero)))];
}

/** Cambia las marcas para las que `por` da otro texto. */
export function cambiarMarcas(texto: string, por: (numero: number) => string | undefined) {
    return texto.replace(MARCA, (marca, numero) => por(Number(numero)) ?? marca);
}

/** La marca que acaba justo donde acaba el texto: se borra entera. */
export function marcaAlFinal(texto: string) {
    const encontrada = AL_FINAL.exec(texto);
    return encontrada ? { numero: Number(encontrada[1]), largo: encontrada[0].length } : undefined;
}

/** El número más alto que ya se usó en la conversación, para no repetirlo. */
export function ultimaMarca(entradas: readonly SessionEntry[]) {
    let ultima = 0;
    for (const entrada of entradas) {
        if (entrada.type !== "message" || entrada.message.role !== "user") {
            continue;
        }
        const { content } = entrada.message;
        const textos =
            typeof content === "string"
                ? [content]
                : content.flatMap((parte) => (parte.type === "text" ? [parte.text] : []));
        ultima = Math.max(ultima, ...textos.flatMap(marcasDe));
    }
    return ultima;
}
