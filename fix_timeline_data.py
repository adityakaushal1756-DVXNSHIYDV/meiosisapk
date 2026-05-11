import re

file_path = '/Users/sanjeetkumarsinha/Aadi personal(Dont delete)/MeiosisRenewed1-19cc717b5733e41e5cfe165f1b70e27a82425688/patient-frontend/src/components/ModernTimeline2.tsx'

with open(file_path, 'r') as f:
    content = f.read()

# Instead of fetching data, we should set it from `patient` prop.
# Let's replace the `loadData` function and useEffect entirely.

new_load = """
  // Set data directly from the patient prop
  useEffect(() => {
    if (!patient) {
      setAptData([]);
      return;
    }
    setLoading(true);
    try {
      // The patient object itself contains prescriptions, appointments, labReports, hpNotes
      const formatted = buildTimelineData(patient);
      setAptData(formatted);
    } catch (err) {
      console.error("[Meiosis] Failed to parse timeline records:", err);
      setAptData([]);
    } finally {
      setLoading(false);
    }
  }, [patient]);
"""

# We can replace the loadData definition and the useEffect that calls it.
# Match from "const loadData = async" to "return () => { state.current = true; };\n  }, [patientId]);"
match = re.search(r'const loadData = async.*?return \(\) => \{ state\.current = true; \};\s*\}, \[patientId\]\);', content, flags=re.DOTALL)
if match:
    content = content.replace(match.group(0), new_load)

with open(file_path, 'w') as f:
    f.write(content)

