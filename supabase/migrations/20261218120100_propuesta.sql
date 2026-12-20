-- ERP-95 (spec docs/specs/ERP-95-armar-propuesta-pdf, seccion 4.3, T-2): tablas
-- propuesta y propuesta_opcion. Copia congelada de lo que se le mostro al
-- cliente: cliente, riesgo y opciones. Ninguna se recalcula despues.
--
-- QUE HACE
--   1. Tipo estado_propuesta ('generada', 'reemplazada'). Los estados de CU-14 y
--      CU-15 se agregan con ALTER TYPE ... ADD VALUE en sus migraciones.
--   2. Tablas propuesta y propuesta_opcion (importes NUMERIC(15,2)).
--   3. Indice unico parcial: una sola 'generada' por (productor, cotizacion),
--      aunque dos pedidos corran a la vez.
--   4. RLS ENABLE y FORCE. Un PAS lee solo lo suyo. Sin INSERT, UPDATE ni DELETE
--      directos: la unica escritura es registrar_propuesta (20261218120300).
--
-- REVERSIBILIDAD
--   DROP TABLE propuesta_opcion; DROP TABLE propuesta; DROP TYPE estado_propuesta;
--   Borra las propuestas guardadas. Los PDF del bucket no se borran con esto.
CREATE TYPE estado_propuesta AS ENUM ('generada', 'reemplazada');

CREATE TABLE propuesta (
    id UUID PRIMARY KEY,
    id_productor UUID NOT NULL,
    cotizacion_id UUID NOT NULL,
    id_asegurado INTEGER NULL,
    ramo CHAR(2) NOT NULL,
    estado estado_propuesta NOT NULL DEFAULT 'generada',
    cliente_nombre TEXT NOT NULL,
    cliente_tipo_documento VARCHAR NOT NULL,
    cliente_numero_documento TEXT NOT NULL,
    cliente_email TEXT NULL,
    cliente_telefono TEXT NULL,
    riesgo JSONB NOT NULL,
    comentario TEXT NULL,
    pas_nombre TEXT NOT NULL,
    pdf_path TEXT NOT NULL UNIQUE,
    cotizada_en TIMESTAMPTZ NOT NULL,
    generada_en TIMESTAMPTZ NOT NULL DEFAULT now(),
    reemplazada_en TIMESTAMPTZ NULL,
    CONSTRAINT fk_propuesta_productor
        FOREIGN KEY (id_productor) REFERENCES productor (id) ON DELETE RESTRICT,
    CONSTRAINT fk_propuesta_asegurado
        FOREIGN KEY (id_asegurado) REFERENCES asegurado (id) ON DELETE RESTRICT,
    CONSTRAINT fk_propuesta_tipo_documento
        FOREIGN KEY (cliente_tipo_documento) REFERENCES tipos_documento (sigla),
    CONSTRAINT chk_propuesta_ramo CHECK (ramo IN ('AU', 'HO', 'CO', 'CC')),
    CONSTRAINT chk_propuesta_comentario
        CHECK (comentario IS NULL OR char_length(comentario) BETWEEN 1 AND 500),
    CONSTRAINT chk_propuesta_reemplazo
        CHECK ((estado = 'reemplazada') = (reemplazada_en IS NOT NULL))
);

CREATE TABLE propuesta_opcion (
    id_propuesta UUID NOT NULL,
    orden SMALLINT NOT NULL,
    proveedor_id TEXT NOT NULL,
    compania TEXT NOT NULL,
    cobertura TEXT NOT NULL,
    prima NUMERIC(15, 2) NOT NULL,
    moneda CHAR(3) NOT NULL,
    rotulo TEXT NOT NULL,
    PRIMARY KEY (id_propuesta, orden),
    CONSTRAINT fk_propuesta_opcion_propuesta
        FOREIGN KEY (id_propuesta) REFERENCES propuesta (id) ON DELETE CASCADE,
    CONSTRAINT chk_propuesta_opcion_prima CHECK (prima > 0),
    CONSTRAINT chk_propuesta_opcion_moneda CHECK (moneda IN ('ARS', 'USD')),
    CONSTRAINT chk_propuesta_opcion_rotulo CHECK (rotulo IN ('destacada', 'alternativa'))
);

CREATE INDEX idx_propuesta_productor_generada ON propuesta (id_productor, generada_en DESC);
CREATE INDEX idx_propuesta_asegurado ON propuesta (id_asegurado);
CREATE UNIQUE INDEX uk_propuesta_generada_por_cotizacion
    ON propuesta (id_productor, cotizacion_id) WHERE estado = 'generada';

ALTER TABLE propuesta ENABLE ROW LEVEL SECURITY;
ALTER TABLE propuesta FORCE ROW LEVEL SECURITY;
ALTER TABLE propuesta_opcion ENABLE ROW LEVEL SECURITY;
ALTER TABLE propuesta_opcion FORCE ROW LEVEL SECURITY;

CREATE POLICY propuesta_select_propio ON propuesta
    FOR SELECT TO authenticated
    USING (id_productor = (SELECT auth.uid()));

CREATE POLICY propuesta_opcion_select_propio ON propuesta_opcion
    FOR SELECT TO authenticated
    USING (EXISTS (
        SELECT 1 FROM propuesta p
        WHERE p.id = propuesta_opcion.id_propuesta
          AND p.id_productor = (SELECT auth.uid())
    ));

REVOKE ALL ON propuesta, propuesta_opcion FROM anon, authenticated;
GRANT SELECT ON propuesta, propuesta_opcion TO authenticated;
