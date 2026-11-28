CREATE TABLE IF NOT EXISTS public.services (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name text NOT NULL,
    category text NOT NULL,
    city text NOT NULL,
    location geometry(Point, 4326) NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS services_location_gix
    ON public.services USING gist (location);

CREATE INDEX IF NOT EXISTS services_category_idx
    ON public.services (category);

CREATE UNIQUE INDEX IF NOT EXISTS services_name_city_uidx
    ON public.services (name, city);

INSERT INTO public.services (name, category, city, location) VALUES
    ('Mater Dei Hospital', 'Hospital', 'Dublin', ST_SetSRID(ST_MakePoint(-6.3157, 53.3851), 4326)),
    ('St James''s Hospital', 'Hospital', 'Dublin', ST_SetSRID(ST_MakePoint(-6.2929, 53.3397), 4326)),
    ('Garda Station Central', 'Emergency', 'Dublin', ST_SetSRID(ST_MakePoint(-6.2701, 53.3438), 4326)),
    ('Heuston Station', 'Transport', 'Dublin', ST_SetSRID(ST_MakePoint(-6.2946, 53.3476), 4326)),
    ('Technological University Dublin', 'Education', 'Dublin', ST_SetSRID(ST_MakePoint(-6.2812, 53.3409), 4326)),
    ('Dublin City Council', 'Government', 'Dublin', ST_SetSRID(ST_MakePoint(-6.2603, 53.3498), 4326)),
    ('Charite Berlin', 'Hospital', 'Berlin', ST_SetSRID(ST_MakePoint(13.3807, 52.5211), 4326)),
    ('Berlin Central Station', 'Transport', 'Berlin', ST_SetSRID(ST_MakePoint(13.3694, 52.5251), 4326)),
    ('City Hall Paris', 'Government', 'Paris', ST_SetSRID(ST_MakePoint(2.3522, 48.8566), 4326)),
    ('Notre-Dame University', 'Education', 'Paris', ST_SetSRID(ST_MakePoint(2.3445, 48.8550), 4326)),
    ('Madrid Emergency Services', 'Emergency', 'Madrid', ST_SetSRID(ST_MakePoint(-3.7038, 40.4168), 4326)),
    ('Rome Central Transport', 'Transport', 'Rome', ST_SetSRID(ST_MakePoint(12.5018, 41.9009), 4326))
ON CONFLICT DO NOTHING;
