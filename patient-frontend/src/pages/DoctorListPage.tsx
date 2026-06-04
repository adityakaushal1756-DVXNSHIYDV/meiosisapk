/**
 * DoctorListPage.tsx
 *
 * Full doctor discovery experience for MEIOSIS patients.
 *
 * Architecture:
 *   - useDoctorSearch hook: manages geolocation, filter state, API calls
 *   - 3-tier tiered result display (Locality / City-Wide / Global)
 *   - DoctorCard: rich card with distance, rating, live/static badge, next slot
 *   - FilterButton: top-right trigger with active filter count badge
 *   - FilterBottomSheet: gesture-responsive filter overlay
 *
 * Geo UX (Patient):
 *   - Triggers navigator.geolocation with a context banner on page load
 *   - Falls back to Dehradun city center (30.3165, 78.0322) if denied
 *   - Offers manual city input as a secondary fallback
 */

import {
  useState, useEffect, useCallback, useRef, useMemo
} from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft, SlidersHorizontal, MapPin, Star,
  Navigation2, Wifi, Building2, ChevronRight,
  AlertCircle, Loader2, UserCircle2, Clock,
  LocateFixed, Pencil, Search, Diamond
} from 'lucide-react';
import {
  FilterBottomSheet,
  type FilterState,
  type RadiusOption,
} from '../components/booking/FilterBottomSheet';
import { apiUrl, getAuthHeader } from '../lib/api';

// ── Types ─────────────────────────────────────────────────────────────────────

interface DoctorResult {
  doctorId        : string;
  name            : string;
  specialty       : string;
  rating          : number;
  hospital        : string;
  consultFee      : number;
  yearsExperience : number;
  qualification   : string | null;
  facilityName    : string;
  facilityAddress : string;
  city            : string;
  district        : string;
  locality        : string | null;
  distanceKm      : number;
  isLiveLocation  : boolean;
  activeDays      : number[] | null;
  isPrimary       : boolean;
  tier            : 1 | 2 | 3;
  isCareTeam?     : boolean;
}

interface SearchResult {
  tier1      : DoctorResult[];
  tier2      : DoctorResult[];
  tier3      : DoctorResult[];
  unmapped   : DoctorResult[];
  totalCount : number;
  meta?      : object;
}

interface GeoState {
  lat     : number | null;
  lng     : number | null;
  status  : 'idle' | 'requesting' | 'granted' | 'denied' | 'fallback';
  cityName: string;
}

interface DoctorListPageProps {
  onBack: () => void;
  onSelectDoctor?: (doctorId: string) => void;
}

// ── Constants ─────────────────────────────────────────────────────────────────

/** Dehradun city center — default fallback when GPS is denied */
const FALLBACK_COORDS = { lat: 30.3165, lng: 78.0322, cityName: 'Dehradun' };

const GEO_TIMEOUT_MS   = 8_000;
const GEO_MAX_AGE_MS   = 120_000; // Accept cached position up to 2 min old

const DAY_NAMES = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Tier metadata for section headers */
const TIER_META = {
  1: { label: 'Nearby',            sublabel: 'Within your locality',    color: 'text-neon'     },
  2: { label: 'In Your City',      sublabel: 'City-wide results',        color: 'text-sky'      },
  3: { label: 'Telehealth & Beyond', sublabel: 'Remote consultation available', color: 'text-amber-400' },
} as const;

// ── Haversine (client-side fallback for live count preview) ───────────────────
function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R  = 6371;
  const dL = ((lat2 - lat1) * Math.PI) / 180;
  const dG = ((lng2 - lng1) * Math.PI) / 180;
  const a  =
    Math.sin(dL / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
    Math.cos((lat2 * Math.PI) / 180) *
    Math.sin(dG / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// ── Sub-components ────────────────────────────────────────────────────────────

function DoctorCard({
  doctor,
  index,
  onClick,
}: {
  doctor: DoctorResult;
  index : number;
  onClick?: () => void;
}) {
  const activeDayLabels = useMemo(() => {
    if (!doctor.activeDays || doctor.activeDays.length === 0) return null;
    return doctor.activeDays.map(d => DAY_NAMES[d] || '').filter(Boolean).join(', ');
  }, [doctor.activeDays]);

  const distanceLabel = doctor.distanceKm >= 999999 
    ? null
    : doctor.distanceKm < 1
      ? `${Math.round(doctor.distanceKm * 1000)} m`
      : `${doctor.distanceKm.toFixed(1)} km`;

  return (
    <motion.div
      className={`doctor-card ${onClick ? 'cursor-pointer hover:bg-white/5 active:scale-[0.98] transition-all' : ''}`}
      onClick={onClick}
      initial={{ opacity: 0, x: 30 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ 
        duration: 0.3, 
        ease: "easeOut",
        delay: Math.min(index, 12) * 0.05
      }}
    >
      {/* Avatar */}
      <div className="doctor-card-avatar">
        <UserCircle2 className="w-8 h-8 text-white/20" />
        {/* Live GPS indicator dot */}
        {doctor.isLiveLocation && (
          <span
            className="doctor-live-dot"
            title="Live location active"
          />
        )}
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2 mb-0.5">
          <h3 className="text-white font-semibold text-[15px] leading-tight truncate flex items-center gap-1.5">
            {doctor.name}
            {doctor.isCareTeam && (
              <Diamond className="w-3.5 h-3.5 text-neon fill-neon flex-shrink-0" />
            )}
          </h3>
          {/* Distance badge */}
          {distanceLabel && (
            <span className="doctor-distance-badge flex-shrink-0">
              <Navigation2 className="w-2.5 h-2.5 fill-current" />
              {distanceLabel}
            </span>
          )}
        </div>

        <p className="text-neon text-xs font-medium mb-1.5">{doctor.specialty}</p>

        <div className="flex items-center gap-3 text-[11px] text-white/45 flex-wrap">
          {/* Hospital */}
          {(doctor.tier as number) !== 4 && (
            <span className="flex items-center gap-1">
              <Building2 className="w-3 h-3 flex-shrink-0" />
              <span className="truncate max-w-[120px]">{doctor.facilityName}</span>
            </span>
          )}

          {/* Rating */}
          <span className="flex items-center gap-0.5">
            <Star className="w-3 h-3 text-amber-400 fill-amber-400" />
            <span className="text-amber-300 font-medium">{doctor.rating.toFixed(1)}</span>
          </span>

          {/* Consult fee */}
          {doctor.consultFee > 0 && (
            <span className="text-white/35">₹{doctor.consultFee.toLocaleString()}</span>
          )}
        </div>

        {/* Active days / live badge row */}
        <div className="flex items-center gap-2 mt-1.5 flex-wrap">
          {activeDayLabels && (
            <span className="flex items-center gap-1 text-[10px] text-white/30">
              <Clock className="w-2.5 h-2.5" />
              {activeDayLabels}
            </span>
          )}
          {doctor.isLiveLocation && (
            <span className="flex items-center gap-1 text-[10px] text-emerald-400 font-medium">
              <Wifi className="w-2.5 h-2.5" />
              Live location
            </span>
          )}
          {doctor.locality && (doctor.tier as number) !== 4 && (
            <span className="flex items-center gap-1 text-[10px] text-white/25">
              <MapPin className="w-2.5 h-2.5" />
              {doctor.locality}
            </span>
          )}
        </div>
      </div>

      <ChevronRight className="w-4 h-4 text-white/20 flex-shrink-0 self-center ml-1" />
    </motion.div>
  );
}

/** Tier section header */
function TierHeader({
  tier,
  count,
}: {
  tier : 1 | 2 | 3;
  count: number;
}) {
  const meta = TIER_META[tier];
  return (
    <div className="doctor-tier-header">
      <div className="flex-1">
        <span className={`text-xs font-bold uppercase tracking-widest ${meta.color}`}>
          {meta.label}
        </span>
        <span className="text-white/25 text-[10px] ml-2">{meta.sublabel}</span>
      </div>
      <span className="doctor-tier-count">{count}</span>
    </div>
  );
}

/** Geolocation permission / context banner */
function GeoBanner({
  geoState,
  onAllow,
  onUseCityCenter,
  onManualInput,
}: {
  geoState       : GeoState;
  onAllow        : () => void;
  onUseCityCenter: () => void;
  onManualInput  : () => void;
}) {
  if (geoState.status === 'granted' || geoState.status === 'fallback') return null;

  return (
    <motion.div
      className="geo-banner"
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
    >
      <div className="flex gap-3 items-start">
        <LocateFixed className="w-4 h-4 text-neon flex-shrink-0 mt-0.5" />
        <div className="flex-1 min-w-0">
          <p className="text-white text-[13px] font-semibold leading-snug mb-1">
            Find doctors near you
          </p>
          <p className="text-white/45 text-[11px] leading-relaxed">
            MEIOSIS uses your location to surface the nearest specialists
            and medical hubs in your immediate neighbourhood.
          </p>
        </div>
      </div>
      <div className="flex gap-2 mt-3">
        {geoState.status === 'idle' || geoState.status === 'requesting' ? (
          <button
            onClick={onAllow}
            disabled={geoState.status === 'requesting'}
            className="geo-btn geo-btn-primary"
          >
            {geoState.status === 'requesting' ? (
              <><Loader2 className="w-3 h-3 animate-spin" /> Locating…</>
            ) : (
              <><LocateFixed className="w-3 h-3" /> Allow Location</>
            )}
          </button>
        ) : null}
        {geoState.status === 'denied' && (
          <button onClick={onUseCityCenter} className="geo-btn geo-btn-primary">
            <MapPin className="w-3 h-3" /> Use {FALLBACK_COORDS.cityName} Centre
          </button>
        )}
        <button onClick={onManualInput} className="geo-btn geo-btn-ghost">
          <Pencil className="w-3 h-3" /> Enter City
        </button>
      </div>
    </motion.div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export function DoctorListPage({ onBack, onSelectDoctor }: DoctorListPageProps) {
  // ── Geolocation state ──────────────────────────────────────────────────────
  const [geoState, setGeoState] = useState<GeoState>({
    lat     : null,
    lng     : null,
    status  : 'idle',
    cityName: FALLBACK_COORDS.cityName,
  });

  const [showManualInput, setShowManualInput] = useState(false);
  const [manualCity, setManualCity]           = useState('');
  const [searchQuery, setSearchQuery]         = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');

  // debounce search query
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 400);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  // ── Filter state ───────────────────────────────────────────────────────────
  const DEFAULT_FILTERS: FilterState = {
    radius    : 'city',
    hubs      : [],
    specialties: [],
  };
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  // ── Search results ─────────────────────────────────────────────────────────
  const [results, setResults]       = useState<SearchResult | null>(null);
  const [isLoading, setIsLoading]   = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // ── Filter options from API ────────────────────────────────────────────────
  const [availableHubs, setAvailableHubs]               = useState<string[]>([]);
  const [availableSpecialties, setAvailableSpecialties] = useState<string[]>([]);

  // ── Refs ───────────────────────────────────────────────────────────────────
  const abortControllerRef = useRef<AbortController | null>(null);

  // ── Fetch filter options once ──────────────────────────────────────────────
  useEffect(() => {
    fetch(apiUrl('/doctors/search/options'), { headers: getAuthHeader() })
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (data) {
          setAvailableHubs(data.facilityNames || []);
          setAvailableSpecialties(data.specialties || []);
        }
      })
      .catch(() => {}); // Non-critical — fallbacks are displayed
  }, []);

  // ── Geolocation ────────────────────────────────────────────────────────────
  const requestGeo = useCallback(() => {
    if (!navigator.geolocation) {
      setGeoState(s => ({ ...s, status: 'denied' }));
      return;
    }
    setGeoState(s => ({ ...s, status: 'requesting' }));
    navigator.geolocation.getCurrentPosition(
      pos => {
        setGeoState({
          lat     : pos.coords.latitude,
          lng     : pos.coords.longitude,
          status  : 'granted',
          cityName: 'Your Location',
        });
      },
      _err => {
        // Permission denied or timeout → set denied so banner shows options
        setGeoState(s => ({ ...s, status: 'denied' }));
      },
      { timeout: GEO_TIMEOUT_MS, maximumAge: GEO_MAX_AGE_MS, enableHighAccuracy: true }
    );
  }, []);

  const useCityCenter = useCallback(() => {
    setGeoState({
      lat     : FALLBACK_COORDS.lat,
      lng     : FALLBACK_COORDS.lng,
      status  : 'fallback',
      cityName: FALLBACK_COORDS.cityName,
    });
  }, []);

  /** Trigger geo on first load — non-blocking, banner handles UI */
  useEffect(() => {
    requestGeo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Search trigger ─────────────────────────────────────────────────────────
  const performSearch = useCallback(async (
    lat: number,
    lng: number,
    f  : FilterState,
    q  : string = ''
  ) => {
    // Cancel any in-flight request
    abortControllerRef.current?.abort();
    abortControllerRef.current = new AbortController();

    setIsLoading(true);
    setSearchError(null);

    const params = new URLSearchParams({
      lat   : lat.toString(),
      lng   : lng.toString(),
      radius: f.radius,
    });
    if (f.specialties.length > 0) params.set('specialties', f.specialties.join(','));
    if (f.hubs.length > 0)          params.set('hubs', f.hubs.join(','));
    if (q)                          params.set('q', q);

    try {
      const res = await fetch(
        apiUrl(`/doctors/search?${params.toString()}`),
        { headers: getAuthHeader(), signal: abortControllerRef.current.signal }
      );

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        // POSTGIS_NOT_CONFIGURED is expected before migration — show helpful message
        if (body.code === 'POSTGIS_NOT_CONFIGURED') {
          setSearchError('Location search is being set up. Check back soon!');
        } else {
          setSearchError(body.error || 'Search failed. Please try again.');
        }
        setResults(null);
        return;
      }

      const data: SearchResult = await res.json();
      setResults(data);
    } catch (err: any) {
      if (err.name === 'AbortError') return; // Intentional cancel
      setSearchError('Network error — please check your connection.');
      setResults(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  /** Re-run search whenever coords or filters or search query change */
  useEffect(() => {
    if (geoState.lat === null || geoState.lng === null) return;
    performSearch(geoState.lat, geoState.lng, filters, debouncedSearchQuery);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geoState.lat, geoState.lng, debouncedSearchQuery]);

  /** Only re-search when filters are explicitly applied (via sheet Apply button) */
  const handleApplyFilters = useCallback(() => {
    if (geoState.lat === null || geoState.lng === null) return;
    performSearch(geoState.lat, geoState.lng, filters, debouncedSearchQuery);
  }, [geoState.lat, geoState.lng, filters, debouncedSearchQuery, performSearch]);

  // ── Client-side preview count (updates as user adjusts filters) ───────────
  const previewCount = useMemo(() => {
    if (!results) return 0;
    const all = [...results.tier1, ...results.tier2, ...results.tier3, ...(results.unmapped || [])];

    return all.filter(doc => {
      // Mode filter removed

      // Hub filter
      if (filters.hubs.length > 0 && !filters.hubs.includes(doc.facilityName)) {
        return false;
      }

      // Specialty filter
      if (
        filters.specialties.length > 0 &&
        !filters.specialties.some(s =>
          doc.specialty.toLowerCase().includes(s.toLowerCase())
        )
      ) {
        return false;
      }

      // Radius filter (client-side preview via Haversine on cached results)
      if (geoState.lat !== null && geoState.lng !== null && filters.radius !== 'global') {
        const RADIUS_KM: Record<RadiusOption, number> = {
          '5km'   : 5,
          '15km'  : 15,
          'city'  : 50,
          'global': Infinity,
        };
        const limit = RADIUS_KM[filters.radius];
        if (doc.distanceKm > limit) return false;
      }

      return true;
    }).length;
  }, [results, filters, geoState.lat, geoState.lng]);

  // ── Active filter count for badge ─────────────────────────────────────────
  const activeFilterCount = useMemo(() => {
    let n = 0;
    if (filters.radius !== 'city')       n++;
    if (filters.hubs.length > 0)         n += filters.hubs.length;
    if (filters.specialties.length > 0)  n += filters.specialties.length;
    return n;
  }, [filters]);

  // ── Render ─────────────────────────────────────────────────────────────────
  const careTeamDoctors = useMemo(() => {
    if (!results) return [];
    return [
      ...results.tier1.filter(d => d.isCareTeam),
      ...results.tier2.filter(d => d.isCareTeam),
      ...results.tier3.filter(d => d.isCareTeam),
      ...(results.unmapped || []).filter(d => d.isCareTeam),
    ];
  }, [results]);

  const tier1Doctors = useMemo(() => results?.tier1.filter(d => !d.isCareTeam) || [], [results]);
  const tier2Doctors = useMemo(() => results?.tier2.filter(d => !d.isCareTeam) || [], [results]);
  const tier3Doctors = useMemo(() => results?.tier3.filter(d => !d.isCareTeam) || [], [results]);
  const unmappedDoctors = useMemo(() => (results?.unmapped || []).filter(d => !d.isCareTeam), [results]);

  const hasCareTeam = careTeamDoctors.length > 0;
  const hasTier1 = tier1Doctors.length > 0;
  const hasTier2 = tier2Doctors.length > 0;
  const hasTier3 = tier3Doctors.length > 0;
  const hasUnmapped = unmappedDoctors.length > 0;
  const hasAny   = hasCareTeam || hasTier1 || hasTier2 || hasTier3 || hasUnmapped;

  return (
    <div className="min-h-screen bg-ink flex flex-col pb-32 animate-fade-in">

      {/* ── Top Bar ─────────────────────────────────────────────────────── */}
      <div className="sticky top-0 z-40 bg-ink/90 backdrop-blur-md px-5 pt-5 pb-3 border-b border-white/[0.04]">
        <div className="flex items-center justify-between">
          {/* Back + Title */}
          <div className="flex items-center gap-3.5">
            <button
              onClick={onBack}
              className="w-9 h-9 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-white active:scale-95 transition-transform"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-xl font-bold text-white tracking-tight leading-tight">
                Select Doctor
              </h1>
              <p className="text-white/35 text-[11px] flex items-center gap-1.5 mt-0.5">
                {geoState.status === 'granted' ? (
                  <><LocateFixed className="w-2.5 h-2.5 text-neon" /> Near your location</>
                ) : geoState.status === 'fallback' ? (
                  <><MapPin className="w-2.5 h-2.5" /> {geoState.cityName}</>
                ) : (
                  <>Choose a specialist for your appointment</>
                )}
              </p>
            </div>
          </div>

          {/* Filter Button */}
          <button
            onClick={() => setIsFilterOpen(true)}
            className="doctor-filter-btn"
            id="doctor-filter-btn"
            aria-label="Open filters"
          >
            <SlidersHorizontal className="w-4 h-4 text-white" />
            {activeFilterCount > 0 && (
              <motion.span
                key={activeFilterCount}
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                className="doctor-filter-badge"
              >
                {activeFilterCount}
              </motion.span>
            )}
          </button>
        </div>
      </div>

      {/* ── Body ─────────────────────────────────────────────────────────── */}
      <div className="flex-1 px-4 pt-4">

        {/* Search Bar */}
        <div className="mb-4">
          <div className="relative">
            <Search className="w-4 h-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by doctor or hospital name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-white/5 border border-white/10 rounded-xl py-3 pl-10 pr-4 text-sm text-white placeholder:text-white/30 focus:outline-none focus:ring-1 focus:ring-neon/50 focus:border-neon/30 transition-all"
            />
          </div>
        </div>

        {/* Geo permission banner */}
        <AnimatePresence>
          {(geoState.status === 'idle' || geoState.status === 'requesting' || geoState.status === 'denied') && (
            <GeoBanner
              geoState={geoState}
              onAllow={requestGeo}
              onUseCityCenter={useCityCenter}
              onManualInput={() => setShowManualInput(true)}
            />
          )}
        </AnimatePresence>

        {/* Manual city input */}
        <AnimatePresence>
          {showManualInput && (
            <motion.div
              className="mb-4"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
            >
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Enter your city (e.g. Dehradun, Delhi)"
                  value={manualCity}
                  onChange={e => setManualCity(e.target.value)}
                  className="input-shell flex-1 text-sm"
                  onKeyDown={e => {
                    if (e.key === 'Enter' && manualCity.trim()) {
                      // For demo: use Dehradun coords regardless — in production
                      // you'd call a geocoding API here
                      useCityCenter();
                      setShowManualInput(false);
                    }
                  }}
                />
                <button
                  className="action-btn px-4 text-sm"
                  onClick={() => { useCityCenter(); setShowManualInput(false); }}
                >
                  Search
                </button>
              </div>
              <p className="text-white/25 text-[10px] mt-1.5 px-1">
                Geocoding coming soon — currently using city centre coordinates.
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Loading skeleton */}
        <AnimatePresence>
          {isLoading && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="space-y-3"
            >
              {[1, 2, 3, 4].map(i => (
                <div
                  key={i}
                  className="doctor-card-skeleton"
                  style={{ animationDelay: `${i * 80}ms` }}
                />
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Error state */}
        <AnimatePresence>
          {!isLoading && searchError && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="doctor-error-card"
            >
              <AlertCircle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-white text-sm font-semibold mb-0.5">
                  {searchError.includes('set up') ? 'Coming Soon' : 'Search Error'}
                </p>
                <p className="text-white/45 text-xs leading-relaxed">{searchError}</p>
                {!searchError.includes('set up') && (
                  <button
                    onClick={() => performSearch(geoState.lat!, geoState.lng!, filters)}
                    className="mt-2 text-neon text-xs font-semibold hover:underline"
                  >
                    Retry
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Results */}
        {!isLoading && !searchError && hasAny && (
          <div className="space-y-1">
            {/* Care Team */}
            {hasCareTeam && (
              <div>
                <div className="doctor-tier-header">
                  <div className="flex-1">
                    <span className="text-xs font-bold uppercase tracking-widest text-neon">
                      My Care Team
                    </span>
                    <span className="text-white/25 text-[10px] ml-2">Priority</span>
                  </div>
                  <span className="doctor-tier-count">{careTeamDoctors.length}</span>
                </div>
                <div className="space-y-2.5 mb-5">
                  {careTeamDoctors.map((doc, i) => (
                    <DoctorCard key={`${doc.doctorId}-${doc.facilityName}`} doctor={doc} index={i} onClick={() => onSelectDoctor?.(doc.doctorId)} />
                  ))}
                </div>
              </div>
            )}

            {/* Tier 1 — Locality */}
            {hasTier1 && (
              <div>
                <TierHeader tier={1} count={tier1Doctors.length} />
                <div className="space-y-2.5 mb-5">
                  {tier1Doctors.map((doc, i) => (
                    <DoctorCard key={`${doc.doctorId}-${doc.facilityName}`} doctor={doc} index={i} onClick={() => onSelectDoctor?.(doc.doctorId)} />
                  ))}
                </div>
              </div>
            )}

            {/* Tier 2 — City-Wide */}
            {hasTier2 && (
              <div>
                <TierHeader tier={2} count={tier2Doctors.length} />
                <div className="space-y-2.5 mb-5">
                  {tier2Doctors.map((doc, i) => (
                    <DoctorCard key={`${doc.doctorId}-${doc.facilityName}`} doctor={doc} index={i} onClick={() => onSelectDoctor?.(doc.doctorId)} />
                  ))}
                </div>
              </div>
            )}

            {/* Tier 3 — Telehealth / Global */}
            {hasTier3 && (
              <div>
                <TierHeader tier={3} count={tier3Doctors.length} />
                <div className="space-y-2.5 mb-5">
                  {tier3Doctors.map((doc, i) => (
                    <DoctorCard key={`${doc.doctorId}-${doc.facilityName}`} doctor={doc} index={i} onClick={() => onSelectDoctor?.(doc.doctorId)} />
                  ))}
                </div>
              </div>
            )}

            {/* Unmapped — All Other Doctors */}
            {hasUnmapped && (
              <div>
                <div className="doctor-tier-header">
                  <div className="flex-1">
                    <span className="text-xs font-bold uppercase tracking-widest text-white/50">
                      All Other Doctors
                    </span>
                    <span className="text-white/25 text-[10px] ml-2">No location data or out of range</span>
                  </div>
                  <span className="doctor-tier-count">{unmappedDoctors.length}</span>
                </div>
                <div className="space-y-2.5 mb-5">
                  {unmappedDoctors.map((doc, i) => (
                    <DoctorCard key={`${doc.doctorId}-${doc.facilityName}`} doctor={doc} index={i} onClick={() => onSelectDoctor?.(doc.doctorId)} />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Empty state — no results after search */}
        {!isLoading && !searchError && results && !hasAny && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col items-center justify-center pt-16 pb-8 text-center"
          >
            <div className="w-14 h-14 rounded-full bg-white/[0.03] border border-white/8 flex items-center justify-center mb-4">
              <UserCircle2 className="w-7 h-7 text-white/15" />
            </div>
            <p className="text-white/60 text-sm font-semibold mb-1">No doctors found</p>
            <p className="text-white/25 text-xs max-w-[220px] leading-relaxed">
              Try expanding your search radius or removing some filters.
            </p>
            <button
              onClick={() => setFilters(DEFAULT_FILTERS)}
              className="mt-4 text-neon text-xs font-semibold hover:underline"
            >
              Clear all filters
            </button>
          </motion.div>
        )}

        {/* Idle / waiting for geo */}
        {!isLoading && !searchError && !results && geoState.lat === null && (
          <div className="flex flex-col items-center justify-center pt-16 text-center">
            <div className="w-12 h-12 rounded-full bg-neon/10 border border-neon/20 flex items-center justify-center mb-3 animate-pulse">
              <LocateFixed className="w-5 h-5 text-neon" />
            </div>
            <p className="text-white/40 text-sm">Waiting for location…</p>
          </div>
        )}
      </div>

      {/* ── Filter Bottom Sheet ──────────────────────────────────────── */}
      <FilterBottomSheet
        isOpen={isFilterOpen}
        onClose={() => setIsFilterOpen(false)}
        filters={filters}
        onFiltersChange={setFilters}
        previewCount={previewCount}
        onApply={handleApplyFilters}
        availableHubs={availableHubs}
        availableSpecialties={availableSpecialties}
      />
    </div>
  );
}

export default DoctorListPage;
