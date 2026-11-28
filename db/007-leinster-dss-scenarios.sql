CREATE TABLE IF NOT EXISTS public.leinster_support_simulation (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name text NOT NULL,
    county text NOT NULL,
    role text NOT NULL,
    scenario text NOT NULL,
    location geometry(Point, 4326) NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS leinster_support_scenario_idx
    ON public.leinster_support_simulation (scenario);

CREATE INDEX IF NOT EXISTS leinster_support_location_gix
    ON public.leinster_support_simulation USING gist (location);

CREATE UNIQUE INDEX IF NOT EXISTS leinster_support_name_uidx
    ON public.leinster_support_simulation (name);

INSERT INTO public.leinster_support_simulation (name, county, role, scenario, location) VALUES
    ('Wexford Flood Coordination Point', 'Wexford', 'Coordination and rescue staging', 'flood', ST_SetSRID(ST_MakePoint(-6.4633, 52.3369), 4326)),
    ('Kilkenny Regional Response Hub', 'Kilkenny', 'Regional supply and welfare staging', 'flood', ST_SetSRID(ST_MakePoint(-7.2521, 52.6541), 4326)),
    ('Carlow Mutual-Aid Relay', 'Carlow', 'Mutual-aid relay and transport', 'routing', ST_SetSRID(ST_MakePoint(-6.9268, 52.8306), 4326)),
    ('Wicklow Eastern Corridor Hub', 'Wicklow', 'Evacuation and eastern support corridor', 'routing', ST_SetSRID(ST_MakePoint(-6.0454, 52.9543), 4326)),
    ('Waterford Southern Support Point', 'Waterford', 'Southern regional logistics support', 'routing', ST_SetSRID(ST_MakePoint(-7.1119, 52.2593), 4326)),
    ('Wexford Evacuation Assembly 01', 'Wexford', 'Family welfare and transport assembly', 'evacuation', ST_SetSRID(ST_MakePoint(-6.4620, 52.3401), 4326)),
    ('Kilkenny Evacuation Assembly 02', 'Kilkenny', 'Shelter and evacuation assembly', 'evacuation', ST_SetSRID(ST_MakePoint(-7.2560, 52.6515), 4326)),
    ('Dublin Northern Logistic Support', 'Dublin', 'National logistics and clinical reinforcement', 'evacuation', ST_SetSRID(ST_MakePoint(-6.2603, 53.3498), 4326))
ON CONFLICT (name) DO NOTHING;

CREATE OR REPLACE VIEW public.leinster_support_simulation_map AS
SELECT
    id,
    name,
    county,
    role,
    scenario,
    ST_Y(location) AS latitude,
    ST_X(location) AS longitude
FROM public.leinster_support_simulation;

GRANT USAGE ON SCHEMA public TO eu_space_web;
GRANT SELECT ON TABLE public.leinster_support_simulation TO eu_space_web;
GRANT SELECT ON TABLE public.leinster_support_simulation_map TO eu_space_web;
