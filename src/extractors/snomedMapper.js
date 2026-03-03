/**
 * SNOMED CT Mapping Engine
 * Maps diagnosis and procedure description text to SNOMED CT codes
 * using configuration-driven YAML dictionaries with fuzzy matching
 */
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

class SnomedMapper {
  constructor() {
    this.diagnosisMappings = this._loadYaml('snomed_diagnosis.yaml');
    this.procedureMappings = this._loadYaml('snomed_procedures.yaml');
  }

  _loadYaml(filename) {
    const filePath = path.join(__dirname, '../../config', filename);
    const content = fs.readFileSync(filePath, 'utf8');
    const data = yaml.load(content);
    return data.mappings || {};
  }

  /**
   * Map a diagnosis text to SNOMED CT coding
   * @param {string} text - Diagnosis description
   * @returns {{ code: string, display: string, system: string }}
   */
  mapDiagnosis(text) {
    return this._findMapping(text, this.diagnosisMappings);
  }

  /**
   * Map a procedure text to SNOMED CT coding
   * @param {string} text - Procedure description
   * @returns {{ code: string, display: string, system: string }}
   */
  mapProcedure(text) {
    return this._findMapping(text, this.procedureMappings);
  }

  /**
   * Find best matching SNOMED code using fuzzy substring matching
   */
  _findMapping(text, mappings) {
    if (!text || typeof text !== 'string') {
      return { code: '261665006', display: 'Unknown', system: 'http://snomed.info/sct' };
    }

    const normalized = text.toLowerCase().trim();

    // Exact match first
    if (mappings[normalized]) {
      return { ...mappings[normalized], system: 'http://snomed.info/sct' };
    }

    // Substring match - find longest matching key
    let bestMatch = null;
    let bestLength = 0;

    for (const [key, value] of Object.entries(mappings)) {
      if (normalized.includes(key) && key.length > bestLength) {
        bestMatch = value;
        bestLength = key.length;
      }
    }

    if (bestMatch) {
      return { ...bestMatch, system: 'http://snomed.info/sct' };
    }

    // Reverse substring - check if any key contains the input
    for (const [key, value] of Object.entries(mappings)) {
      if (key.includes(normalized) && normalized.length > 2) {
        return { ...value, system: 'http://snomed.info/sct' };
      }
    }

    // Fallback: use the original text as display
    return {
      code: '261665006',
      display: text.substring(0, 100),
      system: 'http://snomed.info/sct'
    };
  }

  /**
   * Map multiple diagnoses from a semicolon/comma separated string
   */
  mapMultipleDiagnoses(text) {
    if (!text) return [];
    const parts = text.split(/[;,\/]/).map(s => s.trim()).filter(s => s.length > 0);
    return parts.map(part => this.mapDiagnosis(part));
  }
}

module.exports = new SnomedMapper();
