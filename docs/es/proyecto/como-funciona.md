[Documentación](../../README.es.md) › El proyecto · [English](../../en/project/how-it-works.md)

# Cómo funciona

## ¿Agente o harness?

Las dos cosas, según desde dónde se mire:

- **Para quien lo usa, es un agente de programación**: describes lo que necesitas, y él investiga, propone y cambia tu código.
- **Por dentro, es un harness**: el programa que rodea a un modelo de IA y le da herramientas, permisos, modos, sesiones y una interfaz. El modelo lo pones tú.

## Encima de pi

qode.cli está construido sobre [pi](https://github.com/earendil-works/pi), que aporta el bucle del agente, el acceso a los modelos, las herramientas, las sesiones y la base de la interfaz. No es un fork: abre pi con su propio conjunto de extensiones encima, así que las opciones, los subcomandos y los comandos de pi también funcionan.

```mermaid
flowchart TD
    U[Tú] --> I[Interfaz de pi]
    I --> B[Bucle del agente de pi]
    B --> M[Modelo de IA]
    B --> P{Permisos de qode.cli}
    P -->|permitido| H[Herramientas: leer, editar, bash…]
    P -->|pregunta| U
    E[Extensiones de qode.cli] -.-> I
```

## El código

| Carpeta | Qué contiene |
|---|---|
| `src/cli.ts` | Lee los argumentos y abre pi con las extensiones |
| `src/extensiones/` | Una carpeta por función, que no importa a las demás |
| `src/comun/` | Lo que comparten varias extensiones |
| `reglas/`, `skills/` | Cómo se le dice al modelo que trabaje, en Markdown ([flujo de trabajo](../guia/flujo-de-trabajo.md)) |
| `pruebas/` | Las pruebas, con las mismas carpetas |

Node ejecuta el TypeScript directamente, sin paso de compilación.

Para cambiar el código, empieza por la [guía para contribuir](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/CONTRIBUTING.es.md). Las [notas técnicas](https://github.com/cesarmiguelvillegasflores/qode.cli/tree/dev/docs/arquitectura) (en inglés) explican cada parte por dentro, y las [decisiones](https://github.com/cesarmiguelvillegasflores/qode.cli/tree/dev/docs/adr), por qué es así.

---

← [Línea de comandos](../referencia/linea-de-comandos.md) · [Versiones](versiones.md) →
