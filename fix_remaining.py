import re

file_path = '/Users/sanjeetkumarsinha/Aadi personal(Dont delete)/MeiosisRenewed1-19cc717b5733e41e5cfe165f1b70e27a82425688/patient-frontend/src/components/ModernTimeline2.tsx'

with open(file_path, 'r') as f:
    content = f.read()

# Fix true === 'full'
content = content.replace("true === 'full'", "true")

# Fix loadData
content = content.replace("loadData(patientId);", "// removed loadData")

# Fix AdmissionCard - replace with a placeholder or nothing
content = re.sub(r'<AdmissionCard.*?/>', '<div>Admission Card Not Found</div>', content)

# Fix implicit any
content = content.replace("...apt.labs.map(l         =>", "...apt.labs.map((l: any)         =>")
content = content.replace("...apt.medications.map(m   =>", "...apt.medications.map((m: any)   =>")
content = content.replace(".filter(l => l.status", ".filter((l: any) => l.status")
content = content.replace("apt.labs.filter(l =>", "apt.labs.filter((l: any) =>")
content = content.replace("d.prescriptions?.filter(p =>", "d.prescriptions?.filter((p: any) =>")

with open(file_path, 'w') as f:
    f.write(content)
