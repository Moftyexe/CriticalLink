CREATE OR REPLACE VIEW public.emsr860_disaster_network AS
WITH nearest_aoi AS (
    SELECT
        s.id,
        s.name,
        s.category,
        s.city,
        s.location,
        a.name AS affected_area,
        ST_Distance(s.location::geography, a.location::geography) / 1000.0 AS distance_km
    FROM public.services s
    CROSS JOIN LATERAL (
        SELECT name, location
        FROM public.emsr860_aoi
        ORDER BY s.location <-> location
        LIMIT 1
    ) a
)
SELECT
    'service:' || id AS network_id,
    name,
    category,
    city AS county,
    affected_area,
    ROUND(distance_km::numeric, 1) AS distance_km,
    location
FROM nearest_aoi
WHERE distance_km <= 100

UNION ALL

SELECT
    'planning:' || id AS network_id,
    name,
    'Planning Hub' AS category,
    county,
    CASE WHEN county IN ('Wexford', 'Kilkenny') THEN
        'EMSR860 AOI'
    ELSE
        'Leinster surrounding area'
    END AS affected_area,
    ROUND(ST_Distance(location::geography,
        (SELECT ST_Union(location)::geography FROM public.emsr860_aoi)) / 1000.0)::numeric AS distance_km,
    location
FROM public.leinster_support_simulation;

CREATE TABLE IF NOT EXISTS public.emsr860_response_routes (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    route_type text NOT NULL,
    name text NOT NULL,
    origin_name text NOT NULL,
    destination_name text NOT NULL,
    origin_location geometry(Point, 4326) NOT NULL,
    destination_location geometry(Point, 4326) NOT NULL,
    priority integer NOT NULL DEFAULT 3,
    notes text,
    route geometry(LineString, 4326)
);

CREATE UNIQUE INDEX IF NOT EXISTS emsr860_response_route_name_uidx
    ON public.emsr860_response_routes (route_type, name);

INSERT INTO public.emsr860_response_routes
    (route_type, name, origin_name, destination_name, origin_location, destination_location, priority, notes)
VALUES
    ('rescue', 'Wexford coastal rescue staging', 'Wexford Flood Coordination Point', 'EMSR860/AOI01 - County Wexford',
        ST_SetSRID(ST_MakePoint(-6.4633, 52.3369), 4326), ST_SetSRID(ST_MakePoint(-6.5680, 52.3401), 4326),
        1, 'Primary coastal rescue and flood response corridor'),
    ('aid', 'Kilkenny supply to Wexford', 'Kilkenny Regional Response Hub', 'Wexford Flood Coordination Point',
        ST_SetSRID(ST_MakePoint(-7.2521, 52.6541), 4326), ST_SetSRID(ST_MakePoint(-6.4633, 52.3369), 4326),
        1, 'Food, welfare, pumps and logistics corridor'),
    ('evacuation', 'Wexford assembly corridor', 'Wexford Evacuation Assembly 01', 'EMSR860/AOI01 - County Wexford',
        ST_SetSRID(ST_MakePoint(-6.4620, 52.3401), 4326), ST_SetSRID(ST_MakePoint(-6.4630, 52.3200), 4326),
        1, 'People and transport movement out of the affected area'),
    ('evacuation', 'Kilkenny shelter corridor', 'Kilkenny Evacuation Assembly 02', 'EMSR860/AOI02 - County Kilkenny',
        ST_SetSRID(ST_MakePoint(-7.2560, 52.6515), 4326), ST_SetSRID(ST_MakePoint(-7.3000, 52.6100), 4326),
        1, 'Shelter and welfare assembly corridor'),
    ('routing', 'Carlow mutual-aid relay', 'Carlow Mutual-Aid Relay', 'Wexford Flood Coordination Point',
        ST_SetSRID(ST_MakePoint(-6.9268, 52.8306), 4326), ST_SetSRID(ST_MakePoint(-6.4633, 52.3369), 4326),
        2, 'Mutual-aid and equipment relay'),
    ('routing', 'Wicklow eastern support corridor', 'Wicklow Eastern Corridor Hub', 'Wexford Evacuation Assembly 01',
        ST_SetSRID(ST_MakePoint(-6.0454, 52.9543), 4326), ST_SetSRID(ST_MakePoint(-6.4620, 52.3401), 4326),
        2, 'Eastern Leinster support corridor'),
    ('medical', 'Dublin clinical reinforcement', 'Dublin Northern Logistic Support', 'Wexford Flood Coordination Point',
        ST_SetSRID(ST_MakePoint(-6.2603, 53.3498), 4326), ST_SetSRID(ST_MakePoint(-6.4633, 52.3369), 4326),
        1, 'Clinical teams, specialist transport and medical supplies'),
    ('medical', 'Kilkenny medical support', 'Kilkenny Regional Response Hub', 'EMSR860/AOI02 - County Kilkenny',
        ST_SetSRID(ST_MakePoint(-7.2521, 52.6541), 4326), ST_SetSRID(ST_MakePoint(-7.3000, 52.6100), 4326),
        2, 'Regional medical support to Kilkenny AOI')
ON CONFLICT (route_type, name) DO UPDATE SET
    origin_location = EXCLUDED.origin_location,
    destination_location = EXCLUDED.destination_location,
    priority = EXCLUDED.priority,
    notes = EXCLUDED.notes;

UPDATE public.emsr860_response_routes
SET route = ST_MakeLine(origin_location, destination_location)
WHERE route IS NULL;

CREATE OR REPLACE VIEW public.emsr860_response_routes_map AS
SELECT
    id,
    route_type,
    name,
    origin_name,
    destination_name,
    priority,
    notes,
    ST_Y(origin_location) AS origin_latitude,
    ST_X(origin_location) AS origin_longitude,
    ST_Y(destination_location) AS destination_latitude,
    ST_X(destination_location) AS destination_longitude,
    ST_AsGeoJSON(route)::json AS geojson
FROM public.emsr860_response_routes;

GRANT USAGE ON SCHEMA public TO eu_space_web;
GRANT SELECT ON TABLE public.emsr860_disaster_network TO eu_space_web;
GRANT SELECT ON TABLE public.emsr860_response_routes TO eu_space_web;
GRANT SELECT ON TABLE public.emsr860_response_routes_map TO eu_space_web;
GRANT SELECT ON TABLE public.emsr860_response_routes_map TO eu_space_web;
