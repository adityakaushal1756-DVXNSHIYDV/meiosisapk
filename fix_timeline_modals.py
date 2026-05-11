import re

file_path = '/Users/sanjeetkumarsinha/Aadi personal(Dont delete)/MeiosisRenewed1-19cc717b5733e41e5cfe165f1b70e27a82425688/patient-frontend/src/components/ModernTimeline2.tsx'

with open(file_path, 'r') as f:
    content = f.read()

# Remove the selApt && block that renders modals
# It starts with `{/* -- Side panel or Wide Modal -- */}` and ends before `{/* -- Bottom Floating Zoom Slider -- */}`

match = re.search(r'(\{\/\* -- Side panel or Wide Modal -- \*\/\}.*?)(\{\/\* -- Bottom Floating Zoom Slider -- \*\/\})', content, flags=re.DOTALL)
if match:
    content = content.replace(match.group(1), "")

with open(file_path, 'w') as f:
    f.write(content)

