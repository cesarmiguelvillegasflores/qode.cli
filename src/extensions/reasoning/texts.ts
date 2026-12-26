import { crearTextos } from "../../shared/language.ts";

export const textos = crearTextos({
    en: {
        sinModelo: "There's no model yet: connect one with /login",
        sinNiveles: (modelo: string) => `${modelo} doesn't let you choose how much it thinks`,
    },
    es: {
        sinModelo: "Todavía no hay un modelo: conecta uno con /login",
        sinNiveles: (modelo) => `${modelo} no deja elegir cuánto piensa`,
    },
});
