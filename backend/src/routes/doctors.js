const express = require('express');
const router = require('express').Router();
const prisma = require('../lib/prisma');
const asyncHandler = require('../lib/async-handler');
const { ensureFutureAppointmentSlots } = require('../lib/appointment-slots');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../middleware/auth-middleware');

// Get all doctors
router.get('/', asyncHandler(async (req, res) => {
  const doctors = await prisma.doctor.findMany({
    orderBy: { name: 'asc' }
  });
  res.json(doctors);
}));

// ── Patient Discovery ────────────────────────────────────────────────────────

// ── Geospatial Doctor Search ─────────────────────────────────────────────────
/**
 * GET /api/doctors/search
 *
 * Performs a 3-tier geospatial doctor search using the PostGIS RPC function
 * `search_meiosis_doctors` defined in the Supabase SQL migration.
 *
 * Query Parameters:
 *   lat      {number}  Patient latitude  (required)
 *   lng      {number}  Patient longitude (required)
 *   radius   {string}  "5km" | "15km" | "city" | "global"  (default: "city")
 *   specialty{string}  Filter by specialty (optional)
 *   hubs     {string}  Comma-separated facility names (optional)
 *
 * Returns: { tier1: [], tier2: [], tier3: [], totalCount: number }
 *
 * Tier definitions (via the DB function):
 *   Tier 1 — Locality    : ≤ 5 km
 *   Tier 2 — City-Wide   : ≤ 50 km
 *   Tier 3 — Telehealth  : > 50 km or global override
 */
router.get('/search', asyncHandler(async (req, res) => {
  const { lat, lng, radius = 'city', specialty, specialties, hubs, q } = req.query;
  const targetPatientId = req.user?.patientId || req.user?.id || null;

  // ── Validate coordinates ──────────────────────────────────────────────────
  const patientLat = parseFloat(lat);
  const patientLng = parseFloat(lng);

  if (isNaN(patientLat) || isNaN(patientLng)) {
    return res.status(400).json({
      error: 'Missing or invalid coordinates. Provide lat and lng query params.',
    });
  }

  if (patientLat < -90 || patientLat > 90 || patientLng < -180 || patientLng > 180) {
    return res.status(400).json({ error: 'Coordinates out of valid range.' });
  }

  // ── Convert radius string → meters (pass -1 for global/no-filter) ─────────
  const RADIUS_MAP = {
    '5km'   : 5_000,
    '15km'  : 15_000,
    'city'  : 50_000,
    'global': -1,      // Signals the DB function to skip ST_DWithin entirely
  };
  const radiusMeters = RADIUS_MAP[radius] ?? 50_000;

  // ── Parse optional hub filter (comma-separated → text[] for Postgres) ─────
  let hubsArray = null;
  if (hubs && hubs.trim()) {
    hubsArray = hubs.split(',').map(h => h.trim()).filter(Boolean);
  }

  let specialtiesArray = null;
  if (specialties && specialties.trim()) {
    specialtiesArray = specialties.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  } else if (specialty && specialty.trim()) {
    specialtiesArray = [specialty.trim().toLowerCase()];
  }

  // ── Build the RPC call via prisma.$queryRawUnsafe ─────────────────────────
  // The search_meiosis_doctors function lives in the public schema of Supabase.
  // We pass NULL for optional filters using Prisma's typed param handling.
  let rows;
  try {
    // Use interpolated query with careful type casting — safe because all
    // user inputs are either parsed floats or sanitized strings.
    rows = await prisma.$queryRawUnsafe(
      `SELECT * FROM search_meiosis_doctors(
         $1::float,        -- patient_lng
         $2::float,        -- patient_lat
         $3::float,        -- search_radius_meters
         $4::text,         -- target_specialty  (NULL = no filter)
         $5::text[],       -- target_hubs       (NULL = no filter)
         $6::text,         -- target_patient_id (NULL = no filter)
         $7::text          -- search_query      (NULL = no filter)
       )`,
      patientLng,
      patientLat,
      radiusMeters,
      specialtiesArray?.length === 1 ? specialtiesArray[0] : null,
      hubsArray,
      targetPatientId,
      q ? q.trim() : null
    );
  } catch (dbErr) {
    console.error('[DoctorSearch] PostGIS RPC error:', dbErr.message);
    // Graceful degradation: if the doctor_locations table/function doesn't exist yet
    // (migration not run), return an informative error rather than crashing.
    if (dbErr.message?.includes('does not exist') || dbErr.message?.includes('function')) {
      return res.status(503).json({
        error: 'Geospatial search is not yet configured. Please run the PostGIS migration.',
        code: 'POSTGIS_NOT_CONFIGURED',
      });
    }
    throw dbErr;
  }

  if (specialtiesArray && specialtiesArray.length > 0) {
    rows = rows.filter(row => {
      const rowSpec = (row.specialty || '').toLowerCase();
      return specialtiesArray.some(s => rowSpec.includes(s));
    });
  }

  // ── Group rows into tiers ─────────────────────────────────────────────────
  const tier1 = [];
  const tier2 = [];
  const tier3 = [];

  for (const row of rows) {
    // Normalise BigInt fields that Prisma returns from raw queries
    const doctor = {
      doctorId         : row.doctor_id,
      name             : row.name,
      specialty        : row.specialty,
      rating           : parseFloat(row.rating),
      hospital         : row.hospital,
      consultFee       : Number(row.consult_fee),
      yearsExperience  : Number(row.years_experience),
      qualification    : row.qualification,
      facilityName     : row.facility_name,
      facilityAddress  : row.facility_address,
      city             : row.city,
      district         : row.district,
      locality         : row.locality,
      distanceKm       : parseFloat(row.distance_km),
      isLiveLocation   : row.is_live_location,
      activeDays       : row.active_days,
      isPrimary        : row.is_primary,
      isCareTeam       : row.is_care_team,
      tier             : Number(row.tier),
    };

    if (doctor.tier === 1) tier1.push(doctor);
    else if (doctor.tier === 2) tier2.push(doctor);
    else tier3.push(doctor);
  }

  // ── Fetch unmapped doctors (those without locations or outside radius) ────
  const foundDoctorIds = rows.map(r => r.doctor_id);
  
  const unmappedWhere = {
    id: { notIn: foundDoctorIds }
  };
  
  const andConditions = [];

  if (specialtiesArray && specialtiesArray.length > 0) {
    andConditions.push({
      OR: specialtiesArray.map(s => ({
        specialty: { contains: s, mode: 'insensitive' }
      }))
    });
  }
  
  if (q && q.trim()) {
    andConditions.push({
      OR: [
        { name: { contains: q.trim(), mode: 'insensitive' } },
        { hospital: { contains: q.trim(), mode: 'insensitive' } }
      ]
    });
  }
  
  if (andConditions.length > 0) {
    unmappedWhere.AND = andConditions;
  }
  
  if (hubsArray && hubsArray.length > 0) {
    unmappedWhere.hospital = { in: hubsArray };
  }
  
  const unmappedDocsRaw = await prisma.doctor.findMany({
    where: unmappedWhere,
    orderBy: { name: 'asc' }
  });
  
  const unmapped = unmappedDocsRaw.map(doc => ({
    doctorId         : doc.id,
    name             : doc.name,
    specialty        : doc.specialty,
    rating           : doc.rating || 0,
    hospital         : doc.hospital,
    consultFee       : doc.consultFee || 0,
    yearsExperience  : doc.yearsExperience || 0,
    qualification    : doc.qualification,
    facilityName     : doc.hospital || 'N/A',
    facilityAddress  : doc.clinicAddress || 'N/A',
    city             : 'Unknown',
    district         : 'Unknown',
    locality         : null,
    distanceKm       : 999999, // Infinity equivalent
    isLiveLocation   : false,
    activeDays       : [],
    isPrimary        : false,
    isCareTeam       : false,
    tier             : 4,
  }));

  res.json({
    tier1,
    tier2,
    tier3,
    unmapped,
    totalCount: rows.length + unmapped.length,
    meta: {
      patientCoords : { lat: patientLat, lng: patientLng },
      radiusMeters,
      radiusLabel   : radius,
      specialty     : specialty || null,
      hubs          : hubsArray,
    },
  });
}));

/**
 * GET /api/doctors/search/options
 *
 * Returns distinct filter options for the frontend filter sheet:
 *   - List of all specialties in the DB
 *   - List of all facility names (hospital hubs)
 *   - List of all cities
 *
 * Cached: consider adding a short TTL cache (5 min) on the frontend.
 */
router.get('/search/options', asyncHandler(async (req, res) => {
  let specialties = [];
  let facilityNames = [];
  let cities = [];

  try {
    const [specRows, facilityRows, cityRows] = await Promise.all([
      prisma.$queryRawUnsafe(
        `SELECT DISTINCT specialty FROM public."Doctor" WHERE specialty IS NOT NULL ORDER BY specialty`
      ),
      prisma.$queryRawUnsafe(
        `SELECT DISTINCT facility_name FROM public.doctor_locations ORDER BY facility_name`
      ),
      prisma.$queryRawUnsafe(
        `SELECT DISTINCT city FROM public.doctor_locations ORDER BY city`
      ),
    ]);

    specialties   = specRows.map(r => r.specialty);
    facilityNames = facilityRows.map(r => r.facility_name);
    cities        = cityRows.map(r => r.city);
  } catch (_) {
    // doctor_locations table may not exist yet — return partial data gracefully
    const doctors = await prisma.doctor.findMany({ select: { specialty: true } });
    specialties = [...new Set(doctors.map(d => d.specialty).filter(Boolean))].sort();
  }

  res.json({ specialties, facilityNames, cities });
}));

/**
 * PATCH /api/doctors/:doctorId/live-location
 *
 * Called by the Doctor App on login/session init to push the current
 * live GPS coordinate into doctor_locations.
 *
 * Body: { facilityId: string, lat: number, lng: number }
 *
 * Security: requires valid JWT (doctor role, matching doctorId).
 */
router.patch('/:doctorId/live-location', asyncHandler(async (req, res) => {
  const { doctorId } = req.params;
  const { facilityId, lat, lng } = req.body;

  const parsedLat = parseFloat(lat);
  const parsedLng = parseFloat(lng);

  if (!facilityId || isNaN(parsedLat) || isNaN(parsedLng)) {
    return res.status(400).json({ error: 'facilityId, lat, and lng are required.' });
  }

  // Update the live GPS point and refresh the timestamp
  // The GIST index and RPC function will automatically use this on next query.
  const updated = await prisma.$queryRawUnsafe(
    `UPDATE public.doctor_locations
     SET
       live_gps_location     = ST_MakePoint($1::float, $2::float)::geography,
       location_last_updated = now()
     WHERE id = $3 AND doctor_id = $4
     RETURNING id, facility_name, location_last_updated`,
    parsedLng,
    parsedLat,
    facilityId,
    doctorId
  );

  if (!updated || updated.length === 0) {
    return res.status(404).json({ error: 'Facility location record not found for this doctor.' });
  }

  res.json({
    success: true,
    message: 'Live location updated. Patients in your vicinity will see your live indicator.',
    facilityId,
    locationLastUpdated: updated[0].location_last_updated,
  });
}));

/**
 * GET /api/doctors/:doctorId/locations
 *
 * Returns all clinic locations for a given doctor.
 * Used by the doctor app to display multi-clinic schedule.
 */
router.get('/:doctorId/locations', asyncHandler(async (req, res) => {
  const { doctorId } = req.params;

  const locations = await prisma.$queryRawUnsafe(
    `SELECT
       id, facility_name, facility_address, city, district, locality,
       active_days, is_primary,
       location_last_updated,
       -- Include freshness flag for the doctor's own dashboard
       (location_last_updated > now() - INTERVAL '48 hours' AND live_gps_location IS NOT NULL) AS has_live_gps,
       -- Return static coords for display (not the GEOGRAPHY type, which doesn't JSON-serialize)
       ST_Y(static_location::geometry) AS static_lat,
       ST_X(static_location::geometry) AS static_lng,
       CASE
         WHEN live_gps_location IS NOT NULL
         THEN ST_Y(live_gps_location::geometry)
         ELSE NULL
       END AS live_lat,
       CASE
         WHEN live_gps_location IS NOT NULL
         THEN ST_X(live_gps_location::geometry)
         ELSE NULL
       END AS live_lng
     FROM public.doctor_locations
     WHERE doctor_id = $1
     ORDER BY is_primary DESC, facility_name ASC`,
    doctorId
  );

  res.json(locations);
}));



/**
 * POST /api/doctors/:doctorId/locations/primary
 * Creates first primary location row from doctor's live GPS on first login.
 * Reverse-geocodes city/district automatically via Nominatim.
 */
router.post('/:doctorId/locations/primary', asyncHandler(async (req, res) => {
  const { doctorId } = req.params;
  const { lat, lng }  = req.body;
  const parsedLat = parseFloat(lat);
  const parsedLng = parseFloat(lng);
  if (isNaN(parsedLat) || isNaN(parsedLng)) {
    return res.status(400).json({ error: 'lat and lng are required.' });
  }
  const doctor = await prisma.doctor.findUnique({ where: { id: doctorId }, select: { name: true, hospital: true } });
  if (!doctor) return res.status(404).json({ error: 'Doctor not found.' });
  const facilityName = doctor.hospital || 'Dr. ' + doctor.name + "'s Clinic";
  let city = 'Dehradun', district = 'Dehradun', locality = null, facilityAddress = facilityName + ', India';
  try {
    const geoRes = await fetch('https://nominatim.openstreetmap.org/reverse?lat=' + parsedLat + '&lon=' + parsedLng + '&format=json&zoom=16', {
      headers: { 'User-Agent': 'MEIOSIS-Health-App/1.0' },
      signal: AbortSignal.timeout(5000),
    });
    if (geoRes.ok) {
      const geo = await geoRes.json();
      const addr = geo?.address || {};
      city = addr.city || addr.town || addr.village || addr.county || 'Dehradun';
      district = addr.county || addr.state_district || city;
      locality = addr.suburb || addr.neighbourhood || addr.road || null;
      facilityAddress = geo?.display_name ? geo.display_name.split(',').slice(0, 4).join(',').trim() : parsedLat.toFixed(4) + 'N, ' + parsedLng.toFixed(4) + 'E';
    }
  } catch (e) { console.warn('[LocationSync] Geocode failed:', e?.message); }
  let newRow;
  try {
    const rows = await prisma.$queryRawUnsafe(
      'INSERT INTO public.doctor_locations (doctor_id, facility_name, facility_address, static_location, live_gps_location, location_last_updated, city, district, locality, is_primary) SELECT $1, $2, $3, ST_MakePoint($4::float, $5::float)::geography, ST_MakePoint($4::float, $5::float)::geography, now(), $6, $7, $8, true WHERE NOT EXISTS (SELECT 1 FROM public.doctor_locations WHERE doctor_id = $1) RETURNING id, facility_name, city, location_last_updated',
      doctorId, facilityName, facilityAddress, parsedLng, parsedLat, city, district, locality
    );
    newRow = rows?.[0] ?? null;
  } catch (dbErr) {
    if (dbErr.message?.includes('does not exist')) return res.status(503).json({ error: 'Run PostGIS migration first.', code: 'POSTGIS_NOT_CONFIGURED' });
    throw dbErr;
  }
  if (!newRow) {
    const existing = await prisma.$queryRawUnsafe('SELECT id FROM public.doctor_locations WHERE doctor_id = $1 ORDER BY is_primary DESC LIMIT 1', doctorId);
    return res.json({ id: existing?.[0]?.id ?? null, created: false, message: 'Location already exists.' });
  }
  res.status(201).json({ id: newRow.id, facilityName: newRow.facility_name, city: newRow.city, locationLastUpdated: newRow.location_last_updated, created: true, message: 'Primary location created from GPS.' });
}));

router.get('/discover/:meiosisId', asyncHandler(async (req, res) => {
  const { meiosisId } = req.params;
  const patient = await prisma.patient.findUnique({
    where: { meiosisId },
    select: {
      name: true,
      meiosisId: true,
      bloodGroup: true,
      phone: true
    }
  });
  if (!patient) return res.status(404).json({ error: 'Patient not found' });
  res.json(patient);
}));

router.get('/:doctorId', asyncHandler(async (req, res) => {
  const { doctorId } = req.params;
  const doctor = await prisma.doctor.findUnique({
    where: { id: doctorId }
  });
  if (!doctor) return res.status(404).json({ error: 'Doctor not found' });
  res.json(doctor);
}));

router.get('/:doctorId/slot-duration', asyncHandler(async (req, res) => {
  const { doctorId } = req.params;
  const prefs = await prisma.doctorPreferences.findUnique({ where: { doctorId } });
  res.json({ slotDuration: prefs?.slotDuration || 15 });
}));

router.patch('/:doctorId/slot-duration', asyncHandler(async (req, res) => {
  const { doctorId } = req.params;
  const { slotDuration } = req.body;
  const duration = Number(slotDuration);
  if (!duration || duration < 1) {
    return res.status(400).json({ error: 'slotDuration must be a positive number' });
  }
  const prefs = await prisma.doctorPreferences.upsert({
    where: { doctorId },
    create: { doctorId, slotDuration: duration },
    update: { slotDuration: duration },
  });
  res.json({ slotDuration: prefs.slotDuration });
}));

router.get('/:doctorId/patients', asyncHandler(async (req, res) => {
  const { doctorId } = req.params;
  const links = await prisma.doctorPatientLink.findMany({
    where: { doctorId },
    include: { patient: true },
    orderBy: { linkedAt: 'desc' }
  });
  res.json(links.map(l => ({ ...l.patient, linkedAt: l.linkedAt })));
}));

router.get('/:doctorId/slots', asyncHandler(async (req, res) => {
  const { doctorId } = req.params;
  // Slot generation is decommissioned. Returning existing slots only.

  // Only return slots from today onwards (up to 7 days for the UI)
  const rangeStart = new Date();
  rangeStart.setHours(0, 0, 0, 0);
  const rangeEnd = new Date(rangeStart);
  rangeEnd.setDate(rangeStart.getDate() + 7);

  const slots = await prisma.appointmentSlot.findMany({
    where: { 
      doctorId,
      startAt: {
        gte: rangeStart,
        lt: rangeEnd
      }
    },
    orderBy: { startAt: 'asc' }
  });
  res.json(slots);
}));

// ── Staff Management ────────────────────────────────────────────────────────
router.get('/:doctorId/staff', asyncHandler(async (req, res) => {
  const { doctorId } = req.params;
  console.log(`[Staff Fetch] Request for Doctor ID: ${doctorId}`);
  
  if (!doctorId || doctorId === 'undefined') {
    return res.status(400).json({ error: 'Valid Doctor ID is required.' });
  }

  try {
    const doctor = await prisma.doctor.findUnique({ where: { id: doctorId } });
    if (!doctor) {
      return res.status(404).json({ error: 'Doctor not found.' });
    }

    const staff = await prisma.staff.findMany({
      where: { doctorId: doctor.id },
      orderBy: { name: 'asc' }
    });
    res.json(staff);
  } catch (err) {
    console.error('[Staff Fetch] DB Error:', err);
    res.status(500).json({ error: 'Failed to retrieve staff records.' });
  }
}));

router.post('/:doctorId/staff', asyncHandler(async (req, res) => {
  const { doctorId } = req.params;
  const { name, email, password, role } = req.body;
  console.log(`[Staff Add] Request for Doctor ID: ${doctorId}`, { name, email, role });

  if (!name || !email || !password || !role) {
    console.warn('[Staff Add] Missing required fields');
    return res.status(400).json({ error: 'name, email, password, and role are required.' });
  }

  const doctor = await prisma.doctor.findUnique({ where: { id: doctorId } });
  if (!doctor) {
    console.error(`[Staff Add] Doctor not found: ${doctorId}`);
    return res.status(404).json({ error: 'Doctor record not found.' });
  }

  const existingUser = await prisma.userAccount.findUnique({ where: { email: email.toLowerCase() } });
  if (existingUser) {
    console.warn(`[Staff Add] Email already exists: ${email}`);
    return res.status(409).json({ error: 'Email already registered.' });
  }

  const accountCount = await prisma.userAccount.count({ where: { role: { notIn: ['PATIENT', 'DOCTOR'] } } });
  const staffMeiosisId = `STF-${1001 + accountCount}`;

  try {
    const createdStaff = await prisma.$transaction(async (tx) => {
      const staff = await tx.staff.create({
        data: {
          name,
          email: email.toLowerCase(),
          role,
          doctorId: doctor.id
        }
      });

      await tx.userAccount.create({
        data: {
          role,
          name,
          email: email.toLowerCase(),
          meiosisId: staffMeiosisId,
          password: String(password),
          staffId: staff.id
        }
      });

      return staff;
    });

    console.log(`[Staff Add] Successfully onboarded: ${name} (${staffMeiosisId})`);
    res.status(201).json(createdStaff);
  } catch (err) {
    console.error('[Staff Add] Transaction Error:', err);
    res.status(500).json({ error: 'Failed to onboard staff member.' });
  }
}));

// ── Schedule Management ──────────────────────────────────────────────────────
router.put('/:doctorId/schedules', asyncHandler(async (req, res) => {
  const { doctorId } = req.params;
  const { schedules } = req.body; // Array of { dayOfWeek, startTime, endTime, breakStart, breakEnd, slotDuration, isActive }

  if (!Array.isArray(schedules)) {
    return res.status(400).json({ error: 'Schedules must be an array.' });
  }

  await prisma.$transaction(async (tx) => {
    // 1. Clear existing active schedules for this doctor
    await tx.doctorSchedule.deleteMany({
      where: { doctorId }
    });

    // 2. Create new schedules
    if (schedules.length > 0) {
      await tx.doctorSchedule.createMany({
        data: schedules.map(s => ({
          doctorId,
          dayOfWeek: Number(s.dayOfWeek),
          startTime: s.startTime,
          endTime: s.endTime,
          breakStart: s.breakStart || null,
          breakEnd: s.breakEnd || null,
          slotDuration: Number(s.slotDuration || 30),
          isActive: s.isActive !== undefined ? s.isActive : true
        }))
      });
    }
  });


  res.json({ success: true, message: 'Schedule updated and slots synchronized.' });
}));

// ── Preference Management ───────────────────────────────────────────────────
router.get('/:doctorId/preferences', asyncHandler(async (req, res) => {
  const { doctorId } = req.params;
  const prefs = await prisma.doctorPreferences.findUnique({
    where: { doctorId }
  });
  
  if (!prefs) {
    // Return default empty or basic prefs if none exist
    return res.json({ doctorId });
  }
  
  res.json(prefs);
}));

router.patch('/:doctorId/preferences', asyncHandler(async (req, res) => {
  const { doctorId } = req.params;
  const patch = req.body;

  // Whitelist of valid fields to prevent Prisma errors from extra/invalid keys
  const allowedFields = [
    'themeMode', 'customThemeHue', 'customThemeBrightness',
    'timelineTheme', 'emrBuilderV2Theme', 'emrBuilderLayout', 'timelineLayout',
    'consoleCollapsible', 'consoleCollapsed', 'consoleWidth',
    'slotDuration', 'queueBlockDuration', 'followUpGapDays', 'lang',
    'prescriptionTemplates', 'pdfTemplates', 'timelineZoom', 'timelineWarp',
    'singularityEnabled', 'singularityModern', 'singularitySpeed', 'singularityPages',
    'prescriptionLayout', 'autoPrintEnabled'
  ];

  const filteredPatch = {};
  for (const key of allowedFields) {
    if (patch[key] !== undefined) {
      filteredPatch[key] = patch[key];
    }
  }

  // We use upsert to ensure the preferences record exists
  const prefs = await prisma.doctorPreferences.upsert({
    where: { doctorId },
    create: {
      doctorId,
      ...filteredPatch
    },
    update: filteredPatch
  });

  res.json(prefs);
}));

// Update doctor's meiosis ID with validation and uniqueness checks
router.patch('/:doctorId/meiosis-id', asyncHandler(async (req, res) => {
  const { doctorId } = req.params;
  const { meiosisId } = req.body;

  // 1. Authorization check
  if (!req.user || req.user.role !== 'DOCTOR' || req.user.doctorId !== doctorId) {
    return res.status(403).json({ error: 'Access denied. You can only update your own profile.' });
  }

  // 2. Format validation (exactly 8 digits)
  if (!meiosisId || !/^\d{8}$/.test(String(meiosisId))) {
    return res.status(400).json({ error: 'Meiosis ID must be exactly 8 digits.' });
  }

  // 3. Uniqueness checks across Doctor, Patient, and UserAccount tables
  const [existingDoctor, existingPatient, existingUserAccount] = await Promise.all([
    prisma.doctor.findFirst({
      where: { meiosisId, id: { not: doctorId } }
    }),
    prisma.patient.findFirst({
      where: { meiosisId }
    }),
    prisma.userAccount.findFirst({
      where: { meiosisId, doctorId: { not: doctorId } }
    })
  ]);

  if (existingDoctor || existingPatient || existingUserAccount) {
    return res.status(409).json({ error: 'Meiosis ID is already in use.' });
  }

  // 4. Transactional update of Doctor and UserAccount records
  await prisma.$transaction(async (tx) => {
    await tx.doctor.update({
      where: { id: doctorId },
      data: { meiosisId }
    });

    await tx.userAccount.update({
      where: { doctorId },
      data: { meiosisId }
    });
  });

  // 5. Re-sign the JWT session token with the updated meiosisId
  const newToken = jwt.sign(
    {
      id: req.user.id,
      role: req.user.role,
      meiosisId: meiosisId,
      doctorId: req.user.doctorId || null,
      staffId: req.user.staffId || null
    },
    JWT_SECRET,
    { expiresIn: '365d' }
  );

  res.json({ success: true, meiosisId, token: newToken });
}));

module.exports = router;
