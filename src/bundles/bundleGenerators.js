/**
 * FHIR Bundle Generators for PS2
 * Generates DiagnosticReportBundle, DischargeSummaryBundle, and ClaimBundle
 */
const { v4: uuid } = require('uuid');
const {
    buildPatient, buildOrganization, buildPractitioner, buildObservation,
    buildVitalSign, buildDiagnosticReport, buildCondition, buildEncounter,
    buildComposition, buildMedicationRequest, buildDocumentReference
} = require('../fhir/builders');

const NRCES_BASE = 'https://nrces.in/ndhm/fhir/r4/StructureDefinition';

// ─── Create a FHIR Collection Bundle ─────────────────────
function createBundle(profileName, entries) {
    const bundleId = uuid();
    return {
        resourceType: 'Bundle',
        id: bundleId,
        meta: {
            lastUpdated: new Date().toISOString(),
            profile: [`${NRCES_BASE}/${profileName}`]
        },
        identifier: { system: 'https://hospital.example.org/bundles', value: bundleId },
        type: 'collection',
        timestamp: new Date().toISOString(),
        entry: entries.map(resource => ({
            fullUrl: `${resource.resourceType}/${resource.id}`,
            resource
        }))
    };
}

// ─── DiagnosticReport Bundle ─────────────────────────────
function generateDiagnosticReportBundle(patientData, diagData, filename) {
    const patient = buildPatient(patientData);
    const org = buildOrganization(diagData.organization || 'Laboratory');
    const practitioner = buildPractitioner(diagData.referringDoctor);

    // Build Observations for each test result
    const observations = [];
    for (const test of diagData.tests) {
        const obs = buildObservation(test, patient.id);
        observations.push(obs);
    }

    // Build DiagnosticReport referencing observations
    const report = buildDiagnosticReport(diagData, patient.id, observations.map(o => o.id));
    report.performer = [{ reference: `Organization/${org.id}` }];

    // Build DocumentReference for original PDF
    const docRef = buildDocumentReference(filename, 'diagnostic_report', patient.id);

    const entries = [report, patient, org, practitioner, ...observations, docRef];
    return createBundle('DiagnosticReportBundle', entries);
}

// ─── Discharge Summary Bundle ────────────────────────────
function generateDischargeSummaryBundle(patientData, dischargeData, filename) {
    const patient = buildPatient(patientData);
    const org = buildOrganization(dischargeData.organization || 'Hospital');
    const practitioner = buildPractitioner(dischargeData.doctorName);
    const encounter = buildEncounter(dischargeData, patient.id);

    // Build Conditions from diagnosis
    const conditions = [];
    const diagnosisText = dischargeData.finalDiagnosis || dischargeData.diagnosis;
    if (diagnosisText) {
        // Split by common delimiters
        const diagnoses = diagnosisText.split(/[,;\/\n]+/).map(d => d.trim()).filter(d => d.length > 2);
        for (const diag of diagnoses.slice(0, 5)) {
            conditions.push(buildCondition(diag, patient.id));
        }
    }

    // Build MedicationRequests
    const medRequests = [];
    for (const med of dischargeData.medications.slice(0, 10)) {
        medRequests.push(buildMedicationRequest(med, patient.id, practitioner.id));
    }

    // Build Vital Sign Observations
    const vitals = [];
    if (dischargeData.vitals.bloodPressure) {
        vitals.push(buildVitalSign('Blood Pressure', dischargeData.vitals.bloodPressure, 'mmHg', patient.id));
    }
    if (dischargeData.vitals.pulse) {
        vitals.push(buildVitalSign('Pulse', dischargeData.vitals.pulse, '/min', patient.id));
    }
    if (dischargeData.vitals.temperature) {
        vitals.push(buildVitalSign('Temperature', dischargeData.vitals.temperature, '°F', patient.id));
    }
    if (dischargeData.vitals.spo2) {
        vitals.push(buildVitalSign('SpO2', dischargeData.vitals.spo2, '%', patient.id));
    }

    // Build Composition
    const sectionRefs = {
        conditions: conditions.map(c => c.id),
        medications: medRequests.map(m => m.id)
    };
    const composition = buildComposition(dischargeData, patient.id, encounter.id, org.id, practitioner.id, sectionRefs);

    // DocumentReference for original PDF
    const docRef = buildDocumentReference(filename, 'discharge_summary', patient.id);

    const entries = [composition, patient, org, practitioner, encounter, ...conditions, ...medRequests, ...vitals, docRef];
    return createBundle('DischargeSummaryBundle', entries);
}

// ─── ClaimBundle (wrapping clinical docs as supporting info) ───
function generateClaimBundle(patientData, extractedData, docType, filename) {
    const patient = buildPatient(patientData);
    const providerOrg = buildOrganization(extractedData.organization || 'Hospital', 'prov');
    const insurerOrg = buildOrganization('National Insurance Co.', 'ins');
    const practitioner = buildPractitioner(extractedData.doctorName || extractedData.referringDoctor);

    const diagnosisText = extractedData.finalDiagnosis || extractedData.diagnosis || extractedData.reportType || 'Clinical Document';
    const condition = buildCondition(diagnosisText, patient.id);

    // Build Claim resource
    const claimId = `claim-${uuid().substring(0, 8)}`;
    const claim = {
        resourceType: 'Claim',
        id: claimId,
        meta: { profile: [`${NRCES_BASE}/Claim`] },
        status: 'active',
        type: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/claim-type', code: 'institutional', display: 'Institutional' }] },
        use: 'claim',
        patient: { reference: `Patient/${patient.id}` },
        created: new Date().toISOString(),
        provider: { reference: `Organization/${providerOrg.id}` },
        insurer: { reference: `Organization/${insurerOrg.id}` },
        priority: { coding: [{ code: 'normal' }] },
        diagnosis: [{
            sequence: 1,
            diagnosisReference: { reference: `Condition/${condition.id}` }
        }],
        supportingInfo: [{
            sequence: 1,
            category: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/claiminformationcategory', code: 'attachment', display: 'Attachment' }] },
            valueAttachment: {
                contentType: 'application/pdf',
                title: filename
            }
        }],
        insurance: [{
            sequence: 1,
            focal: true,
            coverage: { display: 'Coverage' }
        }]
    };

    const docRef = buildDocumentReference(filename, docType, patient.id);

    const entries = [claim, patient, providerOrg, insurerOrg, practitioner, condition, docRef];
    return createBundle('ClaimBundle', entries);
}

module.exports = { generateDiagnosticReportBundle, generateDischargeSummaryBundle, generateClaimBundle };
