import re

file_path = '/Users/sanjeetkumarsinha/Aadi personal(Dont delete)/MeiosisRenewed1-19cc717b5733e41e5cfe165f1b70e27a82425688/patient-frontend/src/components/ModernTimeline2.tsx'

with open(file_path, 'r') as f:
    content = f.read()

# 1. We want to keep the core types and data helpers
# 2. We want to keep SCard, PCard, TimelineGroup, SimpleListView
# 3. We want to REWRITE ModernTimeline2 to be simpler.

# Let's extract the first part of the file until IntelligenceOverlay starts
intelligence_start = content.find('function IntelligenceOverlay')
if intelligence_start == -1:
    intelligence_start = content.find('function AIAnalysisPanel')

header_part = content[:intelligence_start]

# We also need the BottomZoomSlider and SimpleListView which are further down or up
# I'll just take the whole file and delete specific functions using regex

def remove_function(c, name):
    pattern = r'function ' + name + r'.*?\{.*?\}\n(?=function|const|export|type)'
    # This regex is risky for nested braces. Let's use a smarter approach.
    start = c.find(f'function {name}')
    if start == -1: return c
    
    brace_count = 0
    found_first_brace = False
    end = -1
    for i in range(start, len(c)):
        if c[i] == '{':
            brace_count += 1
            found_first_brace = True
        elif c[i] == '}':
            brace_count -= 1
        
        if found_first_brace and brace_count == 0:
            end = i + 1
            break
    if end != -1:
        return c[:start] + c[end:]
    return c

content = remove_function(content, 'IntelligenceOverlay')
content = remove_function(content, 'AIAnalysisPanel')
content = remove_function(content, 'RightPanel')

# Now let's fix the ModernTimeline2 return statement and states.
# I'll just replace the whole ModernTimeline2 function with a clean version.

new_modern_timeline = """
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
  const [listMode, setListMode] = useState(false);
  const [hiId, setHiId] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [selApt, setSelApt] = useState<AppointmentEntry | null>(null);
  const [aptData, setAptData] = useState<AppointmentEntry[]>([]);
  const [loading, setLoading] = useState(false);
  
  const contentRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const dotRefs = useRef<(SVGCircleElement | null)[]>([]);
  const rowRefs = useRef<(HTMLDivElement | null)[]>([]);
  const serpPathRef = useRef<SVGPathElement>(null);

  const [shellWidth, setShellWidth] = useState(0);
  const [svgH, setSvgH] = useState(0);
  const [serpPath, setSerpPath] = useState('');
  const [visibleRows, setVisibleRows] = useState<Set<number>>(new Set());
  const [mobile, setMobile] = useState(false);

  useEffect(() => {
    if (!patient) {
      setAptData([]);
      return;
    }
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

  const filteredData = useMemo(() => {
    return aptData;
  }, [aptData]);

  // UI calculations (simplified)
  const zoomScale = Math.max(0.8, Math.min(1.4, timelineZoom));
  const layoutViewportWidth = shellWidth > 0 ? shellWidth * (zoomScale < 1 ? zoomScale : 1) : 1120;
  const layoutScale = Math.max(0.82, Math.min(1.08, layoutViewportWidth / 1120));
  const visualScale = Math.max(0.72, Math.min(1.5, layoutScale * (zoomScale > 1 ? zoomScale : 1)));
  const timelineHorizontalPad = 20;
  const spineWidth = 32 * visualScale;
  const sideColumnInset = 16 * visualScale;
  const sideUsableWidth = (layoutViewportWidth - timelineHorizontalPad * 2 - spineWidth) / 2 - sideColumnInset;
  const secondaryCardWidth = Math.round(Math.max(120, Math.min(220, sideUsableWidth * 0.4)));
  const primaryCardWidth = Math.round(Math.max(200, Math.min(360, sideUsableWidth - secondaryCardWidth - 10)));
  
  const headerTopPad = 50 * zoomScale;
  const headerBottomPad = 20;
  const rowGap = 80 * visualScale;
  const rightColumnPadTop = 120 * visualScale;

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
    if (pts.length < 2) { setSerpPath(''); return; }
    const baseX = pts.reduce((s, p) => s + p.x, 0) / pts.length;
    let path = `M ${baseX},${pts[0].y - 60} C ${baseX},${pts[0].y - 30} ${pts[0].x},${pts[0].y - 20} ${pts[0].x},${pts[0].y}`;
    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1], curr = pts[i], dy = curr.y - prev.y;
      const bend = Math.min(60, dy * 0.4);
      const sign = i % 2 === 1 ? 1 : -1;
      path += ` C ${prev.x + sign * bend},${prev.y + dy * 0.3} ${curr.x + sign * bend},${curr.y - dy * 0.3} ${curr.x},${curr.y}`;
    }
    setSerpPath(path + ` L ${baseX},${pts[pts.length-1].y + 60}`);
  };

  useEffect(() => {
    const handleResize = () => {
      if (shellRef.current) setShellWidth(shellRef.current.offsetWidth);
      setMobile(window.innerWidth < 768);
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const timer = setTimeout(computeSerpentine, 100);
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

  const timelineBg = darkMode ? '#06111d' : BG;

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
        <div style={{ padding: `${headerTopPad}px ${timelineHorizontalPad}px 20px`, maxWidth: layoutViewportWidth, margin: '0 auto' }}>
          <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#8ca1b4' }}>Medical Timeline</span>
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
                  <TimelineGroup apt={apt} side="left" baseDelay={0} floatDelay={0} primaryCardWidth={primaryCardWidth} secondaryCardWidth={secondaryCardWidth} columnGap={10} scale={visualScale} compact={false} timelineTheme={timelineTheme} hiId={hiId} focusId={focusId} setHiId={setHiId} setFocusId={setFocusId} onSelect={setSelApt} onCardRef={() => {}} onDotRef={el => dotRefs.current[i*2] = el} accessLevel={accessLevel} />
                </div>
              ))}
            </div>

            <div style={{ width: spineWidth, position: 'relative', display: 'flex', justifyContent: 'center' }}>
              <div style={{ width: 2, background: 'rgba(103, 232, 249, 0.3)', height: '100%' }} />
            </div>

            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: rowGap, paddingLeft: sideColumnInset, paddingTop: rightColumnPadTop, zIndex: 1 }}>
              {filteredData.filter((_, i) => i % 2 !== 0).map((apt, i) => (
                <div key={apt.id} ref={el => rowRefs.current[i*2+1] = el} data-idx={i*2+1} style={{ opacity: visibleRows.has(i*2+1) ? 1 : 0, transition: 'all 0.5s' }}>
                  <TimelineGroup apt={apt} side="right" baseDelay={0} floatDelay={0} primaryCardWidth={primaryCardWidth} secondaryCardWidth={secondaryCardWidth} columnGap={10} scale={visualScale} compact={false} timelineTheme={timelineTheme} hiId={hiId} focusId={focusId} setHiId={setHiId} setFocusId={setFocusId} onSelect={setSelApt} onCardRef={() => {}} onDotRef={el => dotRefs.current[i*2+1] = el} accessLevel={accessLevel} />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {setTimelineZoom && (
        <BottomZoomSlider value={timelineZoom} onChange={setTimelineZoom} chromeDarkMode={darkMode} />
      )}
    </div>
  );
}
"""

# We need to find where ModernTimeline2 starts in the original file and replace it.
# Actually, it's easier to just rebuild the file.

# Let's find everything from the top until the first component definition (excluding the ones we'll rewrite)
top_part_end = content.find('const SCard =')
top_part = content[:top_part_end]

# Let's extract SCard, PCard, TimelineGroup, SimpleListView, BottomZoomSlider
def extract_component(c, name):
    start = c.find(f'function {name}')
    if start == -1:
        start = c.find(f'const {name} =')
    if start == -1: return ""
    
    brace_count = 0
    found_first_brace = False
    end = -1
    for i in range(start, len(c)):
        if c[i] == '{':
            brace_count += 1
            found_first_brace = True
        elif c[i] == '}':
            brace_count -= 1
        
        if found_first_brace and brace_count == 0:
            end = i + 1
            break
    if end != -1:
        return c[start:end] + "\n\n"
    return ""

scard = extract_component(content, 'SCard')
pcard = extract_component(content, 'PCard')
group = extract_component(content, 'TimelineGroup')
listview = extract_component(content, 'SimpleListView')
slider = extract_component(content, 'BottomZoomSlider')

final_file = top_part + scard + pcard + group + listview + slider + new_modern_timeline

with open(file_path, 'w') as f:
    f.write(final_file)
