BEGIN;
INSERT INTO public.aseguradora (id,codigo,nombre) VALUES
    (940001,'prov_mercantil_andina','M'),(940002,'prov_sancor_seguros','S');
INSERT INTO public.convenio_productor
    (id_productor,organizacion,id_aseguradora,codigo_productor,activo)
SELECT id,organizacion,940001,'01234',true FROM public.usuario WHERE rol='pas'
UNION ALL
SELECT id,organizacion,940002,'012345',email='juan.perez@hom.com.ar'
FROM public.usuario WHERE rol='pas';

SET LOCAL ROLE authenticated;
DO $$
DECLARE actor uuid;
BEGIN
    FOREACH actor IN ARRAY ARRAY['a1111111-1111-4111-8111-111111111111'::uuid,
                                 'd4444444-4444-4444-8444-444444444444'::uuid] LOOP
        PERFORM set_config('request.jwt.claims',json_build_object('sub',actor,'role','authenticated')::text,true);
        IF (SELECT count(*) FROM public.aseguradora WHERE id IN (940001,940002)) <>
           (CASE WHEN actor='a1111111-1111-4111-8111-111111111111' THEN 1 ELSE 2 END)
        OR NOT EXISTS (SELECT FROM public.convenio_productor c JOIN public.aseguradora a
            ON a.id=c.id_aseguradora WHERE c.activo AND a.codigo='prov_mercantil_andina')
        THEN RAISE EXCEPTION 'Catálogo no corresponde al PAS activo'; END IF;
    END LOOP;
END $$;
RESET ROLE;
UPDATE public.usuario SET estado='suspendido' WHERE rol='pas';
SET LOCAL ROLE authenticated;
DO $$
BEGIN
    IF EXISTS (SELECT FROM public.aseguradora WHERE id IN (940001,940002))
    THEN RAISE EXCEPTION 'PAS suspendido ve catálogo'; END IF;
END $$;
ROLLBACK;
