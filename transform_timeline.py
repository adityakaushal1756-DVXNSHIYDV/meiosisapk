import re

file_path = '/Users/sanjeetkumarsinha/Aadi personal(Dont delete)/MeiosisRenewed1-19cc717b5733e41e5cfe165f1b70e27a82425688/patient-frontend/src/components/ModernTimeline2.tsx'

with open(file_path, 'r') as f:
    content = f.read()

# 1. FIX IMPORTS
# Remove doctor-specific imports
content = re.sub(r"import \{ SidePanel \} from '\./SidePanel';", "", content)
content = re.sub(r"import type \{ AppointmentEntry \} from '\./types';", "", content)
content = re.sub(r"import \{ SpacetimeSingularity \} from '\.\./Patient/SpacetimeSingularity';", "", content)
content = re.sub(r"import \{ PrescriptionModal \} from '\.\./EMR/EMRTimeline';", "", content)
content = re.sub(r"import type \{ TimelineEvent \} from '\.\./EMR/EMRTimeline';", "", content)
content = re.sub(r"import type \{ Patient \} from '\.\./\.\./types/Patient';", "", content)
content = re.sub(r"import \{ AdmissionRecord, AdmissionCard \} from '\.\./Shared/AdmissionStatus';", "", content)
content = re.sub(r"import \{ DocumentBuilderOverlay \} from '\./DocumentBuilderOverlay';", "", content)
content = re.sub(r"import \{ HPNotePanel \} from '\./HPNotePanel';", "", content)

# Fix shared imports
content = content.replace("import { API_BASE_URL, getAuthHeader } from '../../lib/api';", "import { API_BASE_URL, getAuthHeader } from '../lib/api';")

# Add local types
content = """
type Patient = any;
type AppointmentEntry = any;
type AdmissionRecord = any;
type TimelineEvent = any;
""" + content

# 2. COMPONENT NAME
content = content.replace("export function TimelineView(", "export function ModernTimeline2(")

# 3. FIX IMPLICIT ANY (Common occurrences)
content = content.replace("filter(pa =>", "filter((pa: any) =>")
content = content.replace("map(pa =>", "map((pa: any) =>")
content = content.replace("map(p =>", "map((p: any) =>")
content = content.replace("map(l =>", "map((l: any) =>")
content = content.replace("map(m =>", "map((m: any) =>")
content = content.replace("some(p =>", "some((p: any) =>")
content = content.replace("map(med =>", "map((med: any) =>")
content = content.replace("map(lab =>", "map((lab: any) =>")

# 4. REPLACE DATA FETCHING
new_data_effect = """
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
      console.error("[Meiosis] Failed to parse timeline records:", err);
      setAptData([]);
    } finally {
      setLoading(false);
    }
  }, [patient]);
"""
content = re.sub(r'const loadData = async.*?\}, \[patientId\]\);', new_data_effect, content, flags=re.DOTALL)

# 5. STRIP UI ELEMENTS (The return statement)
# We want to replace the complex grid return with a simple one-column return.

# Fix the return block start
content = content.replace(
    "gridTemplateColumns: stackAnalysisPanel ? 'minmax(0, 1fr)' : `${analysisRailWidth}px minmax(0, 1fr)`,",
    "gridTemplateColumns: 'minmax(0, 1fr)',"
)
content = content.replace(
    "gridTemplateRows: stackAnalysisPanel ? 'auto minmax(0, 1fr)' : 'minmax(0, 1fr)',",
    "gridTemplateRows: 'minmax(0, 1fr)',"
)

# Remove the SpacetimeSingularity and timelineWarp
match = re.search(r'(\{timelineWarp && \(.*?)(\{\/\* -- Timeline column \(flex: 1\) -- \*\/\})', content, flags=re.DOTALL)
if match:
    content = content.replace(match.group(1), "")

# Fix the timeline column container grid settings
content = content.replace(
    "gridColumn: stackAnalysisPanel ? 1 : 2,",
    "gridColumn: 1,"
)
content = content.replace(
    "gridRow: stackAnalysisPanel ? 2 : 1,",
    "gridRow: 1,"
)

# Remove Side Panel / Wide Modal block
match = re.search(r'(\{\/\* -- Side panel or Wide Modal -- \*\/\}.*?)(\{\/\* -- Bottom Floating Zoom Slider -- \*\/\})', content, flags=re.DOTALL)
if match:
    content = content.replace(match.group(1), "")

# Remove Doc Builder and Add Note Modals
match = re.search(r'(\{\/\* Document Builder Overlay \*\/\}.*?)(\{\/\* Add Note Modal \*\/\}.*?</div>\s*\)\s*\}).*?</div>\s*\);\s*\}', content, flags=re.DOTALL)
if match:
    content = content.replace(match.group(1), "")
    content = content.replace(match.group(2), "")

# 6. FORCE AUTH TO TRUE
content = content.replace("!loading && patientId && !accessLevel", "false")
content = content.replace("&& accessLevel &&", "&& true &&")
content = content.replace("&& accessLevel", "&& true")
content = content.replace("accessLevel === 'full'", "true")

with open(file_path, 'w') as f:
    f.write(content)
