-- ERP-95 (spec docs/specs/ERP-95-armar-propuesta-pdf, seccion 4.3, T-4): unica
-- forma de escribir una propuesta. Guarda, reemplaza la anterior de la misma
-- cotizacion y audita en una sola transaccion.
--
-- SECURITY DEFINER porque authenticated no tiene INSERT ni UPDATE sobre
-- propuesta (20261218120100). Cualquier PAS puede llamarla por PostgREST sin pasar
-- por la Server Action, asi que trata todos sus argumentos como no confiables:
--   * la identidad sale de auth.uid(), nunca de un argumento;
--   * el nombre del PAS se lee de usuario, no se recibe;
--   * search_path vacio y todo calificado con esquema.
--
-- Errores: excepciones con prefijo 'propuesta:' y un motivo (caducada, invalida,
-- sin_archivo, sin_permiso). Un error deshace todo.
--
-- REVERSIBILIDAD
--   DROP FUNCTION registrar_propuesta(uuid, uuid, integer, jsonb, jsonb, jsonb, text, timestamptz);
CREATE FUNCTION registrar_propuesta(
    p_id UUID,
    p_cotizacion_id UUID,
    p_id_asegurado INTEGER,
    p_cliente JSONB,
    p_riesgo JSONB,
    p_opciones JSONB,
    p_comentario TEXT,
    p_cotizada_en TIMESTAMPTZ
)
RETURNS public.propuesta
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_pas TEXT;
    v_path TEXT;
    v_n INTEGER;
    v_min NUMERIC;
    v_primera_min INTEGER;
    v_destacadas INTEGER;
    v_destacada_ord INTEGER;
    v_fila public.propuesta;
BEGIN
    -- 1. Identidad y rol
    IF p_id IS NULL OR p_cotizacion_id IS NULL OR v_uid IS NULL THEN
        RAISE EXCEPTION 'propuesta: sin_permiso';
    END IF;
    SELECT u.nombre || ' ' || u.apellido INTO v_pas
    FROM public.usuario u
    JOIN public.productor pr ON pr.id = u.id
    WHERE u.id = v_uid AND u.rol = 'pas' AND u.estado = 'activo';
    IF v_pas IS NULL THEN
        RAISE EXCEPTION 'propuesta: sin_permiso';
    END IF;

    -- 3. Forma y vigencia (PA-3: no prueba que los precios salieron del hub)
    IF p_cotizada_en IS NULL
       OR p_cotizada_en <= now() - interval '30 minutes'
       OR p_cotizada_en > now() + interval '1 minute' THEN
        RAISE EXCEPTION 'propuesta: caducada';
    END IF;
    IF p_comentario IS NOT NULL
       AND (char_length(btrim(p_comentario)) = 0 OR char_length(p_comentario) > 500) THEN
        RAISE EXCEPTION 'propuesta: invalida';
    END IF;
    IF p_cliente IS NULL OR jsonb_typeof(p_cliente) <> 'object'
       OR p_riesgo IS NULL OR jsonb_typeof(p_riesgo) <> 'object'
       OR p_opciones IS NULL OR jsonb_typeof(p_opciones) <> 'array'
       OR coalesce(jsonb_typeof(p_cliente -> 'nombre'), '') <> 'string'
       OR coalesce(jsonb_typeof(p_cliente -> 'tipoDocumento'), '') <> 'string'
       OR coalesce(jsonb_typeof(p_cliente -> 'numeroDocumento'), '') <> 'string'
       OR btrim(p_cliente ->> 'nombre') = ''
       OR btrim(p_cliente ->> 'numeroDocumento') = ''
       OR NOT EXISTS (SELECT 1 FROM public.tipos_documento t
                      WHERE t.sigla = p_cliente ->> 'tipoDocumento') THEN
        RAISE EXCEPTION 'propuesta: invalida';
    END IF;
    IF (p_cliente ? 'email' AND jsonb_typeof(p_cliente -> 'email') NOT IN ('string', 'null'))
       OR (p_cliente ? 'telefono' AND jsonb_typeof(p_cliente -> 'telefono') NOT IN ('string', 'null')) THEN
        RAISE EXCEPTION 'propuesta: invalida';
    END IF;

    v_n := jsonb_array_length(p_opciones);
    IF v_n < 1 OR v_n > 50 THEN
        RAISE EXCEPTION 'propuesta: invalida';
    END IF;
    IF EXISTS (
        SELECT 1 FROM jsonb_array_elements(p_opciones) e
        WHERE jsonb_typeof(e) <> 'object'
           OR coalesce(jsonb_typeof(e -> 'proveedorId'), '') <> 'string'
           OR coalesce(jsonb_typeof(e -> 'compania'), '') <> 'string'
           OR coalesce(jsonb_typeof(e -> 'cobertura'), '') <> 'string'
           OR coalesce(jsonb_typeof(e -> 'prima'), '') <> 'number'
           OR coalesce(jsonb_typeof(e -> 'moneda'), '') <> 'string'
           OR e ->> 'moneda' NOT IN ('ARS', 'USD')
           OR coalesce(e ->> 'rotulo', '') NOT IN ('destacada', 'alternativa')
           OR round((e ->> 'prima')::numeric, 2) <= 0
    ) THEN
        RAISE EXCEPTION 'propuesta: invalida';
    END IF;
    -- Exactamente una destacada, y es la de menor prima (la primera en empate).
    SELECT min(round((e.v ->> 'prima')::numeric, 2)) INTO v_min
    FROM jsonb_array_elements(p_opciones) AS e(v);
    SELECT min(e.ord) INTO v_primera_min
    FROM jsonb_array_elements(p_opciones) WITH ORDINALITY AS e(v, ord)
    WHERE round((e.v ->> 'prima')::numeric, 2) = v_min;
    SELECT count(*), min(e.ord) INTO v_destacadas, v_destacada_ord
    FROM jsonb_array_elements(p_opciones) WITH ORDINALITY AS e(v, ord)
    WHERE e.v ->> 'rotulo' = 'destacada';
    IF v_destacadas <> 1 OR v_destacada_ord <> v_primera_min THEN
        RAISE EXCEPTION 'propuesta: invalida';
    END IF;

    IF p_id_asegurado IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.asegurado a
        WHERE a.id = p_id_asegurado AND a.id_productor = v_uid
    ) THEN
        RAISE EXCEPTION 'propuesta: invalida';
    END IF;

    -- 4. El PDF ya esta subido (ninguna fila apunta a un archivo inexistente)
    v_path := v_uid::text || '/' || p_id::text || '.pdf';
    IF NOT EXISTS (
        SELECT 1 FROM storage.objects o
        WHERE o.bucket_id = 'propuestas' AND o.name = v_path
    ) THEN
        RAISE EXCEPTION 'propuesta: sin_archivo';
    END IF;

    -- 5. Serializa dos generaciones de la misma cotizacion
    PERFORM pg_advisory_xact_lock(hashtextextended(v_uid::text || ':' || p_cotizacion_id::text, 0));

    -- 6. La anterior sin enviar pasa a reemplazada (RN-8)
    UPDATE public.propuesta
    SET estado = 'reemplazada', reemplazada_en = now()
    WHERE id_productor = v_uid AND cotizacion_id = p_cotizacion_id AND estado = 'generada';

    -- 7. La propuesta y sus opciones
    INSERT INTO public.propuesta (
        id, id_productor, cotizacion_id, id_asegurado, ramo,
        cliente_nombre, cliente_tipo_documento, cliente_numero_documento,
        cliente_email, cliente_telefono, riesgo, comentario, pas_nombre,
        pdf_path, cotizada_en
    ) VALUES (
        p_id, v_uid, p_cotizacion_id, p_id_asegurado, 'AU',
        p_cliente ->> 'nombre', p_cliente ->> 'tipoDocumento', p_cliente ->> 'numeroDocumento',
        nullif(p_cliente ->> 'email', ''), nullif(p_cliente ->> 'telefono', ''),
        p_riesgo, p_comentario, v_pas, v_path, p_cotizada_en
    ) RETURNING * INTO v_fila;

    INSERT INTO public.propuesta_opcion (
        id_propuesta, orden, proveedor_id, compania, cobertura, prima, moneda, rotulo
    )
    SELECT p_id, (e.ord - 1)::smallint, e.v ->> 'proveedorId', e.v ->> 'compania',
           e.v ->> 'cobertura', round((e.v ->> 'prima')::numeric, 2),
           e.v ->> 'moneda', e.v ->> 'rotulo'
    FROM jsonb_array_elements(p_opciones) WITH ORDINALITY AS e(v, ord);

    -- 8. Auditoria (RN-4)
    INSERT INTO public.auditoria (usuario_id, rol, accion, referencia)
    VALUES (v_uid, 'pas', 'propuesta-generada', p_id);

    RETURN v_fila;
END;
$$;

REVOKE ALL ON FUNCTION registrar_propuesta(uuid, uuid, integer, jsonb, jsonb, jsonb, text, timestamptz)
    FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION registrar_propuesta(uuid, uuid, integer, jsonb, jsonb, jsonb, text, timestamptz)
    TO authenticated;
