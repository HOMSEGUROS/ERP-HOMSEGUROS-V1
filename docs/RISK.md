# Riesgo de una rebanada

Antes de implementar, usá el mapa para estimar el riesgo. En nivel 3 mostrá el plan y avisá al responsable antes de empezar. Antes de abrir el PR, revisá `git diff --name-only origin/main...HEAD` y el comportamiento efectivo. Aplicá la [política de merges](politica-de-merges.md) y la [evidencia del cambio](politica-evidencia.md).

- Usá el nivel más alto de las rutas y del impacto. Ante la duda, tratá el cambio como nivel 3. Para rutas sin clasificar, acordá el nivel con Yaco antes de seguir. Hasta entonces rige nivel 3. Las rutas marcadas «a confirmar» conservan su nivel preventivo.
- Nivel 1 cubre documentación ordinaria, textos y estilos sin cambios funcionales. Nivel 2 incluye cambios de comportamiento cubiertos por pruebas y reglas de trabajo compartidas.
- Nivel 3 incluye datos persistentes, seguridad, permisos, secretos, pagos, datos de usuarios, cambios críticos de importes, contratos públicos, concurrencia, configuración, dependencias, entrega y comportamiento sin prueba de regresión. También incluye cualquier debilitamiento de tests, CI o controles. Aplicá la aprobación más estricta aunque la ruta sugiera otra cosa.
- El volumen del diff ayuda a organizar la lectura. Las líneas de implementación, pruebas, fixtures y contratos externos no determinan el nivel. Una rebanada funcional puede atravesar varias capas.
- La etiqueta automática de [GitHub](../.github/labeler.yml) estima el nivel por rutas. Puede omitir un archivo desconocido en un PR mixto. Explicá en el PR cualquier diferencia con la evaluación final. La etiqueta no otorga aprobación.

## Mapa de paths

### Nivel 3 con aprobación previa de otra persona

- `supabase/migrations/**`
- `scripts/verify-db.sh`
- `supabase/tests/**` (los tests de RLS son la red de seguridad de los permisos)
- `sql/schema/**`
- `supabase/config.toml` (auth, registro abierto, redirects)
- `front/src/proxy.ts`
- `front/src/lib/auth/**`
- `front/src/lib/supabase/**`
- `front/src/lib/audit/**`
- `front/src/app/(app)/perfil/actions.ts`, `front/src/app/(app)/perfil/contrasena/actions.ts`, `front/src/app/(app)/perfil/logout-action.ts`
- `front/src/app/(publico)/actions.ts`, `front/src/app/(publico)/recuperar/actions.ts`
- `front/.env.local.example`, `prototype/.env.example` (a confirmar), `.gitignore`, `front/.gitignore`
- `front/scripts/**` (el seed usa la clave de servicio)

### Nivel 3 con aprobación según impacto

- `supabase/functions/**` (a confirmar)
- `front/package.json`, `front/package-lock.json`
- `front/next.config.ts`, `front/tsconfig.json`, `front/eslint.config.mjs`, `front/vitest.config.mts`, `front/postcss.config.mjs`, `front/playwright.config.ts`, `front/stryker.config.json`
- `.github/workflows/**`, `.github/CODEOWNERS`, `.github/labeler.yml`, `scripts/verify.sh`
- `.claude/settings.json`
- `prototype/docker-compose.yml` (a confirmar)

### Nivel 2

- `front/src/lib/cotizar/**`, `front/src/lib/pendientes/**`, `front/src/lib/errores.ts`
- `front/src/lib/mercantil/**` (a confirmar)
- `front/src/app/**` (páginas, layouts y estados de carga), salvo lo que figura en nivel 3
- `front/src/components/cotizar/**`, `front/src/components/pendientes/**`, `front/src/components/auth/**` (a confirmar)
- `front/e2e/**`
- `supabase/seed.sql` (a confirmar), `supabase/templates/**` (a confirmar)
- `CLAUDE.md`, `front/CLAUDE.md`, `GEMINI.md`, `AGENTS.md`, `docs/politica-*.md`, `docs/RISK.md`, `docs/guia-*.md`, `docs/specs/**`, `docs/ADRs/**`, `.github/pull_request_template.md` (a confirmar: son solo documentos, pero fijan cómo trabajan el equipo y el agente)

### Nivel 1

- `front/src/components/ui/**`, `front/src/components/layout/**`, `front/src/app/globals.css`, `front/public/**`
- `front/README.md`, `README.md`, `docs/casos-de-uso/**` y el resto de `docs/**` que no figura arriba
- `prototype/**`, salvo `prototype/.env.example` y `prototype/docker-compose.yml`
- `APIS/**` (a confirmar: son documentos de las aseguradoras)
- `skills/**`, `.agents/**`, `.grok/**`
