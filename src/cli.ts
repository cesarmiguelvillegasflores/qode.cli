#!/usr/bin/env node
const nombre: string = "qode.cli";
const argumentos: string[] = process.argv.slice(2);

if (argumentos.length !== 0) {
    if (argumentos[0] === "-v" || argumentos[0] === "--version") {
        console.log("qode.cli 1.0.0");
    } else {
        console.log(`Hola desde ${nombre}`);
        console.log("Me pasaste: ", argumentos);
    }
} else {
    console.log("Escribe algo después del comando");
}
