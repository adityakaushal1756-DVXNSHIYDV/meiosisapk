import re

doctor_file = '/Users/sanjeetkumarsinha/Aadi personal(Dont delete)/MeiosisRenewed1-19cc717b5733e41e5cfe165f1b70e27a82425688/doctor-frontend/src/components/EMRv2/TimelineView.tsx'
patient_file = '/Users/sanjeetkumarsinha/Aadi personal(Dont delete)/MeiosisRenewed1-19cc717b5733e41e5cfe165f1b70e27a82425688/patient-frontend/src/components/ModernTimeline2.tsx'

with open(doctor_file, 'r') as f:
    content = f.read()

# Remove specific imports that won't work in patient-frontend
lines = content.split('\n')
new_lines = []
for line in lines:
    if 'import' in line and ('ModernTimeline' in line or 'HPNotePanel' in line or 'DocumentBuilderOverlay' in line or 'types' in line):
        continue
    new_lines.append(line)

header = """
type Patient = any;
type AppointmentEntry = any;
type AdmissionRecord = any;
type SItem = any;
"""

# Find all components we need: SCard, PCard, TimelineGroup, SimpleListView, BottomZoomSlider
def get_comp(c, name):
    start = c.find(f'const {name} = forwardRef')
    if start == -1: start = c.find(f'function {name}')
    if start == -1: return ""
    
    brace_count = 0
    found_first_brace = False
    for i in range(start, len(c)):
        if c[i] == '{':
            brace_count += 1
            found_first_brace = True
        elif c[i] == '}':
            brace_count -= 1
        if found_first_brace and brace_count == 0:
            return c[start:i+1]
    return ""

scard = get_comp(content, 'SCard')
pcard = get_comp(content, 'PCard')
group = get_comp(content, 'TimelineGroup')
listview = get_comp(content, 'SimpleListView')
slider = get_comp(content, 'BottomZoomSlider')

# The main component
modern_timeline_v3 = """
export function ModernTimeline2({
  patientId,
  darkMode = true,
  timelineTheme = 'dashboard-dark',
  timelineZoom = 1,
  setTimelineZoom,
  accessLevel = 'full',
  patient = null,
}: {
  patientId?: string | null;
  darkMode?: boolean;
  timelineTheme?: TimelineTheme;
  timelineZoom?: number;
  setTimelineZoom?: (zoom: number) => void;
  accessLevel?: 'full' | 'lab' | 'summary' | null;
  patient?: Patient | null;
}) {
  const [forcedDarker, setForcedDarker] = useState(false);
  const [listMode, setListMode] = useState(false);
  const effectiveTheme: TimelineTheme = forcedDarker ? 'dashboard-dark' : timelineTheme;
  const effectiveDarkMode = forcedDarker ? true : darkMode;

  const [hiId,    setHiId]    = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [selApt,  setSelApt]  = useState<AppointmentEntry | null>(null);

  const [aptData,  setAptData]  = useState<AppointmentEntry[]>([]);
  const [loading,  setLoading]  = useState(false);

  const cardRefs     = useRef<(HTMLDivElement | null)[]>([]);
  const dotRefs      = useRef<(SVGCircleElement | null)[]>([]);
  const rowRefs      = useRef<(HTMLDivElement | null)[]>([]);
  const contentRef   = useRef<HTMLDivElement>(null);
  const scrollRef    = useRef<HTMLDivElement>(null);
  const shellRef     = useRef<HTMLDivElement>(null);
  const serpPathRef  = useRef<SVGPathElement>(null);

  const filteredData = useMemo(() => {
    return aptData;
  }, [aptData]);

  const [serpPath,    setSerpPath]     = useState('');
  const [svgH,        setSvgH]         = useState(0);
  const [visibleRows, setVisibleRows]  = useState<Set<number>>(new Set());
  const [shellWidth,  setShellWidth]   = useState(0);

  const isDashboardTheme = effectiveTheme === 'dashboard-dark';
  const chromeDarkMode = isDashboardTheme ? true : effectiveDarkMode;
  const timelineBg = isDashboardTheme ? '#06111d' : BG;

  const zoomScale = Math.max(0.8, Math.min(1.4, timelineZoom));
  const layoutViewportWidth = shellWidth > 0 ? shellWidth * (zoomScale < 1 ? zoomScale : 1) : 1120;
  const layoutScale = Math.max(0.82, Math.min(1.08, layoutViewportWidth / 1120));
  const visualScale = Math.max(0.72, Math.min(1.5, layoutScale * (zoomScale > 1 ? zoomScale : 1)));
  const timelineHorizontalPad = 20;
  const spineWidth = 32 * visualScale;
  const sideColumnInset = 16 * visualScale;
  const sideUsableWidth = (layoutViewportWidth - timelineHorizontalPad * 2 - spineWidth) / 2 - sideColumnInset;
  const secondaryCardWidth = Math.round(Math.max(120, Math.min(228, sideUsableWidth * 0.38)));
  const primaryCardWidth = Math.round(Math.max(180, Math.min(360, sideUsableWidth - secondaryCardWidth - 10)));
  const rowGap = 80 * visualScale;
  const rightColumnPadTop = 140 * visualScale;

  useEffect(() => {
    if (!patient) return;
    setLoading(true);
    try {
      const formatted = buildTimelineData(patient);
      setAptData(formatted);
    } catch (err) {
      console.error("[Meiosis] Timeline data parse error:", err);
    } finally {
      setLoading(false);
    }
  }, [patient]);

  const computeSerpentine = () => {
    const container = contentRef.current;
    if (!container || filteredData.length === 0) return;
    setSvgH(container.scrollHeight);
    const cR = container.getBoundingClientRect();
    const pts = [];
    for (let i = 0; i < filteredData.length; i++) {
      const dotEl = dotRefs.current[i];
      if (!dotEl) continue;
      const r = dotEl.getBoundingClientRect();
      pts.push({ x: r.left - cR.left + r.width / 2, y: r.top - cR.top + r.height / 2 });
    }
    if (pts.length < 1) { setSerpPath(''); return; }
    const baseX = pts.reduce((s, p) => s + p.x, 0) / pts.length;
    let path = `M ${baseX},${pts[0].y - 60} C ${baseX},${pts[0].y - 30} ${pts[0].x},${pts[0].y - 20} ${pts[0].x},${pts[0].y}`;
    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i-1], curr = pts[i], dy = curr.y - prev.y;
      const bend = Math.min(60, dy * 0.4);
      const sign = i % 2 === 1 ? 1 : -1;
      path += ` C ${prev.x + sign * bend},${prev.y + dy * 0.3} ${curr.x + sign * bend},${curr.y - dy * 0.3} ${curr.x},${curr.y}`;
    }
    setSerpPath(path + ` L ${baseX},${pts[pts.length-1].y + 60}`);
  };

  useEffect(() => {
    const handleResize = () => {
      if (shellRef.current) setShellWidth(shellRef.current.offsetWidth);
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const timer = setTimeout(computeSerpentine, 150);
    return () => clearTimeout(timer);
  }, [filteredData, shellWidth, timelineZoom, listMode]);

  useEffect(() => {
    const io = new IntersectionObserver((entries) => {
      entries.forEach(e => {
        if (e.isIntersecting) {
          const idx = Number((e.target as HTMLElement).dataset.idx);
          setVisibleRows(prev => new Set([...prev, idx]));
        }
      });
    }, { threshold: 0.1 });
    rowRefs.current.forEach(r => r && io.observe(r));
    return () => io.disconnect();
  }, [filteredData]);

  return (
    <div ref={shellRef} style={{ position: 'relative', width: '100%', height: '100%', background: timelineBg, overflow: 'hidden' }}>
      <style>{`
        @keyframes pInL { from{opacity:0;transform:translateX(-20px)} to{opacity:1;transform:translateX(0)} }
        @keyframes pInR { from{opacity:0;transform:translateX(20px)} to{opacity:1;transform:translateX(0)} }
        @keyframes sIn { from{opacity:0;transform:translateY(10px)} to{opacity:1;transform:translateY(0)} }
        @keyframes emrCyanPulse { 0%,100%{opacity:0.6} 50%{opacity:1} }
        @keyframes emrCardDrift { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-5px)} }
      `}</style>

      <div ref={contentRef} style={{ position: 'absolute', inset: 0, overflowY: 'auto', overflowX: 'hidden' }}>
        <div style={{ padding: `60px ${timelineHorizontalPad}px 20px`, maxWidth: layoutViewportWidth, margin: '0 auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#8ca1b4' }}>Medical Timeline</span>
             <button
                type="button"
                onClick={() => setForcedDarker(v => !v)}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'center', width: 38, height: 38,
                  border: chromeDarkMode ? '1px solid rgba(255,255,255,0.08)' : '1px solid rgba(148,163,184,0.18)',
                  background: chromeDarkMode ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.8)',
                  color: chromeDarkMode ? '#f8fafc' : '#0f172a',
                  borderRadius: '50%', cursor: 'pointer', backdropFilter: 'blur(12px)'
                }}
              >
                {forcedDarker ? <Sun size={18} /> : <Moon size={18} />}
              </button>
          </div>
        </div>

        {loading && (
          <div style={{ display: 'flex', justifyContent: 'center', padding: 100, color: '#8ca1b4' }}>Loading...</div>
        )}

        {!loading && filteredData.length === 0 && (
          <div style={{ display: 'flex', justifyContent: 'center', padding: 100, color: '#8ca1b4' }}>No records found.</div>
        )}

        {!loading && filteredData.length > 0 && (
          <div style={{ position: 'relative', width: '100%', maxWidth: layoutViewportWidth, margin: '0 auto', display: 'flex', paddingBottom: 100 }}>
            <svg style={{ position: 'absolute', inset: 0, width: '100%', height: svgH, pointerEvents: 'none', zIndex: 0 }}>
              {serpPath && <path d={serpPath} fill="none" stroke="rgba(103, 232, 249, 0.4)" strokeWidth={2} strokeLinecap="round" />}
            </svg>

            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: rowGap, paddingRight: sideColumnInset, zIndex: 1 }}>
              {filteredData.filter((_, i) => i % 2 === 0).map((apt, i) => (
                <div key={apt.id} ref={el => rowRefs.current[i*2] = el} data-idx={i*2} style={{ opacity: visibleRows.has(i*2) ? 1 : 0, transition: 'all 0.5s' }}>
                  <TimelineGroup apt={apt} side="left" baseDelay={0} floatDelay={0} primaryCardWidth={primaryCardWidth} secondaryCardWidth={secondaryCardWidth} columnGap={10} scale={visualScale} compact={false} timelineTheme={effectiveTheme} hiId={hiId} focusId={focusId} setHiId={setHiId} setFocusId={setFocusId} onSelect={setSelApt} onCardRef={() => {}} onDotRef={el => dotRefs.current[i*2] = el} accessLevel={accessLevel} />
                </div>
              ))}
            </div>

            <div style={{ width: spineWidth, position: 'relative', display: 'flex', justifyContent: 'center' }}>
              <div style={{ width: 2, background: 'rgba(103, 232, 249, 0.3)', height: '100%' }} />
            </div>

            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: rowGap, paddingLeft: sideColumnInset, paddingTop: rightColumnPadTop, zIndex: 1 }}>
              {filteredData.filter((_, i) => i % 2 !== 0).map((apt, i) => (
                <div key={apt.id} ref={el => rowRefs.current[i*2+1] = el} data-idx={i*2+1} style={{ opacity: visibleRows.has(i*2+1) ? 1 : 0, transition: 'all 0.5s' }}>
                  <TimelineGroup apt={apt} side="right" baseDelay={0} floatDelay={0} primaryCardWidth={primaryCardWidth} secondaryCardWidth={secondaryCardWidth} columnGap={10} scale={visualScale} compact={false} timelineTheme={effectiveTheme} hiId={hiId} focusId={focusId} setHiId={setHiId} setFocusId={setFocusId} onSelect={setSelApt} onCardRef={() => {}} onDotRef={el => dotRefs.current[i*2+1] = el} accessLevel={accessLevel} />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {setTimelineZoom && (
        <BottomZoomSlider value={timelineZoom} onChange={setTimelineZoom} chromeDarkMode={chromeDarkMode} />
      )}
    </div>
  );
}
"""

# Utilities from the original file (like parseDurationToDays, buildTimelineData, etc.)
# I'll just find them and include them.

utils = ""
for func_name in ['parseDurationToDays', 'getAccent', 'extractFromNote', 'extractMetrics', 'extractVitals', 'buildTimelineData', 'flatten']:
    utils += get_comp(content, func_name) + "\n\n"

imports = "\\n".join(new_lines[:15]) # Approximate imports

final_code = header + "\\n" + utils + scard + "\\n" + pcard + "\\n" + group + "\\n" + listview + "\\n" + slider + "\\n" + modern_timeline_v3

with open(patient_file, 'w') as f:
    f.write(final_code)
