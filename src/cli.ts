#!/usr/bin/env node
import { main } from "@earendil-works/pi-coding-agent";
import { permisos } from "./extensiones/permisos/index.ts";
import paquete from "../package.json" with { type: "json" };

const argumentos = process.argv.slice(2);

if (argumentos[0] === "-v" || argumentos[0] === "--version") {
    console.log(`${paquete.name} - ${paquete.version}`);
} else {
    await main(argumentos, { extensionFactories: [permisos] });
}
