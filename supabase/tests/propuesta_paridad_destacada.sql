-- Paridad de la opcion destacada entre el front y registrar_propuesta (ERP-95).
-- Cada caso dice cual es la destacada que elige `rotulos` / `destacada()` del front. La base tiene que
-- aceptar esa opcion como destacada y rechazar cualquier otra. Los mismos casos estan en
-- front/src/lib/cotizar/propuesta.paridad.test.ts, que comprueba que este bloque no se desvie.
-- Corre en una transaccion que termina en ROLLBACK. Todos los datos son sinteticos.
BEGIN;

INSERT INTO auth.users (instance_id,id,aud,role,email,is_sso_user,is_anonymous)
VALUES ('00000000-0000-0000-0000-000000000000','e4444444-4444-4444-8444-444444444444','authenticated','authenticated','paridad.a@test.local',false,false);
INSERT INTO public.usuario (id,email,nombre,apellido,dni,telefono,rol,organizacion,estado)
VALUES ('e4444444-4444-4444-8444-444444444444','paridad.a@test.local','Pia','Pas',94,'444','pas','X','activo');
INSERT INTO public.productor (id,matricula_ssn) VALUES ('e4444444-4444-4444-8444-444444444444','99984');

CREATE SCHEMA t_paridad;
GRANT USAGE ON SCHEMA t_paridad TO authenticated;

-- Los casos. El front los lee de este bloque: no cambiar las marcas de apertura y cierre del bloque.
CREATE FUNCTION t_paridad.casos() RETURNS jsonb LANGUAGE sql AS $f$ SELECT $casos$
[
  {"nombre": "tres primas distintas", "primas": [30000, 21480.456, 25000], "destacada": 1},
  {"nombre": "empate exacto, gana la primera", "primas": [10, 10, 12], "destacada": 0},
  {"nombre": "empate al redondear hacia abajo", "primas": [10.004, 10.001], "destacada": 0},
  {"nombre": "empate al redondear, invertido", "primas": [10.001, 10.004], "destacada": 0},
  {"nombre": "mitad hacia arriba, 1.005 pasa a 1.01", "primas": [1.005, 1.004], "destacada": 1},
  {"nombre": "mitad hacia arriba, 0.285 pasa a 0.29", "primas": [0.285, 0.284], "destacada": 1},
  {"nombre": "mitad hacia arriba, 2.675 pasa a 2.68", "primas": [2.675, 2.68], "destacada": 0},
  {"nombre": "prima chica, 0.005 pasa a 0.01", "primas": [0.005, 0.01], "destacada": 0},
  {"nombre": "prima grande con centavos", "primas": [1234567.895, 1234567.894], "destacada": 1},
  {"nombre": "una sola opcion", "primas": [5], "destacada": 0}
]
$casos$::jsonb $f$;

-- PDF ya subido, uno por caso (como hace la Server Action antes de llamar a la funcion).
INSERT INTO storage.objects (bucket_id, name, owner_id)
SELECT 'propuestas',
       'e4444444-4444-4444-8444-444444444444/d' || lpad(g::text, 7, '0') || '-0000-4000-8000-000000000000.pdf',
       'e4444444-4444-4444-8444-444444444444'
FROM generate_series(1, jsonb_array_length(t_paridad.casos())) g;
GRANT EXECUTE ON FUNCTION t_paridad.casos() TO authenticated;

\echo '--- la base acepta la destacada del front y rechaza las demas, en cada caso'
SELECT set_config('request.jwt.claims', json_build_object('sub','e4444444-4444-4444-8444-444444444444','role','authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE
  caso jsonb; n_caso int; k int; n int; esperada int; opciones jsonb; v_id uuid; v_cot uuid;
BEGIN
  FOR caso, n_caso IN SELECT e.v, e.o::int FROM jsonb_array_elements(t_paridad.casos()) WITH ORDINALITY AS e(v, o) LOOP
    n := jsonb_array_length(caso -> 'primas');
    esperada := (caso ->> 'destacada')::int + 1;
    v_id := ('d' || lpad(n_caso::text, 7, '0') || '-0000-4000-8000-000000000000')::uuid;
    v_cot := ('e' || lpad(n_caso::text, 7, '0') || '-0000-4000-8000-000000000000')::uuid;
    FOR k IN 1..n LOOP
      SELECT jsonb_agg(jsonb_build_object(
               'proveedorId', 'p' || p.i, 'compania', 'C' || p.i, 'cobertura', 'Plan ' || p.i,
               'prima', p.v, 'moneda', 'ARS',
               'rotulo', CASE WHEN p.i = k THEN 'destacada' ELSE 'alternativa' END) ORDER BY p.i)
        INTO opciones
        FROM jsonb_array_elements(caso -> 'primas') WITH ORDINALITY AS p(v, i);
      BEGIN
        PERFORM public.registrar_propuesta(v_id, v_cot, NULL,
          '{"nombre":"Cora Cliente","tipoDocumento":"DNI","numeroDocumento":"40111111"}',
          '{"patente":"AA123BB"}', opciones, NULL, now() - interval '5 minutes');
        IF k <> esperada THEN
          RAISE EXCEPTION 'FALLA paridad (%): la base acepto como destacada la opcion %, el front elige la %',
            caso ->> 'nombre', k, esperada;
        END IF;
      EXCEPTION WHEN OTHERS THEN
        IF SQLERRM LIKE 'FALLA%' THEN RAISE; END IF;
        IF k = esperada OR SQLERRM <> 'propuesta: invalida' THEN
          RAISE EXCEPTION 'FALLA paridad (%): la base rechazo la opcion % que el front elige (%)',
            caso ->> 'nombre', k, SQLERRM;
        END IF;
      END;
    END LOOP;
  END LOOP;
  RAISE NOTICE 'OK paridad de la destacada';
END $$;
RESET ROLE;

ROLLBACK;
