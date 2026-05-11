import re

with open('/Users/sanjeetkumarsinha/Aadi personal(Dont delete)/MeiosisRenewed1-19cc717b5733e41e5cfe165f1b70e27a82425688/patient-frontend/src/components/ModernTimeline2.tsx', 'r') as f:
    content = f.read()

# Only check inside the ModernTimeline2 function
match = re.search(r'export function ModernTimeline2', content)
if match:
    fn_content = content[match.start():]
    # Simple tag counting (won't handle nested JSX correctly but can find obvious mismatches)
    opens = len(re.findall(r'<div', fn_content))
    closes = len(re.findall(r'</div', fn_content))
    print(f"Opening divs: {opens}")
    print(f"Closing divs: {closes}")
    
    # Check for other common tags
    for tag in ['button', 'span', 'svg', 'motion.div']:
        o = len(re.findall(f'<{tag}', fn_content))
        c = len(re.findall(f'</{tag}', fn_content))
        print(f"Opening {tag}: {o}, Closing {tag}: {c}")

