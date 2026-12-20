-- ERP-342 R-1. La organización del convenio debe coincidir con la del PAS
-- incluso al actualizarlo. No se amplía la lectura de usuario ni de productor.
-- Cada cambio queda registrado en convenio_productor_historial.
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
    created_at timestamptz NOT NULL DEFAULT NOW(),
    updated_at timestamptz NOT NULL DEFAULT NOW(),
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

CREATE TRIGGER trg_convenio_productor_updated_at
    BEFORE UPDATE ON public.convenio_productor
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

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

-- Auditoría. Cada alta, cambio y baja deja una fila append-only con quién,
-- cuándo y el estado anterior y posterior. Los códigos comerciales definen con
-- qué identidad se cotiza, así que un cambio debe poder reconstruirse.
-- No hay FK al convenio ni al actor. El rastro debe sobrevivir a cualquier
-- borrado. `actor_id` es NULL si el cambio no vino de una sesión (migración,
-- service_role o psql). La sesión no puede escribir aquí. Solo escribe el trigger.
CREATE TABLE public.convenio_productor_historial (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    id_convenio uuid NOT NULL,
    organizacion varchar(255) NOT NULL,
    operacion text NOT NULL CHECK (operacion IN ('INSERT', 'UPDATE', 'DELETE')),
    actor_id uuid,
    ocurrido_en timestamptz NOT NULL DEFAULT NOW(),
    antes jsonb,
    despues jsonb
);

CREATE INDEX convenio_historial_convenio
    ON public.convenio_productor_historial (id_convenio, ocurrido_en);
CREATE INDEX convenio_historial_organizacion
    ON public.convenio_productor_historial (organizacion, ocurrido_en);

CREATE FUNCTION public.convenio_productor_auditar()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    fila public.convenio_productor;
    antes jsonb := CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE to_jsonb(OLD) END;
    despues jsonb := CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE to_jsonb(NEW) END;
BEGIN
    -- Un UPDATE que no cambia nada (salvo updated_at) no es un cambio.
    IF TG_OP = 'UPDATE' AND antes - 'updated_at' = despues - 'updated_at' THEN
        RETURN NULL;
    END IF;
    fila := CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
    INSERT INTO public.convenio_productor_historial
        (id_convenio, organizacion, operacion, actor_id, antes, despues)
    VALUES (fila.id, fila.organizacion, TG_OP, (SELECT auth.uid()), antes, despues);
    RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.convenio_productor_auditar() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_convenio_productor_auditar
    AFTER INSERT OR UPDATE OR DELETE ON public.convenio_productor
    FOR EACH ROW EXECUTE FUNCTION public.convenio_productor_auditar();

ALTER TABLE public.convenio_productor_historial ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.convenio_productor_historial FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.convenio_productor_historial TO authenticated;

-- Solo administrativo y directivo activos leen el historial de su organización.
-- El PAS no lo lee. Ninguna sesión puede insertar, modificar ni borrar.
CREATE POLICY convenio_historial_lectura_red ON public.convenio_productor_historial
    FOR SELECT TO authenticated
    USING (
        organizacion = (
            SELECT u.organizacion FROM public.usuario u
            WHERE u.id = (SELECT auth.uid()) AND u.estado = 'activo'
              AND u.rol IN ('directivo', 'administrativo')
        )
    );
