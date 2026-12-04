-- Keep old/unclassified events in site_events and surface their count through
-- the traffic-quality panel, but do not mix them into visitor-classified
-- analytics. Only server-classified customer and guest events enter rollups.
CREATE OR REPLACE VIEW public.site_events_eligible
WITH (security_barrier = TRUE)
AS
SELECT *
FROM public.site_events
WHERE traffic_class IN ('guest', 'authenticated');

REVOKE ALL ON public.site_events_eligible FROM PUBLIC, anon, authenticated;
