import type { EditorComponent } from "@earendil-works/pi-tui";

type Enviar = NonNullable<EditorComponent["onSubmit"]>;

// Pi atiende sus propios comandos antes que los de las extensiones, así que
// registrar otro con el mismo nombre no sirve: se atiende al enviarlo desde el
// editor, por donde pasan tanto Enter como el menú de comandos.
export function atenderComando(comando: string, atender: () => void) {
    const originales = new WeakMap<Enviar, Enviar>();
    const vigilados = new Set<EditorComponent>();

    return {
        // Se puede llamar en cada tecla: Pi cambia `onSubmit` al arrancar, y lo
        // copia del editor anterior cuando una extensión pone otro.
        vigilar(editor: EditorComponent) {
            const original = editor.onSubmit;
            if (!original) {
                return;
            }
            vigilados.add(editor);
            if (originales.has(original)) {
                return;
            }
            const propio: Enviar = (texto) => {
                if (texto.trim() !== comando) {
                    return original.call(editor, texto);
                }
                editor.setText("");
                atender();
            };
            originales.set(propio, original);
            editor.onSubmit = propio;
        },
        deshacer() {
            for (const editor of vigilados) {
                const original = editor.onSubmit && originales.get(editor.onSubmit);
                if (original) {
                    editor.onSubmit = original;
                }
            }
            vigilados.clear();
        },
    };
}
