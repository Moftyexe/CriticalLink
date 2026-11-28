CREATE TABLE IF NOT EXISTS public.copernicus_ems (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    activation_code text NOT NULL,
    title text NOT NULL,
    event_type text NOT NULL,
    country text NOT NULL,
    activation_date date NOT NULL,
    source_url text NOT NULL,
    location geometry(Point, 4326) NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS copernicus_ems_activation_code_uidx
    ON public.copernicus_ems (activation_code);

CREATE INDEX IF NOT EXISTS copernicus_ems_location_gix
    ON public.copernicus_ems USING gist (location);

INSERT INTO public.copernicus_ems
    (activation_code, title, event_type, country, activation_date, source_url, location)
VALUES
    ('EMSR860', 'Storm in Leinster Province, Ireland', 'Storm', 'Ireland', '2026-01-28', 'https://mapping.emergency.copernicus.eu/activations/EMSR860/', ST_SetSRID(ST_MakePoint(-6.417634, 52.89156), 4326))
ON CONFLICT (activation_code) DO UPDATE SET
    title = EXCLUDED.title,
    event_type = EXCLUDED.event_type,
    country = EXCLUDED.country,
    activation_date = EXCLUDED.activation_date,
    source_url = EXCLUDED.source_url,
    location = EXCLUDED.location;

CREATE OR REPLACE VIEW public.copernicus_ems_map AS
SELECT
    activation_code,
    title,
    event_type,
    country,
    activation_date,
    source_url,
    ST_Y(location) AS latitude,
    ST_X(location) AS longitude
FROM public.copernicus_ems;

GRANT USAGE ON SCHEMA public TO eu_space_web;
GRANT SELECT ON TABLE public.copernicus_ems TO eu_space_web;
GRANT SELECT ON TABLE public.copernicus_ems_map TO eu_space_web;
