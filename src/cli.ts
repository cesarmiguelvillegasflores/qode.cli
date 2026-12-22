#!/usr/bin/env node

const nombre: string = "qode.cli";
const argumentos: string[] = process.argv.slice(2);

console.log(`Hola desde ${nombre}`);

if (argumentos.length !== 0) {
    console.log("Me pasaste: ", argumentos);
} else {
    console.log("Escribe algo después del comando");
}
