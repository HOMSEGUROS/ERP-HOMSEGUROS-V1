-- ERP-308 / ADR-017: catálogo de localidades Zurich.
-- Fuente de datos: Excel APIS/ZURICH (ETL aparte). Esta migración no inserta IDs.
-- Nivel 3: sql/schema y migrations.

CREATE TABLE IF NOT EXISTS zurich_localidad (
    id_provincia integer NOT NULL,
    id_localidad integer NOT NULL,
    nombre_provincia text NOT NULL,
    nombre_localidad text NOT NULL,
    codigo_postal text,
    PRIMARY KEY (id_provincia, id_localidad)
);

CREATE INDEX IF NOT EXISTS zurich_localidad_cp_nombre_idx
    ON zurich_localidad (codigo_postal, lower(trim(nombre_localidad)));

ALTER TABLE zurich_localidad ENABLE ROW LEVEL SECURITY;
ALTER TABLE zurich_localidad FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS zurich_localidad_select ON zurich_localidad;
CREATE POLICY zurich_localidad_select ON zurich_localidad
FOR SELECT
USING (sesion_es_admin() OR sesion_es_productor());

DROP POLICY IF EXISTS zurich_localidad_escritura ON zurich_localidad;
CREATE POLICY zurich_localidad_escritura ON zurich_localidad
FOR ALL
USING (sesion_es_admin())
WITH CHECK (sesion_es_admin());
