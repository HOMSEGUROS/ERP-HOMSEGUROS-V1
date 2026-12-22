-- ERP-342 R-2. PostgREST necesita resolver aseguradora.codigo para cada
-- convenio. La política anterior solo entiende app.acceso, no Supabase Auth.
GRANT SELECT (id, codigo) ON public.aseguradora TO authenticated;
CREATE POLICY aseguradora_convenio_pas ON public.aseguradora
    FOR SELECT TO authenticated
    USING (
        id IN (
            SELECT c.id_aseguradora
            FROM public.convenio_productor c
            WHERE c.id_productor = (SELECT auth.uid()) AND c.activo
        )
    );
