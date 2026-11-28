CREATE TABLE IF NOT EXISTS public.services (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name text NOT NULL,
    category text NOT NULL,
    city text NOT NULL,
    location geometry(Point, 4326) NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS services_name_city_uidx
    ON public.services (name, city);

INSERT INTO public.services (name, category, city, location) VALUES
    ('EU Emergency Response Coordination Centre', 'Disaster Response', 'Brussels', ST_SetSRID(ST_MakePoint(4.3517, 50.8503), 4326)),
    ('Austrian Civil Protection', 'Disaster Response', 'Vienna', ST_SetSRID(ST_MakePoint(16.3738, 48.2082), 4326)),
    ('Belgian Civil Protection', 'Disaster Response', 'Brussels', ST_SetSRID(ST_MakePoint(4.3517, 50.8503), 4326)),
    ('Bulgarian Civil Protection', 'Disaster Response', 'Sofia', ST_SetSRID(ST_MakePoint(23.3219, 42.6977), 4326)),
    ('Croatian Civil Protection', 'Disaster Response', 'Zagreb', ST_SetSRID(ST_MakePoint(15.9819, 45.8150), 4326)),
    ('Cyprus Civil Defence', 'Disaster Response', 'Nicosia', ST_SetSRID(ST_MakePoint(33.3823, 35.1856), 4326)),
    ('Czech Fire Rescue Service', 'Disaster Response', 'Prague', ST_SetSRID(ST_MakePoint(14.4378, 50.0755), 4326)),
    ('Danish Emergency Management Agency', 'Disaster Response', 'Copenhagen', ST_SetSRID(ST_MakePoint(12.5683, 55.6761), 4326)),
    ('Estonian Rescue Board', 'Disaster Response', 'Tallinn', ST_SetSRID(ST_MakePoint(24.7536, 59.4370), 4326)),
    ('Finnish Rescue Services', 'Disaster Response', 'Helsinki', ST_SetSRID(ST_MakePoint(24.9384, 60.1699), 4326)),
    ('French Civil Security', 'Disaster Response', 'Paris', ST_SetSRID(ST_MakePoint(2.3522, 48.8566), 4326)),
    ('German Federal Agency for Technical Relief', 'Disaster Response', 'Berlin', ST_SetSRID(ST_MakePoint(13.4050, 52.5200), 4326)),
    ('Greek Civil Protection', 'Disaster Response', 'Athens', ST_SetSRID(ST_MakePoint(23.7275, 37.9838), 4326)),
    ('Hungarian Disaster Management', 'Disaster Response', 'Budapest', ST_SetSRID(ST_MakePoint(19.0402, 47.4979), 4326)),
    ('Irish National Emergency Coordination', 'Disaster Response', 'Dublin', ST_SetSRID(ST_MakePoint(-6.2603, 53.3498), 4326)),
    ('Italian Civil Protection', 'Disaster Response', 'Rome', ST_SetSRID(ST_MakePoint(12.4964, 41.9028), 4326)),
    ('Latvian State Fire and Rescue Service', 'Disaster Response', 'Riga', ST_SetSRID(ST_MakePoint(24.1052, 56.9496), 4326)),
    ('Lithuanian Fire and Rescue Department', 'Disaster Response', 'Vilnius', ST_SetSRID(ST_MakePoint(25.2797, 54.6872), 4326)),
    ('Luxembourg Civil Protection', 'Disaster Response', 'Luxembourg', ST_SetSRID(ST_MakePoint(6.1319, 49.6116), 4326)),
    ('Malta Civil Protection', 'Disaster Response', 'Valletta', ST_SetSRID(ST_MakePoint(14.5146, 35.8989), 4326)),
    ('Dutch Safety Regions Coordination', 'Disaster Response', 'The Hague', ST_SetSRID(ST_MakePoint(4.3007, 52.0705), 4326)),
    ('Polish State Fire Service', 'Disaster Response', 'Warsaw', ST_SetSRID(ST_MakePoint(21.0122, 52.2297), 4326)),
    ('Portuguese National Emergency Authority', 'Disaster Response', 'Lisbon', ST_SetSRID(ST_MakePoint(-9.1393, 38.7223), 4326)),
    ('Romanian General Inspectorate for Emergency Situations', 'Disaster Response', 'Bucharest', ST_SetSRID(ST_MakePoint(26.1025, 44.4268), 4326)),
    ('Slovak Fire and Rescue Corps', 'Disaster Response', 'Bratislava', ST_SetSRID(ST_MakePoint(17.1076, 48.1486), 4326)),
    ('Slovenian Civil Protection', 'Disaster Response', 'Ljubljana', ST_SetSRID(ST_MakePoint(14.5058, 46.0569), 4326)),
    ('Spanish Directorate General for Civil Protection', 'Disaster Response', 'Madrid', ST_SetSRID(ST_MakePoint(-3.7038, 40.4168), 4326)),
    ('Swedish Civil Contingencies Agency', 'Disaster Response', 'Stockholm', ST_SetSRID(ST_MakePoint(18.0686, 59.3293), 4326))
ON CONFLICT DO NOTHING;
