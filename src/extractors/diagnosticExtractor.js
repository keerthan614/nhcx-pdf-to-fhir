/**
 * Diagnostic Report Data Extractor
 * Extracts lab test results, specimen info, and reference ranges from PDF text
 * Handles various Indian hospital report formats including concatenated text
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

    // ── Lab Number ────────────────────────────────────────────
    const labMatch = text.match(/(?:lab\s*\.?\s*no|lab\s*\.?\s*id|sample\s*\.?\s*id|report\s*\.?\s*no|accession\s*no|barcode)\s*[:\-\.]\s*([A-Z0-9\-\/]+)/i);
    if (labMatch) result.labNo = labMatch[1].trim();

    // ── Report Date ──────────────────────────────────────────
    const reportDateMatch = text.match(/(?:report\s*date|reported?\s*(?:on|date)|date\s*of\s*report|reporting\s*date|report\s*generated)\s*[:\-\.]\s*([\d\-\/\w\s,]+?)(?:\n|$)/i);
    if (reportDateMatch) {
        let d = reportDateMatch[1].trim().replace(/\s+\d{1,2}:\d{2}.*$/, '').trim();
        if (d.length >= 6) result.reportDate = d;
    }

    // ── Collection Date ──────────────────────────────────────
    const collectionMatch = text.match(/(?:collection\s*date|collected?\s*(?:on|date)|sample\s*date|date\s*of\s*collection|received\s*(?:on|date))\s*[:\-\.]\s*([\d\-\/\w\s,]+?)(?:\n|$)/i);
    if (collectionMatch) {
        let d = collectionMatch[1].trim().replace(/\s+\d{1,2}:\d{2}.*$/, '').trim();
        if (d.length >= 6) result.collectionDate = d;
    }

    // ── Specimen ─────────────────────────────────────────────
    const specimenMatch = text.match(/(?:specimen|sample\s*type|sample|material)\s*[:\-\.]\s*(.+?)(?:\n|$)/i);
    if (specimenMatch) {
        const s = specimenMatch[1].trim();
        if (s.length > 1 && s.length < 60) result.specimen = s;
    }

    // ── Department ───────────────────────────────────────────
    const deptMatch = text.match(/(?:department|dept\.?)\s*[:\-]?\s*(?:of\s+)?([A-Za-z\s&]+?)(?:\n|$)/i);
    if (deptMatch) {
        const d = deptMatch[1].trim();
        if (d.length > 2 && d.length < 80) result.department = d;
    }

    // ── Organization / Hospital ──────────────────────────────
    const orgPatterns = [
        /^(.+?(?:hospital|medical|clinic|laboratory|lab|diagnostics|pathology|centre|center|institute).*?)$/im,
    ];
    for (const pattern of orgPatterns) {
        const match = text.match(pattern);
        if (match) {
            const val = match[1].trim();
            if (val.length > 3 && val.length < 120) {
                result.organization = val;
                break;
            }
        }
    }

    // ── Referring Doctor ─────────────────────────────────────
    const refDocMatch = text.match(/(?:ref(?:erring|\.)\s*(?:by|doctor|dr)|consultant|referred\s*by|clinician)\s*[:\-\.]\s*(.+?)(?:\n|$)/i);
    if (refDocMatch) {
        const d = refDocMatch[1].trim();
        if (d.length > 1 && !/^anonymous$/i.test(d)) result.referringDoctor = d;
    }

    // ── Report type detection ────────────────────────────────
    if (/cytology|pap\s*smear|fnac/i.test(text)) result.reportType = 'cytology';
    else if (/hemogram|cbc|complete\s*blood\s*count/i.test(text)) result.reportType = 'hematology';
    else if (/blood\s*group/i.test(text)) result.reportType = 'blood_group';
    else if (/biochemistry|renal|liver|lipid|metabolic/i.test(text)) result.reportType = 'biochemistry';
    else if (/urine\s*(?:analysis|routine|examination)/i.test(text)) result.reportType = 'urinalysis';
    else if (/culture|sensitivity|antibiotic/i.test(text)) result.reportType = 'microbiology';
    else if (/histopath/i.test(text)) result.reportType = 'histopathology';
    else result.reportType = 'general';

    // ── Extract test results ─────────────────────────────────
    result.tests = extractTestResults(text);

    // ── Extract findings for narrative reports ────────────────
    if (result.reportType === 'cytology' || result.reportType === 'histopathology' || result.tests.length === 0) {
        const findings = extractFindings(text);
        if (findings) result.findings = findings;
    }

    return result;
}

/**
 * Check if a string looks like a date
 */
function looksLikeDate(str) {
    return /^\d{1,2}[-\/]\w{3}[-\/]?\s*:?\s*\d{0,4}/.test(str) ||
        /^\d{4}[-\/]\d{2}/.test(str) ||
        /jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec/i.test(str);
}

/**
 * Extract tabular lab test results
 * Pre-processes lines to split concatenated TestNameValue patterns,
 * then applies simple, deterministic regex patterns.
 */
function extractTestResults(text) {
    const tests = [];
    const lines = text.split('\n');
    const seen = new Set();

    function addTest(name, value, unit, refRange) {
        if (!name || name.length < 2 || name.length > 60) return false;
        if (isNaN(value)) return false;
        if (/^(test|parameter|investigation|result|value|unit|range|ref|method|sl|specimen|department|report)/i.test(name)) return false;
        if (looksLikeDate(name)) return false;
        const nameKey = name.toLowerCase().replace(/\s+/g, '');
        if (seen.has(nameKey)) return false;
        seen.add(nameKey);
        tests.push({ name, value, unit: unit || '', referenceRange: refRange || '', status: 'final' });
        return true;
    }

    for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed.length < 3 || trimmed.length > 200) continue;

        // Skip headers, dates, separators, non-test lines
        if (/^(test|parameter|investigation|name|sl\s*no|s\.?\s*no|#|date|time|page|report|sample|specimen|lab\s*no|barcode)/i.test(trimmed)) continue;
        if (/^(result|value|unit|range|ref|method|remark|status|flag|normal|bio[\s\-]?ref)/i.test(trimmed)) continue;
        if (/^\d{1,2}[\-\/]\w{3}[\-\/]\d{2,4}/.test(trimmed)) continue;
        if (/^[\-=_\*]{3,}$/.test(trimmed)) continue;
        if (/printed|verified|authenticated|authorized|signed|pathologist|end\s*of\s*report/i.test(trimmed)) continue;
        if (/Test\s*Result\s*Ref/i.test(trimmed)) continue;

        // ── Pre-process: insert space at FIRST letter→digit boundary ──
        // "Hemoglobin11.512 - 15   g/dl" → "Hemoglobin  11.512 - 15   g/dl"
        let processed = trimmed.replace(/([a-zA-Z\)])(\d)/, '$1  $2');

        // ── Split on 2+ spaces to get columns ──
        const parts = processed.split(/\s{2,}/).map(s => s.trim()).filter(s => s.length > 0);

        if (parts.length >= 2) {
            const name = parts[0];
            // Check if second part starts with a number (it's a value)
            if (/^[\d\.]+/.test(parts[1])) {
                // Extract value from second part — may contain concatenated ref range
                // e.g. "11.512 - 15" or just "11.5"
                const valuePart = parts[1];
                let value, refRange = '';

                // Check for "Value RefLow - RefHigh" pattern
                const vrMatch = valuePart.match(/^([\d\.]+)([\d\.]+)\s*[\-–]\s*([\d\.]+)$/);
                if (vrMatch) {
                    value = parseFloat(vrMatch[1]);
                    refRange = vrMatch[2] + ' - ' + vrMatch[3];
                } else {
                    value = parseFloat(valuePart);
                    // If there are more parts, check for ref range
                    if (parts.length >= 3 && /[\d\.]+\s*[\-–]\s*[\d\.]+/.test(parts[2])) {
                        refRange = parts[2];
                    }
                }

                const unit = parts.length >= 3 && !/[\d\.]+\s*[\-–]/.test(parts[parts.length - 1])
                    ? parts[parts.length - 1]
                    : (parts.length >= 4 ? parts[parts.length - 1] : '');

                addTest(name, value, unit, refRange);
            }
        }
    }

    // ── Blood group extraction ────────────────────────────────
    const bgMatch = text.match(/blood\s*group\s*[:\-]?\s*([ABO]+\s*(?:positive|negative|pos|neg|\+|\-|\(\+\)|\(\-\)))/i);
    if (bgMatch && !seen.has('bloodgroup')) {
        tests.push({ name: 'Blood Group', valueString: bgMatch[1].trim(), unit: '', status: 'final' });
    }

    const rhMatch = text.match(/rh\s*(?:factor|type)?\s*[:\-]?\s*(positive|negative|\+|\-)/i);
    if (rhMatch && !seen.has('rhfactor')) {
        tests.push({ name: 'Rh Factor', valueString: rhMatch[1].trim(), unit: '', status: 'final' });
    }

    return tests;
}

/**
 * Extract narrative findings (for cytology, histology, etc.)
 */
function extractFindings(text) {
    const sections = {};
    const findingPatterns = [
        { regex: /(?:impression|conclusion|opinion)\s*[:\-]\s*(.+?)(?=\n\s*\n|\n\s*(?:Recommendation|Remark|Note|Signature|Doctor|Pathologist|$))/is, key: 'impression' },
        { regex: /(?:interpretation\s*\/?\s*result)\s*[:\-]\s*(.+?)(?=\n\s*\n|\n\s*(?:Recommendation|Remark|Note|Impression|Signature|$))/is, key: 'interpretation' },
        { regex: /(?:microscop(?:y|ic)\s*(?:examination|findings?)?)\s*[:\-]\s*(.+?)(?=\n\s*\n|\n\s*(?:Impression|Conclusion|Result|Recommendation|$))/is, key: 'microscopy' },
        { regex: /(?:gross\s*(?:examination|findings?)?)\s*[:\-]\s*(.+?)(?=\n\s*\n|\n\s*(?:Microscop|Impression|Conclusion|$))/is, key: 'gross' },
        { regex: /(?:clinical\s*(?:history|details|information))\s*[:\-]\s*(.+?)(?=\n\s*\n|\n\s*(?:Gross|Microscop|Specimen|$))/is, key: 'clinicalHistory' },
        { regex: /(?:general\s*categori[sz]ation)\s*[:\-]\s*(.+?)(?=\n\s*\n|\n\s*(?:Interpretation|Result|Impression|$))/is, key: 'categorization' },
    ];

    for (const { regex, key } of findingPatterns) {
        const match = text.match(regex);
        if (match) {
            const val = match[1].trim();
            if (val.length > 0) sections[key] = val;
        }
    }

    return Object.keys(sections).length > 0 ? sections : null;
}

module.exports = { extractDiagnosticData };
