import re

file_path = '/Users/sanjeetkumarsinha/Aadi personal(Dont delete)/MeiosisRenewed1-19cc717b5733e41e5cfe165f1b70e27a82425688/patient-frontend/src/components/ModernTimeline2.tsx'

with open(file_path, 'r') as f:
    content = f.read()

# 1. Component name
content = content.replace("export function TimelineView(", "export function ModernTimeline2(")

# 2. Fix imports
content = content.replace("import { API_BASE_URL, getAuthHeader } from '../../lib/api';", "import { API_BASE_URL, getAuthHeader } from '../lib/api';")
content = content.replace("import type { Patient } from '../../types/Patient';", "import type { Patient } from '../types';")
content = content.replace("import { AdmissionRecord, AdmissionCard } from '../Shared/AdmissionStatus';", "import { AdmissionRecord, AdmissionCard } from './ModernTimeline';")
content = content.replace("import { SpacetimeSingularity } from '../Patient/SpacetimeSingularity';", "import { SpacetimeSingularity } from './ModernTimeline';")
content = content.replace("import { PrescriptionModal } from '../EMR/EMRTimeline';", "import { PrescriptionModal } from './ModernTimeline';")
content = content.replace("import type { TimelineEvent } from '../EMR/EMRTimeline';", "import type { TimelineEvent } from './ModernTimeline';")
content = content.replace("import { SidePanel } from './SidePanel';", "import { SidePanel } from './ModernTimeline';")

content = re.sub(r"import { DocumentBuilderOverlay } from '\./DocumentBuilderOverlay';", "", content)
content = re.sub(r"import { HPNotePanel } from '\./HPNotePanel';", "", content)

# 3. Strip out SpacetimeSingularity completely from the return statement.
# Let's find the specific block where SpacetimeSingularity is rendered and remove it, along with timelineWarp div.

# The return starts with:
#   return (
#     <div
#       ref={shellRef}
#       style={{
# ...
#       }}
#     >
#       {timelineWarp && (
#         <div style={{ position: 'absolute', inset: 0, zIndex: 0, pointerEvents: 'none', overflow: 'hidden', opacity: 0.8 }}>
#           <div
#             style={{
#               position: 'absolute',
# ...
#             }}
#           />
#         </div>
#       )}
# 
#       {/* -- Analysis/Singularity Column -- */}
#       <div
# ...
#           admissionRecord={admissionRecord}
#         />
#       </div>

# We can find `timelineWarp && (` and the Analysis/Singularity Column div and remove them safely by replacing the grid styles.

content = content.replace(
"""        gridTemplateColumns: stackAnalysisPanel ? 'minmax(0, 1fr)' : `${analysisRailWidth}px minmax(0, 1fr)`,
        gridTemplateRows: stackAnalysisPanel ? 'auto minmax(0, 1fr)' : 'minmax(0, 1fr)',""",
"""        gridTemplateColumns: 'minmax(0, 1fr)',
        gridTemplateRows: 'minmax(0, 1fr)',""")

content = content.replace(
"""          gridColumn: stackAnalysisPanel ? 1 : 2,
          gridRow: stackAnalysisPanel ? 2 : 1,""",
"""          gridColumn: 1,
          gridRow: 1,""")

# We can replace the SpacetimeSingularity with nothing using regex safely, if we just match exactly up to the start of "Timeline column".
match = re.search(r'(\{timelineWarp && \(.*?)(\{\/\* -- Timeline column \(flex: 1\) -- \*\/\})', content, flags=re.DOTALL)
if match:
    content = content.replace(match.group(1), "")

# 4. Remove Add Note Modal & Doc Builder overlay
match = re.search(r'(\{\/\* Document Builder Overlay \*\/\}.*?)(\{\/\* Add Note Modal \*\/\}.*?</div>\s*\)\s*\}).*?</div>\s*\);\s*\}', content, flags=re.DOTALL)
if match:
    content = content.replace(match.group(1), "")
    content = content.replace(match.group(2), "")

# 5. Disable Auth Level check
content = content.replace("!loading && patientId && !accessLevel", "false")
content = content.replace("&& accessLevel &&", "&& true &&")
content = content.replace("&& accessLevel", "&& true")
content = content.replace("accessLevel === 'full'", "true")

# 6. Replace HPNotePanel fallback
content = re.sub(r'<HPNotePanel.*?/>', '<div>Note Panel Component Not Found in Patient</div>', content, flags=re.DOTALL)

with open(file_path, 'w') as f:
    f.write(content)

