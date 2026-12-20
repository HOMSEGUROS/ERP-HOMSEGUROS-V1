-- ERP-95 (spec docs/specs/ERP-95-armar-propuesta-pdf, seccion 4.3, T-1): la
-- generacion de una propuesta queda en la auditoria.
--
-- QUE HACE
--   1. Agrega el valor 'propuesta-generada' al enum accion_auditoria.
--   2. Agrega auditoria.referencia (uuid, NULL): el id de la propuesta generada.
--
-- POR QUE EN UN ARCHIVO PROPIO
--   Un valor nuevo de enum no se puede usar en la misma transaccion que lo crea.
--   Lo usa registrar_propuesta (20261218120300), que va en otra migracion.
--
-- REVERSIBILIDAD
--   ALTER TABLE auditoria DROP COLUMN referencia;
--   El valor de enum NO se puede quitar sin recrear el tipo. Si hiciera falta,
--   crear accion_auditoria de nuevo sin 'propuesta-generada', migrar la columna
--   auditoria.accion y borrar antes las filas con ese valor. Queda anotado.
ALTER TYPE accion_auditoria ADD VALUE IF NOT EXISTS 'propuesta-generada';

ALTER TABLE auditoria ADD COLUMN IF NOT EXISTS referencia UUID NULL;
