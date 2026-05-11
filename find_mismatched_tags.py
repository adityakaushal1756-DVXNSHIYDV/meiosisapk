import re

file_path = '/Users/sanjeetkumarsinha/Aadi personal(Dont delete)/MeiosisRenewed1-19cc717b5733e41e5cfe165f1b70e27a82425688/patient-frontend/src/components/ModernTimeline2.tsx'

with open(file_path, 'r') as f:
    lines = f.readlines()

stack = []
for i, line in enumerate(lines):
    # This is a very rough parser for JSX-like tags
    # It will miss self-closing tags and tags with complex attributes, 
    # but it's better than nothing.
    
    # Find all opening tags (excluding self-closing ones like <img />)
    # We look for <Tag... > but not <Tag... />
    open_tags = re.findall(r'<([a-zA-Z0-9\.]+)(?:\s+[^>]*[^\/])?>', line)
    for tag in open_tags:
        if tag.lower() not in ['br', 'hr', 'img', 'input', 'link', 'meta']:
            stack.append((tag, i + 1))
            
    # Find all closing tags
    close_tags = re.findall(r'</([a-zA-Z0-9\.]+)>', line)
    for tag in close_tags:
        if stack and stack[-1][0] == tag:
            stack.pop()
        else:
            print(f"Mismatched closing tag </{tag}> at line {i+1}")

if stack:
    print("Unclosed tags:")
    for tag, line in stack:
        print(f"<{tag}> opened at line {line}")
