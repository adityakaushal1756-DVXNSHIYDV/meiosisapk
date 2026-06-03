-- ============================================================
-- MEIOSIS — Doctor Location & Geospatial Search Migration
-- Run once in: Supabase Dashboard → SQL Editor → New Query
--
-- FIX NOTES:
--   • PostgreSQL GIST indexes CANNOT use CASE expressions.
--     Two separate GIST indexes (one per column) are used instead.
--     The query planner uses both automatically.
--   • The RPC WHERE clause is rewritten with explicit OR branches
--     so each branch hits its own spatial index (index-sargable).
--   • Patient coordinates (patient_lng, patient_lat) are passed in
--     at query-time from the patient's device GPS via the Node.js API.
-- ============================================================

-- ==========================================
-- 1. GEOSPATIAL EXTENSION
-- ==========================================
CREATE EXTENSION IF NOT EXISTS postgis;

-- ==========================================
-- 2. DOCTOR LOCATIONS TABLE
-- One row per doctor per clinic/facility.
-- A doctor with two clinics has two rows.
-- ==========================================
CREATE TABLE IF NOT EXISTS public.doctor_locations (
  id                    UUID                   PRIMARY KEY DEFAULT gen_random_uuid(),
  -- References the Prisma-managed Doctor table (TEXT primary key)
  doctor_id             TEXT                   NOT NULL REFERENCES public."Doctor"(id) ON DELETE CASCADE,
  facility_name         TEXT                   NOT NULL,   -- e.g. "Apollo Hospital Dehradun"
  facility_address      TEXT                   NOT NULL,   -- Full street address for display
  -- Static registered address (permanent — never null)
  static_location       GEOGRAPHY(Point, 4326) NOT NULL,
  -- Live GPS from doctor's phone (null until doctor logs in & grants permission)
  live_gps_location     GEOGRAPHY(Point, 4326),
  -- When live GPS was last updated. NULL = never pushed.
  -- 48h freshness rule: if now() - location_last_updated > 48h → use static_location
  location_last_updated TIMESTAMP WITH TIME ZONE,
  -- Regional text fields for non-spatial filtering
  city                  TEXT                   NOT NULL,
  district              TEXT                   NOT NULL,
  locality              TEXT,
  -- Multi-clinic day routing: [1,3,5] = active here Mon/Wed/Fri (ISO weekday, 1=Mon)
  -- NULL or empty = "always active here" (primary clinic)
  active_days           INT[],
  is_primary            BOOLEAN                DEFAULT false,
  created_at            TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  updated_at            TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

-- ==========================================
-- 3. PERFORMANCE INDEXING
-- ==========================================

-- GIST index on static_location — always populated, used when GPS is stale/null
CREATE INDEX IF NOT EXISTS idx_dl_static_geo
  ON public.doctor_locations USING GIST (static_location);

-- GIST index on live_gps_location — partial index, only rows that HAVE a live point
-- This keeps the index small and fast (skips all NULL rows)
CREATE INDEX IF NOT EXISTS idx_dl_live_geo
  ON public.doctor_locations USING GIST (live_gps_location)
  WHERE live_gps_location IS NOT NULL;

-- Composite index for city/district text filtering
CREATE INDEX IF NOT EXISTS idx_dl_city_district
  ON public.doctor_locations (city, district);

-- Doctor lookup index (for /doctors/:id/locations endpoint)
CREATE INDEX IF NOT EXISTS idx_dl_doctor_id
  ON public.doctor_locations (doctor_id);

-- Primary clinic lookup (for fallback resolution)
CREATE INDEX IF NOT EXISTS idx_dl_primary
  ON public.doctor_locations (doctor_id, is_primary);

-- Freshness-aware index: quickly find doctors with fresh GPS
-- Used by the "Live Location" badge query
CREATE INDEX IF NOT EXISTS idx_dl_freshness
  ON public.doctor_locations (location_last_updated)
  WHERE live_gps_location IS NOT NULL;

-- ==========================================
-- 4. AUTO-UPDATE updated_at TRIGGER
-- ==========================================
CREATE OR REPLACE FUNCTION update_doctor_locations_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_doctor_locations_updated_at ON public.doctor_locations;
CREATE TRIGGER trg_doctor_locations_updated_at
  BEFORE UPDATE ON public.doctor_locations
  FOR EACH ROW EXECUTE FUNCTION update_doctor_locations_timestamp();

-- ==========================================
-- 5. HELPER: RESOLVE EFFECTIVE DOCTOR COORDINATE
--
-- Returns the coordinate to use for a given doctor_locations row:
--   → live_gps_location  if it exists AND was updated within 48 hours
--   → static_location    otherwise (registered facility address)
--
-- This encapsulates the 48h freshness rule in one place.
-- ==========================================
CREATE OR REPLACE FUNCTION resolve_doctor_coord(
  p_live_gps          GEOGRAPHY,
  p_static            GEOGRAPHY,
  p_last_updated      TIMESTAMP WITH TIME ZONE
)
RETURNS GEOGRAPHY
LANGUAGE sql
IMMUTABLE PARALLEL SAFE
AS $$
  SELECT CASE
    WHEN p_live_gps IS NOT NULL
     AND p_last_updated IS NOT NULL
     AND p_last_updated > now() - INTERVAL '48 hours'
    THEN p_live_gps
    ELSE p_static
  END;
$$;

-- ==========================================
-- 6. MAIN SEARCH RPC FUNCTION
--
-- HOW PATIENT LOCATION WORKS:
--   The patient's device GPS (lat/lng) is captured by navigator.geolocation
--   in the patient-frontend (DoctorListPage.tsx) and sent to the Node.js API
--   as query parameters (?lat=X&lng=Y). The API then calls this function,
--   passing those coordinates as patient_lat / patient_lng below.
--   PostGIS uses them as the origin point for all ST_Distance / ST_DWithin
--   calculations — effectively measuring distance from the patient to
--   each doctor's resolved coordinate.
--
-- TIERS (based on distance from patient):
--   Tier 1 — Locality     ≤  5 km
--   Tier 2 — City-Wide    ≤ 50 km
--   Tier 3 — Telehealth   > 50 km  OR  global search override (radius = -1)
--
-- SORT:  (distance_km × 0.6) + (rating × −0.4)
--   → Nearest AND highest-rated doctors surface first within each tier.
--
-- FRESHNESS:
--   resolve_doctor_coord() applies the 48h rule per row.
--   The WHERE clause uses explicit OR branches (not CASE) so PostgreSQL
--   can use the spatial indexes on each branch separately.
-- ==========================================
DROP FUNCTION IF EXISTS search_meiosis_doctors(FLOAT, FLOAT, FLOAT, TEXT, TEXT[]);
DROP FUNCTION IF EXISTS search_meiosis_doctors(FLOAT, FLOAT, FLOAT, TEXT, TEXT[], TEXT, TEXT);
CREATE OR REPLACE FUNCTION search_meiosis_doctors(
  patient_lng          FLOAT,            -- Patient's longitude (from device GPS)
  patient_lat          FLOAT,            -- Patient's latitude  (from device GPS)
  search_radius_meters FLOAT,            -- Metres. Pass -1 for global (no geo filter)
  target_specialty     TEXT    DEFAULT NULL,   -- Filter: specialty string or NULL
  target_hubs          TEXT[]  DEFAULT NULL,   -- Filter: facility name array or NULL
  target_patient_id    TEXT    DEFAULT NULL,   -- Patient ID for care team check
  search_query         TEXT    DEFAULT NULL    -- Search filter
)
RETURNS TABLE (
  doctor_id            TEXT,
  name                 TEXT,
  specialty            TEXT,
  rating               DOUBLE PRECISION,
  hospital             TEXT,
  consult_fee          INT,
  years_experience     INT,
  qualification        TEXT,
  facility_name        TEXT,
  facility_address     TEXT,
  city                 TEXT,
  district             TEXT,
  locality             TEXT,
  distance_km          FLOAT,
  is_live_location     BOOLEAN,
  tier                 INT,
  active_days          INT[],
  is_primary           BOOLEAN,
  is_care_team         BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  is_global        BOOLEAN := (search_radius_meters <= 0);
  patient_point    GEOGRAPHY := ST_MakePoint(patient_lng, patient_lat)::geography;
  freshness_cutoff TIMESTAMP WITH TIME ZONE := now() - INTERVAL '48 hours';
BEGIN
  RETURN QUERY
  WITH
  -- ── CTE: compute resolved coordinate + freshness once per row ─────────────
  resolved AS (
    SELECT
      dl.*,
      -- True effective coordinate (the one we measure distance from)
      resolve_doctor_coord(
        dl.live_gps_location,
        dl.static_location,
        dl.location_last_updated
      ) AS effective_coord,
      -- Live badge flag
      (
        dl.live_gps_location IS NOT NULL
        AND dl.location_last_updated IS NOT NULL
        AND dl.location_last_updated > freshness_cutoff
      ) AS has_live_gps
    FROM public.doctor_locations dl
    WHERE
      -- ── Geo filter ─────────────────────────────────────────────────────────
      -- Split into two explicit OR branches so each can hit its own GIST index.
      -- Branch A: doctor has a FRESH live GPS point → use live index
      -- Branch B: GPS is stale or absent → use static index
      is_global
      OR (
        -- Branch A: fresh live GPS
        dl.live_gps_location IS NOT NULL
        AND dl.location_last_updated IS NOT NULL
        AND dl.location_last_updated > freshness_cutoff
        AND ST_DWithin(dl.live_gps_location, patient_point, search_radius_meters)
      )
      OR (
        -- Branch B: stale GPS or GPS never set — fall back to static address
        (
          dl.live_gps_location IS NULL
          OR dl.location_last_updated IS NULL
          OR dl.location_last_updated <= freshness_cutoff
        )
        AND ST_DWithin(dl.static_location, patient_point, search_radius_meters)
      )
  )
  -- ── Main SELECT: join with Doctor, compute distance + tier ─────────────────
  SELECT
    d.id                                          AS doctor_id,
    d.name,
    d.specialty,
    d.rating,
    d.hospital,
    d."consultFee"                                AS consult_fee,
    d."yearsExperience"                           AS years_experience,
    d.qualification,
    r.facility_name,
    r.facility_address,
    r.city,
    r.district,
    r.locality,

    -- ── Distance from patient to this doctor's effective coordinate ──────────
    ROUND(
      (ST_Distance(r.effective_coord, patient_point) / 1000.0)::numeric,
    2)::float AS distance_km,

    r.has_live_gps AS is_live_location,

    -- ── Tier: based on distance from patient ─────────────────────────────────
    CASE
      WHEN ST_Distance(r.effective_coord, patient_point) <=  5000 THEN 1  -- Locality   ≤ 5 km
      WHEN ST_Distance(r.effective_coord, patient_point) <= 50000 THEN 2  -- City-wide  ≤ 50 km
      ELSE 3                                                               -- Telehealth > 50 km
    END AS tier,

    r.active_days,
    r.is_primary,
    (dpl.id IS NOT NULL) AS is_care_team

  FROM resolved r
  JOIN public."Doctor" d ON r.doctor_id = d.id
  LEFT JOIN public.doctor_patient_links dpl ON dpl.doctor_id = d.id AND dpl.patient_id = target_patient_id

  WHERE
    -- Specialty filter (case-insensitive, NULL = no filter)
    (target_specialty IS NULL OR d.specialty ILIKE target_specialty)
    -- Hospital hub filter (NULL = no filter)
    AND (target_hubs IS NULL OR r.facility_name = ANY(target_hubs))
    -- Search filter (case-insensitive)
    AND (
      search_query IS NULL OR
      d.name ILIKE '%' || search_query || '%' OR
      r.facility_name ILIKE '%' || search_query || '%'
    )

  ORDER BY
    -- Strictly sort by care team status first, then by distance ascending
    (dpl.id IS NOT NULL) DESC,
    ST_Distance(r.effective_coord, patient_point) ASC;

END;
$$;

-- ==========================================
-- 7. ROW LEVEL SECURITY
-- ==========================================
ALTER TABLE public.doctor_locations ENABLE ROW LEVEL SECURITY;

-- Anyone can READ location data (patients, anonymous users via RPC)
DROP POLICY IF EXISTS "Public read doctor_locations" ON public.doctor_locations;
CREATE POLICY "Public read doctor_locations"
  ON public.doctor_locations FOR SELECT
  USING (true);

-- Only the service role (backend Node.js API using service key) can write
DROP POLICY IF EXISTS "Service role manage doctor_locations" ON public.doctor_locations;
CREATE POLICY "Service role manage doctor_locations"
  ON public.doctor_locations FOR ALL
  USING (auth.role() = 'service_role');

-- ==========================================
-- VERIFICATION — uncomment and run after migration:
-- ==========================================
-- SELECT postgis_version();
-- SELECT COUNT(*) FROM public.doctor_locations;
-- Test with Dehradun city centre coords:
-- SELECT doctor_id, name, distance_km, tier, is_live_location
--   FROM search_meiosis_doctors(78.0322, 30.3165, 50000);
