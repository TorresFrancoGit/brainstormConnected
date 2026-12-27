# Brainstorm Connected

Aplicación web en línea para conectar ideas, conceptos o mecánicas de manera dinámica, combinando un **Grafo Orgánico con física** (inspirado en Obsidian Graph) y un **Lienzo de Tarjetas estructurado** (estilo mapa conceptual / Obsidian Canvas) sobre una misma fuente de datos.

## Funcionalidades incluidas (MVP v1)

- **Vista híbrida sincronizada:** alterná en un clic (o teclas `1` / `2`) entre **Grafo orgánico** (Canvas 2D + `d3-force`) y **Lienzo de tarjetas** (`@xyflow/react`). Cada vista conserva sus propias coordenadas para que la física nunca desordene tu mapa manual, con botón para copiar el layout del grafo al lienzo cuando quieras.
- **Relaciones con significado:** conexiones dirigidas o bidireccionales con tipos configurables (*Relacionado*, *Depende de*, *Afecta a*, *Conflicto*, *Desbloquea* + tipos y etiquetas propios por tablero) y notas de interacción en cada enlace.
- **Modo Foco y Análisis de Impacto:** seleccioná cualquier idea y rastreá sus efectos en cadena a 1, 2 o 3 saltos (salientes, entrantes o ambos), atenuando el resto del mapa para combatir el efecto "bola de pelo".
- **Captura rápida y enlaces `[[wiki-links]]`:** doble clic en el lienzo/grafo, atajo `N` para captura rápida con enlace, `Ctrl+K` para saltar a cualquier idea, y autocompletado `[[idea]]` dentro de las notas.
- **Múltiples tableros y persistencia local automática:** guardado en `IndexedDB` (con respaldo en `localStorage`), Undo/Redo y exportar/importar tableros en `.json`. Incluye dos tableros de ejemplo (*Servidor Minecraft — Mecánicas* y *Lanzamiento de Producto*).

## Desarrollo local

```bash
pnpm install
pnpm dev
```

Abrí `http://localhost:3000`.
