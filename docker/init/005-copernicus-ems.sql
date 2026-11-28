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
ON CONFLICT (activation_code) DO NOTHING;

INSERT INTO public.copernicus_ems
    (activation_code, title, event_type, country, activation_date, source_url, location)
VALUES
    ('EMSR462', 'Flood in Rhineland-Palatinate and North Rhine-Westphalia, Germany', 'Flood', 'Germany', '2021-07-15', 'https://mapping.emergency.copernicus.eu/activations/EMSR462/', ST_SetSRID(ST_MakePoint(7.0128, 50.3935), 4326)),
    ('EMSR501', 'Flood in Belgium and Germany', 'Flood', 'Belgium / Germany', '2021-07-16', 'https://mapping.emergency.copernicus.eu/activations/EMSR501/', ST_SetSRID(ST_MakePoint(5.4697, 50.5039), 4326)),
    ('EMSR546', 'Flood in Central Greece', 'Flood', 'Greece', '2022-06-08', 'https://mapping.emergency.copernicus.eu/activations/EMSR546/', ST_SetSRID(ST_MakePoint(22.9444, 39.3622), 4326)),
    ('EMSR586', 'Earthquake in Kahramanmaras, Türkiye', 'Earthquake', 'Türkiye', '2023-02-06', 'https://mapping.emergency.copernicus.eu/activations/EMSR586/', ST_SetSRID(ST_MakePoint(36.9264, 37.5858), 4326)),
    ('EMSR605', 'Wildfires in Rhodes, Greece', 'Wildfire', 'Greece', '2023-07-23', 'https://mapping.emergency.copernicus.eu/activations/EMSR605/', ST_SetSRID(ST_MakePoint(28.2175, 36.2384), 4326)),
    ('EMSR625', 'Flood in Emilia-Romagna, Italy', 'Flood', 'Italy', '2023-05-17', 'https://mapping.emergency.copernicus.eu/activations/EMSR625/', ST_SetSRID(ST_MakePoint(12.1913, 44.4949), 4326)),
    ('EMSR648', 'Storm in Valencia, Spain', 'Storm', 'Spain', '2024-10-30', 'https://mapping.emergency.copernicus.eu/activations/EMSR648/', ST_SetSRID(ST_MakePoint(-0.3763, 39.4699), 4326)),
    ('EMSR655', 'Wildfire in Canary Islands, Spain', 'Wildfire', 'Spain', '2023-08-10', 'https://mapping.emergency.copernicus.eu/activations/EMSR655/', ST_SetSRID(ST_MakePoint(-15.8382, 28.2552), 4326)),
    ('EMSR701', 'Flood in Central Europe', 'Flood', 'Austria / Czechia / Poland', '2024-09-15', 'https://mapping.emergency.copernicus.eu/activations/EMSR701/', ST_SetSRID(ST_MakePoint(15.6167, 49.1951), 4326)),
    ('EMSR735', 'Wildfire in Attica, Greece', 'Wildfire', 'Greece', '2024-06-12', 'https://mapping.emergency.copernicus.eu/activations/EMSR735/', ST_SetSRID(ST_MakePoint(23.7275, 37.9838), 4326))
ON CONFLICT (activation_code) DO NOTHING;

CREATE OR REPLACE VIEW public.copernicus_ems_map AS
SELECT activation_code, title, event_type, country, activation_date, source_url,
       ST_Y(location) AS latitude, ST_X(location) AS longitude
FROM public.copernicus_ems;

GRANT USAGE ON SCHEMA public TO eu_space_web;
GRANT SELECT ON TABLE public.copernicus_ems TO eu_space_web;
GRANT SELECT ON TABLE public.copernicus_ems_map TO eu_space_web;
