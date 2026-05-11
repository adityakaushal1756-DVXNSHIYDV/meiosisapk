#!/bin/bash
# Remove top buttons/overview components that we don't want in patient frontend timeline.
sed -i '' -e '/<SpacetimeSingularity/,/<\/SpacetimeSingularity>/d' src/components/ModernTimeline2.tsx
sed -i '' -e '/<DocumentBuilderOverlay/d' src/components/ModernTimeline2.tsx
sed -i '' -e '/showAddNoteModal/d' src/components/ModernTimeline2.tsx
sed -i '' -e '/<BottomZoomSlider/d' src/components/ModernTimeline2.tsx
sed -i '' -e '/<SidePanel/d' src/components/ModernTimeline2.tsx
sed -i '' -e '/<HPNotePanel/d' src/components/ModernTimeline2.tsx
