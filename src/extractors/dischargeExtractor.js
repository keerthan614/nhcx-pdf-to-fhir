/**
 * Discharge Summary Data Extractor
 * Extracts clinical sections: vitals, diagnoses, treatment, medications, follow-up
 * Handles both clean text, OCR text, and concatenated/normalised text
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

    // ── Admission / Discharge Dates ──────────────────────────
    // Text may look like: "D.O.A. : 03-Apr-2023 12: 47"
    // Use .+? instead of character classes with \s (which matches \n and breaks lookaheads)
    const doaPatterns = [
        /D\.O\.A\.\s*:\s*(.+?)(?:\n|$)/i,
        /(?:date\s*of\s*admission|admit(?:ted)?\s*(?:date|on))\s*[:\-\.]\s*(.+?)(?:\n|$)/i,
    ];
    for (const p of doaPatterns) {
        const m = text.match(p);
        if (m) {
            let d = m[1].trim();
            // Remove time component (e.g. "12: 47" or "16:08") and anything after
            d = d.replace(/\s*\d{1,2}\s*:\s*\d{2}.*$/, '').trim();
            if (d.length >= 6 && d.length < 30) {
                result.admissionDate = d;
                break;
            }
        }
    }

    const dodPatterns = [
        /D\.O\.D\.\s*:\s*(.+?)(?:\n|$)/i,
        /(?:date\s*of\s*discharge|discharge\s*date|discharged?\s*on)\s*[:\-\.]\s*(.+?)(?:\n|$)/i,
    ];
    for (const p of dodPatterns) {
        const m = text.match(p);
        if (m) {
            let d = m[1].trim();
            // Remove time and D.O.Print that may follow on same line
            d = d.replace(/\s*D\.O\..*$/, '').trim();
            d = d.replace(/\s*\d{1,2}\s*:\s*\d{2}.*$/, '').trim();
            if (d.length >= 6 && d.length < 30) {
                result.dischargeDate = d;
                break;
            }
        }
    }

    // ── Section headers used as terminators ───────────────────
    const SECTION_TERMINATORS = '(?:CHIEF|Chief|HISTORY|History|PAST|Past|DIAGNOSIS|Diagnosis|FINAL|Final|PROVISIONAL|Provisional|TREATMENT|Treatment|MEDICATION|Medication|VITALS|Vitals|INVESTIGATION|Investigation|OPERATIVE|Operative|CONDITION|Condition|FOLLOW|Follow|ADVICE|Advice|DOCTOR|Doctor|CONSULTANT|Consultant|WARD|Ward|DEPARTMENT|Department|OPERATION|Operation|COURSE|Course|DISCHARGE\\s*BY|DISCHARGE\\s*REMARKS|D\\.O\\.)';

    // ── Section Extractor ────────────────────────────────────
    // Content can be on the same line as the heading or on the next line
    function extractSection(patterns) {
        for (const p of patterns) {
            const m = text.match(p);
            if (m) {
                let val = m[1].trim();
                // Trim trailing section starts
                const re = new RegExp(`\\n\\s*${SECTION_TERMINATORS}[\\s:].*`, 'is');
                val = val.replace(re, '').trim();
                if (val.length > 0) return val;
            }
        }
        return null;
    }

    // ── Chief Complaint ──────────────────────────────────────
    const ccTerm = `(?:\\n\\s*\\n|\\n\\s*${SECTION_TERMINATORS})`;
    result.chiefComplaint = extractSection([
        new RegExp(`(?:CHIEF\\s*COMPLAINTS?|chief\\s*complaints?|presenting\\s*complaints?|reason\\s*for\\s*admission)\\s*[:\\-]\\s*\\n?\\s*(.+?)(?=${ccTerm})`, 'is'),
    ]);

    // ── History of Present Illness ───────────────────────────
    result.historyOfPresentIllness = extractSection([
        new RegExp(`(?:HISTORY\\s*OF\\s*PRESENT\\s*ILLNESS|history\\s*of\\s*present\\s*illness|HPI|present\\s*history|brief\\s*history)\\s*[:\\-]\\s*\\n?\\s*(.+?)(?=\\n\\s*\\n|\\n\\s*${SECTION_TERMINATORS})`, 'is'),
    ]);

    // ── Past History ─────────────────────────────────────────
    result.pastHistory = extractSection([
        new RegExp(`(?:PAST\\s*(?:MEDICAL\\s*)?HISTORY|past\\s*(?:medical\\s*)?history|PMH)\\s*[:\\-]\\s*\\n?\\s*(.+?)(?=\\n\\s*\\n|\\n\\s*${SECTION_TERMINATORS})`, 'is'),
    ]);

    // ── Diagnosis ────────────────────────────────────────────
    // Handles "FINAL DIAGNOSIS:\n content" and "Final Diagnosis: content"
    const diagPatterns = [
        { re: new RegExp(`(?:FINAL\\s*DIAGNOSIS|final\\s*diagnosis|discharge\\s*diagnosis)\\s*[:\\-]\\s*\\n?\\s*(.+?)(?=\\n\\s*\\n|\\n\\s*${SECTION_TERMINATORS})`, 'is'), field: 'finalDiagnosis' },
        { re: new RegExp(`(?:ADMITTING\\s*DIAGNOSIS|admitting\\s*diagnosis|PROVISIONAL\\s*DIAGNOSIS|provisional\\s*diagnosis)\\s*[:\\-]\\s*\\n?\\s*(.+?)(?=\\n\\s*\\n|\\n\\s*${SECTION_TERMINATORS})`, 'is'), field: 'provisionalDiagnosis' },
        { re: new RegExp(`(?:(?:PRIMARY\\s*|PRINCIPAL\\s*)?DIAGNOSIS|(?:primary\\s*|principal\\s*)?diagnosis)\\s*[:\\-]\\s*\\n?\\s*(.+?)(?=\\n\\s*\\n|\\n\\s*${SECTION_TERMINATORS})`, 'is'), field: 'diagnosis' },
    ];
    for (const { re, field } of diagPatterns) {
        const m = text.match(re);
        if (m) {
            let val = m[1].trim();
            const termRe = new RegExp(`\\n\\s*${SECTION_TERMINATORS}[\\s:].*`, 'is');
            val = val.replace(termRe, '').trim();
            if (val.length > 0) {
                result[field] = val;
                if (!result.diagnosis) result.diagnosis = val;
            }
        }
    }

    // Fallback: OPERATION PERFORMED as diagnosis/context
    if (!result.diagnosis) {
        const opMatch = text.match(new RegExp(`(?:OPERATION\\s*PERFORMED|procedure\\s*done)\\s*[:\\-]?\\s*\\n?\\s*(.+?)(?=\\n\\s*\\n|\\n\\s*${SECTION_TERMINATORS})`, 'is'));
        if (opMatch) {
            const val = opMatch[1].trim();
            if (val.length > 0) {
                result.operativeNotes = val;
                result.diagnosis = val;
            }
        }
    }

    // ── Vitals ───────────────────────────────────────────────
    const bpMatch = text.match(/(?:bp|blood\s*pressure)\s*[:\-]?\s*(\d{2,3}\s*\/\s*\d{2,3})/i);
    if (bpMatch) result.vitals.bloodPressure = bpMatch[1];

    const pulseMatch = text.match(/(?:pulse|hr|heart\s*rate)\s*[:\-]?\s*(\d{2,3})\s*(?:\/\s*min|bpm|per\s*min)?/i);
    if (pulseMatch) result.vitals.pulse = parseInt(pulseMatch[1]);

    const tempMatch = text.match(/(?:temp(?:erature)?)\s*[:\-]?\s*(\d{2,3}\.?\d*)\s*(?:°?\s*[FC])?/i);
    if (tempMatch) result.vitals.temperature = parseFloat(tempMatch[1]);

    const spo2Match = text.match(/(?:spo2|sp\s*o2|oxygen\s*saturation|o2\s*sat)\s*[:\-]?\s*(\d{2,3})\s*%?/i);
    if (spo2Match) result.vitals.spo2 = parseInt(spo2Match[1]);

    const rrMatch = text.match(/(?:respiratory\s*rate|rr)\s*[:\-]?\s*(\d{1,2})\s*(?:\/\s*min)?/i);
    if (rrMatch) result.vitals.respiratoryRate = parseInt(rrMatch[1]);

    const weightMatch = text.match(/(?:weight|wt)\s*[:\-]?\s*(\d+\.?\d*)\s*kg/i);
    if (weightMatch) result.vitals.weight = parseFloat(weightMatch[1]);

    // ── Treatment Given ──────────────────────────────────────
    result.treatmentGiven = extractSection([
        new RegExp(`(?:TREATMENT\\s*GIVEN|treatment\\s*given|COURSE\\s*IN\\s*HOSPITAL|course\\s*in\\s*hospital|HOSPITAL\\s*COURSE|hospital\\s*course)\\s*[:\\-]\\s*\\n?\\s*(.+?)(?=\\n\\s*\\n|\\n\\s*${SECTION_TERMINATORS})`, 'is'),
    ]);

    // ── Treatment Advised ────────────────────────────────────
    result.treatmentAdvised = extractSection([
        new RegExp(`(?:TREATMENT\\s*ADVISED|treatment\\s*advised|ADVICE\\s*(?:ON|AT)\\s*DISCHARGE|advice\\s*(?:on|at)\\s*discharge|DISCHARGE\\s*ADVICE|discharge\\s*advice)\\s*[:\\-]\\s*\\n?\\s*(.+?)(?=\\n\\s*\\n|\\n\\s*${SECTION_TERMINATORS}|$)`, 'is'),
    ]);

    // ── Medications ──────────────────────────────────────────
    result.medications = extractMedications(text);

    // ── Investigations ───────────────────────────────────────
    result.investigations = extractSection([
        new RegExp(`(?:INVESTIGATION\\s*(?:DETAILS|RESULTS?)?|investigation\\s*(?:details|results?)?|lab\\s*results?|test\\s*results?)\\s*[:\\-]\\s*\\n?\\s*(.+?)(?=\\n\\s*\\n|\\n\\s*${SECTION_TERMINATORS})`, 'is'),
    ]);

    // ── Operative Notes ──────────────────────────────────────
    if (!result.operativeNotes) {
        result.operativeNotes = extractSection([
            new RegExp(`(?:OPERATIVE\\s*NOTES?|operative\\s*notes?|OPERATION\\s*PERFORMED|operation\\s*performed|PROCEDURE\\s*DONE|procedure\\s*done)\\s*[:\\-]\\s*\\n?\\s*(.+?)(?=\\n\\s*\\n|\\n\\s*${SECTION_TERMINATORS})`, 'is'),
        ]);
    }

    // ── Condition at Discharge ───────────────────────────────
    const condPatterns = [
        /(?:CONDITION\s*AT\s*DISCHARGE|condition\s*(?:at|on)\s*discharge)\s*[:\-]\s*(.+?)(?:\n|$)/i,
    ];
    for (const p of condPatterns) {
        const m = text.match(p);
        if (m) {
            const val = m[1].trim();
            if (val.length > 0 && val.length < 200) {
                result.conditionAtDischarge = val;
                break;
            }
        }
    }

    // ── Follow-up ────────────────────────────────────────────
    const fuMatch = text.match(/(?:FOLLOW\s*[\-\s]?UP|follow[\s\-]*up|review\s*(?:on|date|after)|next\s*visit)\s*[:\-]\s*(.+?)(?:\n|$)/i);
    if (fuMatch) {
        const val = fuMatch[1].trim();
        if (val.length > 0) result.followUp = val;
    }

    // ── Doctor ───────────────────────────────────────────────
    const docPatterns = [
        /(?:consultant|attending\s*(?:doctor|physician)|treated\s*by|faculty)\s*[:\-\/]\s*(.+?)(?:\n|$)/i,
        /(?:DISCHARGE\s*BY|discharge\s*by)\s*[:\-]\s*(.+?)(?:\n|$)/i,
    ];
    for (const p of docPatterns) {
        const m = text.match(p);
        if (m) {
            const val = m[1].trim();
            if (val.length > 1 && !/^anonymous$/i.test(val)) {
                result.doctorName = val;
                break;
            }
        }
    }

    // ── Department ───────────────────────────────────────────
    const deptPatterns = [
        /Department\s*(?:of\s+)?([A-Za-z\s&]+?)(?:\n|Discharge|$)/i,
        /(?:dept\.?)\s*[:\-]?\s*([A-Za-z\s&]+?)(?:\n|$)/i,
    ];
    for (const p of deptPatterns) {
        const m = text.match(p);
        if (m) {
            const val = m[1].trim();
            if (val.length > 2 && val.length < 80) {
                result.department = val;
                break;
            }
        }
    }

    // ── Ward ─────────────────────────────────────────────────
    const wardMatch = text.match(/(?:ward)\s*[:\-]\s*(.+?)(?=\s*(?:Room|Bed|\n|$))/i);
    if (wardMatch) result.ward = wardMatch[1].trim();

    // ── Organization / Hospital ──────────────────────────────
    const orgPatterns = [
        /^(.+?(?:hospital|medical\s*college|clinic|centre|center|institute|aiims|pgimer|cmch).*?)$/im,
    ];
    for (const p of orgPatterns) {
        const m = text.match(p);
        if (m) {
            const val = m[1].trim();
            if (val.length > 3 && val.length < 120 && !/attend|urgently|if\s/i.test(val)) {
                result.organization = val;
                break;
            }
        }
    }

    return result;
}

/**
 * Extract medication list from text
 */
function extractMedications(text) {
    const medications = [];
    const SECTION_TERMINATORS = '(?:CONDITION|Condition|FOLLOW|Follow|DOCTOR|Doctor|CONSULTANT|Consultant|ADVICE\\s*ON|DEPARTMENT|Department|REVIEWED|Reviewed|SIGNATURE|Signature|DISCHARGE\\s*BY|DISCHARGE\\s*REMARKS)';
    const medSection = text.match(new RegExp(`(?:MEDICATION|medication|DRUGS?\\s*PRESCRIBED|drugs?\\s*prescribed|PRESCRIPTION|prescription|TREATMENT\\s*ADVISED|treatment\\s*advised|MEDICINES?\\s*PRESCRIBED|medicines?\\s*prescribed)\\s*[:\\-]\\s*\\n?\\s*(.+?)(?=\\n\\s*\\n|\\n\\s*${SECTION_TERMINATORS}|$)`, 'is'));

    if (medSection) {
        const lines = medSection[1].split('\n').map(l => l.trim()).filter(l => l.length > 3);
        for (const line of lines) {
            const medMatch = line.match(/(?:\d+[\.\)]\s*)?(?:tab\.?|cap\.?|inj\.?|syp\.?|syrup|drops?|oint\.?|cream|gel|susp\.?)?\s*([A-Za-z][\w\s\-]+?)(?:\s+(\d+\s*(?:mg|ml|mcg|gm|iu|%)[\/\w]*))?(?:\s+([\d\-]+\s*(?:times?|daily|od|bd|tds|qid|sos|prn|hs|stat|once|twice)?))?/i);
            if (medMatch && medMatch[1].trim().length > 2) {
                const name = medMatch[1].trim();
                if (/^(to be|please|note|continue|as|with|for|at|in|on|the|and|or|if)\b/i.test(name)) continue;
                if (name.length > 60) continue;
                medications.push({
                    name,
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
