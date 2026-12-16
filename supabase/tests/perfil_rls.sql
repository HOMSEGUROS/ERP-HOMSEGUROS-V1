-- Ejecutar con ./scripts/verify.sh db sobre el seed de prueba.
BEGIN;
CREATE TEMP TABLE ctx AS SELECT id AS yo FROM public.usuario WHERE email = 'martin.gomez@hom.com.ar';
-- Otro PAS con matricula propia, creado solo dentro de esta transaccion.
INSERT INTO auth.users (instance_id,id,aud,role,email,is_sso_user,is_anonymous)
VALUES ('00000000-0000-0000-0000-000000000000','e5555555-5555-4555-8555-555555555555','authenticated','authenticated','otro.pas@test.local',false,false);
INSERT INTO public.usuario (id,email,nombre,apellido,dni,telefono,rol,organizacion,estado)
VALUES ('e5555555-5555-4555-8555-555555555555','otro.pas@test.local','Otro','Pas',1,'111','pas','X','activo');
INSERT INTO public.productor (id,matricula_ssn) VALUES ('e5555555-5555-4555-8555-555555555555','99999');
GRANT SELECT ON ctx TO authenticated;

SELECT set_config('request.jwt.claims', json_build_object('sub',(SELECT yo FROM ctx),'role','authenticated')::text, true);
SET LOCAL ROLE authenticated;

DO $$
DECLARE
  yo uuid := (SELECT ctx.yo FROM ctx);
  cambio text;
BEGIN
  UPDATE public.usuario SET nombre='Martín Prueba', telefono='5491143219088' WHERE id=yo;
  IF NOT FOUND OR NOT EXISTS (
    SELECT 1 FROM public.usuario WHERE id=yo AND nombre='Martín Prueba' AND telefono='5491143219088'
  ) THEN
    RAISE EXCEPTION 'No se actualizó el perfil propio';
  END IF;

  FOREACH cambio IN ARRAY ARRAY[
    'rol=''directivo''', 'estado=''suspendido''', 'email=''x@y.com''',
    'apellido=''Z''', 'organizacion=''Y'''
  ] LOOP
    BEGIN
      EXECUTE 'UPDATE public.usuario SET ' || cambio || ' WHERE id=$1' USING yo;
      RAISE EXCEPTION 'Se permitió modificar %', cambio;
    EXCEPTION WHEN insufficient_privilege THEN
      NULL; -- Solo se acepta el rechazo por permisos.
    END;
  END LOOP;

  UPDATE public.usuario SET nombre='Ajeno' WHERE id='e5555555-5555-4555-8555-555555555555';
  IF FOUND THEN RAISE EXCEPTION 'Se actualizó un perfil ajeno'; END IF;
  IF (SELECT count(*) FROM public.usuario) <> 1 OR NOT EXISTS (SELECT 1 FROM public.usuario WHERE id=yo) THEN
    RAISE EXCEPTION 'El PAS debe ver solo su perfil';
  END IF;
  IF (SELECT count(*) FROM public.productor) <> 1 OR NOT EXISTS (
    SELECT 1 FROM public.productor WHERE id=yo AND matricula_ssn='42108'
  ) THEN
    RAISE EXCEPTION 'El PAS debe ver solo su matrícula';
  END IF;
END $$;
RESET ROLE;
ROLLBACK;
