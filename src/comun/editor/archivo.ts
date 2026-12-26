import { copyToClipboard, getLanguageFromPath, highlightCode } from "@earendil-works/pi-coding-agent";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { guardar, leer } from "./disco.ts";
import type { Leido } from "./disco.ts";
import { Editor } from "./editor.ts";

// Cada cuánto se mira si el archivo cambió por fuera.
const CADA = 1500;

export interface Opciones {
    ruta: string;
    // Como se enseña, sin escapar.
    visible: string;
    linea?: number | undefined;
    theme: Theme;
    redibujar: () => void;
    cerrar: () => void;
    alGuardar: () => void;
}

export interface EditorAbierto {
    editor: Editor;
    // Hay que llamarla siempre al dejar de usarlo.
    soltar: () => void;
}

/** Un editor para lo que `leer()` leyó de ese archivo, que guarda en él y lo vigila. */
export function editarArchivo(leido: Leido, opciones: Opciones): EditorAbierto {
    const { ruta, visible, linea, theme, redibujar, cerrar, alGuardar } = opciones;
    let { bytes } = leido;
    const lenguaje = getLanguageFromPath(ruta);
    const editor = new Editor({
        ruta: visible,
        contenido: leido.contenido,
        linea,
        guardar: async (contenido, forzar) => {
            const resultado = await guardar(ruta, contenido, bytes, forzar);
            if (resultado.tipo === "guardado") {
                bytes = resultado.bytes;
                alGuardar();
            }
            return resultado;
        },
        // Lo nuevo del disco pasa a ser lo que se está editando.
        recargar: async () => {
            const nuevo = await leer(ruta);
            if ("motivo" in nuevo) {
                return undefined;
            }
            bytes = nuevo.bytes;
            return nuevo.contenido;
        },
        colorear: (texto) => (lenguaje ? highlightCode(texto, lenguaje) : []),
        copiar: (texto) => void copyToClipboard(texto).catch(() => {}),
        theme,
        redibujar,
        cerrar,
    });

    // Con cambios propios se avisa una vez, y al guardar se pregunta.
    let avisado: Buffer | undefined;
    let mirando = false;
    const vigilar = setInterval(async () => {
        if (mirando) {
            return;
        }
        mirando = true;
        const conocidos = bytes;
        const nuevo = await leer(ruta);
        mirando = false;
        // Mientras se leía pudo guardarse o recargarse.
        if ("motivo" in nuevo || bytes !== conocidos || nuevo.bytes.equals(bytes) || avisado?.equals(nuevo.bytes)) {
            return;
        }
        if (editor.modificado) {
            avisado = nuevo.bytes;
        } else {
            bytes = nuevo.bytes;
        }
        editor.cambioFuera(nuevo.contenido);
    }, CADA);
    vigilar.unref();

    return {
        editor,
        soltar: () => {
            clearInterval(vigilar);
            editor.dispose();
        },
    };
}
