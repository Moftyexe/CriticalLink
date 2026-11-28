DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'eu_space_web') THEN
        CREATE ROLE eu_space_web NOLOGIN;
    END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO eu_space_web;
GRANT SELECT ON TABLE public.services TO eu_space_web;

CREATE OR REPLACE VIEW public.service_map AS
SELECT
    id,
    name,
    category,
    city,
    ST_Y(location) AS latitude,
    ST_X(location) AS longitude
FROM public.services;

GRANT SELECT ON TABLE public.service_map TO eu_space_web;
