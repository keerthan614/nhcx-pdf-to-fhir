/**
 * Document Type Detector
 * Classifies PDFs as Diagnostic Report or Discharge Summary using keyword scoring
 */

const DIAGNOSTIC_KEYWORDS = [
  'lab no', 'specimen', 'test name', 'result', 'reference range',
  'unit', 'method', 'hemoglobin', 'cbc', 'hemogram', 'blood group',
  'wbc', 'rbc', 'platelet', 'pathology', 'laboratory', 'lab report',
  'cytology', 'biochemistry', 'microbiology', 'hematology',
  'serum', 'urine', 'culture', 'sensitivity', 'smear',
  'report date', 'collection date', 'sample', 'investigation report',
  'pt-inr', 'inr', 'esr', 'creatinine', 'glucose', 'bilirubin',
  'sgot', 'sgpt', 'cholesterol', 'triglyceride', 'thyroid',
  'ref. range', 'normal range', 'test', 'ref range',
  'diagnostic report', 'lab medicine', 'pathology report'
];

const DISCHARGE_KEYWORDS = [
  'discharge summary', 'discharge', 'chief complaint', 'chief complaints',
  'date of admission', 'date of discharge', 'doa', 'dod',
  'admitting diagnosis', 'final diagnosis', 'treatment given',
  'treatment advised', 'follow up', 'follow-up', 'advice on discharge',
  'condition at discharge', 'vitals', 'bp', 'pulse', 'spo2',
  'medication', 'drugs prescribed', 'prescription',
  'history of present illness', 'past history', 'family history',
  'physical examination', 'clinical notes', 'hospital',
  'admission', 'discharged', 'ward', 'bed no',
  'operative notes', 'surgery', 'procedure done',
  'cr no', 'ip no', 'op no', 'uhid', 'ipd', 'opd',
  'course in hospital', 'hospital course', 'neonatology'
];

/**
 * Detect document type from extracted text
 * @param {string} text - Extracted PDF text
 * @returns {{ type: 'diagnostic_report'|'discharge_summary'|'unknown', confidence: number, scores: Object }}
 */
function detectDocumentType(text) {
  const lowerText = text.toLowerCase();

  let diagnosticScore = 0;
  let dischargeScore = 0;

  for (const keyword of DIAGNOSTIC_KEYWORDS) {
    const regex = new RegExp(keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    const matches = lowerText.match(regex);
    if (matches) {
      diagnosticScore += matches.length;
    }
  }

  for (const keyword of DISCHARGE_KEYWORDS) {
    const regex = new RegExp(keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    const matches = lowerText.match(regex);
    if (matches) {
      dischargeScore += matches.length;
    }
  }

  const total = diagnosticScore + dischargeScore;
  let type = 'unknown';
  let confidence = 0;

  if (diagnosticScore > dischargeScore) {
    type = 'diagnostic_report';
    confidence = total > 0 ? Math.min(diagnosticScore / total, 0.99) : 0;
  } else if (dischargeScore > diagnosticScore) {
    type = 'discharge_summary';
    confidence = total > 0 ? Math.min(dischargeScore / total, 0.99) : 0;
  } else if (total > 0) {
    type = 'diagnostic_report'; // default on tie
    confidence = 0.5;
  }

  return {
    type,
    confidence: Math.round(confidence * 100),
    scores: { diagnostic: diagnosticScore, discharge: dischargeScore }
  };
}

module.exports = { detectDocumentType };
