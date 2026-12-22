-- Prueba reproducible de las migraciones 20261218120000..20261218120300 y
-- 20261222120000 (ERP-95).
-- Corre en una transaccion que termina en ROLLBACK: no deja nada. Todos los datos
-- son sinteticos.
--   docker exec -i supabase_db_ERP-HOMSEGUROS-V1 psql -U postgres -v ON_ERROR_STOP=1 < supabase/tests/propuesta_rls.sql
BEGIN;

INSERT INTO auth.users (instance_id,id,aud,role,email,is_sso_user,is_anonymous)
VALUES ('00000000-0000-0000-0000-000000000000','e1111111-1111-4111-8111-111111111111','authenticated','authenticated','prop.a@test.local',false,false),
       ('00000000-0000-0000-0000-000000000000','e2222222-2222-4222-8222-222222222222','authenticated','authenticated','prop.b@test.local',false,false),
       ('00000000-0000-0000-0000-000000000000','e3333333-3333-4333-8333-333333333333','authenticated','authenticated','prop.d@test.local',false,false);
INSERT INTO public.usuario (id,email,nombre,apellido,dni,telefono,rol,organizacion,estado)
VALUES ('e1111111-1111-4111-8111-111111111111','prop.a@test.local','Ana','Pas',91,'111','pas','X','activo'),
       ('e2222222-2222-4222-8222-222222222222','prop.b@test.local','Beto','Pas',92,'222','pas','X','activo'),
       ('e3333333-3333-4333-8333-333333333333','prop.d@test.local','Dora','Directiva',93,'333','directivo','X','activo');
INSERT INTO public.productor (id,matricula_ssn)
VALUES ('e1111111-1111-4111-8111-111111111111','99981'),
       ('e2222222-2222-4222-8222-222222222222','99982');
INSERT INTO public.asegurado (id,id_productor,nombre,apellido,email,tipo_documento_sigla,numero_documento)
OVERRIDING SYSTEM VALUE
VALUES (930001,'e1111111-1111-4111-8111-111111111111','Cora','Cliente','c1@x.com','DNI','40111111'),
       (930002,'e2222222-2222-4222-8222-222222222222','Dani','Ajeno','c2@x.com','DNI','40222222');

-- PDF ya subidos (como hace la Server Action antes de llamar a la funcion).
-- Ids de propuesta: b0000001..b000000c.
INSERT INTO storage.objects (bucket_id, name, owner_id)
SELECT 'propuestas', 'e1111111-1111-4111-8111-111111111111/b00000' || lpad(to_hex(g), 2, '0') || '-0000-4000-8000-000000000000.pdf',
       'e1111111-1111-4111-8111-111111111111'
FROM generate_series(1, 12) g;
INSERT INTO storage.objects (bucket_id, name, owner_id)
VALUES ('propuestas', 'e2222222-2222-4222-8222-222222222222/b0000020-0000-4000-8000-000000000000.pdf', 'e2222222-2222-4222-8222-222222222222'),
       ('propuestas', 'e3333333-3333-4333-8333-333333333333/b0000030-0000-4000-8000-000000000000.pdf', 'e3333333-3333-4333-8333-333333333333');

CREATE SCHEMA t_propuesta;
GRANT USAGE ON SCHEMA t_propuesta TO authenticated, anon;
CREATE FUNCTION t_propuesta.cliente() RETURNS jsonb LANGUAGE sql AS $$
  SELECT '{"nombre":"Cora Cliente","tipoDocumento":"DNI","numeroDocumento":"40111111","email":"c1@x.com"}'::jsonb $$;
CREATE FUNCTION t_propuesta.opciones(destacada_primera boolean DEFAULT true) RETURNS jsonb LANGUAGE sql AS $$
  SELECT CASE WHEN destacada_primera THEN
    '[{"proveedorId":"mercantil","compania":"Mercantil","cobertura":"Terceros completo","prima":1500.5,"moneda":"ARS","rotulo":"destacada"},
      {"proveedorId":"zurich","compania":"Zurich","cobertura":"Todo riesgo","prima":2000,"moneda":"ARS","rotulo":"alternativa"}]'::jsonb
  ELSE
    '[{"proveedorId":"mercantil","compania":"Mercantil","cobertura":"Terceros completo","prima":1500.5,"moneda":"ARS","rotulo":"alternativa"},
      {"proveedorId":"zurich","compania":"Zurich","cobertura":"Todo riesgo","prima":2000,"moneda":"ARS","rotulo":"destacada"}]'::jsonb
  END $$;
-- Rechazo esperado: la llamada falla con el motivo dado y no deja filas nuevas.
CREATE FUNCTION t_propuesta.rechaza(motivo text, p_id uuid, p_cot uuid, p_aseg int, p_cli jsonb, p_op jsonb, p_com text, p_en timestamptz)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_p int; v_a int;
BEGIN
  SELECT count(*) INTO v_p FROM public.propuesta;
  BEGIN
    PERFORM public.registrar_propuesta(p_id, p_cot, p_aseg, p_cli, '{"patente":"AA123BB"}', p_op, p_com, p_en);
    RAISE EXCEPTION 'FALLA: no rechazo (%)', motivo;
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE 'propuesta: ' || motivo THEN RAISE EXCEPTION 'FALLA: esperaba %, llego %', motivo, SQLERRM; END IF;
  END;
  IF (SELECT count(*) FROM public.propuesta) <> v_p THEN RAISE EXCEPTION 'FALLA: quedo una fila (%)', motivo; END IF;
END $$;


\echo '--- (a) PAS A registra una propuesta: fila generada, 2 opciones y 1 auditoria con referencia'
SELECT set_config('request.jwt.claims', json_build_object('sub','e1111111-1111-4111-8111-111111111111','role','authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE v public.propuesta; v_o int; v_au int;
BEGIN
  v := public.registrar_propuesta('b0000001-0000-4000-8000-000000000000', 'c0000001-0000-4000-8000-000000000000', 930001,
        t_propuesta.cliente(), '{"patente":"AA123BB"}', t_propuesta.opciones(), 'Hola', now() - interval '5 minutes');
  IF v.estado <> 'generada' OR v.pas_nombre <> 'Ana Pas' OR v.ramo <> 'AU' OR v.comentario <> 'Hola' THEN
    RAISE EXCEPTION 'FALLA (a): fila %', v; END IF;
  SELECT count(*) INTO v_o FROM public.propuesta_opcion WHERE id_propuesta = v.id AND orden IN (0,1) AND prima IN (1500.50, 2000);
  IF v_o <> 2 THEN RAISE EXCEPTION 'FALLA (a): opciones %', v_o; END IF;
  RAISE NOTICE 'OK (a)';
END $$;
RESET ROLE;
DO $$
BEGIN
  IF (SELECT count(*) FROM public.auditoria WHERE accion = 'propuesta-generada'
        AND referencia = 'b0000001-0000-4000-8000-000000000000'
        AND usuario_id = 'e1111111-1111-4111-8111-111111111111' AND rol = 'pas') <> 1 THEN
    RAISE EXCEPTION 'FALLA (a): auditoria'; END IF;
  RAISE NOTICE 'OK (a auditoria)';
END $$;

\echo '--- (a2) sin ventana de 30 minutos; guarda firma y suma estimada, y NULL si faltan'
SELECT set_config('request.jwt.claims', json_build_object('sub','e1111111-1111-4111-8111-111111111111','role','authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$
BEGIN
  PERFORM public.registrar_propuesta('b000000b-0000-4000-8000-000000000000', 'c0000009-0000-4000-8000-000000000000', NULL,
        t_propuesta.cliente(), '{"patente":"AA123BB"}',
        '[{"proveedorId":"mercantil","compania":"Mercantil","cobertura":"Terceros completo","prima":1500.5,"moneda":"ARS","rotulo":"destacada","firma":"firma-de-prueba","sumaEstimada":7524000.456},
          {"proveedorId":"zurich","compania":"Zurich","cobertura":"Todo riesgo","prima":2000,"moneda":"ARS","rotulo":"alternativa","firma":null,"sumaEstimada":null}]',
        NULL, now() - interval '3 days');
  IF (SELECT cotizada_en FROM public.propuesta WHERE id = 'b000000b-0000-4000-8000-000000000000') > now() - interval '2 days' THEN
    RAISE EXCEPTION 'FALLA (a2): no guardo la hora recibida'; END IF;
  IF (SELECT (firma, suma_estimada) FROM public.propuesta_opcion WHERE id_propuesta = 'b000000b-0000-4000-8000-000000000000' AND orden = 0)
     IS DISTINCT FROM ('firma-de-prueba'::text, 7524000.46::numeric) THEN
    RAISE EXCEPTION 'FALLA (a2): firma o suma'; END IF;
  -- con null explicito y sin las claves (las opciones de (a)) quedan NULL
  IF EXISTS (SELECT 1 FROM public.propuesta_opcion
             WHERE (firma IS NOT NULL OR suma_estimada IS NOT NULL)
               AND (id_propuesta, orden) <> ('b000000b-0000-4000-8000-000000000000', 0)) THEN
    RAISE EXCEPTION 'FALLA (a2): firma o suma inventada'; END IF;
  RAISE NOTICE 'OK (a2)';
END $$;
RESET ROLE;

\echo '--- (b) una segunda de la misma cotizacion deja la primera reemplazada con fecha'
SELECT set_config('request.jwt.claims', json_build_object('sub','e1111111-1111-4111-8111-111111111111','role','authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$
BEGIN
  PERFORM public.registrar_propuesta('b0000002-0000-4000-8000-000000000000', 'c0000001-0000-4000-8000-000000000000', 930001,
        t_propuesta.cliente(), '{"patente":"AA123BB"}', t_propuesta.opciones(), NULL, now());
  PERFORM public.registrar_propuesta('b0000003-0000-4000-8000-000000000000', 'c0000001-0000-4000-8000-000000000000', 930001,
        t_propuesta.cliente(), '{"patente":"AA123BB"}', t_propuesta.opciones(), NULL, now());
  IF (SELECT count(*) FROM public.propuesta WHERE cotizacion_id = 'c0000001-0000-4000-8000-000000000000' AND estado = 'generada') <> 1 THEN
    RAISE EXCEPTION 'FALLA (b): mas de una generada'; END IF;
  IF (SELECT count(*) FROM public.propuesta WHERE cotizacion_id = 'c0000001-0000-4000-8000-000000000000'
        AND estado = 'reemplazada' AND reemplazada_en IS NOT NULL) <> 2 THEN
    RAISE EXCEPTION 'FALLA (b): reemplazadas'; END IF;
  IF (SELECT estado FROM public.propuesta WHERE id = 'b0000003-0000-4000-8000-000000000000') <> 'generada' THEN
    RAISE EXCEPTION 'FALLA (b): la ultima no quedo generada'; END IF;
  RAISE NOTICE 'OK (b)';
END $$;
RESET ROLE;

\echo '--- (c) rechazos con su motivo, sin filas nuevas'
SELECT set_config('request.jwt.claims', json_build_object('sub','e1111111-1111-4111-8111-111111111111','role','authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE
  v_cot uuid := 'c0000002-0000-4000-8000-000000000000';
  v_ok uuid := 'b0000004-0000-4000-8000-000000000000';
BEGIN
  PERFORM t_propuesta.rechaza('sin_archivo', 'b00000ff-0000-4000-8000-000000000000', v_cot, NULL, t_propuesta.cliente(), t_propuesta.opciones(), NULL, now());
  PERFORM t_propuesta.rechaza('invalida', v_ok, v_cot, NULL, t_propuesta.cliente(), t_propuesta.opciones(), NULL, NULL);
  PERFORM t_propuesta.rechaza('invalida', v_ok, v_cot, NULL, t_propuesta.cliente(),
    '[{"proveedorId":"m","compania":"M","cobertura":"c","prima":10,"moneda":"ARS","rotulo":"destacada","firma":123}]', NULL, now());
  PERFORM t_propuesta.rechaza('invalida', v_ok, v_cot, NULL, t_propuesta.cliente(),
    '[{"proveedorId":"m","compania":"M","cobertura":"c","prima":10,"moneda":"ARS","rotulo":"destacada","sumaEstimada":0}]', NULL, now());
  PERFORM t_propuesta.rechaza('invalida', v_ok, v_cot, NULL, t_propuesta.cliente(),
    '[{"proveedorId":"m","compania":"M","cobertura":"c","prima":10,"moneda":"ARS","rotulo":"destacada","sumaEstimada":-5}]', NULL, now());
  PERFORM t_propuesta.rechaza('invalida', v_ok, v_cot, NULL, t_propuesta.cliente(),
    '[{"proveedorId":"m","compania":"M","cobertura":"c","prima":10,"moneda":"ARS","rotulo":"destacada","sumaEstimada":0.004}]', NULL, now());
  PERFORM t_propuesta.rechaza('invalida', v_ok, v_cot, NULL, t_propuesta.cliente(),
    '[{"proveedorId":"m","compania":"M","cobertura":"c","prima":10,"moneda":"ARS","rotulo":"destacada","sumaEstimada":"7524000"}]', NULL, now());
  PERFORM t_propuesta.rechaza('invalida', v_ok, v_cot, NULL, t_propuesta.cliente(),
    '[{"proveedorId":"m","compania":"M","cobertura":"c","prima":10,"moneda":"ARS","rotulo":"destacada"},{"proveedorId":"z","compania":"Z","cobertura":"c","prima":20,"moneda":"ARS","rotulo":"destacada"}]', NULL, now());
  PERFORM t_propuesta.rechaza('invalida', v_ok, v_cot, NULL, t_propuesta.cliente(), t_propuesta.opciones(false), NULL, now());
  PERFORM t_propuesta.rechaza('invalida', v_ok, v_cot, NULL, t_propuesta.cliente(), t_propuesta.opciones(), repeat('x', 501), now());
  PERFORM t_propuesta.rechaza('invalida', v_ok, v_cot, NULL, t_propuesta.cliente(), t_propuesta.opciones(), '   ', now());
  PERFORM t_propuesta.rechaza('invalida', v_ok, v_cot, NULL, t_propuesta.cliente(),
    '[{"proveedorId":"m","compania":"M","cobertura":"c","prima":0,"moneda":"ARS","rotulo":"destacada"}]', NULL, now());
  PERFORM t_propuesta.rechaza('invalida', v_ok, v_cot, NULL, t_propuesta.cliente(),
    '[{"proveedorId":"m","compania":"M","cobertura":"c","prima":10,"moneda":"EUR","rotulo":"destacada"}]', NULL, now());
  PERFORM t_propuesta.rechaza('invalida', v_ok, v_cot, NULL, t_propuesta.cliente(), '[]', NULL, now());
  PERFORM t_propuesta.rechaza('invalida', v_ok, v_cot, NULL, '{"nombre":"X","tipoDocumento":"ZZZ","numeroDocumento":"1"}', t_propuesta.opciones(), NULL, now());
  -- cliente de otro PAS
  PERFORM t_propuesta.rechaza('invalida', v_ok, v_cot, 930002, t_propuesta.cliente(), t_propuesta.opciones(), NULL, now());
  RAISE NOTICE 'OK (c)';
END $$;
RESET ROLE;

\echo '--- (d) rol distinto de PAS, anon y sin sesion: rechazados'
SELECT set_config('request.jwt.claims', json_build_object('sub','e3333333-3333-4333-8333-333333333333','role','authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$
BEGIN
  PERFORM t_propuesta.rechaza('sin_permiso', 'b0000030-0000-4000-8000-000000000000', 'c0000003-0000-4000-8000-000000000000', NULL, t_propuesta.cliente(), t_propuesta.opciones(), NULL, now());
  RAISE NOTICE 'OK (d directivo)';
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claims', json_build_object('role','authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$
BEGIN
  PERFORM t_propuesta.rechaza('sin_permiso', 'b0000004-0000-4000-8000-000000000000', 'c0000003-0000-4000-8000-000000000000', NULL, t_propuesta.cliente(), t_propuesta.opciones(), NULL, now());
  RAISE NOTICE 'OK (d sin sub)';
END $$;
RESET ROLE;
SET LOCAL ROLE anon;
DO $$
BEGIN
  BEGIN
    PERFORM public.registrar_propuesta('b0000004-0000-4000-8000-000000000000', 'c0000003-0000-4000-8000-000000000000', NULL,
      '{}', '{}', '[]', NULL, now());
    RAISE EXCEPTION 'FALLA (d): anon llamo la funcion';
  EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'OK (d anon)';
  END;
END $$;
RESET ROLE;

\echo '--- (e) con id_asegurado NULL no se crea asegurado'
SELECT set_config('request.jwt.claims', json_build_object('sub','e1111111-1111-4111-8111-111111111111','role','authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE v_antes int; v_despues int;
BEGIN
  SELECT count(*) INTO v_antes FROM public.asegurado;
  PERFORM public.registrar_propuesta('b0000005-0000-4000-8000-000000000000', 'c0000004-0000-4000-8000-000000000000', NULL,
        t_propuesta.cliente(), '{"patente":"AA123BB"}', t_propuesta.opciones(), NULL, now());
  SELECT count(*) INTO v_despues FROM public.asegurado;
  IF v_antes <> v_despues THEN RAISE EXCEPTION 'FALLA (e): asegurado nuevo'; END IF;
  IF (SELECT id_asegurado FROM public.propuesta WHERE id = 'b0000005-0000-4000-8000-000000000000') IS NOT NULL THEN
    RAISE EXCEPTION 'FALLA (e): id_asegurado no es NULL'; END IF;
  RAISE NOTICE 'OK (e)';
END $$;
RESET ROLE;

\echo '--- (f) concurrencia: dos llamadas seguidas dejan una sola generada'
SELECT set_config('request.jwt.claims', json_build_object('sub','e1111111-1111-4111-8111-111111111111','role','authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$
BEGIN
  PERFORM public.registrar_propuesta('b0000006-0000-4000-8000-000000000000', 'c0000005-0000-4000-8000-000000000000', NULL,
        t_propuesta.cliente(), '{"patente":"AA123BB"}', t_propuesta.opciones(), NULL, now());
  PERFORM public.registrar_propuesta('b0000007-0000-4000-8000-000000000000', 'c0000005-0000-4000-8000-000000000000', NULL,
        t_propuesta.cliente(), '{"patente":"AA123BB"}', t_propuesta.opciones(), NULL, now());
  IF (SELECT count(*) FROM public.propuesta WHERE cotizacion_id = 'c0000005-0000-4000-8000-000000000000' AND estado = 'generada') <> 1 THEN
    RAISE EXCEPTION 'FALLA (f)'; END IF;
  RAISE NOTICE 'OK (f)';
END $$;
RESET ROLE;

\echo '--- (g) lectura: cada PAS lee solo lo suyo; anon no lee'
-- Una propuesta de B, sembrada como postgres.
INSERT INTO public.propuesta (id,id_productor,cotizacion_id,ramo,cliente_nombre,cliente_tipo_documento,cliente_numero_documento,riesgo,pas_nombre,pdf_path,cotizada_en)
VALUES ('b0000020-0000-4000-8000-000000000000','e2222222-2222-4222-8222-222222222222','c0000020-0000-4000-8000-000000000000','AU','Dani Ajeno','DNI','40222222','{}','Beto Pas',
        'e2222222-2222-4222-8222-222222222222/b0000020-0000-4000-8000-000000000000.pdf', now());
INSERT INTO public.propuesta_opcion (id_propuesta,orden,proveedor_id,compania,cobertura,prima,moneda,rotulo)
VALUES ('b0000020-0000-4000-8000-000000000000',0,'m','M','c',10,'ARS','destacada');
SELECT set_config('request.jwt.claims', json_build_object('sub','e1111111-1111-4111-8111-111111111111','role','authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.propuesta WHERE id_productor <> 'e1111111-1111-4111-8111-111111111111') THEN
    RAISE EXCEPTION 'FALLA (g): A lee propuestas de B'; END IF;
  IF (SELECT count(*) FROM public.propuesta) < 1 THEN RAISE EXCEPTION 'FALLA (g): A no lee las suyas'; END IF;
  IF EXISTS (SELECT 1 FROM public.propuesta_opcion WHERE id_propuesta = 'b0000020-0000-4000-8000-000000000000') THEN
    RAISE EXCEPTION 'FALLA (g): A lee opciones de B'; END IF;
  RAISE NOTICE 'OK (g)';
END $$;
RESET ROLE;
SET LOCAL ROLE anon;
DO $$
BEGIN
  BEGIN
    PERFORM count(*) FROM public.propuesta;
    RAISE EXCEPTION 'FALLA (g): anon lee propuesta';
  EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'OK (g anon)';
  END;
END $$;
RESET ROLE;

\echo '--- (h) INSERT, UPDATE y DELETE directos fallan'
SELECT set_config('request.jwt.claims', json_build_object('sub','e1111111-1111-4111-8111-111111111111','role','authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$
BEGIN
  BEGIN
    INSERT INTO public.propuesta (id,id_productor,cotizacion_id,ramo,cliente_nombre,cliente_tipo_documento,cliente_numero_documento,riesgo,pas_nombre,pdf_path,cotizada_en)
    VALUES ('b0000099-0000-4000-8000-000000000000','e1111111-1111-4111-8111-111111111111','c0000099-0000-4000-8000-000000000000','AU','X','DNI','1','{}','X','x',now());
    RAISE EXCEPTION 'FALLA (h): INSERT directo';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    UPDATE public.propuesta SET comentario = 'x';
    RAISE EXCEPTION 'FALLA (h): UPDATE directo';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    DELETE FROM public.propuesta;
    RAISE EXCEPTION 'FALLA (h): DELETE directo';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RAISE NOTICE 'OK (h)';
END $$;
RESET ROLE;

\echo '--- (i) restricciones de la tabla (como postgres)'
DO $$
BEGIN
  BEGIN  -- segunda generada de la misma cotizacion
    INSERT INTO public.propuesta (id,id_productor,cotizacion_id,ramo,cliente_nombre,cliente_tipo_documento,cliente_numero_documento,riesgo,pas_nombre,pdf_path,cotizada_en)
    VALUES ('b00000a1-0000-4000-8000-000000000000','e1111111-1111-4111-8111-111111111111','c0000005-0000-4000-8000-000000000000','AU','X','DNI','1','{}','X','p1',now());
    RAISE EXCEPTION 'FALLA (i): dos generadas';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  BEGIN  -- comentario de 501
    INSERT INTO public.propuesta (id,id_productor,cotizacion_id,ramo,cliente_nombre,cliente_tipo_documento,cliente_numero_documento,riesgo,comentario,pas_nombre,pdf_path,cotizada_en)
    VALUES ('b00000a2-0000-4000-8000-000000000000','e1111111-1111-4111-8111-111111111111','c00000a2-0000-4000-8000-000000000000','AU','X','DNI','1','{}',repeat('x',501),'X','p2',now());
    RAISE EXCEPTION 'FALLA (i): comentario 501';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN  -- reemplazada sin fecha
    INSERT INTO public.propuesta (id,id_productor,cotizacion_id,ramo,estado,cliente_nombre,cliente_tipo_documento,cliente_numero_documento,riesgo,pas_nombre,pdf_path,cotizada_en)
    VALUES ('b00000a3-0000-4000-8000-000000000000','e1111111-1111-4111-8111-111111111111','c00000a3-0000-4000-8000-000000000000','AU','reemplazada','X','DNI','1','{}','X','p3',now());
    RAISE EXCEPTION 'FALLA (i): reemplazada sin fecha';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN  -- prima 0
    INSERT INTO public.propuesta_opcion (id_propuesta,orden,proveedor_id,compania,cobertura,prima,moneda,rotulo)
    VALUES ('b0000020-0000-4000-8000-000000000000',5,'m','M','c',0,'ARS','alternativa');
    RAISE EXCEPTION 'FALLA (i): prima 0';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN  -- moneda EUR
    INSERT INTO public.propuesta_opcion (id_propuesta,orden,proveedor_id,compania,cobertura,prima,moneda,rotulo)
    VALUES ('b0000020-0000-4000-8000-000000000000',6,'m','M','c',10,'EUR','alternativa');
    RAISE EXCEPTION 'FALLA (i): moneda EUR';
  EXCEPTION WHEN check_violation THEN NULL; END;
  RAISE NOTICE 'OK (i)';
END $$;

\echo '--- (j) Storage: bucket privado y politicas por carpeta'
DO $$
BEGIN
  IF (SELECT public FROM storage.buckets WHERE id = 'propuestas') IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'FALLA (j): el bucket no es privado'; END IF;
  IF (SELECT file_size_limit FROM storage.buckets WHERE id = 'propuestas') <> 5242880
     OR (SELECT allowed_mime_types FROM storage.buckets WHERE id = 'propuestas') <> ARRAY['application/pdf'] THEN
    RAISE EXCEPTION 'FALLA (j): limites del bucket'; END IF;
END $$;
SELECT set_config('request.jwt.claims', json_build_object('sub','e1111111-1111-4111-8111-111111111111','role','authenticated')::text, true);
-- La API de Storage habilita el borrado con este ajuste. Un DELETE por SQL directo
-- lo bloquea el trigger storage.protect_delete, igual que en produccion.
SELECT set_config('storage.allow_delete_query', 'true', true);
SET LOCAL ROLE authenticated;
DO $$
BEGIN
  INSERT INTO storage.objects (bucket_id, name, owner_id)
  VALUES ('propuestas', 'e1111111-1111-4111-8111-111111111111/libre.pdf', 'e1111111-1111-4111-8111-111111111111');
  BEGIN
    INSERT INTO storage.objects (bucket_id, name, owner_id)
    VALUES ('propuestas', 'e2222222-2222-4222-8222-222222222222/intruso.pdf', 'e1111111-1111-4111-8111-111111111111');
    RAISE EXCEPTION 'FALLA (j): A subio a la carpeta de B';
  EXCEPTION WHEN insufficient_privilege OR check_violation THEN NULL; END;
  IF EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'propuestas' AND name LIKE 'e2222222%') THEN
    RAISE EXCEPTION 'FALLA (j): A lee objetos de B'; END IF;
  -- borra uno propio sin propuesta
  DELETE FROM storage.objects WHERE bucket_id = 'propuestas' AND name = 'e1111111-1111-4111-8111-111111111111/libre.pdf';
  IF EXISTS (SELECT 1 FROM storage.objects WHERE name = 'e1111111-1111-4111-8111-111111111111/libre.pdf') THEN
    RAISE EXCEPTION 'FALLA (j): no borro el propio sin propuesta'; END IF;
  -- no borra uno referenciado por una propuesta
  DELETE FROM storage.objects WHERE bucket_id = 'propuestas'
    AND name = 'e1111111-1111-4111-8111-111111111111/b0000001-0000-4000-8000-000000000000.pdf';
  IF NOT EXISTS (SELECT 1 FROM storage.objects WHERE name = 'e1111111-1111-4111-8111-111111111111/b0000001-0000-4000-8000-000000000000.pdf') THEN
    RAISE EXCEPTION 'FALLA (j): borro un PDF guardado'; END IF;
  -- no actualiza
  UPDATE storage.objects SET name = name || 'x' WHERE bucket_id = 'propuestas';
  IF EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'propuestas' AND name LIKE '%x') THEN
    RAISE EXCEPTION 'FALLA (j): actualizo un objeto'; END IF;
  RAISE NOTICE 'OK (j)';
END $$;
RESET ROLE;

ROLLBACK;
