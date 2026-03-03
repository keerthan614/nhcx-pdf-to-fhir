/**
 * FHIR Bundle Validator for PS2
 * Validates DiagnosticReport, DischargeSummary, and Claim bundles
 */

function validateBundle(bundle) {
    const errors = [];
    const warnings = [];

    if (!bundle || bundle.resourceType !== 'Bundle') {
        errors.push('Not a valid FHIR Bundle');
        return { valid: false, errors, warnings };
    }

    // Bundle-level checks
    if (!bundle.id) errors.push('Bundle missing id');
    if (!bundle.meta?.profile?.length) errors.push('Bundle missing meta.profile');
    if (bundle.type !== 'collection') errors.push(`Bundle type must be 'collection', got '${bundle.type}'`);
    if (!bundle.timestamp) warnings.push('Bundle missing timestamp');
    if (!bundle.entry?.length) errors.push('Bundle has no entries');

    // Profile-specific checks
    const profile = bundle.meta?.profile?.[0] || '';

    if (profile.includes('DiagnosticReportBundle')) {
        validateDiagnosticBundle(bundle, errors, warnings);
    } else if (profile.includes('DischargeSummaryBundle')) {
        validateDischargeSummaryBundle(bundle, errors, warnings);
    } else if (profile.includes('ClaimBundle')) {
        validateClaimBundle(bundle, errors, warnings);
    }

    // Validate individual resources
    if (bundle.entry) {
        for (const entry of bundle.entry) {
            validateResource(entry.resource, errors, warnings);
        }
    }

    return { valid: errors.length === 0, errors, warnings };
}

function validateDiagnosticBundle(bundle, errors, warnings) {
    const types = (bundle.entry || []).map(e => e.resource?.resourceType);
    if (!types.includes('DiagnosticReport')) errors.push('DiagnosticReportBundle must contain a DiagnosticReport');
    if (!types.includes('Patient')) errors.push('DiagnosticReportBundle must contain a Patient');
    if (!types.includes('Organization')) warnings.push('DiagnosticReportBundle should contain an Organization');
}

function validateDischargeSummaryBundle(bundle, errors, warnings) {
    const types = (bundle.entry || []).map(e => e.resource?.resourceType);
    if (!types.includes('Composition')) errors.push('DischargeSummaryBundle must contain a Composition');
    if (!types.includes('Patient')) errors.push('DischargeSummaryBundle must contain a Patient');
    if (!types.includes('Encounter')) warnings.push('DischargeSummaryBundle should contain an Encounter');
    if (!types.includes('Practitioner')) warnings.push('DischargeSummaryBundle should contain a Practitioner');
}

function validateClaimBundle(bundle, errors, warnings) {
    const types = (bundle.entry || []).map(e => e.resource?.resourceType);
    if (!types.includes('Claim')) errors.push('ClaimBundle must contain a Claim');
    if (!types.includes('Patient')) errors.push('ClaimBundle must contain a Patient');
    if (!types.includes('Organization')) warnings.push('ClaimBundle should contain an Organization (provider)');
}

function validateResource(resource, errors, warnings) {
    if (!resource) return;
    if (!resource.resourceType) errors.push('Resource missing resourceType');
    if (!resource.id) errors.push(`${resource.resourceType || 'Resource'} missing id`);
    if (!resource.meta?.profile?.length) warnings.push(`${resource.resourceType}/${resource.id} missing meta.profile`);

    switch (resource.resourceType) {
        case 'Patient':
            if (!resource.name?.length) warnings.push('Patient missing name');
            break;
        case 'DiagnosticReport':
            if (!resource.status) errors.push('DiagnosticReport missing status');
            if (!resource.code) errors.push('DiagnosticReport missing code');
            if (!resource.subject) errors.push('DiagnosticReport missing subject');
            break;
        case 'Composition':
            if (!resource.status) errors.push('Composition missing status');
            if (!resource.type) errors.push('Composition missing type');
            if (!resource.subject) errors.push('Composition missing subject');
            if (!resource.section?.length) warnings.push('Composition has no sections');
            break;
        case 'Claim':
            if (!resource.status) errors.push('Claim missing status');
            if (!resource.type) errors.push('Claim missing type');
            if (!resource.patient) errors.push('Claim missing patient');
            if (!resource.provider) errors.push('Claim missing provider');
            break;
        case 'Observation':
            if (!resource.status) errors.push('Observation missing status');
            if (!resource.code) errors.push('Observation missing code');
            break;
    }
}

module.exports = { validateBundle };
