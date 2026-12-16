# Evidencia de una rebanada

Partí de los criterios de aceptación. En el PR vinculá cada criterio con una prueba o un resultado reproducible. Podés agrupar criterios cubiertos por la misma prueba. Para un bug, registrá el fallo previo y el resultado tras corregirlo. Para documentos, verificá referencias, consistencia y alcance. Declarar «probado» sin evidencia no alcanza.

## Verificación antes del PR

Ejecutá los controles sobre la versión final. Repetí las suites afectadas después de corregir código. Indicá comandos locales, resultados y qué quedó sin comprobar, incluidos tests omitidos. Los logs del CI se consultan en GitHub. No dupliques su contenido.

Desde la raíz, `./scripts/verify.sh` ejecuta frontend y Edge en orden. También podés ejecutar cada suite por separado. La primera ejecución puede descargar dependencias y el build usa Google Fonts. Las integraciones externas, Playwright y las pruebas de base se ejecutan aparte.

| Área | Verificación |
|---|---|
| Frontend | Instalá con `npm ci` en `front/`. Desde la raíz, `./scripts/verify.sh front` ejecuta lint, tipos, Vitest y build. El CI agrega `npm audit --audit-level=high`. |
| Edge Functions | Con Deno 2.5.6, `./scripts/verify.sh edge` comprueba los puntos de entrada y ejecuta las pruebas Deno sin credenciales heredadas ni permisos de red. |
| Base y permisos | Reconstruí una instancia local desechable con `supabase db reset --local`. Comprobá el orden de migraciones y ejecutá los casos de `supabase/tests/` según sus encabezados. Verificá accesos permitidos y denegados, incluidos los de otro PAS. |
| UI | Verificá los criterios en escritorio y móvil. En flujos críticos de nivel 2 o 3 agregá o actualizá la prueba Playwright y ejecutá en `front/` la suite aislada correspondiente, por ejemplo `npm run e2e -- cotizar-vehiculo.spec.ts` con Supabase local. |

Para cambios transversales verificá todas las capas afectadas. El CI ejecuta frontend y Edge en paralelo. CodeQL analiza JavaScript/TypeScript. Confirmá el resultado de cada job en el PR. Conservá la verificación local y revisión de resultados para SQL y RLS mientras falte su ejecución independiente. En `perfil_rls.sql` compará las salidas esperadas. Para `asegurado_cotizar_rls.sql` prepará el estado anterior a esa migración y verificá los escenarios normal, limpio, duplicados y formato, incluido el motivo de cada aborto. Un código de salida exitoso por sí solo no basta.

## Evidencia proporcional

- En pantallas, enlazá la prueba o una captura representativa. Una prueba manual complementa la evidencia automatizada. Usá video cuando aclare un comportamiento. Conservá las trazas en local y no publiques secretos, sesiones ni datos reales.
- Son críticos el inicio y cierre de sesión, la recuperación o cambio de contraseña y los flujos que leen o escriben datos de clientes o pólizas. Si falta la prueba exigida, indicá el bloqueo.
- En [nivel 3](RISK.md), revisá los resultados de CodeQL, los casos negativos y el ensayo de migración si aplica. Para lógica de autenticación cubierta por Stryker conservá `npm run mutation` en `front/` y el umbral de su configuración. Para otras áreas identificá las pruebas específicas y los límites de cobertura.
- Las pruebas aisladas usan datos sintéticos y dobles de proveedores. Los scripts `e2e_mercantil.ts`, `e2e_fanout.ts` y el escenario con `E2E_MERCANTIL_REAL=1` pueden registrar cotizaciones externas. Mantenelos fuera de la batería normal. Requieren autorización explícita para el entorno y los efectos previstos. Un fixture no demuestra que la aseguradora aceptó la solicitud.

No marques un criterio sin verificar como cumplido. Aplicá la [política de merges](politica-de-merges.md) para aprobaciones y cambios en las garantías.
