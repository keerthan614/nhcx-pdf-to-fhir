/**
 * Patient Data Extractor
 * Extracts patient demographics from PDF text
 */

function extractPatientData(text) {
    const patient = {};
    const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);

    // Name
    const nameMatch = text.match(/(?:patient\s*name|name)\s*[:\-]\s*(.+?)(?:\n|$)/i);
    if (nameMatch) patient.fullName = nameMatch[1].trim().replace(/\s+/g, ' ');

    // Age and Gender
    const ageGenderMatch = text.match(/(\d+)\s*(?:yr|year|yrs|years?)[\s\/]*([MFO](?:ale|emale)?)/i);
    if (ageGenderMatch) {
        patient.age = parseInt(ageGenderMatch[1]);
        patient.gender = ageGenderMatch[2][0].toUpperCase() === 'M' ? 'male' :
            ageGenderMatch[2][0].toUpperCase() === 'F' ? 'female' : 'other';
    }

    // Separate age match
    if (!patient.age) {
        const ageOnly = text.match(/(?:age)\s*[:\-]\s*(\d+)/i);
        if (ageOnly) patient.age = parseInt(ageOnly[1]);
    }

    // Separate gender match
    if (!patient.gender) {
        const genderOnly = text.match(/(?:gender|sex)\s*[:\-]\s*(male|female|m|f)/i);
        if (genderOnly) {
            patient.gender = genderOnly[1][0].toUpperCase() === 'M' ? 'male' : 'female';
        }
    }

    // UHID / MRN / CR No / IP No
    const idPatterns = [
        /(?:uhid|mrn|mr\s*no|reg\s*no|registration\s*no)\s*[:\-]\s*([A-Z0-9\-\/]+)/i,
        /(?:cr\s*no|ip\s*no|op\s*no|ipd?\s*no)\s*[:\-]\s*([A-Z0-9\-\/]+)/i,
        /(?:lab\s*no|sample\s*id)\s*[:\-]\s*([A-Z0-9\-\/]+)/i
    ];
    for (const pattern of idPatterns) {
        const match = text.match(pattern);
        if (match) { patient.patientId = match[1].trim(); break; }
    }

    // Phone
    const phoneMatch = text.match(/(?:phone|mobile|contact|mob)\s*[:\-]\s*([\d\s\-\+]+)/i);
    if (phoneMatch) patient.phone = phoneMatch[1].trim();

    // Date of Birth
    const dobMatch = text.match(/(?:dob|date\s*of\s*birth|d\.o\.b)\s*[:\-]\s*(\d{1,2}[\-\/]\w+[\-\/]\d{2,4})/i);
    if (dobMatch) patient.dob = dobMatch[1];

    // Address
    const addressMatch = text.match(/(?:address)\s*[:\-]\s*(.+?)(?:\n|$)/i);
    if (addressMatch) patient.address = addressMatch[1].trim();

    return patient;
}

module.exports = { extractPatientData };
