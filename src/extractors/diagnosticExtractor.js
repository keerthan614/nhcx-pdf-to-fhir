/**
 * Diagnostic Report Data Extractor
 * Extracts lab test results, specimen info, and reference ranges from PDF text
 */

function extractDiagnosticData(text) {
    const result = {
        labNo: null,
        reportDate: null,
        collectionDate: null,
        specimen: null,
        department: null,
        tests: [],
        organization: null,
        referringDoctor: null,
        reportType: null
    };

    // Lab Number
    const labMatch = text.match(/(?:lab\s*no|lab\s*id|sample\s*id|report\s*no)\s*[:\-]\s*([A-Z0-9\-\/]+)/i);
    if (labMatch) result.labNo = labMatch[1].trim();

    // Report Date
    const reportDateMatch = text.match(/(?:report\s*date|reported?\s*on|date\s*of\s*report|reporting\s*date)\s*[:\-]\s*([\d\-\/\w\s,]+?)(?:\n|$)/i);
    if (reportDateMatch) result.reportDate = reportDateMatch[1].trim();

    // Collection Date
    const collectionMatch = text.match(/(?:collection\s*date|collected?\s*on|sample\s*date|date\s*of\s*collection)\s*[:\-]\s*([\d\-\/\w\s,]+?)(?:\n|$)/i);
    if (collectionMatch) result.collectionDate = collectionMatch[1].trim();

    // Specimen
    const specimenMatch = text.match(/(?:specimen|sample\s*type|sample)\s*[:\-]\s*(.+?)(?:\n|$)/i);
    if (specimenMatch) result.specimen = specimenMatch[1].trim();

    // Department
    const deptMatch = text.match(/(?:department|dept)\s*[:\-]?\s*(?:of\s+)?(.+?)(?:\n|$)/i);
    if (deptMatch) result.department = deptMatch[1].trim();

    // Organization/Hospital
    const orgPatterns = [
        /^(.+?(?:hospital|medical|clinic|laboratory|lab|diagnostics|pathology|centre|center|institute).*?)$/im,
        /^(.+?(?:Hospital|Medical|Clinic|Laboratory|Lab|Diagnostics).*?)$/m
    ];
    for (const pattern of orgPatterns) {
        const match = text.match(pattern);
        if (match) { result.organization = match[1].trim(); break; }
    }

    // Referring Doctor
    const refDocMatch = text.match(/(?:ref(?:erring|\.)?\s*(?:by|doctor|dr)|consultant|doctor)\s*[:\-]\s*(.+?)(?:\n|$)/i);
    if (refDocMatch) result.referringDoctor = refDocMatch[1].trim();

    // Report type detection
    if (/cytology/i.test(text)) result.reportType = 'cytology';
    else if (/hemogram|cbc|complete\s*blood/i.test(text)) result.reportType = 'hematology';
    else if (/blood\s*group/i.test(text)) result.reportType = 'blood_group';
    else if (/biochemistry|renal|liver|lipid/i.test(text)) result.reportType = 'biochemistry';
    else if (/urine/i.test(text)) result.reportType = 'urinalysis';
    else if (/culture|sensitivity/i.test(text)) result.reportType = 'microbiology';
    else result.reportType = 'general';

    // Extract test results
    result.tests = extractTestResults(text);

    // Extract free-text findings for cytology reports
    if (result.reportType === 'cytology' || result.tests.length === 0) {
        const findings = extractFindings(text);
        if (findings) result.findings = findings;
    }

    return result;
}

/**
 * Extract tabular lab test results
 */
function extractTestResults(text) {
    const tests = [];
    const lines = text.split('\n');

    // Pattern: TestName ... Value ... RefRange ... Unit
    const testPatterns = [
        // "Hemoglobin     11.5    12.0-16.0    g/dL"
        /^(.+?)\s{2,}([\d\.]+)\s+([\d\.\-\s]+)\s+(\S+)\s*$/,
        // "Test : Value Unit (Ref: range)"
        /^(.+?)\s*[:\-]\s*([\d\.]+)\s*(\S+)?\s*(?:\(?\s*(?:ref|normal|range)[:\s]*([\d\.\-\s]+)\)?\s*)?$/i,
        // General: word number
        /^([A-Za-z\s\(\)]+?)\s+([\d\.]+)\s*$/
    ];

    for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed.length < 3) continue;

        for (const pattern of testPatterns) {
            const match = trimmed.match(pattern);
            if (match) {
                const testName = match[1].trim();
                // Skip header rows
                if (/^(test|parameter|investigation|name|sl\s*no)/i.test(testName)) continue;
                if (/^(result|value|unit|range|ref)/i.test(testName)) continue;
                if (testName.length < 2 || testName.length > 60) continue;

                const value = match[2];
                if (!/[\d\.]+/.test(value)) continue;

                tests.push({
                    name: testName,
                    value: parseFloat(value),
                    unit: match[4] || match[3] || '',
                    referenceRange: match[3] && /\d/.test(match[3]) ? match[3].trim() : (match[4] || ''),
                    status: 'final'
                });
                break;
            }
        }
    }

    // Blood group extraction
    const bgMatch = text.match(/blood\s*group\s*[:\-]?\s*([ABO]+\s*(?:positive|negative|pos|neg|\+|\-))/i);
    if (bgMatch) {
        tests.push({
            name: 'Blood Group',
            valueString: bgMatch[1].trim(),
            unit: '',
            status: 'final'
        });
    }

    return tests;
}

/**
 * Extract narrative findings (for cytology, histology, etc.)
 */
function extractFindings(text) {
    const sections = {};
    const findingPatterns = [
        /(?:impression|conclusion|opinion|interpretation)\s*[:\-]\s*(.+?)(?=\n\n|\n[A-Z]|$)/is,
        /(?:microscop(?:y|ic)\s*(?:examination|findings?)?)\s*[:\-]\s*(.+?)(?=\n\n|\n[A-Z]|$)/is,
        /(?:gross\s*(?:examination|findings?)?)\s*[:\-]\s*(.+?)(?=\n\n|\n[A-Z]|$)/is,
        /(?:clinical\s*(?:history|details))\s*[:\-]\s*(.+?)(?=\n\n|\n[A-Z]|$)/is
    ];

    for (const pattern of findingPatterns) {
        const match = text.match(pattern);
        if (match) {
            const key = pattern.source.match(/\(([^)]+?)\)/)?.[1]?.split('|')[0] || 'finding';
            sections[key.replace(/[\\?:]/g, '')] = match[1].trim();
        }
    }

    return Object.keys(sections).length > 0 ? sections : null;
}

module.exports = { extractDiagnosticData };
