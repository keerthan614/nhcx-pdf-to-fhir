/**
 * PDF Text Extraction Engine
 * Primary: pdf-parse for text-based PDFs
 * Scanned PDFs: Logs a warning and returns what's available
 */
const pdfParse = require('pdf-parse');
const fs = require('fs');
const path = require('path');

const MIN_TEXT_THRESHOLD = 50;

/**
 * Normalise concatenated text from poorly-encoded PDFs.
 * Inserts spaces at common boundaries while preserving abbreviations.
 */
function normaliseText(raw) {
  let t = raw;

  // Protect known abbreviations from splitting
  t = t.replace(/D\s*\.\s*O\s*\.\s*A\s*\./gi, '__DOA__');
  t = t.replace(/D\s*\.\s*O\s*\.\s*D\s*\./gi, '__DOD__');
  t = t.replace(/D\s*\.\s*O\s*\.\s*B\s*\./gi, '__DOB__');

  // Insert space before UPPERCASE letter preceded by lowercase
  t = t.replace(/([a-z])([A-Z])/g, '$1 $2');

  // Insert space between digit and Yr/Year
  t = t.replace(/(\d)(Yr|Year|yr|year)/g, '$1 $2');

  // Insert space after colon immediately followed by a word char
  t = t.replace(/:([A-Za-z])/g, ': $1');
  t = t.replace(/:(\d)/g, ': $1');

  // Insert space before known field labels when preceded by content
  const fieldLabels = ['Name', 'Age', 'Gender', 'Sex', 'Ward', 'Room', 'Bed',
    'Contact', 'Address', 'Occupation', 'State', 'Country',
    'Department', 'Unit', 'Consultant', 'Faculty', 'Admission',
    'Discharge', 'Father', 'Spouse', 'Patient', 'Category'];
  for (const label of fieldLabels) {
    const re = new RegExp(`([a-z0-9])${label}`, 'g');
    t = t.replace(re, `$1 ${label}`);
  }

  // Restore abbreviations
  t = t.replace(/__DOA__/g, 'D.O.A.');
  t = t.replace(/__DOD__/g, 'D.O.D.');
  t = t.replace(/__DOB__/g, 'D.O.B.');

  // Ensure D.O.A./D.O.D. are separated from preceding text
  t = t.replace(/([a-zA-Z0-9])(D\.O\.A\.)/g, '$1\nD.O.A.');
  t = t.replace(/([a-zA-Z0-9])(D\.O\.D\.)/g, '$1\nD.O.D.');

  // Separate D.O.D. from D.O.Print Report
  t = t.replace(/(D\.O\.D\.:\s*[\d\-\/\w\s,]+?)(?=D\.O\.Print|D\.O\. Print)/g, '$1\n');

  // Handle ALL-CAPS concatenated section headers
  // e.g. OPERATIONPERFORMED: → OPERATION PERFORMED:
  // e.g. CHIEFCOMPLAINTS: → CHIEF COMPLAINTS:
  // e.g. CONDITIONATDISCHARGE: → CONDITION AT DISCHARGE:
  const capsHeaders = [
    [/OPERATIONPERFORMED/g, 'OPERATION PERFORMED'],
    [/CHIEFCOMPLAINT[S]?/g, (m) => m === 'CHIEFCOMPLAINTS' ? 'CHIEF COMPLAINTS' : 'CHIEF COMPLAINT'],
    [/CONDITIONATDISCHARGE/g, 'CONDITION AT DISCHARGE'],
    [/DISCHARGESUMMARY/g, 'DISCHARGE SUMMARY'],
    [/DISCHARGEBY/g, 'DISCHARGE BY'],
    [/DISCHARGEREMARKS/g, 'DISCHARGE REMARKS'],
    [/FINALDIAGNOSIS/g, 'FINAL DIAGNOSIS'],
    [/TREATMENTGIVEN/g, 'TREATMENT GIVEN'],
    [/TREATMENTADVISED/g, 'TREATMENT ADVISED'],
    [/FOLLOWUP/g, 'FOLLOW UP'],
    [/HISTORYOFPRESENTILLNESS/g, 'HISTORY OF PRESENT ILLNESS'],
    [/PASTHISTORY/g, 'PAST HISTORY'],
    [/INVESTIGATIONREPORT/g, 'INVESTIGATION REPORT'],
    [/OPERATIVENOTES?/g, 'OPERATIVE NOTES'],
    [/DATEOFADMISSION/g, 'DATE OF ADMISSION'],
    [/DATEOFDISCHARGE/g, 'DATE OF DISCHARGE'],
    [/PROVISIONALDIAGNOSIS/g, 'PROVISIONAL DIAGNOSIS'],
    [/ADMITTINGDIAGNOSIS/g, 'ADMITTING DIAGNOSIS'],
    [/ADVICEONDISCHARGE/g, 'ADVICE ON DISCHARGE'],
    [/COURSEINHOS[P]?ITAL/g, 'COURSE IN HOSPITAL'],
    [/PRINICIPALDIAGNOSIS/gi, 'PRINCIPAL DIAGNOSIS'],
    [/PRINCIPALDIAGNOSIS/gi, 'PRINCIPAL DIAGNOSIS'],
  ];
  for (const [re, rep] of capsHeaders) {
    t = t.replace(re, typeof rep === 'function' ? rep : rep);
  }

  // Collapse multiple spaces (not newlines)
  t = t.replace(/ {2,}/g, ' ');

  return t;
}

/**
 * Extract text from a PDF file
 * @param {string|Buffer} input - File path or buffer
 * @returns {{ text: string, pages: number, info: Object, ocr: boolean, scanned: boolean }}
 */
async function extractPdfText(input) {
  let buffer;
  if (typeof input === 'string') {
    buffer = fs.readFileSync(input);
  } else {
    buffer = input;
  }

  const data = await pdfParse(buffer);
  let text = data.text || '';
  let scanned = false;

  const meaningfulChars = text.replace(/\s/g, '').length;

  if (meaningfulChars < MIN_TEXT_THRESHOLD) {
    console.warn(`[PDF] Only ${meaningfulChars} meaningful chars — document appears to be scanned/image-based`);
    scanned = true;
  }

  // Normalise text
  text = normaliseText(text);

  return {
    text,
    pages: data.numpages,
    info: data.info || {},
    metadata: data.metadata || {},
    ocr: false,
    scanned
  };
}

/**
 * Extract text and split by pages
 */
async function extractPdfPages(input) {
  let buffer;
  if (typeof input === 'string') {
    buffer = fs.readFileSync(input);
  } else {
    buffer = input;
  }

  const data = await pdfParse(buffer);
  let fullText = normaliseText(data.text || '');
  const pages = fullText.split(/\f/).filter(p => p.trim().length > 0);

  return {
    fullText,
    pages,
    pageCount: data.numpages,
    info: data.info || {}
  };
}

module.exports = { extractPdfText, extractPdfPages, normaliseText };
