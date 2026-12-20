-- ERP-342 R-1. ./scripts/verify.sh db aplica seed y revierte estos fixtures.
BEGIN;

DO $$
BEGIN
    IF EXISTS (SELECT FROM public.convenio_productor) THEN
        RAISE EXCEPTION 'La migración o el seed asignaron códigos por defecto';
    END IF;
END $$;

INSERT INTO public.aseguradora (id, codigo, nombre)
VALUES (930001, 'TEST-MA', 'Mercantil de prueba'), (930002, 'TEST-SAN', 'Sancor de prueba');

INSERT INTO auth.users (instance_id,id,aud,role,email,is_sso_user,is_anonymous)
VALUES ('00000000-0000-0000-0000-000000000000','e5555555-5555-4555-8555-555555555555',
        'authenticated','authenticated','pas.otra@test.local',false,false);
INSERT INTO public.usuario (id,email,nombre,apellido,dni,telefono,rol,organizacion,estado)
VALUES ('e5555555-5555-4555-8555-555555555555','pas.otra@test.local','Otro','PAS',1,'111','pas','Otra','activo');
INSERT INTO public.productor (id,matricula_ssn)
VALUES ('e5555555-5555-4555-8555-555555555555','99999');
INSERT INTO public.convenio_productor (id_productor,organizacion,id_aseguradora,codigo_productor)
VALUES ('e5555555-5555-4555-8555-555555555555','Otra',930001,'90000');

SET LOCAL ROLE anon;
DO $$
BEGIN
    PERFORM 1 FROM public.convenio_productor;
    RAISE EXCEPTION 'Lectura anónima permitida';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;
DO $$
BEGIN
    PERFORM 1 FROM public.convenio_productor_historial;
    RAISE EXCEPTION 'Lectura anónima del historial permitida';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;
RESET ROLE;

SET LOCAL ROLE authenticated;
DO $$
DECLARE
    pas_a constant uuid := 'a1111111-1111-4111-8111-111111111111';
    pas_b constant uuid := 'd4444444-4444-4444-8444-444444444444';
    ajeno constant uuid := 'e5555555-5555-4555-8555-555555555555';
    red constant text := 'HOM Profesionales en Seguros';
    actor uuid;
    restriccion text;
    previos integer;
BEGIN
    FOREACH actor IN ARRAY ARRAY['b2222222-2222-4222-8222-222222222222'::uuid,
                                 'c3333333-3333-4333-8333-333333333333'::uuid] LOOP
        PERFORM set_config('request.jwt.claims',json_build_object('sub',actor,'role','authenticated')::text,true);
        INSERT INTO public.convenio_productor (id_productor,organizacion,id_aseguradora,codigo_productor)
        VALUES (pas_a,red,930001,'01234'),(pas_b,red,930001,'56789');
        INSERT INTO public.convenio_productor
            (id_productor,organizacion,id_aseguradora,codigo_productor,codigo_organizador)
        VALUES (pas_a,red,930002,'012345','654321');
        IF (SELECT count(*) FROM public.convenio_productor WHERE activo) <> 3
           OR EXISTS (SELECT FROM public.convenio_productor WHERE id_productor=ajeno) THEN
            RAISE EXCEPTION 'Lectura de red incorrecta para %',actor;
        END IF;
        -- Auditoría. Las tres altas quedan a nombre de la sesión. Las rechazadas no dejan rastro.
        IF (SELECT count(*) FROM public.convenio_productor_historial
            WHERE operacion='INSERT' AND actor_id=actor) <> 3 THEN
            RAISE EXCEPTION 'Altas sin auditar para %',actor;
        END IF;
        IF EXISTS (SELECT FROM public.convenio_productor_historial WHERE organizacion<>red) THEN
            RAISE EXCEPTION 'Historial de otra organización visible para %',actor;
        END IF;
        UPDATE public.convenio_productor SET codigo_productor='00000' WHERE id_productor=ajeno;
        IF FOUND THEN RAISE EXCEPTION 'Modificación de otra organización'; END IF;
        BEGIN
            INSERT INTO public.convenio_productor (id_productor,organizacion,id_aseguradora,codigo_productor)
            VALUES (ajeno,'Otra',930002,'123456');
            RAISE EXCEPTION 'Alta fuera de la red';
        EXCEPTION WHEN insufficient_privilege THEN NULL;
        END;
        BEGIN
            INSERT INTO public.convenio_productor (id_productor,organizacion,id_aseguradora,codigo_productor)
            VALUES (ajeno,red,930002,'123456');
            RAISE EXCEPTION 'Organización falsificada';
        EXCEPTION WHEN foreign_key_violation THEN
            GET STACKED DIAGNOSTICS restriccion = CONSTRAINT_NAME;
            IF restriccion <> 'convenio_productor_organizacion_fk' THEN RAISE; END IF;
        END;
        BEGIN
            UPDATE public.convenio_productor SET id_productor=ajeno,organizacion='Otra' WHERE id_productor=pas_a;
            RAISE EXCEPTION 'Reasignación permitida';
        EXCEPTION WHEN insufficient_privilege THEN NULL;
        END;
        BEGIN
            INSERT INTO public.convenio_productor (id_productor,organizacion,id_aseguradora,codigo_productor)
            VALUES (pas_a,red,930001,'11111');
            RAISE EXCEPTION 'Se duplicó el convenio activo';
        EXCEPTION WHEN unique_violation THEN
            GET STACKED DIAGNOSTICS restriccion = CONSTRAINT_NAME;
            IF restriccion <> 'convenio_productor_vigente' THEN RAISE; END IF;
        END;
        BEGIN
            INSERT INTO public.convenio_productor (id_productor,organizacion,id_aseguradora,codigo_productor)
            VALUES (pas_a,red,-1,'11111');
            RAISE EXCEPTION 'Se aceptó aseguradora inexistente';
        EXCEPTION WHEN foreign_key_violation THEN NULL;
        END;
        UPDATE public.convenio_productor SET codigo_productor='00123'
        WHERE id_productor=pas_a AND id_aseguradora=930001 AND activo;
        IF NOT FOUND THEN RAISE EXCEPTION 'Falló edición de red'; END IF;
        IF NOT EXISTS (
            SELECT FROM public.convenio_productor_historial
            WHERE operacion='UPDATE' AND actor_id=actor
              AND antes->>'codigo_productor'='01234' AND despues->>'codigo_productor'='00123'
        ) THEN RAISE EXCEPTION 'Cambio de código sin auditar para %',actor; END IF;
        -- Un UPDATE sin cambios reales no genera historial.
        SELECT count(*) INTO previos FROM public.convenio_productor_historial;
        UPDATE public.convenio_productor SET activo=activo WHERE id_productor=pas_a AND activo;
        IF (SELECT count(*) FROM public.convenio_productor_historial) <> previos THEN
            RAISE EXCEPTION 'Un UPDATE sin cambios generó historial';
        END IF;
        -- El historial es append-only para toda sesión.
        BEGIN
            UPDATE public.convenio_productor_historial SET actor_id=NULL;
            RAISE EXCEPTION 'Historial modificado';
        EXCEPTION WHEN insufficient_privilege THEN NULL;
        END;
        BEGIN
            DELETE FROM public.convenio_productor_historial;
            RAISE EXCEPTION 'Historial borrado';
        EXCEPTION WHEN insufficient_privilege THEN NULL;
        END;
        BEGIN
            INSERT INTO public.convenio_productor_historial (id_convenio,organizacion,operacion)
            VALUES (gen_random_uuid(),red,'INSERT');
            RAISE EXCEPTION 'Historial falsificado';
        EXCEPTION WHEN insufficient_privilege THEN NULL;
        END;
        IF actor='b2222222-2222-4222-8222-222222222222' THEN
            UPDATE public.convenio_productor SET activo=false;
        END IF;
    END LOOP;

    BEGIN
        UPDATE public.convenio_productor SET activo=true WHERE NOT activo;
        RAISE EXCEPTION 'Reactivación duplicada';
    EXCEPTION WHEN unique_violation THEN NULL;
    END;

    FOREACH actor IN ARRAY ARRAY[pas_a,pas_b,ajeno] LOOP
        PERFORM set_config('request.jwt.claims',json_build_object('sub',actor,'role','authenticated')::text,true);
        IF EXISTS (SELECT FROM public.convenio_productor WHERE id_productor<>actor)
           OR (SELECT count(*) FROM public.convenio_productor WHERE activo) <>
              (CASE WHEN actor=pas_a THEN 2 ELSE 1 END) THEN
            RAISE EXCEPTION 'Aislamiento incorrecto para %',actor;
        END IF;
        IF actor=pas_a AND NOT EXISTS (
            SELECT FROM public.convenio_productor WHERE activo AND codigo_productor='012345'
            AND codigo_organizador='654321' AND id_aseguradora=930002
        ) THEN RAISE EXCEPTION 'Se perdió el par productor/organizador'; END IF;
        IF EXISTS (SELECT FROM public.convenio_productor_historial) THEN
            RAISE EXCEPTION 'PAS leyó el historial';
        END IF;
        UPDATE public.convenio_productor SET activo=false;
        IF FOUND THEN RAISE EXCEPTION 'PAS modificó convenios'; END IF;
        BEGIN
            INSERT INTO public.convenio_productor (id_productor,organizacion,id_aseguradora,codigo_productor,activo)
            VALUES (actor,CASE WHEN actor=ajeno THEN 'Otra' ELSE red END,930001,'22222',false);
            RAISE EXCEPTION 'PAS se autoasignó un código';
        EXCEPTION WHEN insufficient_privilege THEN NULL;
        END;
        BEGIN
            DELETE FROM public.convenio_productor;
            RAISE EXCEPTION 'PAS pudo borrar';
        EXCEPTION WHEN insufficient_privilege THEN NULL;
        END;
    END LOOP;
END $$;
RESET ROLE;

UPDATE public.usuario SET estado='suspendido' WHERE rol IN ('pas','administrativo');
SET LOCAL ROLE authenticated;
DO $$
DECLARE actor uuid;
BEGIN
    FOREACH actor IN ARRAY ARRAY['a1111111-1111-4111-8111-111111111111'::uuid,
                                 'c3333333-3333-4333-8333-333333333333'::uuid] LOOP
        PERFORM set_config('request.jwt.claims',json_build_object('sub',actor,'role','authenticated')::text,true);
        IF EXISTS (SELECT FROM public.convenio_productor) THEN RAISE EXCEPTION 'Lectura suspendida'; END IF;
        IF EXISTS (SELECT FROM public.convenio_productor_historial) THEN
            RAISE EXCEPTION 'Historial visible para suspendido';
        END IF;
        UPDATE public.convenio_productor SET activo=false;
        IF FOUND THEN RAISE EXCEPTION 'Escritura suspendida'; END IF;
    END LOOP;
END $$;
RESET ROLE;

-- Sin sesión (psql, migración o service_role) el actor queda en NULL y la baja se registra.
SELECT set_config('request.jwt.claims','',true);
DELETE FROM public.convenio_productor WHERE organizacion='Otra';
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT FROM public.convenio_productor_historial
        WHERE operacion='DELETE' AND actor_id IS NULL AND antes->>'organizacion'='Otra' AND despues IS NULL
    ) OR NOT EXISTS (
        SELECT FROM public.convenio_productor_historial
        WHERE operacion='INSERT' AND actor_id IS NULL AND organizacion='Otra'
    ) THEN RAISE EXCEPTION 'Cambios sin sesión sin auditar'; END IF;
END $$;
ROLLBACK;
