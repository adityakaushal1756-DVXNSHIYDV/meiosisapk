#!/bin/bash
sed -i '' -e '/{timelineWarp && (/,$d' src/components/ModernTimeline2.tsx
cat << 'END' >> src/components/ModernTimeline2.tsx
    </div>
  );
}
END
