#!/bin/bash
sed -i '' -e 's/..\/..\/lib\/api/..\/lib\/api/g' src/components/ModernTimeline2.tsx
sed -i '' -e 's/..\/Patient\/SpacetimeSingularity/.\/ModernTimeline/g' src/components/ModernTimeline2.tsx # just a dummy
sed -i '' -e 's/..\/EMR\/EMRTimeline/.\/ModernTimeline/g' src/components/ModernTimeline2.tsx
sed -i '' -e 's/..\/..\/types\/Patient/..\/types/g' src/components/ModernTimeline2.tsx
sed -i '' -e 's/..\/Shared\/AdmissionStatus/.\/ModernTimeline/g' src/components/ModernTimeline2.tsx
sed -i '' -e '/DocumentBuilderOverlay/d' src/components/ModernTimeline2.tsx
sed -i '' -e '/HPNotePanel/d' src/components/ModernTimeline2.tsx
sed -i '' -e '/SidePanel/d' src/components/ModernTimeline2.tsx
sed -i '' -e 's/export function TimelineView/export function ModernTimeline2/g' src/components/ModernTimeline2.tsx

