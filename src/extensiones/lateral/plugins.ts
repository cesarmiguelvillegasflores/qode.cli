import { basename, dirname, extname, relative, sep } from "node:path";
import { DefaultPackageManager, SettingsManager } from "@earendil-works/pi-coding-agent";
import type { ResolvedResource } from "@earendil-works/pi-coding-agent";
import type { Integracion } from "./integracion.ts";

/**
 * Los paquetes de Pi y las extensiones que puso el usuario, sin las de qode ni
 * las de Pi. Los que tengan apagadas todas sus extensiones no salen.
 */
export async function leerPlugins({
    carpetaPi,
    proyecto,
    confiado,
}: {
    carpetaPi: string;
    proyecto: string;
    confiado: boolean;
}): Promise<Integracion[]> {
    const gestor = new DefaultPackageManager({
        cwd: proyecto,
        agentDir: carpetaPi,
        settingsManager: SettingsManager.create(proyecto, carpetaPi, { projectTrusted: confiado }),
    });
    // Solo mira: lo que falte no se instala.
    const faltan = new Set<string>();
    const { extensions, skills, prompts, themes } = await gestor.resolve(async (fuente) => {
        faltan.add(fuente);
        return "skip";
    });
    const plugins = new Map<string, Integracion>();
    // Un paquete puede traer solo skills o temas.
    const recursos = [
        ...extensions,
        ...[...skills, ...prompts, ...themes].filter(({ metadata }) => metadata.origin === "package"),
    ];
    for (const recurso of recursos) {
        if (recurso.enabled && recurso.metadata.source !== "builtin") {
            const nombre = nombreDe(recurso);
            plugins.set(nombre, { nombre, estado: "lista" });
        }
    }
    for (const fuente of faltan) {
        const nombre = nombreDeFuente(fuente);
        plugins.set(nombre, { nombre, estado: "caida" });
    }
    return [...plugins.values()].sort((a, b) => a.nombre.localeCompare(b.nombre));
}

export function nombreDe({ path, metadata }: Pick<ResolvedResource, "path" | "metadata">) {
    if (metadata.origin === "package") {
        return nombreDeFuente(metadata.source);
    }
    // extensions/omarchy/extensions/footer.ts es de «omarchy»; footer.ts, de «footer».
    const partes = metadata.baseDir ? relative(metadata.baseDir, path).split(sep) : [];
    if (partes[0] === "extensions" && partes[1]) {
        return sinExtension(partes[1]);
    }
    const nombre = sinExtension(path);
    return nombre === "index" ? basename(dirname(path)) : nombre;
}

const sinExtension = (ruta: string) => basename(ruta, extname(ruta));

/** «npm:@a/b@1.0» es «@a/b» y «git:github.com/a/b.git@v1», «b». */
export function nombreDeFuente(fuente: string) {
    if (fuente.startsWith("npm:")) {
        return fuente.slice(4).replace(/(?<=.)@[^/@]*$/, "");
    }
    const ruta = fuente.replace(/[/\\]+$/, "").split(/[/\\]/).at(-1)!;
    const esRemota = /^(git:|https?:|ssh:)/.test(fuente);
    return esRemota ? ruta.replace(/@.*$/, "").replace(/\.git$/, "") : ruta;
}
