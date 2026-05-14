# PDF Attachment Support with Supabase

## Overview
This document outlines a conceptual plan to add PDF attachment support to the timelines in both the doctor and patient frontends using Supabase.

### 1. File Storage (Supabase Storage)
- **Bucket:** Create a storage bucket in Supabase (e.g., `timeline-attachments`).
- **Security:** Implement Row Level Security (RLS) policies to ensure only authorized users (the specific patient and their doctor) can access the files.
- **Upload:** The upload process will return a file path or signed URL.

### 2. Database Integration
- Add an attachment reference (e.g., `attachment_url` or `file_path`) to the table powering the timeline events.
- Store metadata like file name and size for rendering.

### 3. Timeline UI (Doctor & Patient Frontends)
- Create a custom "Attachment Card" component.
- Render this card in the timeline when an event has an associated attachment.
- Both frontends can use the same logic/styles for consistency.

### 4. In-App PDF Reader
- **Option A (Premium):** Use a React library like `react-pdf` or `@react-pdf-viewer/core` to render the PDF inside a modal or drawer (giving a native feel).
- **Option B (Simple):** Use an `<iframe>` or `<embed>` tag to leverage the browser's built-in PDF viewer inside a modal.
5. Add shorthand expansion (VERY IMPORTANT)
Doctors LOVE shorthand.
Example:
fev+cgh+ba
AI expands:
Fever
Cough
Body ache
This single feature feels magical.

## Best practical sources for YOU right now

You want:

1. symptom list
2. symptom ↔ disease mapping
3. prevalence/rarity
4. structured relationships

These are the best real-world datasets/sources.

---

# 1. HPO (Human Phenotype Ontology)

## BEST for symptom ↔ disease relationships

Official:
[Human Phenotype Ontology](https://hpo.jax.org?utm_source=chatgpt.com)

Downloads:
[HPO Downloads](https://hpo.jax.org/app/download/annotation?utm_source=chatgpt.com)

### Most important file:

```text id="4fbgv9"
phenotype.hpoa
```

This file contains:

```text id="b2cw9o"
Disease ↔ Symptom relationships
```

Example structure:
| Disease | Symptom | Frequency |
|---|---|
| Pneumonia | Fever | Frequent |
| Pneumonia | Cough | Very frequent |

This is probably the MOST useful immediate dataset for MEIOSIS.

---

# 2. SNOMED CT

## BEST for professional terminology + hierarchy

Official:
[SNOMED CT Downloads](https://www.snomed.org/snomed-ct/get-snomed?utm_source=chatgpt.com)

India access:
[NRCeS India SNOMED CT](https://www.nrces.in/standards/snomed-ct?utm_source=chatgpt.com)

---

# How SNOMED is structured

SNOMED is NOT like:

```text id="ntwl9g"
symptoms table
diseases table
```

Instead it’s more like:

# graph relationships

Core tables:

| Table         | Purpose                |
| ------------- | ---------------------- |
| Concepts      | all medical concepts   |
| Descriptions  | human-readable names   |
| Relationships | links between concepts |

---

# Example SNOMED structure

## Concept table

| id        | active |
| --------- | ------ |
| 386661006 | 1      |

---

## Description table

| conceptId | term  |
| --------- | ----- |
| 386661006 | Fever |

---

## Relationship table

| sourceId | destinationId | typeId |
|---|---|
| Fever | Clinical finding | IS_A |

---

So yes:

# it behaves like foreign-key graph relationships

Not simple grouped JSON.

This is why SNOMED is powerful.

---

# 3. Disease prevalence / rarity

## Orphanet

[Orphanet Downloads](https://www.orphadata.com?utm_source=chatgpt.com)

Contains:

* disease prevalence
* rare disease frequency
* phenotype associations

---

# 4. ICD-10 disease coding

WHO ICD:
[ICD-10 Browser](https://icd.who.int/browse10/2019/en?utm_source=chatgpt.com)

Useful for:

* diagnosis coding
* billing
* standardized disease IDs

---

# BEST ARCHITECTURE FOR YOU

Honestly:
DON’T use SNOMED raw in frontend.

Instead:

## Build your own simplified relational layer

---

# Recommended database structure

## symptoms

```sql id="hbl7pi"
id
name
snomed_code
body_system
```

---

## diseases

```sql id="3zmx13"
id
name
icd10_code
prevalence
specialty
```

---

## disease_symptoms

```sql id="u6r4vj"
disease_id
symptom_id
frequency
weight
```

Example:

| disease   | symptom | frequency     |
| --------- | ------- | ------------- |
| Pneumonia | Fever   | Very Frequent |

---

# Where frequency comes from

HPO already provides things like:

* frequent
* occasional
* very frequent

You can convert them numerically later:

```text id="m6uqvf"
Very frequent = 0.9
Frequent = 0.7
Occasional = 0.3
Rare = 0.1
```

---

# What I ACTUALLY recommend for MEIOSIS v1

## Download:

### HPO annotations first

Because:

* much easier
* already disease-linked
* symptom-focused
* practical

Then later:

* enrich with SNOMED codes

---

# Your smartest pipeline

```text id="yapcll"
HPO symptom-disease mapping
        ↓
Store in Supabase
        ↓
Add SNOMED IDs
        ↓
Build AI recommendation layer
        ↓
Adaptive symptom UI
```

---

# One extremely important thing

Do NOT show:

```text id="5z83x1"
Top disease prediction
```

to doctors initially.

Instead show:

```text id="g00x6h"
Possible considerations
```

ordered by:

* symptom match
* severity
* prevalence
* red flags

That is much safer and clinically realistic.

---

# Most useful immediate files for you

## Download these first:

### HPO annotations

```text id="b1jlwm"
phenotype.hpoa
```

### HPO ontology

```text id="j2cqv0"
hp.obo
```

### SNOMED concepts/descriptions

(only later)

---

# If you want the FASTEST path

Honestly:

Start with:

* HPO
* your own curated GP disease list
* manual relationship refinement

That’s enough to create:

* symptom suggestions
* AI recommendations
* adaptive EMR intelligence
* clinical pathways

without drowning in enterprise medical ontology complexity.
------------------------------------------------------------------------------Clinical Intelligence & Personalized Suggestions Plan
This plan outlines a high-fidelity system for tracking clinical documentation patterns (medicines and symptoms) and providing "magical" smart suggestions tailored to each individual doctor.

1. Data Architecture: The Clinical "Brain"
To achieve per-doctor accuracy, we implement a multi-tiered tracking system in the database.

Tier 1: Frequency Tracking (doctor_clinical_stats)
Tracks raw usage counts to power "Frequently Used" lists.

Fields: doctor_id, type (MEDICINE | SYMPTOM | DIAGNOSIS), identifier (Name or ID), count, last_used.
Logic: Every time an EMR is saved, we increment counts for all clinical entities used.
Tier 2: Contextual Co-occurrence (clinical_graph_nodes)
The "Overengineered" part. This tracks relationships between clinical entities.

Concept: If you document "High Fever," what do you usually prescribe next? (e.g., Paracetamol).
Logic: Create a weighted adjacency list: Item A -> Item B = Weight.
Output: When "Fever" is added, the system immediately prioritizes medicines that have the highest "Weight" association with "Fever" for that specific doctor.
2. Smart Suggestion Engine
The goal is to provide suggestions that feel like the system is reading the doctor's mind.

A. Semantic Similarity (Vector Search)
Instead of simple keyword matching, we use Embeddings (via Supabase pgvector).

We convert clinical notes and diagnoses into vectors.
Query: "Show me what I usually prescribe for patients with similar symptoms to this current case."
Accuracy: This handles synonyms (e.g., "Cephalgia" vs "Headache") perfectly.
B. The "Smart Tag" Ranking Algorithm
Suggestions in the FloatingAssistingTags sidebar will be ranked by a composite score:

Global Frequency (30%): Standard medical guidelines.
Personal Frequency (50%): The doctor's own unique clinical "style."
Contextual Relevance (20%): Items frequently used together with currently entered data.
3. Implementation Workflow
Step 1: Background Ingestion (The "Quiet" Phase)
Implement a backend worker that parses past_appointments and populates the doctor_clinical_stats and clinical_graph_nodes tables.
No UI changes yet; just building the "memory."
Step 2: The Intel API
Create /intel/suggestions endpoint.
Input: current_symptoms[], doctor_id.
Output: Top 10 symptoms (to add next) and Top 5 medicines (likely to be prescribed).
Step 4: High-Fidelity UI Integration
Ghost Input: As the doctor types in the Prescription panel, "Ghost Text" appears (light grey) suggesting the most likely medicine. Pressing Tab completes it.
Dynamic Pills: The FloatingAssistingTags sidebar updates in real-time. As soon as "Cough" is added, "Expectorant" and "Chest X-Ray" pills appear at the top of the list.
4. Why this is the "Best" Approach
Unique for each doctor: Dr. A (Pediatrician) and Dr. B (Cardiologist) will see completely different suggestion sets for the same initial symptom.
Accuracy: By combining raw frequency with contextual co-occurrence, the system avoids suggesting irrelevant "popular" meds if the current context doesn't fit.
No Manual Setup: The system learns purely from the doctor's existing documentation habits. No "template" configuration is required; the "template" is the doctor's history itself.
-----------------------------------------------------------------------------
