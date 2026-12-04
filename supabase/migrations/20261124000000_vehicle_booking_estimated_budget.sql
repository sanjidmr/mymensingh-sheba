ALTER TABLE public.vehicle_bookings
    ADD COLUMN IF NOT EXISTS estimated_budget INTEGER
        CHECK (estimated_budget IS NULL OR estimated_budget BETWEEN 1 AND 100000000);
