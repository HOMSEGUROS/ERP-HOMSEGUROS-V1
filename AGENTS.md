# HOM ERP — instrucciones compartidas

Estas reglas rigen para cualquier agente. Leé las instrucciones del subsistema afectado. Las preferencias locales, memorias, skills y planes históricos no cambian las garantías ni los criterios de división del proyecto. No hace falta importar memorias de otro agente ni usar una metodología personal.

## Dominio y arquitectura

HOM opera una red de intermediación. El PAS opera su cartera, el directivo y el administrativo trabajan sobre la red. El asegurado y la compañía no operan el ERP. La aseguradora cotiza, emite y cobra, conserva la póliza legal y paga los siniestros. HOM no suscribe el riesgo.

- Consultá el [índice funcional](docs/casos-de-uso/lista-casos-de-uso-HOM-ERP.md) y la spec en `docs/specs/`. La documentación está incompleta. No inventes reglas de negocio.
- Implementá en `front/` (Next.js, TypeScript, Tailwind) y `supabase/`. Antes de escribir Next.js leé la guía aplicable en `front/node_modules/next/dist/docs/`. Accedé a datos exclusivamente mediante las interfaces de `front/src/lib/`. Solo sus implementaciones autorizadas pueden importar o usar clientes de base de datos, incluido el SDK de Supabase.
- `prototype/` es una referencia visual. No lo importes ni implementes allí. Su esquema de cotizaciones es independiente del [modelo relacional](sql/schema/schema.sql). Los cambios persistentes se versionan con migraciones en `supabase/migrations/`.
- Rigen [ADR-002](docs/ADRs/ADR-002.md), [ADR-003](docs/ADRs/ADR-003.md) y [ADR-004](docs/ADRs/ADR-004.md). PostgreSQL y Auth de Supabase, hub TypeScript/Deno en Edge Functions, Aggregator y ACL por proveedor, timeout de 4 s y resultados parciales. Circuit Breaker diferido. Go solo ante un cuello medido. Los borradores y la arquitectura v1 del briefing son históricos.
- Para integraciones, consultá [contratos](docs/ADRs/ADR-005.md), [decisiones aplicables](docs/ADRs/) y [checklist de proveedores](docs/integracion-proveedores-api.md). Si ejecutás la [cadena del hub](docs/PLAN_ESTILO_ARQUITECTONICO/), usá la raíz del checkout actual y la skill correspondiente de `skills/` (una por sesión, ninguna en el paso 01).

## Trabajo

1. Leé el issue y la [política de Jira](docs/politica-jira.md). Antes de crear o editar issues consultá la [guía](docs/guia-jira.md). Sin issue, proponelo y esperá confirmación. El alcance lo fijan los criterios de aceptación.
2. Antes de especificar, planificar o implementar, consultá la [guía de specs y planes](docs/guia-spec-driven.md), incluida la [cobertura de Figma](docs/guia-spec-driven.md#cobertura-de-figma) para UI. Con las aprobaciones necesarias, completá todas las tareas de una rebanada en su rama y worktree. Cada PR es un slice vertical verificable: un objetivo funcional que atraviesa las capas necesarias, con sus tests y contratos, y se puede verificar solo. Una rebanada solo técnica es una excepción que se justifica en el plan ([cómo cortar rebanadas](docs/guia-spec-driven.md#cómo-cortar-rebanadas)). La política que limitaba los PR a ~400 líneas de diff ya no existe. El volumen de código, tests o contratos no obliga a dividir ni eleva el riesgo.
3. Clasificá el [riesgo](docs/RISK.md) antes de implementar y revisalo con el diff final. En nivel 3 avisá y mostrá el plan antes de empezar. En producción, las operaciones de nivel 3 las propone el agente y las ejecuta una persona. Nunca uses credenciales de producción ni ejecutes migraciones en producción.
4. Resolvé detalles internos y corregí fallos dentro del alcance. Consultá ante decisiones relevantes sin resolver (negocio, comportamiento visible, arquitectura, datos, seguridad o dependencias), cambios de alcance o acciones irreversibles. Registrá decisiones en la spec y, si son arquitectónicas, en un ADR. Para hallazgos fuera del alcance o bloqueos de permisos, seguí las [reglas de Jira](docs/politica-jira.md#qué-hace-el-agente-y-qué-no).
5. Ejecutá las [verificaciones aplicables](docs/politica-evidencia.md) sobre el cambio final. No debilites controles para pasar. No ejecutes integraciones con efectos externos sin autorización explícita.

## Entrega

Claude, Antigravity y Codex siguen estas reglas para presentar cambios en el chat y para crear o editar un PR. Antes de redactar, leé la [plantilla vigente](.github/pull_request_template.md). Esta sección y la plantilla tienen prioridad sobre formatos de skills, memorias y ejemplos de PR anteriores.

Redactá en español. En el PR usá los cuatro encabezados de la plantilla en este orden, reemplazá los comentarios de ayuda y omití atribuciones a la IA. Incluí la clave de Jira en el título cuando corresponda.

- **Objetivo**. Abrí con 1 a 3 líneas que expliquen qué problema resolvés, para qué sirve el cambio y por qué elegiste esa solución. Enlazá el issue, la spec y la rebanada cuando existan.
- **Decisiones y riesgo**. Indicá el nivel del diff final y su motivo. Explicá las alternativas descartadas si las hubo, las garantías afectadas y dónde debe mirar quien revisa. Señalá diferencias con la etiqueta. En nivel 3 aplicá `revisión-previa` y seguí la política de merges.
- **Verificación**. Vinculá cada criterio de aceptación con evidencia reproducible. Incluí comandos y resultados, y enlazá el CI cuando esté disponible. En UI, identificá el escenario y dispositivo de cada captura o video. Para que GitHub reproduzca un video adjunto, dejá su URL sola en un párrafo debajo del rótulo.
- **Límites y pendientes**. Explicitá supuestos, pruebas omitidas o fallidas, riesgos restantes, bloqueos y acciones humanas pendientes. Si no quedan pendientes, indicalo.

Marcá el cambio como listo para revisión solo cuando cubra el alcance aprobado, respete los contratos y hayas verificado los criterios. Reflejá el resultado en Jira según su política.

Mantené siempre el ticket al día, sin pedir confirmación y avisando al usuario después. Al empezar pasalo a En curso. Al abrir el PR comentá con el enlace, la verificación y los pendientes, y pasalo a En revisión. Si cambia el estado real del trabajo, actualizalo en el momento. Seguís pidiendo confirmación para crear issues, cambiar criterios de aceptación, pasar una historia a Finalizado, reabrirla o borrarla.

Antes de considerar el PR listo para merge, comprobá CI, hallazgos y aprobaciones según la [política de merges](docs/politica-de-merges.md). El agente deja el PR abierto. El merge y la autorización de limpieza corresponden a personas.

No hace falta abrir un PR para que el cambio se apruebe. La aprobación se da en el chat. El agente presenta el cambio ahí, con la misma información que llevaría la plantilla del PR (decisiones, riesgo, evidencia reproducible, límites y atención humana pendiente), y espera la aprobación explícita de la persona. Sin push ni PR salvo pedido explícito.

La aprobación en el chat no reemplaza el PR con el que todo cambio entra a `main`. Tampoco reemplaza la aprobación previa del otro desarrollador en GitHub cuando la [política de merges](docs/politica-de-merges.md) la exige en nivel 3.

## Code Review Rules

Priorizá defectos introducidos por el cambio. Indicá ubicación, escenario reproducible y consecuencia observable. Evitá preferencias de estilo y refactores ajenos.

- Comprobá identidad, aislamiento entre PAS y organizaciones, RLS, exposición de datos personales o secretos, pérdida de datos y compatibilidad de migraciones.
- Verificá que precios simulados o estimados no se presenten como reales. Revisá monedas, importes, coberturas, normalización, contratos ACL y fallos parciales del fan-out.
- Señalá incumplimientos concretos de criterios y ADR, imports del prototipo o uso de clientes de datos fuera de las implementaciones permitidas.
- Señalá regresiones que queden ocultas por expectativas relajadas, mocks, exclusiones, CI permisivo o permisos ampliados. Diferenciá esos casos de un cambio de requisito aprobado que conserva las demás garantías.

## Code Review Guidelines

Además de detectar errores, orientar la revisión humana del Pull Request.

Siempre que sea posible, publicar un comentario general que incluya:

- **Resultado:** indicar si se encontraron problemas relevantes.
- **Resumen:** explicar brevemente qué se revisó.
- **Riesgos:** identificar las áreas sensibles afectadas.
- **Revisión humana:** recomendar archivos, funciones o decisiones que merezcan especial atención y explicar por qué.
- **Limitaciones:** indicar qué aspectos no pudieron verificarse.

Si no se encontraron problemas, comunicarlo explícitamente.

No inventar hallazgos ni recomendaciones para completar el informe. Evitar observaciones cosméticas o de escaso impacto.

Redactar el informe en español.
