import re

doctor_file = '/Users/sanjeetkumarsinha/Aadi personal(Dont delete)/MeiosisRenewed1-19cc717b5733e41e5cfe165f1b70e27a82425688/doctor-frontend/src/components/EMRv2/TimelineView.tsx'
patient_file = '/Users/sanjeetkumarsinha/Aadi personal(Dont delete)/MeiosisRenewed1-19cc717b5733e41e5cfe165f1b70e27a82425688/patient-frontend/src/components/ModernTimeline2.tsx'

with open(doctor_file, 'r') as f:
    content = f.read()

# 1. Replace imports and types to match patient-frontend where needed.
# Let's just keep the file as is but remove the specific imports and usages.
content = content.replace("export function TimelineView(", "export function ModernTimeline2(")

# 2. Remove AI Analysis and Overview components from the return statement.
# Specifically the <SpacetimeSingularity ... /> which takes a huge chunk.
content = re.sub(r'<SpacetimeSingularity.*?</SpacetimeSingularity>', '', content, flags=re.DOTALL)
content = re.sub(r'<SpacetimeSingularity.*?(?=<div\s*style=\{\{\s*position:\s*\'relative\',\s*minWidth:\s*0,\s*height:\s*\'100%\',\s*overflowY:\s*\'hidden\',\s*overflowX:\s*\'visible\',\s*zIndex:\s*1,\s*gridColumn:\s*stackAnalysisPanel\s*\?\s*1\s*:\s*2,\s*gridRow:\s*stackAnalysisPanel\s*\?\s*2\s*:\s*1,\s*\}\})', '', content, flags=re.DOTALL)

# In TimelineView.tsx, SpacetimeSingularity is passed some props but let's just find where it's called and remove it entirely.
# Let's replace the grid layout to only have the timeline column.
# Change stackAnalysisPanel logic.
content = content.replace("stackAnalysisPanel ? 'minmax(0, 1fr)' : `${analysisRailWidth}px minmax(0, 1fr)`", "'minmax(0, 1fr)'")
content = content.replace("stackAnalysisPanel ? 'auto minmax(0, 1fr)' : 'minmax(0, 1fr)'", "'minmax(0, 1fr)'")

# Remove top buttons. Let's look for "Medical Timeline" header. There are buttons there?
# The doctor frontend might have a button for Document Builder. Wait, there's no Document Builder button in the snippet I saw.
# But there's <DocumentBuilderOverlay> and "Add Note" modals.
content = re.sub(r'\{showAddNoteModal && \(.*?\}\)}', '', content, flags=re.DOTALL)
content = re.sub(r'\{showDocOverlay && \(.*?\}\)}', '', content, flags=re.DOTALL)
content = re.sub(r'<AnimatePresence>\s*\{showDocOverlay &&.*?</AnimatePresence>', '', content, flags=re.DOTALL)

# Ignore auth. Remove accessLevel checks
content = content.replace("!accessLevel &&", "false &&")
content = content.replace("accessLevel &&", "true &&")
content = content.replace("accessLevel === 'full'", "true")

with open(patient_file, 'w') as f:
    f.write(content)
