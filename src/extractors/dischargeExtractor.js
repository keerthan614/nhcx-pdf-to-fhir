/**
 * Discharge Summary Data Extractor
 * Extracts clinical sections: vitals, diagnoses, treatment, medications, follow-up
 */

function extractDischargeData(text) {
    const result = {
        admissionDate: null,
        dischargeDate: null,
        chiefComplaint: null,
        historyOfPresentIllness: null,
        pastHistory: null,
        diagnosis: null,
        finalDiagnosis: null,
        provisionalDiagnosis: null,
        vitals: {},
        treatmentGiven: null,
        treatmentAdvised: null,
        medications: [],
        investigations: null,
        operativeNotes: null,
        conditionAtDischarge: null,
        followUp: null,
        adviceOnDischarge: null,
        doctorName: null,
        department: null,
        ward: null,
        organization: null
    };

    // Admission/Discharge dates
    const doaPatterns = [
        /(?:d\.?o\.?a\.?|date\s*of\s*admission|admit\s*date|admitted\s*on)\s*[:\-]\s*([\d\-\/\w\s,]+?)(?:\n|$)/i
    ];
    for (const p of doaPatterns) {
        const m = text.match(p);
        if (m) { result.admissionDate = m[1].trim(); break; }
    }

    const dodPatterns = [
        /(?:d\.?o\.?d\.?|date\s*of\s*discharge|discharge\s*date|discharged?\s*on)\s*[:\-]\s*([\d\-\/\w\s,]+?)(?:\n|$)/i
    ];
    for (const p of dodPatterns) {
        const m = text.match(p);
        if (m) { result.dischargeDate = m[1].trim(); break; }
    }

    // Chief Complaint
    const ccMatch = text.match(/(?:chief\s*complaint|presenting\s*complaint|reason\s*for\s*admission)\s*s?\s*[:\-]\s*(.+?)(?=\n\s*\n|\n[A-Z][a-z]+\s*[:\-])/is);
    if (ccMatch) result.chiefComplaint = ccMatch[1].trim();

    // History of Present Illness
    const hpiMatch = text.match(/(?:history\s*of\s*present\s*illness|hpi|present\s*history)\s*[:\-]\s*(.+?)(?=\n\s*\n|\n[A-Z][a-z]+\s*[:\-])/is);
    if (hpiMatch) result.historyOfPresentIllness = hpiMatch[1].trim();

    // Past History
    const pastMatch = text.match(/(?:past\s*(?:medical\s*)?history|pmh)\s*[:\-]\s*(.+?)(?=\n\s*\n|\n[A-Z][a-z]+\s*[:\-])/is);
    if (pastMatch) result.pastHistory = pastMatch[1].trim();

    // Diagnosis (multiple patterns)
    const diagPatterns = [
        /(?:final\s*diagnosis|discharge\s*diagnosis)\s*[:\-]\s*(.+?)(?=\n\s*\n|\n[A-Z][a-z]+\s*[:\-])/is,
        /(?:admitting\s*diagnosis|provisional\s*diagnosis)\s*[:\-]\s*(.+?)(?=\n\s*\n|\n[A-Z][a-z]+\s*[:\-])/is,
        /(?:diagnosis)\s*[:\-]\s*(.+?)(?=\n\s*\n|\n[A-Z][a-z]+\s*[:\-])/is
    ];
    for (const p of diagPatterns) {
        const m = text.match(p);
        if (m) {
            if (p.source.includes('final')) result.finalDiagnosis = m[1].trim();
            else if (p.source.includes('provisional|admitting')) result.provisionalDiagnosis = m[1].trim();
            if (!result.diagnosis) result.diagnosis = m[1].trim();
        }
    }

    // Vitals
    const bpMatch = text.match(/(?:bp|blood\s*pressure)\s*[:\-]?\s*(\d{2,3}\s*\/\s*\d{2,3})/i);
    if (bpMatch) result.vitals.bloodPressure = bpMatch[1];

    const pulseMatch = text.match(/(?:pulse|hr|heart\s*rate)\s*[:\-]?\s*(\d{2,3})/i);
    if (pulseMatch) result.vitals.pulse = parseInt(pulseMatch[1]);

    const tempMatch = text.match(/(?:temp(?:erature)?)\s*[:\-]?\s*(\d{2,3}\.?\d*)\s*(?:°?\s*[FC])?/i);
    if (tempMatch) result.vitals.temperature = parseFloat(tempMatch[1]);

    const spo2Match = text.match(/(?:spo2|sp\s*o2|oxygen\s*saturation)\s*[:\-]?\s*(\d{2,3})\s*%?/i);
    if (spo2Match) result.vitals.spo2 = parseInt(spo2Match[1]);

    const rrMatch = text.match(/(?:respiratory\s*rate|rr)\s*[:\-]?\s*(\d{1,2})/i);
    if (rrMatch) result.vitals.respiratoryRate = parseInt(rrMatch[1]);

    // Treatment Given
    const txGivenMatch = text.match(/(?:treatment\s*given|course\s*in\s*hospital|hospital\s*course|treatment\s*completed)\s*[:\-]\s*(.+?)(?=\n\s*\n|\n[A-Z][a-z]+\s*[:\-])/is);
    if (txGivenMatch) result.treatmentGiven = txGivenMatch[1].trim();

    // Treatment Advised / Advice on Discharge
    const txAdvisedMatch = text.match(/(?:treatment\s*advised|advice\s*(?:on|at)\s*discharge|discharge\s*advice|follow[\s\-]*up\s*advice)\s*[:\-]\s*(.+?)(?=\n\s*\n|\n[A-Z][a-z]+\s*[:\-]|$)/is);
    if (txAdvisedMatch) result.treatmentAdvised = txAdvisedMatch[1].trim();

    // Medications
    result.medications = extractMedications(text);

    // Investigations
    const invMatch = text.match(/(?:investigation|lab\s*results?|test\s*results?)\s*[:\-]\s*(.+?)(?=\n\s*\n|\n[A-Z][a-z]+\s*[:\-])/is);
    if (invMatch) result.investigations = invMatch[1].trim();

    // Operative Notes
    const opMatch = text.match(/(?:operative\s*notes?|procedure\s*done|surgery\s*performed)\s*[:\-]\s*(.+?)(?=\n\s*\n|\n[A-Z][a-z]+\s*[:\-])/is);
    if (opMatch) result.operativeNotes = opMatch[1].trim();

    // Condition at Discharge
    const condMatch = text.match(/(?:condition\s*(?:at|on)\s*discharge)\s*[:\-]\s*(.+?)(?:\n|$)/i);
    if (condMatch) result.conditionAtDischarge = condMatch[1].trim();

    // Follow-up
    const fuMatch = text.match(/(?:follow[\s\-]*up|review\s*(?:on|date))\s*[:\-]\s*(.+?)(?:\n|$)/i);
    if (fuMatch) result.followUp = fuMatch[1].trim();

    // Doctor
    const docMatch = text.match(/(?:consultant|attending\s*doctor|doctor|dr\.?\s*name|treated\s*by)\s*[:\-]\s*(.+?)(?:\n|$)/i);
    if (docMatch) result.doctorName = docMatch[1].trim();

    // Department
    const deptMatch = text.match(/(?:department|dept|specialit?y)\s*[:\-]?\s*(?:of\s+)?(.+?)(?:\n|$)/i);
    if (deptMatch) result.department = deptMatch[1].trim();

    // Organization
    const orgPatterns = [
        /^(.+?(?:hospital|medical|clinic|centre|center|institute).*?)$/im
    ];
    for (const p of orgPatterns) {
        const m = text.match(p);
        if (m) { result.organization = m[1].trim(); break; }
    }

    return result;
}

/**
 * Extract medication list from text
 */
function extractMedications(text) {
    const medications = [];
    const medSection = text.match(/(?:medication|drugs?\s*prescribed|prescription|treatment\s*advised)\s*[:\-]\s*(.+?)(?=\n\s*\n|\n[A-Z][a-z]+\s*[:\-]|$)/is);

    if (medSection) {
        const lines = medSection[1].split('\n').map(l => l.trim()).filter(l => l.length > 3);
        for (const line of lines) {
            // Pattern: "Tab. Paracetamol 500mg 1-0-1" or "Paracetamol drops 100mg/ml"
            const medMatch = line.match(/(?:tab\.?|cap\.?|inj\.?|syp\.?|drops?|oint\.?)?\s*([A-Za-z\s]+?)(?:\s+(\d+\s*mg[\/\w]*|\d+\s*ml|\d+\s*mcg))?(?:\s+([\d\-]+\s*(?:times?|daily|od|bd|tds|qid|sos)?))?/i);
            if (medMatch && medMatch[1].trim().length > 2) {
                medications.push({
                    name: medMatch[1].trim(),
                    dose: medMatch[2] || '',
                    frequency: medMatch[3] || '',
                    raw: line
                });
            }
        }
    }

    return medications;
}

module.exports = { extractDischargeData };
