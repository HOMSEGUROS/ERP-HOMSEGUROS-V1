-- ./scripts/verify.sh db ejecuta los cuatro casos en el esquema previo a ERP-89.
-- El runner valida el primer error de los escenarios negativos y este archivo
-- comprueba el rollback. El resto de las sentencias exige ON_ERROR_STOP.
BEGIN;

\if :{?limpia}
  DELETE FROM public.aviso;
  DELETE FROM public.poliza;
  DELETE FROM public.asegurado;
  DELETE FROM public.aseguradora;
\endif

-- Dos PAS de prueba (A y B), una aseguradora propia y asegurados PREEXISTENTES
-- (antes de la migracion, con formatos mixtos), creados como postgres.
INSERT INTO auth.users (instance_id,id,aud,role,email,is_sso_user,is_anonymous)
VALUES ('00000000-0000-0000-0000-000000000000','e6666666-6666-4666-8666-666666666666','authenticated','authenticated','pas.a@test.local',false,false),
       ('00000000-0000-0000-0000-000000000000','e7777777-7777-4777-8777-777777777777','authenticated','authenticated','pas.b@test.local',false,false);
INSERT INTO public.usuario (id,email,nombre,apellido,dni,telefono,rol,organizacion,estado)
VALUES ('e6666666-6666-4666-8666-666666666666','pas.a@test.local','A','Pas',61,'111','pas','X','activo'),
       ('e7777777-7777-4777-8777-777777777777','pas.b@test.local','B','Pas',62,'222','pas','X','activo');
INSERT INTO public.productor (id,matricula_ssn)
VALUES ('e6666666-6666-4666-8666-666666666666','99981'),
       ('e7777777-7777-4777-8777-777777777777','99982');
INSERT INTO public.aseguradora (id,codigo,nombre) OVERRIDING SYSTEM VALUE
VALUES (900001,'TEST-ERP89','Aseguradora de prueba');

-- Con el trigger apagado para fijar updated_at a una fecha vieja (now() es
-- constante dentro de una transaccion y no distinguiria "tocada" de "no tocada").
ALTER TABLE public.asegurado DISABLE TRIGGER trg_asegurado_updated_at;
INSERT INTO public.asegurado (id,id_productor,nombre,apellido,email,tipo_documento_sigla,numero_documento,updated_at)
OVERRIDING SYSTEM VALUE
VALUES (900001,'e6666666-6666-4666-8666-666666666666','Sin','Cambio','a1@x.com','DNI','40111222','2020-01-01'),
       (900002,'e6666666-6666-4666-8666-666666666666','Dni','Con puntos','a2@x.com','DNI','30.123.456','2020-01-01'),
       (900003,'e6666666-6666-4666-8666-666666666666','Cuit','Con guiones','a3@x.com','CUIT','20-30123456-7','2020-01-01'),
       (900004,'e6666666-6666-4666-8666-666666666666','Pas','Aporte','a4@x.com','PASAPORTE',' ab-12c3 ','2020-01-01'),
       (900005,'e7777777-7777-4777-8777-777777777777','Cli','De B','b1@x.com','DNI','40111333','2020-01-01');
ALTER TABLE public.asegurado ENABLE TRIGGER trg_asegurado_updated_at;
\if :{?duplicados}
  -- Mismo DNI que 900001 una vez normalizado, en el mismo productor.
  ALTER TABLE public.asegurado DISABLE TRIGGER trg_asegurado_updated_at;
  INSERT INTO public.asegurado (id,id_productor,nombre,apellido,email,tipo_documento_sigla,numero_documento,updated_at)
  OVERRIDING SYSTEM VALUE
  VALUES (900006,'e6666666-6666-4666-8666-666666666666','Dup','Licado','a6@x.com','DNI','40.111.222','2020-01-01');
  ALTER TABLE public.asegurado ENABLE TRIGGER trg_asegurado_updated_at;
\endif
\if :{?formato}
  -- Filas que no cumpliran el formato ni normalizadas: DNI corto, CUIT corto y PASAPORTE vacio.
  ALTER TABLE public.asegurado DISABLE TRIGGER trg_asegurado_updated_at;
  INSERT INTO public.asegurado (id,id_productor,nombre,apellido,email,tipo_documento_sigla,numero_documento,updated_at)
  OVERRIDING SYSTEM VALUE
  VALUES (900007,'e6666666-6666-4666-8666-666666666666','Dni','Corto','a7@x.com','DNI','1234x','2020-01-01'),
         (900008,'e7777777-7777-4777-8777-777777777777','Cuit','Corto','b8@x.com','CUIT','20-3012','2020-01-01'),
         (900009,'e6666666-6666-4666-8666-666666666666','Pas','Vacio','a9@x.com','PASAPORTE','   ','2020-01-01');
  ALTER TABLE public.asegurado ENABLE TRIGGER trg_asegurado_updated_at;
\endif
-- Poliza y aviso del cliente de B, para probar avisos_del_productor().
INSERT INTO public.poliza (id,numero_poliza,id_aseguradora,id_asegurado,tipo,valor_poliza,fecha_inicio,fecha_fin,fecha_prox_pago,cuotas)
OVERRIDING SYSTEM VALUE
VALUES (900001,'POL-TEST-B',900001,900005,'HO',1000,current_date,current_date+365,current_date+30,1);
INSERT INTO public.aviso (id_productor,id_asegurado,id_poliza,cobertura,tipo,fecha_importancia)
VALUES ('e7777777-7777-4777-8777-777777777777',900005,900001,'Hogar','cumpleanos',current_date);

-- Todas las filas que existen antes de la migracion (las de prueba y las del seed).
CREATE TEMP TABLE previas AS SELECT id FROM public.asegurado;
SAVEPOINT pre_migracion;

\if :{?duplicados}
  \set abortar 1
\elif :{?formato}
  \set abortar 1
\endif

\if :{?abortar}
  \set ON_ERROR_STOP off
\endif
\i supabase/migrations/20261201120000_asegurado_cotizar.sql
\set ON_ERROR_STOP on

\if :{?abortar}
\if :ERROR
  ROLLBACK TO pre_migracion;
\else
  DO $$ BEGIN RAISE EXCEPTION 'FALLA (d): la migracion no aborto'; END $$;
\endif
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='asegurado' AND column_name IN ('telefono','comentarios','activa','localidad')) THEN
    RAISE EXCEPTION 'FALLA (d): quedaron columnas nuevas';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname IN ('uk_asegurado_documento_productor','chk_asegurado_documento_formato')) THEN
    RAISE EXCEPTION 'FALLA (d): quedaron restricciones nuevas';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policy WHERE polname='asegurado_select_propio') THEN
    RAISE EXCEPTION 'FALLA (d): quedo la politica nueva';
  END IF;
  IF (SELECT numero_documento FROM public.asegurado WHERE id=900002) <> '30.123.456'
     OR (SELECT count(*) FROM public.asegurado WHERE updated_at <> '2020-01-01' AND id BETWEEN 900001 AND 900009) <> 0 THEN
    RAISE EXCEPTION 'FALLA (d): se modificaron documentos o updated_at';
  END IF;
  RAISE NOTICE 'OK (d): migracion abortada sin cambios';
END $$;
ROLLBACK;
\quit
\endif

\echo '--- (a) columnas nuevas: esperado telefono/comentarios/localidad NULL, activa NOT NULL con default false'
DO $$
DECLARE v_def TEXT; v_nn TEXT; v_n INT;
BEGIN
  SELECT count(*) INTO v_n FROM information_schema.columns
   WHERE table_schema='public' AND table_name='asegurado' AND column_name IN ('telefono','comentarios','activa','localidad');
  IF v_n <> 4 THEN RAISE EXCEPTION 'FALLA (a): faltan columnas (%/4)', v_n; END IF;
  SELECT column_default, is_nullable INTO v_def, v_nn FROM information_schema.columns
   WHERE table_schema='public' AND table_name='asegurado' AND column_name='activa';
  IF v_def <> 'false' OR v_nn <> 'NO' THEN RAISE EXCEPTION 'FALLA (a): activa default=% nullable=%', v_def, v_nn; END IF;
  IF EXISTS (SELECT 1 FROM public.asegurado WHERE telefono IS NOT NULL OR comentarios IS NOT NULL OR localidad IS NOT NULL) THEN
    RAISE EXCEPTION 'FALLA (a): telefono/comentarios/localidad deberian ser NULL en las filas existentes';
  END IF;
  RAISE NOTICE 'OK (a)';
END $$;

\echo '--- (b) filas preexistentes activa=true; alta nueva activa=false'
DO $$
DECLARE v_activa BOOLEAN; v_previas INT; v_inactivas INT;
BEGIN
  SELECT count(*), count(*) FILTER (WHERE NOT a.activa) INTO v_previas, v_inactivas
    FROM public.asegurado a JOIN previas p USING (id);
  IF v_previas < 5 OR v_inactivas > 0 THEN RAISE EXCEPTION 'FALLA (b): previas=% inactivas=%', v_previas, v_inactivas; END IF;
  INSERT INTO public.asegurado (id_productor,nombre,apellido,email,numero_documento)
  VALUES ('e6666666-6666-4666-8666-666666666666','Nuevo','Cliente','n@x.com','40999888')
  RETURNING activa INTO v_activa;
  IF v_activa IS DISTINCT FROM FALSE THEN RAISE EXCEPTION 'FALLA (b): una alta nueva deberia tener activa=false'; END IF;
  RAISE NOTICE 'OK (b): % filas preexistentes activa=true; alta nueva activa=false', v_previas;
END $$;

\echo '--- (c) normalizacion de filas preexistentes: esperado 30123456, 20301234567, AB-12C3; filas sin cambio con updated_at intacto'
DO $$
DECLARE v1 TEXT; v2 TEXT; v3 TEXT; v_tocadas INT;
BEGIN
  SELECT numero_documento INTO v1 FROM public.asegurado WHERE id=900002;
  SELECT numero_documento INTO v2 FROM public.asegurado WHERE id=900003;
  SELECT numero_documento INTO v3 FROM public.asegurado WHERE id=900004;
  IF v1 <> '30123456' OR v2 <> '20301234567' OR v3 <> 'AB-12C3' THEN
    RAISE EXCEPTION 'FALLA (c): normalizado como %, %, %', v1, v2, v3;
  END IF;
  -- Las que no cambian (900001, 900005 y las del seed) conservan updated_at.
  SELECT count(*) INTO v_tocadas FROM public.asegurado a JOIN previas p USING (id)
   WHERE a.id IN (900001,900005) AND a.updated_at <> '2020-01-01';
  IF v_tocadas <> 0 THEN RAISE EXCEPTION 'FALLA (c): % filas sin cambio con updated_at alterado', v_tocadas; END IF;
  IF (SELECT count(*) FROM public.asegurado WHERE id IN (900002,900003,900004) AND updated_at = '2020-01-01') <> 0 THEN
    RAISE EXCEPTION 'FALLA (c): las filas normalizadas deberian haber movido updated_at';
  END IF;
  RAISE NOTICE 'OK (c)';
END $$;

-- A partir de aca se simula la sesion de Supabase Auth del PAS A.
SELECT set_config('request.jwt.claims', json_build_object('sub','e6666666-6666-4666-8666-666666666666','role','authenticated')::text, true);
SET LOCAL ROLE authenticated;

\echo '--- (e) el PAS A lee sus clientes y no los de B: esperado propios > 0 y ajenos = 0'
DO $$
DECLARE v_propios INT; v_ajenos INT;
BEGIN
  SELECT count(*) FILTER (WHERE id_productor='e6666666-6666-4666-8666-666666666666'),
         count(*) FILTER (WHERE id_productor<>'e6666666-6666-4666-8666-666666666666')
    INTO v_propios, v_ajenos FROM public.asegurado;
  IF v_propios < 1 OR v_ajenos <> 0 THEN RAISE EXCEPTION 'FALLA (e): propios=% ajenos=%', v_propios, v_ajenos; END IF;
  RAISE NOTICE 'OK (e): propios=% ajenos=%', v_propios, v_ajenos;
END $$;

\echo '--- (f) A no escribe en asegurado: esperado permission denied en INSERT, UPDATE y DELETE'
DO $$
BEGIN
  BEGIN
    INSERT INTO public.asegurado (id_productor,nombre,apellido,email,numero_documento)
    VALUES ('e6666666-6666-4666-8666-666666666666','X','X','x@x.com','40555666');
    RAISE EXCEPTION 'FALLA (f): authenticated pudo insertar';
  EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'OK (f): INSERT permission denied';
  END;
  BEGIN
    UPDATE public.asegurado SET nombre='Hackeado' WHERE id=900001;
    RAISE EXCEPTION 'FALLA (f): authenticated pudo actualizar';
  EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'OK (f): UPDATE permission denied';
  END;
  BEGIN
    DELETE FROM public.asegurado WHERE id=900001;
    RAISE EXCEPTION 'FALLA (f): authenticated pudo borrar';
  EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'OK (f): DELETE permission denied';
  END;
END $$;

\echo '--- (g) avisos_del_productor() del PAS A no devuelve el aviso/cliente de B: esperado 0 filas'
DO $$
DECLARE v_n INT;
BEGIN
  SELECT count(*) INTO v_n FROM public.avisos_del_productor();
  IF v_n <> 0 THEN RAISE EXCEPTION 'FALLA (g): A ve % avisos de B', v_n; END IF;
  RAISE NOTICE 'OK (g): 0 filas ajenas';
END $$;

\echo '--- (h) vista cliente vista por A: esperado propios > 0 y 0 filas ajenas'
DO $$
DECLARE v_propios INT; v_ajenos INT;
BEGIN
  SELECT count(*) FILTER (WHERE id_productor='e6666666-6666-4666-8666-666666666666'),
         count(*) FILTER (WHERE id_productor<>'e6666666-6666-4666-8666-666666666666')
    INTO v_propios, v_ajenos FROM public.cliente;
  IF v_propios < 1 OR v_ajenos <> 0 THEN RAISE EXCEPTION 'FALLA (h): vista cliente propios=% ajenos=%', v_propios, v_ajenos; END IF;
  RAISE NOTICE 'OK (h): propios=% ajenos=%', v_propios, v_ajenos;
END $$;
RESET ROLE;

\echo '--- (h2) sesion del PAS B: avisos_del_productor() sigue viva y devuelve exactamente 1 fila (el aviso del cliente 900005)'
SELECT set_config('request.jwt.claims', json_build_object('sub','e7777777-7777-4777-8777-777777777777','role','authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE v_n INT; v_ap TEXT;
BEGIN
  SELECT count(*), max(cliente_apellido) INTO v_n, v_ap FROM public.avisos_del_productor();
  IF v_n <> 1 OR v_ap <> 'De B' THEN RAISE EXCEPTION 'FALLA (h2): B ve % avisos (apellido %)', v_n, v_ap; END IF;
  RAISE NOTICE 'OK (h2): B ve 1 aviso, el suyo';
END $$;
RESET ROLE;

\echo '--- (i) anon no lee asegurado ni la vista cliente: esperado permission denied'
SET LOCAL ROLE anon;
DO $$
DECLARE v_n INT;
BEGIN
  BEGIN
    SELECT count(*) INTO v_n FROM public.asegurado;
    RAISE EXCEPTION 'FALLA (i): anon leyo % filas de asegurado', v_n;
  EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'OK (i): asegurado permission denied';
  END;
  BEGIN
    SELECT count(*) INTO v_n FROM public.cliente;
    RAISE EXCEPTION 'FALLA (i): anon leyo % filas de cliente', v_n;
  EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'OK (i): cliente permission denied';
  END;
END $$;
RESET ROLE;

\echo '--- (j) dos productores cargan el mismo documento: esperado sin conflicto'
DO $$
BEGIN
  INSERT INTO public.asegurado (id_productor,nombre,apellido,email,numero_documento)
  VALUES ('e6666666-6666-4666-8666-666666666666','Mismo','Doc','m1@x.com','41000001'),
         ('e7777777-7777-4777-8777-777777777777','Mismo','Doc','m2@x.com','41000001');
  RAISE NOTICE 'OK (j): ambas altas aceptadas';
END $$;

\echo '--- (k) segundo alta del mismo documento en el mismo productor: esperado unique_violation'
DO $$
BEGIN
  BEGIN
    INSERT INTO public.asegurado (id_productor,nombre,apellido,email,numero_documento)
    VALUES ('e6666666-6666-4666-8666-666666666666','Otro','Doc','m3@x.com','41000001');
    RAISE EXCEPTION 'FALLA (k): se acepto un documento duplicado en el mismo productor';
  EXCEPTION WHEN unique_violation THEN RAISE NOTICE 'OK (k): unique_violation';
  END;
END $$;

\echo '--- (l) CHECK de formato: esperado check_violation para DNI/CUIT mal formados y PASAPORTE vacio, en blanco o en minusculas'
DO $$
DECLARE c RECORD;
BEGIN
  FOR c IN SELECT * FROM (VALUES ('DNI','30.123.456'),('DNI','123456'),('DNI','123456789'),
                                 ('CUIT','2030123456'),('CUIT','203012345678'),('CUIT','20-30123456-7'),
                                 ('PASAPORTE',''),('PASAPORTE','   '),('PASAPORTE','ab-123'),('PASAPORTE',' AB123')) AS t(tipo,doc)
  LOOP
    BEGIN
      INSERT INTO public.asegurado (id_productor,nombre,apellido,email,tipo_documento_sigla,numero_documento)
      VALUES ('e6666666-6666-4666-8666-666666666666','F','F','f@x.com',c.tipo,c.doc);
      RAISE EXCEPTION 'FALLA (l): % "%" fue aceptado', c.tipo, c.doc;
    EXCEPTION WHEN check_violation THEN RAISE NOTICE 'OK (l): % "%" rechazado', c.tipo, c.doc;
    END;
  END LOOP;
  INSERT INTO public.asegurado (id_productor,nombre,apellido,email,tipo_documento_sigla,numero_documento)
  VALUES ('e6666666-6666-4666-8666-666666666666','Ok','Ok','ok1@x.com','DNI','1234567'),
         ('e6666666-6666-4666-8666-666666666666','Ok','Ok','ok2@x.com','CUIT','20301234568'),
         ('e6666666-6666-4666-8666-666666666666','Ok','Ok','ok3@x.com','PASAPORTE','AB-123');
  RAISE NOTICE 'OK (l): DNI de 7 digitos, CUIT de 11 y PASAPORTE alfanumerico en mayusculas aceptados';
END $$;

ROLLBACK;
