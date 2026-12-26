[Documentación](../../README.es.md) › Referencia · [English](../../en/reference/command-line.md)

# Línea de comandos

```bash
qode                                           # abrir en esta carpeta
qode "explica la estructura de este proyecto"  # con un mensaje ya enviado
qode -p "¿qué hace src/cli.ts?"                # mostrar la respuesta y salir
qode -c                                        # continuar la última sesión
qode --session <id>                            # abrir una sesión concreta
qode -v                                        # la versión de qode.cli
qode --help                                    # todas las opciones (las de pi)
```

Las opciones y los subcomandos de pi funcionan igual. Las más comunes:

| Opción | Qué hace |
|---|---|
| `--model <nombre>` | El modelo que se usa |
| `--thinking <nivel>` | Nivel de razonamiento |
| `--no-session` | No guardar la sesión |
| `--tools`, `--exclude-tools` | Qué herramientas tiene el agente |
| `--no-mcp` | No conectar servidores MCP |
| `--allow <lista>` | Propia de qode.cli: lo que se permite sin preguntar |

## En scripts

`-p` es de solo lectura, salvo que permitas algo con `--allow`: consulta [Sin interfaz](../guia/modos-y-permisos.md#sin-interfaz).

```bash
qode -p --allow "edit,npm test" "arregla las pruebas"
git diff | qode -p "revisa este cambio"
```

---

← [Comandos](comandos.md) · [Cómo funciona](../proyecto/como-funciona.md) →
