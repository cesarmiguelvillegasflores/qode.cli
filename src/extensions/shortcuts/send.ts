import type { EditorComponent } from "@earendil-works/pi-tui";

type Send = NonNullable<EditorComponent["onSubmit"]>;

// Pi atiende sus propios comandos antes que los de las extensiones, así que
// registrar otro con el mismo nombre no sirve: se atiende al enviarlo desde el
// editor, por donde pasan tanto Enter como el menú de comandos.
export function handleCommand(command: string, handleEvent: () => void) {
    const originales = new WeakMap<Send, Send>();
    const watched = new Set<EditorComponent>();

    return {
        // Se puede llamar en cada tecla: Pi cambia `onSubmit` al arrancar, y lo
        // copia del editor anterior cuando una extensión pone otro.
        watch(editor: EditorComponent) {
            const original = editor.onSubmit;
            if (!original) {
                return;
            }
            watched.add(editor);
            if (originales.has(original)) {
                return;
            }
            const own: Send = (text) => {
                if (text.trim() !== command) {
                    return original.call(editor, text);
                }
                editor.setText("");
                handleEvent();
            };
            originales.set(own, original);
            editor.onSubmit = own;
        },
        undo() {
            for (const editor of watched) {
                const original = editor.onSubmit && originales.get(editor.onSubmit);
                if (original) {
                    editor.onSubmit = original;
                }
            }
            watched.clear();
        },
    };
}
