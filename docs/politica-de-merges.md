# Política de merges a main

Una rama y un worktree por rebanada desde `origin/main`. Todo cambio entra por PR con merge commit. El agente deja el PR abierto. Una persona decide y ejecuta el merge, avisa al compañero y pide confirmación antes de limpiar ramas o worktrees.

## Qué se revisa

- **Diseño.** Otra persona revisa y aprueba la spec y el plan cuando correspondan. Registren quién aprobó cada uno. Se aprueban antes de implementar y se entregan en el PR de la primera rebanada, sin PR propio, según la [guía](guia-spec-driven.md).
- **Nivel 1.** El autor comprueba el objetivo, alcance y resultado.
- **Nivel 2.** El autor contrasta los criterios con las pruebas, revisa las decisiones y examina las partes afectadas. La otra persona puede revisar después del merge.
- **Nivel 3.** Usá la etiqueta `revisión-previa`, avisá al compañero e indicá dónde mirar. Revisá directamente el cambio crítico y sus casos negativos. Para datos persistentes, migraciones, permisos, seguridad, las rutas de aprobación obligatoria de [RISK.md](RISK.md) y cualquier debilitamiento de controles, se requieren **revisión independiente y aprobación previa del otro desarrollador en GitHub**. Sin excepciones informales. En los demás casos de nivel 3 el autor puede mergear con evidencia y aviso.

Una actualización de tests por un requisito aprobado puede conservar todas las garantías. Explicá qué cambió y por qué. Una prueba eliminada sin reemplazo equivalente, una expectativa relajada, una exclusión nueva o un control de CI, permisos o seguridad debilitado requieren justificación y aprobación humana previa. Si hay dudas, tratá el cambio como debilitamiento. **Durante la transición**, mantené también la aprobación del compañero para modificaciones de tests existentes hasta confirmar la revisión independiente y las verificaciones de la capa afectada.

## Cuándo está listo

1. El PR cumple el alcance, usa la [plantilla](../.github/pull_request_template.md) y aporta [evidencia](politica-evidencia.md). La spec refleja cualquier cambio de diseño aprobado.
2. La versión final se integra sin conflictos, pasa las verificaciones aplicables y los checks del CI. Revisá los hallazgos de seguridad, incluso si el análisis terminó correctamente.
3. Los defectos críticos están corregidos. Los demás hallazgos materiales se resolvieron o tienen una decisión humana explícita. Están registradas las aprobaciones exigidas.

Hasta confirmar Codex Code Review en el repositorio, mantené la revisión independiente actual donde se exige, por ejemplo Gentle AI. Luego Codex será el revisor semántico habitual. Usá revisiones adicionales solo cuando aporten una perspectiva necesaria. Si falta la revisión independiente requerida, el PR espera. El silencio de un bot no acredita una revisión ni sustituye una aprobación humana.

Las rebanadas independientes pueden avanzar en paralelo. Si comparten archivos o tienen dependencias, ordenalas para evitar conflictos. Una espera de revisión no bloquea trabajo independiente.
