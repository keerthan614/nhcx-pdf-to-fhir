<![CDATA[# 📄 NHCX PDF Clinical Documents → FHIR R4 Converter

> **AI-powered microservice** that ingests clinical PDFs (Diagnostic Reports, Discharge Summaries), auto-detects document type using NLP, and generates **NHCX-compliant FHIR R4 bundles** for claim submission workflows.

[![Live Demo](https://img.shields.io/badge/🚀_Live_Demo-View_Project-6366f1?style=for-the-badge)](https://keerthan614.github.io/nhcx-pdf-to-fhir)
[![Node.js](https://img.shields.io/badge/Node.js-18+-339933?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org)
[![FHIR R4](https://img.shields.io/badge/FHIR-R4-ef4444?style=flat-square)](https://hl7.org/fhir/R4/)
[![NHCX](https://img.shields.io/badge/NHCX-Compliant-06b6d4?style=flat-square)](https://nhcx.abdm.gov.in)
[![NHA Hackathon](https://img.shields.io/badge/NHA_Hackathon-PS--02-10b981?style=flat-square)](https://nha.gov.in)
[![License](https://img.shields.io/badge/License-MIT-f59e0b?style=flat-square)](LICENSE)

---

## ✨ Features

- 🧠 **NLP Auto-Detection** — Distinguishes Diagnostic Reports from Discharge Summaries with 89% confidence
- 📋 **Intelligent Extraction** — Extracts patient info, diagnoses, procedures, vitals from unstructured PDF text
- 🗺️ **SNOMED CT / ICD-10 Mapping** — Configuration-driven clinical code mapping
- 📦 **3 FHIR Bundle Types** — DiagnosticReport, DischargeSummary, and Claim bundles
- ✅ **NRCeS Profile Validation** — Built-in validation with error reporting
- 🖥️ **Web Dashboard** — Drag-and-drop PDF upload with FHIR JSON preview
- 👨‍⚕️ **Human Review Panel** — Verify and correct extracted data before final bundle generation

## 📈 Results

| Metric | Value |
|--------|-------|
| PDFs Processed | **118** (42 diagnostic + 72 discharge + 4 test) |
| FHIR Bundles Generated | **228** |
| Errors | **0** |
| Auto-Detection Accuracy | **89%** |
| Bundle Types | **3** (DiagnosticReport, DischargeSummary, Claim) |

## 🚀 Quick Start

```bash
# Clone the repository
git clone https://github.com/keerthan614/nhcx-pdf-to-fhir.git
cd nhcx-pdf-to-fhir

# Install dependencies
npm install

# Start the server
npm start

# Open in browser
open http://localhost:3001
```

Upload any clinical PDF to convert it to FHIR R4 bundles.

## 🔌 API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/convert` | Upload clinical PDFs → returns FHIR bundles |
| `GET` | `/api/health` | Health check |

## 🏗️ Architecture

```
┌──────────────────────────────────────────────────────┐
│              Web Dashboard + Human Review             │
│         (Drag & Drop + Data Verification)             │
└──────────────────────┬───────────────────────────────┘
                       │
┌──────────────────────▼───────────────────────────────┐
│              PDF Parser (pdf-parse)                    │
│            Text extraction from PDFs                  │
└──────────────────────┬───────────────────────────────┘
                       │
┌──────────────────────▼───────────────────────────────┐
│          NLP Document Type Classifier                 │
│    Diagnostic Report vs Discharge Summary (89%)       │
└──────────────────────┬───────────────────────────────┘
                       │
┌──────────────────────▼───────────────────────────────┐
│         Clinical Data Extractors                      │
│  Patient │ Diagnoses │ Procedures │ Vitals │ Labs     │
└──────────────────────┬───────────────────────────────┘
                       │
┌──────────────────────▼───────────────────────────────┐
│        SNOMED CT / ICD-10 Mapper + FHIR Builder       │
│  DiagnosticReport │ DischargeSummary │ Claim bundles  │
└──────────────────────┬───────────────────────────────┘
                       │
┌──────────────────────▼───────────────────────────────┐
│         NRCeS Profile Validator                       │
└──────────────────────┬───────────────────────────────┘
                       │
                       ▼
              NHCX FHIR R4 Bundles
```

## 📁 Project Structure

```
nhcx-pdf-to-fhir/
├── config/                        # SNOMED/ICD mapping configs
├── public/
│   └── index.html                 # Web dashboard with review panel
├── src/
│   ├── server.js                  # Express API server
│   ├── parsers/                   # PDF parsing layer
│   ├── extractors/                # Clinical data extractors
│   ├── fhir/                      # FHIR resource builders
│   ├── bundles/                   # Bundle generators
│   ├── validator/                 # NRCeS validation
│   └── output/                    # Bulk output generator
├── sample-output/                 # Sample FHIR R4 bundles
└── package.json
```

## 🛠️ Tech Stack

| Component | Technology |
|-----------|-----------|
| Runtime | Node.js 18+ |
| Framework | Express.js |
| PDF Parsing | pdf-parse |
| NLP | Custom confidence scoring |
| Config | js-yaml, xlsx |
| Code Mapping | SNOMED CT, ICD-10 |

## 📄 License

MIT License — Built for the NHA NHCX Hackathon (PS-02)

---

**Author:** Keerthan Reddy | **Participant ID:** NHA_304460
]]>
