import re

file_path = '/Users/sanjeetkumarsinha/Aadi personal(Dont delete)/MeiosisRenewed1-19cc717b5733e41e5cfe165f1b70e27a82425688/patient-frontend/src/components/ModernTimeline2.tsx'

with open(file_path, 'r') as f:
    content = f.read()

# Replace imports
content = content.replace("import { API_BASE_URL, getAuthHeader } from '../../lib/api';", "import { API_BASE_URL, getAuthHeader } from '../lib/api';")
content = content.replace("import type { Patient } from '../../types/Patient';", "import type { Patient } from '../types';")
content = content.replace("import { AdmissionRecord, AdmissionCard } from '../Shared/AdmissionStatus';", "import { AdmissionRecord, AdmissionCard } from './ModernTimeline';")
content = content.replace("import { SpacetimeSingularity } from '../Patient/SpacetimeSingularity';", "import { SpacetimeSingularity } from './ModernTimeline';")
content = content.replace("import { PrescriptionModal } from '../EMR/EMRTimeline';", "import { PrescriptionModal } from './ModernTimeline';")
content = content.replace("import type { TimelineEvent } from '../EMR/EMRTimeline';", "import type { TimelineEvent } from './ModernTimeline';")

# The doctor's TimelineView.tsx imports these, which might not be needed or don't exist in patient frontend:
content = re.sub(r"import { DocumentBuilderOverlay } from '\./DocumentBuilderOverlay';", "", content)
content = re.sub(r"import { HPNotePanel } from '\./HPNotePanel';", "", content)
content = re.sub(r"import { SidePanel } from '\./SidePanel';", "import { SidePanel } from './ModernTimeline';", content)

# I should also remove <DocumentBuilderOverlay ... /> usages which were already removed mostly, but let's be sure.
content = re.sub(r'<HPNotePanel.*?/>', '<div>Note Panel Component Not Found in Patient</div>', content, flags=re.DOTALL)

with open(file_path, 'w') as f:
    f.write(content)

