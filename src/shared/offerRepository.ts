import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { REPOSITORY_EVENT } from "./git.ts";
import { createTexts } from "./language.ts";
import { createRepository } from "./repository.ts";
import type { Identity } from "./repository.ts";

// The offer of a repository, the same when qode.cli opens and when the changes are asked for.

export const repositoryTexts = createTexts({
    en: {
        branches: "Two branches are created: main (the main one) and dev (for development), where the work is done.",
        create: "Yes, create git",
        notNow: "Not now",
        identity: {
            name: "Git needs a name for your commits. It is kept in this project only.",
            email: "Git needs an email for your commits. It is kept in this project only.",
        },
        created: "Repository created with main and dev. You are on dev; the first commit has your files, without secrets or dependencies.",
        failed: "git couldn't create the repository. Check that git is installed and that you can write in the folder.",
    },
    es: {
        branches: "Se crean dos ramas: main (la principal) y dev (la de desarrollo), donde se trabaja.",
        create: "Sí, crear git",
        notNow: "Ahora no",
        identity: {
            name: "Git necesita un nombre para tus commits. Se guarda solo en este proyecto.",
            email: "Git necesita un correo para tus commits. Se guarda solo en este proyecto.",
        },
        created: "Repositorio creado con main y dev. Estás en dev; el primer commit tiene tus archivos, sin secretos ni dependencias.",
        failed: "git no pudo crear el repositorio. Comprueba que git está instalado y que puedes escribir en la carpeta.",
    },
});

/**
 * Asks, and creates it if the user says so. "declined" is a "Not now"; "dismissed", that nothing
 * was answered. Throws with a message for the user if git fails.
 */
export async function offerRepository(pi: ExtensionAPI, ctx: ExtensionContext, lead: string) {
    const t = repositoryTexts();
    const answer = await ctx.ui.select(`${lead}\n\n${t.branches}`, [t.create, t.notNow]);
    if (answer !== t.create) {
        return answer === t.notNow ? "declined" : "dismissed";
    }
    const ask = (what: Identity) => ctx.ui.input(t.identity[what], what === "email" ? "name@example.com" : "");
    let created: boolean;
    try {
        created = await createRepository((command, args, options) => pi.exec(command, args, options), ctx.cwd, ask);
    } catch {
        throw new Error(t.failed);
    }
    if (!created) {
        return "dismissed";
    }
    pi.events.emit(REPOSITORY_EVENT, ctx.cwd);
    ctx.ui.notify(t.created, "info");
    return "created";
}
