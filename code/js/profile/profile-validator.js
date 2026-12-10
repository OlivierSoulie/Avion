/**
 * @fileoverview Validation de la structure d'un profil de base (ADR-001 section 2.11)
 * @module profile/profile-validator
 * @version 1.0
 * @description Fonctions pures : aucune lecture reseau, aucun DOM. Un message par erreur.
 */

export const SUPPORTED_SCHEMA = 1;

export const ID_PATTERN = /^[a-z0-9-]+$/;
export const SECTIONS = ['exterior', 'interior', 'common'];
export const WIDGETS = ['select', 'toggle', 'radio'];
export const FORMATS = ['raw', 'humanize', 'beforeUnderscore', 'paintScheme', 'decor', 'spinner'];
export const ON_CHANGE_EFFECTS = ['defaultRegistrationFromVersion'];
export const PAINT_MECHANISMS = ['tbmPairs'];
export const REGISTRATION_MECHANISMS = ['tbmAnchors'];
export const PRESET_MODES = ['fillMembers'];
export const FONT_TYPES = ['slanted', 'straight'];
export const VIEW_NAMES = ['exterior', 'interior', 'configuration', 'overview', 'pdf'];
export const MECHANISM_SEGMENTS = ['paint', 'decor', 'position', 'registrationStyle', 'backplate'];

const REQUIRED_KEYS = ['schema', 'id', 'detect', 'controls', 'configuration'];

function isPlainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isNonEmptyString(value) {
    return typeof value === 'string' && value.trim() !== '';
}

function isStringArray(value) {
    return Array.isArray(value) && value.every(isNonEmptyString);
}

/**
 * Verifie qu'un champ facultatif appartient a une liste fermee
 * @param {Object} obj - Objet porteur
 * @param {string} field - Nom du champ
 * @param {string[]} allowed - Valeurs permises
 * @param {string} where - Chemin pour le message
 * @param {string[]} errors - Liste d'erreurs a completer
 */
function checkClosedKeyword(obj, field, allowed, where, errors) {
    if (obj[field] !== undefined && !allowed.includes(obj[field])) {
        errors.push(`${where}.${field} : valeur "${obj[field]}" inconnue (permis : ${allowed.join(', ')})`);
    }
}

/**
 * Liste les valeurs en double d'un tableau de cles
 * @param {string[]} keys - Cles
 * @returns {string[]} Cles presentes plus d'une fois (sans doublon dans le resultat)
 */
function findDuplicates(keys) {
    const seen = new Set();
    const dup = new Set();
    keys.forEach((k) => (seen.has(k) ? dup.add(k) : seen.add(k)));
    return [...dup];
}

function checkTopLevel(profile, errors) {
    REQUIRED_KEYS.forEach((k) => {
        if (profile[k] === undefined) errors.push(`Cle obligatoire absente : ${k}`);
    });
    if (profile.schema !== undefined && profile.schema !== SUPPORTED_SCHEMA) {
        errors.push(`Schema ${JSON.stringify(profile.schema)} inconnu (schema supporte : ${SUPPORTED_SCHEMA})`);
    }
    if (profile.label !== undefined && !isNonEmptyString(profile.label)) {
        errors.push('label doit etre un texte non vide');
    }
    if (profile.id !== undefined && !(typeof profile.id === 'string' && ID_PATTERN.test(profile.id))) {
        errors.push(`id invalide : ${JSON.stringify(profile.id)} (motif ${ID_PATTERN.source})`);
    }
}

function checkDetect(detect, errors) {
    if (detect === undefined) return;
    if (!isPlainObject(detect)) {
        errors.push('detect doit etre un objet');
        return;
    }
    if (!isStringArray(detect.parameters)) errors.push('detect.parameters doit etre une liste de textes non vides');
    if (!isStringArray(detect.bookmarkPrefixes)) errors.push('detect.bookmarkPrefixes doit etre une liste de textes non vides');
    if (detect.nameContains !== undefined && !isStringArray(detect.nameContains)) errors.push('detect.nameContains doit etre une liste de textes non vides');
}

/** Les cles servent dans des selecteurs CSS et des identifiants : motif restreint (revue S1-T18, C5) */
const KEY_PATTERN = /^[a-z][A-Za-z0-9]*$/;

function checkKey(key, where, errors) {
    if (!isNonEmptyString(key)) errors.push(`${where}.key obligatoire`);
    else if (!KEY_PATTERN.test(key)) errors.push(`${where}.key refusee : ${JSON.stringify(key)} (motif ${KEY_PATTERN.source})`);
}

function checkControl(control, index, errors) {
    const where = `controls[${index}]`;
    if (!isPlainObject(control)) {
        errors.push(`${where} doit etre un objet`);
        return;
    }
    checkKey(control.key, where, errors);
    const paramOk = isNonEmptyString(control.parameter) || (isStringArray(control.parameter) && control.parameter.length > 0);
    if (!paramOk) errors.push(`${where}.parameter obligatoire (texte ou liste non vide de textes)`);
    if (!SECTIONS.includes(control.section)) errors.push(`${where}.section invalide : ${JSON.stringify(control.section)}`);
    if (!WIDGETS.includes(control.widget)) errors.push(`${where}.widget invalide : ${JSON.stringify(control.widget)}`);
    if (!isNonEmptyString(control.label)) errors.push(`${where}.label obligatoire`);
    checkClosedKeyword(control, 'format', FORMATS, where, errors);
    checkClosedKeyword(control, 'onChange', ON_CHANGE_EFFECTS, where, errors);
}

function checkControls(controls, errors) {
    if (controls === undefined) return;
    if (!Array.isArray(controls)) {
        errors.push('controls doit etre une liste');
        return;
    }
    controls.forEach((c, i) => checkControl(c, i, errors));
}

function checkColorZone(zone, index, errors) {
    const where = `colorZones[${index}]`;
    if (!isPlainObject(zone)) {
        errors.push(`${where} doit etre un objet`);
        return;
    }
    checkKey(zone.key, where, errors);
    if (!isNonEmptyString(zone.parameter)) errors.push(`${where}.parameter obligatoire`);
    if (!isNonEmptyString(zone.letter)) errors.push(`${where}.letter obligatoire`);
}

function checkColorZones(zones, errors) {
    if (zones === undefined) return;
    if (!Array.isArray(zones)) {
        errors.push('colorZones doit etre une liste');
        return;
    }
    zones.forEach((z, i) => checkColorZone(z, i, errors));
}

function collectKeys(list) {
    return Array.isArray(list) ? list.filter(isPlainObject).map((o) => o.key).filter(isNonEmptyString) : [];
}

function checkUniqueKeys(profile, errors) {
    findDuplicates(collectKeys(profile.controls)).forEach((k) => errors.push(`Cle en double dans controls : ${k}`));
    findDuplicates(collectKeys(profile.colorZones)).forEach((k) => errors.push(`Cle en double dans colorZones : ${k}`));
    const zoneKeys = new Set(collectKeys(profile.colorZones));
    collectKeys(profile.controls)
        .filter((k) => zoneKeys.has(k))
        .forEach((k) => errors.push(`Cle utilisee a la fois par un controle et une zone : ${k}`));
}

function checkLinks(profile, errors) {
    const known = new Set([...collectKeys(profile.controls), ...collectKeys(profile.colorZones)]);
    [...(Array.isArray(profile.controls) ? profile.controls : []), ...(Array.isArray(profile.colorZones) ? profile.colorZones : [])]
        .filter((item) => isPlainObject(item) && item.link !== undefined)
        .forEach((item) => {
            const where = `link de ${item.key}`;
            if (!isPlainObject(item.link) || !isNonEmptyString(item.link.follows)) {
                errors.push(`${where} : follows obligatoire`);
            } else if (!known.has(item.link.follows)) {
                errors.push(`${where} : follows reference une cle inconnue (${item.link.follows})`);
            }
        });
}

function checkConfiguration(profile, errors) {
    const conf = profile.configuration;
    if (conf === undefined) return;
    if (!isPlainObject(conf) || !isStringArray(conf.order)) {
        errors.push('configuration.order doit etre une liste de textes non vides');
        return;
    }
    const allowed = new Set([...collectKeys(profile.controls), ...MECHANISM_SEGMENTS]);
    findDuplicates(conf.order).forEach((k) => errors.push(`Entree en double dans configuration.order : ${k}`));
    conf.order
        .filter((k) => !allowed.has(k))
        .forEach((k) => errors.push(`Entree inconnue dans configuration.order : ${k} (ni cle de controle ni segment de mecanisme)`));
    const orderSet = new Set(conf.order);
    collectKeys(profile.controls)
        .filter((k) => !orderSet.has(k))
        .forEach((k) => errors.push(`Controle absent de configuration.order : ${k}`));
}

function checkPaint(profile, errors) {
    const paint = profile.paint;
    if (paint === undefined) return;
    if (!isPlainObject(paint)) {
        errors.push('paint doit etre un objet');
        return;
    }
    checkClosedKeyword(paint, 'mechanism', PAINT_MECHANISMS, 'paint', errors);
    if (paint.zoneEmitOrder === undefined) return;
    const zoneKeys = new Set(collectKeys(profile.colorZones));
    if (!isStringArray(paint.zoneEmitOrder)) {
        errors.push('paint.zoneEmitOrder doit etre une liste de textes non vides');
        return;
    }
    paint.zoneEmitOrder
        .filter((k) => !zoneKeys.has(k))
        .forEach((k) => errors.push(`paint.zoneEmitOrder : zone inconnue ${k}`));
}

function checkBookmarkSuffix(profile, suffix, errors) {
    if (suffix === undefined) return;
    if (!isPlainObject(suffix)) {
        errors.push('interiorPreset.bookmarkSuffix doit etre un objet');
        return;
    }
    if (!isNonEmptyString(suffix.separator)) errors.push('interiorPreset.bookmarkSuffix.separator doit etre un texte non vide');
    if (!collectKeys(profile.controls).includes(suffix.control)) {
        errors.push(`interiorPreset.bookmarkSuffix.control : controle inconnu ${suffix.control}`);
    }
}

function checkInteriorPreset(profile, errors) {
    const preset = profile.interiorPreset;
    if (preset === undefined) return;
    if (!isPlainObject(preset)) {
        errors.push('interiorPreset doit etre un objet');
        return;
    }
    if (preset.key !== undefined) checkKey(preset.key, 'interiorPreset', errors);
    checkClosedKeyword(preset, 'apply', PRESET_MODES, 'interiorPreset', errors);
    checkBookmarkSuffix(profile, preset.bookmarkSuffix, errors);
    if (preset.matchOn === undefined) return;
    const controlKeys = new Set(collectKeys(profile.controls));
    if (!isStringArray(preset.matchOn)) {
        errors.push('interiorPreset.matchOn doit etre une liste de textes non vides');
        return;
    }
    preset.matchOn
        .filter((k) => !controlKeys.has(k))
        .forEach((k) => errors.push(`interiorPreset.matchOn : controle inconnu ${k}`));
}

function checkRegistration(profile, errors) {
    const reg = profile.registration;
    if (reg === undefined) return;
    if (!isPlainObject(reg)) {
        errors.push('registration doit etre un objet');
        return;
    }
    checkClosedKeyword(reg, 'mechanism', REGISTRATION_MECHANISMS, 'registration', errors);
    checkClosedKeyword(reg, 'defaultFontType', FONT_TYPES, 'registration', errors);
    if (reg.styles === undefined) return;
    if (!isPlainObject(reg.styles)) {
        errors.push('registration.styles doit etre un objet');
        return;
    }
    Object.keys(reg.styles)
        .filter((k) => !FONT_TYPES.includes(k))
        .forEach((k) => errors.push(`registration.styles : cle ${k} inconnue (permis : ${FONT_TYPES.join(', ')})`));
    FONT_TYPES.filter((k) => reg.styles[k] !== undefined && !isStringArray(reg.styles[k])).forEach((k) =>
        errors.push(`registration.styles.${k} doit etre une liste de textes non vides`)
    );
}

function checkViews(profile, errors) {
    const views = profile.views;
    if (views === undefined) return;
    if (!isPlainObject(views)) {
        errors.push('views doit etre un objet');
        return;
    }
    Object.keys(views)
        .filter((k) => !VIEW_NAMES.includes(k))
        .forEach((k) => errors.push(`views : vue ${k} inconnue (permis : ${VIEW_NAMES.join(', ')})`));
}

/**
 * Verifie la structure d'un profil
 * @param {Object} profile - Profil lu depuis le JSON
 * @returns {{valid: boolean, errors: string[]}} Resultat, un message par erreur
 */
export function validateProfile(profile) {
    try {
        if (!isPlainObject(profile)) return { valid: false, errors: ['Le profil doit etre un objet JSON'] };
        const errors = [];
        checkTopLevel(profile, errors);
        checkDetect(profile.detect, errors);
        checkControls(profile.controls, errors);
        checkColorZones(profile.colorZones, errors);
        checkUniqueKeys(profile, errors);
        checkLinks(profile, errors);
        checkConfiguration(profile, errors);
        checkPaint(profile, errors);
        checkInteriorPreset(profile, errors);
        checkRegistration(profile, errors);
        checkViews(profile, errors);
        return { valid: errors.length === 0, errors };
    } catch (error) {
        return { valid: false, errors: [`Erreur interne de validation : ${error.message}`] };
    }
}

/**
 * Verifie la structure du registre de profils (index.json)
 * @param {Object} registry - Registre lu depuis le JSON
 * @returns {{valid: boolean, errors: string[]}} Resultat
 */
export function validateRegistry(registry) {
    try {
        if (!isPlainObject(registry)) return { valid: false, errors: ['Le registre doit etre un objet JSON'] };
        const errors = [];
        if (registry.schema !== SUPPORTED_SCHEMA) errors.push(`Schema du registre ${JSON.stringify(registry.schema)} inconnu`);
        if (!Array.isArray(registry.profiles)) {
            errors.push('registry.profiles doit etre une liste');
            return { valid: false, errors };
        }
        registry.profiles.forEach((p, i) => {
            const where = `profiles[${i}]`;
            if (!isPlainObject(p)) return errors.push(`${where} doit etre un objet`);
            if (!(typeof p.id === 'string' && ID_PATTERN.test(p.id))) errors.push(`${where}.id invalide`);
            if (!isNonEmptyString(p.file)) errors.push(`${where}.file obligatoire`);
            if (!isNonEmptyString(p.label)) errors.push(`${where}.label obligatoire`);
            return undefined;
        });
        findDuplicates(registry.profiles.filter(isPlainObject).map((p) => p.id)).forEach((id) =>
            errors.push(`Identifiant en double dans le registre : ${id}`)
        );
        return { valid: errors.length === 0, errors };
    } catch (error) {
        return { valid: false, errors: [`Erreur interne de validation : ${error.message}`] };
    }
}
