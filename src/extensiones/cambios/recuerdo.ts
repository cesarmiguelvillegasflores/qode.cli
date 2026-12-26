import { createHash } from "node:crypto";
import type { Pedido } from "./consulta.ts";
import type { Parte } from "./explicacion.ts";

// De sobra para una sesión larga, sin crecer para siempre.
const MAXIMO = 100;

/**
 * Lo que null ya explicó, para no volver a gastar. Se busca por lo que se le pediría al
 * modelo: si cambian el archivo, lo señalado o el idioma, es otra explicación.
 */
export class Recuerdo {
    private readonly explicado = new Map<string, readonly Parte[]>();

    buscar(pedido: Pedido) {
        return this.explicado.get(huella(pedido));
    }

    guardar(pedido: Pedido, partes: readonly Parte[]) {
        this.explicado.set(huella(pedido), partes);
        const [masAntigua] = this.explicado.keys();
        if (this.explicado.size > MAXIMO && masAntigua !== undefined) {
            this.explicado.delete(masAntigua);
        }
    }
}

// Un archivo puede ser largo: se guarda su huella en vez del texto.
function huella({ sistema, mensaje }: Pedido) {
    return createHash("sha256").update(JSON.stringify([sistema, mensaje])).digest("base64");
}
