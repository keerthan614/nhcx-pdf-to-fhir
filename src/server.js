/**
 * NHCX PDF-to-FHIR Converter — Express Server
 */
const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const { extractPdfText, extractPdfPages } = require('./parsers/pdfParser');
const { detectDocumentType } = require('./parsers/documentDetector');
const { extractPatientData } = require('./extractors/patientExtractor');
const { extractDiagnosticData } = require('./extractors/diagnosticExtractor');
const { extractDischargeData } = require('./extractors/dischargeExtractor');
const { generateDiagnosticReportBundle, generateDischargeSummaryBundle, generateClaimBundle } = require('./bundles/bundleGenerators');
const { validateBundle } = require('./validator/validator');

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(express.json({ limit: '50mb' }));
app.use(express.static(path.join(__dirname, '../public')));

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 50 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        if (ext === '.pdf') cb(null, true);
        else cb(new Error('Only PDF files are accepted'));
    }
});

// ─── POST /api/convert — Convert PDF to FHIR ────────────
app.post('/api/convert', upload.array('files', 20), async (req, res) => {
    try {
        const files = req.files;
        if (!files || files.length === 0) {
            return res.status(400).json({ error: 'No PDF files uploaded' });
        }

        const outputBundleType = req.body.bundleType || 'auto'; // auto, diagnostic, discharge, claim
        const results = [];

        for (const file of files) {
            console.log(`[CONVERT] Processing: ${file.originalname} (${file.size} bytes)`);

            try {
                // Step 1: Extract text
                const { text, pages } = await extractPdfText(file.buffer);
                console.log(`[CONVERT] Extracted ${text.length} chars from ${pages} pages`);

                // Step 2: Detect document type
                const detection = detectDocumentType(text);
                console.log(`[CONVERT] Detected: ${detection.type} (confidence: ${detection.confidence}%)`);

                // Step 3: Extract patient data
                const patientData = extractPatientData(text);

                // Step 4: Extract clinical data based on type
                let bundles = [];

                if (detection.type === 'diagnostic_report' && outputBundleType !== 'discharge') {
                    const diagData = extractDiagnosticData(text);
                    console.log(`[CONVERT] Extracted ${diagData.tests.length} test results`);

                    // Generate DiagnosticReport bundle
                    const drBundle = generateDiagnosticReportBundle(patientData, diagData, file.originalname);
                    const drValidation = validateBundle(drBundle);
                    bundles.push({
                        bundleType: 'DiagnosticReportBundle',
                        bundleId: drBundle.id,
                        entryCount: drBundle.entry.length,
                        fhirBundle: drBundle,
                        valid: drValidation.valid,
                        errors: drValidation.errors,
                        warnings: drValidation.warnings,
                        extractedData: { patient: patientData, diagnostic: diagData }
                    });

                    // Also generate ClaimBundle if requested
                    if (outputBundleType === 'claim' || outputBundleType === 'auto') {
                        const claimBundle = generateClaimBundle(patientData, diagData, 'diagnostic_report', file.originalname);
                        const claimValidation = validateBundle(claimBundle);
                        bundles.push({
                            bundleType: 'ClaimBundle',
                            bundleId: claimBundle.id,
                            entryCount: claimBundle.entry.length,
                            fhirBundle: claimBundle,
                            valid: claimValidation.valid,
                            errors: claimValidation.errors,
                            warnings: claimValidation.warnings
                        });
                    }
                } else if (detection.type === 'discharge_summary' && outputBundleType !== 'diagnostic') {
                    const dischargeData = extractDischargeData(text);
                    console.log(`[CONVERT] Extracted: diagnosis="${dischargeData.diagnosis}", meds=${dischargeData.medications.length}`);

                    // Generate DischargeSummary bundle
                    const dsBundle = generateDischargeSummaryBundle(patientData, dischargeData, file.originalname);
                    const dsValidation = validateBundle(dsBundle);
                    bundles.push({
                        bundleType: 'DischargeSummaryBundle',
                        bundleId: dsBundle.id,
                        entryCount: dsBundle.entry.length,
                        fhirBundle: dsBundle,
                        valid: dsValidation.valid,
                        errors: dsValidation.errors,
                        warnings: dsValidation.warnings,
                        extractedData: { patient: patientData, discharge: dischargeData }
                    });

                    // Also generate ClaimBundle
                    if (outputBundleType === 'claim' || outputBundleType === 'auto') {
                        const claimBundle = generateClaimBundle(patientData, dischargeData, 'discharge_summary', file.originalname);
                        const claimValidation = validateBundle(claimBundle);
                        bundles.push({
                            bundleType: 'ClaimBundle',
                            bundleId: claimBundle.id,
                            entryCount: claimBundle.entry.length,
                            fhirBundle: claimBundle,
                            valid: claimValidation.valid,
                            errors: claimValidation.errors,
                            warnings: claimValidation.warnings
                        });
                    }
                } else {
                    // Unknown — try both extractors
                    const diagData = extractDiagnosticData(text);
                    const drBundle = generateDiagnosticReportBundle(patientData, diagData, file.originalname);
                    const drValidation = validateBundle(drBundle);
                    bundles.push({
                        bundleType: 'DiagnosticReportBundle',
                        bundleId: drBundle.id,
                        entryCount: drBundle.entry.length,
                        fhirBundle: drBundle,
                        valid: drValidation.valid,
                        errors: drValidation.errors,
                        warnings: drValidation.warnings
                    });
                }

                results.push({
                    filename: file.originalname,
                    documentType: detection.type,
                    confidence: detection.confidence,
                    pages,
                    textLength: text.length,
                    bundles
                });

            } catch (fileErr) {
                console.error(`[CONVERT] Error processing ${file.originalname}:`, fileErr.message);
                results.push({
                    filename: file.originalname,
                    error: fileErr.message,
                    bundles: []
                });
            }
        }

        // Summary
        const allBundles = results.flatMap(r => r.bundles);
        const summary = {
            totalFiles: files.length,
            totalBundles: allBundles.length,
            validBundles: allBundles.filter(b => b.valid).length,
            totalErrors: allBundles.reduce((s, b) => s + b.errors.length, 0),
            totalWarnings: allBundles.reduce((s, b) => s + b.warnings.length, 0),
            diagnosticReports: allBundles.filter(b => b.bundleType === 'DiagnosticReportBundle').length,
            dischargeSummaries: allBundles.filter(b => b.bundleType === 'DischargeSummaryBundle').length,
            claimBundles: allBundles.filter(b => b.bundleType === 'ClaimBundle').length
        };

        console.log(`[CONVERT] Done: ${summary.totalBundles} bundles (${summary.validBundles} valid, ${summary.totalErrors} errors)`);

        res.json({ success: true, results, summary, bundles: allBundles });

    } catch (err) {
        console.error('[CONVERT] Error:', err);
        res.status(500).json({ error: err.message });
    }
});

// ─── GET /api/health ─────────────────────────────────────
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', service: 'nhcx-pdf-fhir-converter', version: '1.0.0' });
});

// ─── Start Server ────────────────────────────────────────
app.listen(PORT, () => {
    console.log(`\n  🏥 NHCX PDF-to-FHIR Converter`);
    console.log(`  ────────────────────────────────`);
    console.log(`  🌐 Server: http://localhost:${PORT}`);
    console.log(`  📄 Upload PDFs to convert to FHIR\n`);
});
