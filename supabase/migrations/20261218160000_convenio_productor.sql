-- ERP-342 R-1. La organización del convenio debe coincidir con la del PAS
-- incluso al actualizarlo. No se amplía la lectura de usuario ni de productor.
ALTER TABLE public.usuario
    ADD CONSTRAINT usuario_id_organizacion_key UNIQUE (id, organizacion);

CREATE TABLE public.convenio_productor (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    id_productor uuid NOT NULL REFERENCES public.productor(id),
    organizacion varchar(255) NOT NULL CHECK (organizacion ~ '[^[:space:]]'),
    id_aseguradora integer NOT NULL REFERENCES public.aseguradora(id),
    -- Texto para preservar ceros iniciales. El ACL valida el formato del canal.
    codigo_productor text NOT NULL CHECK (codigo_productor ~ '^[^[:space:]]+$'),
    codigo_organizador text CHECK (codigo_organizador ~ '^[^[:space:]]+$'),
    activo boolean NOT NULL DEFAULT true,
    CONSTRAINT convenio_productor_organizacion_fk
        FOREIGN KEY (id_productor, organizacion)
        REFERENCES public.usuario(id, organizacion)
);

-- El índice único arbitra también dos altas o reactivaciones concurrentes.
CREATE UNIQUE INDEX convenio_productor_vigente
    ON public.convenio_productor (id_productor, id_aseguradora) WHERE activo;
CREATE INDEX convenio_productor_pas ON public.convenio_productor (id_productor, organizacion);
CREATE INDEX convenio_productor_aseguradora ON public.convenio_productor (id_aseguradora);
CREATE INDEX convenio_productor_organizacion ON public.convenio_productor (organizacion);

ALTER TABLE public.convenio_productor ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.convenio_productor FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.convenio_productor TO authenticated;
-- La baja es lógica. La identidad del convenio no se puede reasignar.
GRANT INSERT (id_productor, organizacion, id_aseguradora, codigo_productor, codigo_organizador, activo),
      UPDATE (codigo_productor, codigo_organizador, activo)
    ON public.convenio_productor TO authenticated;

CREATE POLICY convenio_lectura_pas ON public.convenio_productor
    FOR SELECT TO authenticated
    USING (
        id_productor = (SELECT auth.uid())
        AND organizacion = (
            SELECT u.organizacion FROM public.usuario u
            WHERE u.id = (SELECT auth.uid()) AND u.estado = 'activo' AND u.rol = 'pas'
        )
    );

-- Los GRANT limitan las operaciones y columnas. RLS comprueba tanto la fila
-- original como la resultante contra la sesión, nunca contra metadatos del JWT.
CREATE POLICY convenio_gestion_red ON public.convenio_productor
    FOR ALL TO authenticated
    USING (
        organizacion = (
            SELECT u.organizacion FROM public.usuario u
            WHERE u.id = (SELECT auth.uid()) AND u.estado = 'activo'
              AND u.rol IN ('directivo', 'administrativo')
        )
    )
    WITH CHECK (
        organizacion = (
            SELECT u.organizacion FROM public.usuario u
            WHERE u.id = (SELECT auth.uid()) AND u.estado = 'activo'
              AND u.rol IN ('directivo', 'administrativo')
        )
    );
