#!/usr/bin/env node
import { preguntar } from "./sesion.ts";
import { chatear } from "./chat.ts";

const argumentos: string[] = process.argv.slice(2);

if (argumentos[0] === "-v" || argumentos[0] === "--version") {
    console.log("qode.cli 1.0.0");
} else if (argumentos.length === 0) {
    await chatear();
} else {
    await preguntar(argumentos.join(" "));
}
