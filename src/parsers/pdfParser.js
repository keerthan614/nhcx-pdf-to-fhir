/**
 * PDF Text Extraction Engine
 * Uses pdf-parse to extract text from clinical PDF documents
 */
const pdfParse = require('pdf-parse');
const fs = require('fs');
const path = require('path');

/**
 * Extract text from a PDF file
 * @param {string|Buffer} input - File path or buffer
 * @returns {{ text: string, pages: number, info: Object }}
 */
async function extractPdfText(input) {
  let buffer;
  if (typeof input === 'string') {
    buffer = fs.readFileSync(input);
  } else {
    buffer = input;
  }

  const data = await pdfParse(buffer);

  return {
    text: data.text,
    pages: data.numpages,
    info: data.info || {},
    metadata: data.metadata || {}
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

  // Split by page markers (pdf-parse uses form-feed characters)
  const pages = data.text.split(/\f/).filter(p => p.trim().length > 0);

  return {
    fullText: data.text,
    pages: pages,
    pageCount: data.numpages,
    info: data.info || {}
  };
}

module.exports = { extractPdfText, extractPdfPages };
