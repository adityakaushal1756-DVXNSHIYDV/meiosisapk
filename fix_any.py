import re

file_path = '/Users/sanjeetkumarsinha/Aadi personal(Dont delete)/MeiosisRenewed1-19cc717b5733e41e5cfe165f1b70e27a82425688/patient-frontend/src/components/ModernTimeline2.tsx'

with open(file_path, 'r') as f:
    content = f.read()

# Fix pa: any
content = content.replace("filter(pa => !existingIds", "filter((pa: any) => !existingIds")
content = content.replace("map(pa => {", "map((pa: any) => {")

# Fix p: any
content = content.replace("medications: selApt.prescriptions.map(p => ({", "medications: selApt.prescriptions.map((p: any) => ({")

with open(file_path, 'w') as f:
    f.write(content)
