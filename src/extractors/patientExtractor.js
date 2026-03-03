/**
 * Patient Data Extractor
 * Extracts patient demographics from PDF text (handles both clean and concatenated text)
 */

function extractPatientData(text) {
    const patient = {};

    // ── Name ──────────────────────────────────────────────────
    // Match "Name : XYZ" or "Name: XYZ" — stop before "Age" or any other field label
    const namePatterns = [
        /(?:patient\s*name|pt\.?\s*name)\s*[:\-]\s*(.+?)(?=\s*(?:Age|Gender|Sex|D\.?O\.?B|Date|MR|UHID|CR|IP|$))/i,
        /(?:\bname)\s*[:\-]\s*(.+?)(?=\s*(?:Age|Gender|Sex|D\.?O\.?B|Date|MR|UHID|CR|IP|$))/i,
    ];
    for (const p of namePatterns) {
        const m = text.match(p);
        if (m) {
            let name = m[1].trim().replace(/\s+/g, ' ');
            // Remove trailing garbage like field labels, numbers, or colons
            name = name.replace(/\s*(?:Age|Gender|Sex|D\.?O\.?[ABD]|Ward|Room|Bed|Contact|Address|Department|Unit|Consultant|Faculty|Admission|Discharge|Father|Spouse|Patient|Category).*$/i, '').trim();
            // Remove trailing colon/number
            name = name.replace(/[:\d]+$/, '').trim();
            if (name.length > 1 && name.length < 80) {
                patient.fullName = name;
                break;
            }
        }
    }

    // ── Age and Gender (combined) ────────────────────────────
    // Patterns: "25 Yr/F", "48Yr/M", "Age/Gender: 48 Yr/F", "2.8 Yr/M"
    const ageCombined = [
        /(\d+\.?\d*)\s*(?:yr|year|yrs|years?)[\s\/\-]*([MFO](?:ale|emale)?)/i,
        /(?:age)\s*[:\-\/]?\s*(\d+\.?\d*)\s*(?:yr|year|yrs|years?)[\s\/\-]*(?:gender|sex)?\s*[:\-\/]?\s*([MFO](?:ale|emale)?)/i,
        /(?:age[\s\/]*gender|age\/sex)\s*[:\-]?\s*(\d+\.?\d*)\s*(?:yr|year|yrs|years?)?[\s\/\-]*([MFO](?:ale|emale)?)/i,
    ];
    for (const p of ageCombined) {
        const m = text.match(p);
        if (m) {
            const ageVal = parseFloat(m[1]);
            if (ageVal > 0 && ageVal < 150) {
                patient.age = Math.round(ageVal);
                const g = m[2][0].toUpperCase();
                patient.gender = g === 'M' ? 'male' : g === 'F' ? 'female' : 'other';
                break;
            }
        }
    }

    // ── Separate age ─────────────────────────────────────────
    if (!patient.age) {
        const ageOnly = text.match(/(?:age)\s*[:\-]\s*(\d+)/i);
        if (ageOnly) patient.age = parseInt(ageOnly[1]);
    }

    // ── Separate gender ──────────────────────────────────────
    if (!patient.gender) {
        const genderOnly = text.match(/(?:gender|sex)\s*[:\-]\s*(male|female|m|f)/i);
        if (genderOnly) {
            patient.gender = genderOnly[1][0].toUpperCase() === 'M' ? 'male' : 'female';
        }
    }

    // ── Patient ID: UHID / MRN / CR No / IP No ──────────────
    const idPatterns = [
        /(?:uhid|mrn|mr\s*\.?\s*no|reg\.?\s*no|registration\s*no)\s*[:\-\.]\s*([A-Z0-9\-\/]+)/i,
        /(?:cr\s*\.?\s*no|ip\s*\.?\s*no|op\s*\.?\s*no|ipd?\s*\.?\s*no)\s*[:\-\.]\s*([A-Z0-9\-\/]+)/i,
        /(?:lab\s*\.?\s*no|sample\s*id)\s*[:\-\.]\s*([A-Z0-9\-\/]+)/i,
        /(?:admission\s*no)\s*[:\-\.]\s*([A-Z0-9\-\/]+)/i,
    ];
    for (const pattern of idPatterns) {
        const match = text.match(pattern);
        if (match) {
            const id = match[1].trim();
            // Skip if the matched ID is actually "anonymous" or too short
            if (id.length >= 2 && !/^anonymous$/i.test(id)) {
                patient.patientId = id;
                break;
            }
        }
    }

    // ── Phone ────────────────────────────────────────────────
    const phoneMatch = text.match(/(?:phone|mobile|contact\s*no\.?|mob)\s*[:\-\.]\s*([\d\s\-\+]+)/i);
    if (phoneMatch) {
        const phone = phoneMatch[1].trim();
        if (phone.length >= 7) patient.phone = phone;
    }

    // ── Date of Birth ────────────────────────────────────────
    const dobMatch = text.match(/(?:dob|date\s*of\s*birth|d\.o\.b)\s*[:\-\.]\s*(\d{1,2}[\-\/]\w+[\-\/]\d{2,4})/i);
    if (dobMatch) patient.dob = dobMatch[1];

    // ── Address ──────────────────────────────────────────────
    const addressMatch = text.match(/(?:address)\s*[:\-]\s*(.+?)(?:\n|$)/i);
    if (addressMatch) {
        const addr = addressMatch[1].trim();
        if (addr.length > 3 && !/^anonymous$/i.test(addr)) {
            patient.address = addr;
        }
    }

    return patient;
}

module.exports = { extractPatientData };
