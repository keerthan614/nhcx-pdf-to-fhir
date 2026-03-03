/**
 * FHIR Resource Builders for PS2
 * Builds Patient, Organization, Practitioner, Observation, DiagnosticReport,
 * Condition, Encounter, Composition, MedicationRequest
 */
const { v4: uuid } = require('uuid');

const NRCES_BASE = 'https://nrces.in/ndhm/fhir/r4/StructureDefinition';

// ─── Patient ─────────────────────────────────────────────
function buildPatient(data) {
    const id = `patient-${data.patientId || uuid().substring(0, 8)}`;
    const resource = {
        resourceType: 'Patient',
        id,
        meta: { profile: [`${NRCES_BASE}/Patient`] },
        identifier: [{
            system: 'https://hospital.example.org/patients',
            value: data.patientId || id
        }]
    };

    if (data.fullName && data.fullName !== 'anonymous') {
        const parts = data.fullName.split(/\s+/);
        resource.name = [{ use: 'official', family: parts.pop() || '', given: parts.length ? parts : [''] }];
    } else {
        resource.name = [{ use: 'anonymous', text: 'Anonymous Patient' }];
    }

    if (data.gender) resource.gender = data.gender;
    if (data.dob) resource.birthDate = data.dob;
    if (data.phone) resource.telecom = [{ system: 'phone', value: data.phone }];
    if (data.address) resource.address = [{ text: data.address }];

    return resource;
}

// ─── Organization ────────────────────────────────────────
function buildOrganization(name, type = 'prov') {
    const id = `org-${type}-${uuid().substring(0, 8)}`;
    return {
        resourceType: 'Organization',
        id,
        meta: { profile: [`${NRCES_BASE}/Organization`] },
        identifier: [{ system: 'https://facility.ndhm.gov.in', value: id }],
        name: name || 'Healthcare Facility',
        type: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/organization-type', code: type, display: type === 'prov' ? 'Healthcare Provider' : 'Insurance Company' }] }]
    };
}

// ─── Practitioner ────────────────────────────────────────
function buildPractitioner(name) {
    const id = `practitioner-${uuid().substring(0, 8)}`;
    const parts = (name || 'Doctor').split(/\s+/);
    return {
        resourceType: 'Practitioner',
        id,
        meta: { profile: [`${NRCES_BASE}/Practitioner`] },
        identifier: [{ system: 'https://doctor.ndhm.gov.in', value: id }],
        name: [{ family: parts.pop() || '', given: parts, prefix: ['Dr'] }]
    };
}

// ─── Observation (Lab Test Result) ───────────────────────
function buildObservation(test, patientId, encounterId) {
    const id = `obs-${uuid().substring(0, 8)}`;
    const obs = {
        resourceType: 'Observation',
        id,
        meta: { profile: [`${NRCES_BASE}/ObservationVitalSigns`] },
        status: 'final',
        category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'laboratory', display: 'Laboratory' }] }],
        code: { text: test.name },
        subject: { reference: `Patient/${patientId}` },
        effectiveDateTime: new Date().toISOString()
    };

    if (encounterId) obs.encounter = { reference: `Encounter/${encounterId}` };

    if (test.valueString) {
        obs.valueString = test.valueString;
    } else if (test.value !== undefined && test.value !== null) {
        obs.valueQuantity = { value: test.value, unit: test.unit || '', system: 'http://unitsofmeasure.org' };
    }

    if (test.referenceRange) {
        const parts = test.referenceRange.split(/[\-–]/);
        const range = {};
        if (parts[0] && !isNaN(parseFloat(parts[0]))) range.low = { value: parseFloat(parts[0]), unit: test.unit || '' };
        if (parts[1] && !isNaN(parseFloat(parts[1]))) range.high = { value: parseFloat(parts[1]), unit: test.unit || '' };
        if (Object.keys(range).length > 0) obs.referenceRange = [range];
    }

    return obs;
}

// ─── Observation (Vital Sign) ────────────────────────────
function buildVitalSign(name, value, unit, patientId) {
    const code = getVitalCode(name);
    return {
        resourceType: 'Observation',
        id: `vital-${uuid().substring(0, 8)}`,
        meta: { profile: [`${NRCES_BASE}/ObservationVitalSigns`] },
        status: 'final',
        category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'vital-signs', display: 'Vital Signs' }] }],
        code: { coding: [{ system: 'http://loinc.org', code: code.code, display: code.display }], text: name },
        subject: { reference: `Patient/${patientId}` },
        valueQuantity: { value, unit, system: 'http://unitsofmeasure.org' }
    };
}

function getVitalCode(name) {
    const codes = {
        'Blood Pressure': { code: '85354-9', display: 'Blood pressure panel' },
        'Pulse': { code: '8867-4', display: 'Heart rate' },
        'Temperature': { code: '8310-5', display: 'Body temperature' },
        'SpO2': { code: '2708-6', display: 'Oxygen saturation' },
        'Respiratory Rate': { code: '9279-1', display: 'Respiratory rate' }
    };
    return codes[name] || { code: '8716-3', display: 'Vital signs' };
}

// ─── DiagnosticReport ────────────────────────────────────
function buildDiagnosticReport(diagData, patientId, observationIds) {
    const id = `diag-report-${uuid().substring(0, 8)}`;
    const report = {
        resourceType: 'DiagnosticReport',
        id,
        meta: { profile: [`${NRCES_BASE}/DiagnosticReportLab`] },
        identifier: [{ system: 'https://hospital.example.org/reports', value: diagData.labNo || id }],
        status: 'final',
        category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/v2-0074', code: 'LAB', display: 'Laboratory' }] }],
        code: { coding: [{ system: 'http://snomed.info/sct', code: '4321000179101', display: 'Laboratory report' }], text: diagData.reportType || 'Laboratory Report' },
        subject: { reference: `Patient/${patientId}` },
        effectiveDateTime: new Date().toISOString(),
        issued: new Date().toISOString(),
        result: observationIds.map(obsId => ({ reference: `Observation/${obsId}` }))
    };

    if (diagData.findings) {
        report.conclusion = Object.values(diagData.findings).join('. ');
    }

    if (diagData.specimen) {
        report.specimen = [{ display: diagData.specimen }];
    }

    return report;
}

// ─── Condition ───────────────────────────────────────────
function buildCondition(diagnosisText, patientId) {
    const snomedMapper = require('../extractors/snomedMapper');
    const id = `condition-${uuid().substring(0, 8)}`;
    const snomed = snomedMapper.mapDiagnosis(diagnosisText);

    return {
        resourceType: 'Condition',
        id,
        meta: { profile: [`${NRCES_BASE}/Condition`] },
        clinicalStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-clinical', code: 'active' }] },
        code: {
            coding: [{ system: 'http://snomed.info/sct', code: snomed.code, display: snomed.display }],
            text: diagnosisText
        },
        subject: { reference: `Patient/${patientId}` },
        recordedDate: new Date().toISOString()
    };
}

// ─── Encounter ───────────────────────────────────────────
function buildEncounter(data, patientId) {
    const id = `encounter-${uuid().substring(0, 8)}`;
    return {
        resourceType: 'Encounter',
        id,
        meta: { profile: [`${NRCES_BASE}/Encounter`] },
        status: 'finished',
        class: { system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode', code: 'IMP', display: 'inpatient encounter' },
        subject: { reference: `Patient/${patientId}` },
        period: {
            start: data.admissionDate || new Date().toISOString(),
            end: data.dischargeDate || new Date().toISOString()
        }
    };
}

// ─── Composition (Discharge Summary) ─────────────────────
function buildComposition(dischargeData, patientId, encounterId, orgId, practitionerId, sectionRefs) {
    const id = `composition-${uuid().substring(0, 8)}`;
    const sections = [];

    if (dischargeData.chiefComplaint) {
        sections.push({
            title: 'Chief Complaint',
            code: { coding: [{ system: 'http://loinc.org', code: '10154-3', display: 'Chief complaint' }] },
            text: { status: 'generated', div: `<div xmlns="http://www.w3.org/1999/xhtml">${dischargeData.chiefComplaint}</div>` }
        });
    }

    if (dischargeData.diagnosis || dischargeData.finalDiagnosis) {
        sections.push({
            title: 'Diagnosis',
            code: { coding: [{ system: 'http://loinc.org', code: '29308-4', display: 'Diagnosis' }] },
            text: { status: 'generated', div: `<div xmlns="http://www.w3.org/1999/xhtml">${dischargeData.finalDiagnosis || dischargeData.diagnosis}</div>` },
            entry: sectionRefs.conditions?.map(id => ({ reference: `Condition/${id}` })) || []
        });
    }

    if (dischargeData.treatmentGiven || dischargeData.treatmentAdvised) {
        sections.push({
            title: 'Treatment',
            code: { coding: [{ system: 'http://loinc.org', code: '18776-5', display: 'Plan of care' }] },
            text: { status: 'generated', div: `<div xmlns="http://www.w3.org/1999/xhtml">${dischargeData.treatmentGiven || ''}\n${dischargeData.treatmentAdvised || ''}</div>` }
        });
    }

    if (dischargeData.medications.length > 0) {
        sections.push({
            title: 'Medications',
            code: { coding: [{ system: 'http://loinc.org', code: '10160-0', display: 'Medications' }] },
            text: { status: 'generated', div: `<div xmlns="http://www.w3.org/1999/xhtml">${dischargeData.medications.map(m => m.raw || m.name).join('<br/>')}</div>` },
            entry: sectionRefs.medications?.map(id => ({ reference: `MedicationRequest/${id}` })) || []
        });
    }

    if (dischargeData.followUp) {
        sections.push({
            title: 'Follow-up',
            code: { coding: [{ system: 'http://loinc.org', code: '18776-5', display: 'Plan of care' }] },
            text: { status: 'generated', div: `<div xmlns="http://www.w3.org/1999/xhtml">${dischargeData.followUp}</div>` }
        });
    }

    return {
        resourceType: 'Composition',
        id,
        meta: { profile: [`${NRCES_BASE}/DischargeSummaryRecord`] },
        status: 'final',
        type: {
            coding: [{ system: 'http://snomed.info/sct', code: '373942005', display: 'Discharge summary' }]
        },
        subject: { reference: `Patient/${patientId}` },
        encounter: { reference: `Encounter/${encounterId}` },
        date: new Date().toISOString(),
        author: [{ reference: `Practitioner/${practitionerId}` }],
        title: 'Discharge Summary',
        custodian: { reference: `Organization/${orgId}` },
        section: sections
    };
}

// ─── MedicationRequest ───────────────────────────────────
function buildMedicationRequest(med, patientId, practitionerId) {
    const id = `medrq-${uuid().substring(0, 8)}`;
    return {
        resourceType: 'MedicationRequest',
        id,
        meta: { profile: [`${NRCES_BASE}/MedicationRequest`] },
        status: 'active',
        intent: 'order',
        medicationCodeableConcept: { text: med.name },
        subject: { reference: `Patient/${patientId}` },
        requester: { reference: `Practitioner/${practitionerId}` },
        dosageInstruction: [{
            text: `${med.dose} ${med.frequency}`.trim() || med.raw || med.name,
            timing: med.frequency ? { code: { text: med.frequency } } : undefined
        }]
    };
}

// ─── DocumentReference (for original PDF) ────────────────
function buildDocumentReference(filename, docType, patientId) {
    const id = `docref-${uuid().substring(0, 8)}`;
    return {
        resourceType: 'DocumentReference',
        id,
        meta: { profile: [`${NRCES_BASE}/DocumentReference`] },
        status: 'current',
        type: {
            coding: [{
                system: 'http://snomed.info/sct',
                code: docType === 'diagnostic_report' ? '4321000179101' : '373942005',
                display: docType === 'diagnostic_report' ? 'Laboratory report' : 'Discharge summary'
            }]
        },
        subject: { reference: `Patient/${patientId}` },
        description: filename,
        content: [{
            attachment: {
                contentType: 'application/pdf',
                title: filename
            }
        }]
    };
}

module.exports = {
    buildPatient, buildOrganization, buildPractitioner, buildObservation,
    buildVitalSign, buildDiagnosticReport, buildCondition, buildEncounter,
    buildComposition, buildMedicationRequest, buildDocumentReference
};
