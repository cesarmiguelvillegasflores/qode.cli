import { crearTextos } from "../../comun/idioma.ts";

export const textos = crearTextos({
    en: {
        estado: "Status",
        proyecto: "Project",
        rama: "Branch",
        modelo: "Model",
        sinModelo: "none · /login",
        modo: "Mode",
        cambios: "Changes",
        archivos: (n: number) => (n === 1 ? "1 file" : `${n} files`),
        sinCambios: "Nothing to commit",
        integraciones: "Integrations",
        ninguna: "none",
        otras: (n: number) => `+${n} more`,
        todos: "Todos",
        cuenta: (hechas: number, total: number) => `${hechas} of ${total}`,
        descripciones: {
            estado: "Collapse or expand the Status panel",
            todos: "Collapse or expand the Todos panel",
        },
        noCabe: (columnas: number, filas: number) =>
            `The side panels need a terminal of at least ${columnas}×${filas}`,
        sinTodos: (tecla: string) =>
            `No steps yet. Switch to plan mode (${tecla}) and ask for something: when you approve the plan, its steps will appear here.`,
        sinGuardar: (error: string) => `This lasts until you close qode.cli, it couldn't be saved: ${error}`,
        antes: (n: number) => `↑ ${n} more`,
        despues: (n: number) => `↓ ${n} more`,
    },
    es: {
        estado: "Estado",
        proyecto: "Proyecto",
        rama: "Rama",
        modelo: "Modelo",
        sinModelo: "ninguno · /login",
        modo: "Modo",
        cambios: "Cambios",
        archivos: (n) => (n === 1 ? "1 archivo" : `${n} archivos`),
        sinCambios: "Nada sin confirmar",
        integraciones: "Integraciones",
        ninguna: "ninguno",
        otras: (n) => `+${n} más`,
        todos: "Todos",
        cuenta: (hechas, total) => `${hechas} de ${total}`,
        descripciones: {
            estado: "Contraer o desplegar el panel Estado",
            todos: "Contraer o desplegar el panel Todos",
        },
        noCabe: (columnas, filas) =>
            `Los paneles laterales necesitan una terminal de al menos ${columnas}×${filas}`,
        sinTodos: (tecla) =>
            `Aún no hay pasos. Pasa al modo plan (${tecla}) y pide algo: al aprobar el plan, sus pasos saldrán aquí.`,
        sinGuardar: (error) => `Durará hasta que cierres qode.cli, no se pudo guardar: ${error}`,
        antes: (n) => `↑ ${n} más`,
        despues: (n) => `↓ ${n} más`,
    },
});
