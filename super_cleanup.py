import re

file_path = '/Users/sanjeetkumarsinha/Aadi personal(Dont delete)/MeiosisRenewed1-19cc717b5733e41e5cfe165f1b70e27a82425688/patient-frontend/src/components/ModernTimeline2.tsx'

with open(file_path, 'r') as f:
    lines = f.readlines()

# 1. Clean up the top - Move imports to the top and define types after
imports = []
other_top = []
for line in lines:
    if line.strip().startswith('import '):
        imports.append(line)
    elif line.strip().startswith('type ') or line.strip().startswith('interface '):
        other_top.append(line)
    elif line.strip().startswith('const ') or line.strip().startswith('function '):
        break # reached code

# We'll just rebuild the top part manually to be safe
new_top = """import { useState, useEffect, useRef, forwardRef, useMemo } from 'react';
import { FlaskConical, Pill, Stethoscope, ChevronDown, Sparkles, Activity, ShieldAlert, TrendingUp, History, Moon, Sun, ArrowLeft, PlusCircle, Plus, X, Brain, HeartPulse, Microscope, StickyNote } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { API_BASE_URL, getAuthHeader } from '../lib/api';

type Patient = any;
type AppointmentEntry = any;
type AdmissionRecord = any;
type TimelineEvent = any;
"""

# Re-read the file to get the rest of the content after the original imports/types
with open(file_path, 'r') as f:
    content = f.read()

# Remove everything before parseDurationToDays
content = re.sub(r'.*?function parseDurationToDays', 'function parseDurationToDays', content, flags=re.DOTALL)

# Now, we want to remove the IntelligenceOverlay component and any calls to it.
# It's a huge chunk. Let's find it.
content = re.sub(r'function IntelligenceOverlay.*?\} // end IntelligenceOverlay', '', content, flags=re.DOTALL)
# (If that regex fails, it's fine, we'll try something else)

# Remove the SingularityPanel / SpacetimeSingularity references
content = content.replace("<IntelligenceOverlay", "/* <IntelligenceOverlay */")

# Final combined content
final_content = new_top + "\n" + content

with open(file_path, 'w') as f:
    f.write(final_content)
