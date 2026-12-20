-- ERP-95 (spec docs/specs/ERP-95-armar-propuesta-pdf, seccion 4.3, T-3): bucket
-- privado para los PDF de las propuestas. Llevan datos personales del cliente.
--
-- QUE HACE
--   1. Bucket 'propuestas': privado, 5 MB, solo application/pdf.
--   2. Politicas sobre storage.objects para authenticated, siempre en la carpeta
--      propia (<auth.uid()>/...): INSERT, SELECT y DELETE. Sin UPDATE.
--   3. DELETE solo si ninguna propuesta apunta a ese archivo: permite limpiar un
--      archivo subido sin fila y nunca borrar un PDF guardado.
--
-- REVERSIBILIDAD
--   DROP POLICY propuestas_insert_propio ON storage.objects; (y las otras dos)
--   DELETE FROM storage.buckets WHERE id = 'propuestas'; (falla si tiene objetos:
--   vaciarlo antes desde la API de Storage, no con SQL directo).
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('propuestas', 'propuestas', false, 5242880, ARRAY['application/pdf'])
ON CONFLICT (id) DO NOTHING;

CREATE POLICY propuestas_insert_propio ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (
        bucket_id = 'propuestas'
        AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    );

CREATE POLICY propuestas_select_propio ON storage.objects
    FOR SELECT TO authenticated
    USING (
        bucket_id = 'propuestas'
        AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    );

CREATE POLICY propuestas_delete_sin_propuesta ON storage.objects
    FOR DELETE TO authenticated
    USING (
        bucket_id = 'propuestas'
        AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
        AND NOT EXISTS (SELECT 1 FROM public.propuesta p WHERE p.pdf_path = name)
    );
