/**
 * @fileoverview Controle de compatibilite entre le profil et la base (ADR-001 section 2.3, US-004)
 * @module profile/compat-check
 * @version 1.0
 * @description Fonctions pures sur le profil et la liste des noms de parametres de la base (aucun DOM, aucun reseau).
 *              Sens profil vers base : un parametre attendu par le profil et absent de la base est une erreur,
 *              sauf s'il est `optional` (information). Sens base vers profil : un parametre de la base ni pilote
 *              par le profil ni couvert par `ignored` est signale. Une liste `parameter` (variantes de nom) est
 *              satisfaite des qu'une variante existe dans la base.
 */

import { log } from '../logger.js';

/** Cles du profil qui portent un nom de parametre (la signature `detect` est exclue du parcours) */
const PARAMETER_KEYS = ['parameter', 'styleParameter'];

/**
 * Sources lues si la base les declare, jamais attendues (ADR section 2.7, amendement A3 : champ facultatif, jamais
 * emis) : leur absence n'est ni une erreur ni une information ; present dans la base, le nom est connu du profil
 */
const OPTIONAL_SOURCES = ['interiorPreset.parameter'];

/**
 * @param {*} value - Valeur d'une cle `parameter`
 * @returns {string[]} Variantes de nom (liste vide si la valeur n'est ni un texte ni une liste de textes)
 */
function toVariants(value) {
    if (typeof value === 'string') return [value];
    if (Array.isArray(value)) return value.filter((v) => typeof v === 'string');
    return [];
}

/**
 * @param {Object} owner - Objet du profil qui porte la cle `parameter`
 * @param {string} path - Chemin de l'objet dans le profil
 * @returns {string} Nom lisible de la source : libelle, sinon cle, sinon chemin
 */
function describeSource(owner, path) {
    if (typeof owner.key === 'string') return owner.key;
    return path || '(profil)';
}

/**
 * Parcourt le profil et releve chaque entree qui porte un nom de parametre
 * @param {*} node - Noeud courant
 * @param {string} path - Chemin du noeud
 * @param {Object[]} found - Accumulateur
 * @returns {void}
 */
function walkProfile(node, path, found) {
    if (Array.isArray(node)) {
        node.forEach((child, index) => walkProfile(child, `${path}[${index}]`, found));
        return;
    }
    if (!node || typeof node !== 'object') return;
    for (const [name, child] of Object.entries(node)) {
        const childPath = path ? `${path}.${name}` : name;
        if (PARAMETER_KEYS.includes(name)) {
            const variants = toVariants(child);
            if (variants.length > 0) {
                found.push({
                    source: describeSource(node, path),
                    path: childPath,
                    variants,
                    optional: node.optional === true,
                    expected: !OPTIONAL_SOURCES.includes(childPath)
                });
            }
        } else if (path !== '' || name !== 'detect') {
            walkProfile(child, childPath, found);
        }
    }
}

/**
 * Liste les parametres que le profil pilote (controles, zones de couleur, peinture, reglage d'ambiance, scene,
 * immatriculation)
 * @param {Object} profile - Profil valide
 * @returns {Array<{source: string, path: string, variants: string[], optional: boolean, expected: boolean}>}
 *   expected false : lu si present, jamais attendu
 */
export function collectProfileParameters(profile) {
    try {
        const found = [];
        walkProfile(profile, '', found);
        return found;
    } catch (error) {
        log.error('compat-check : collectProfileParameters', error.message);
        return [];
    }
}

/**
 * @param {string} pattern - Motif de `ignored` ; `*` remplace toute suite de caracteres
 * @returns {RegExp} Expression ancree
 */
function patternToRegExp(pattern) {
    const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
    return new RegExp(`^${escaped}$`);
}

/**
 * @param {string} name - Nom de parametre de la base
 * @param {string[]} ignored - Motifs de `ignored`
 * @returns {boolean} true si un motif couvre le nom
 */
export function isIgnored(name, ignored) {
    try {
        if (!Array.isArray(ignored)) return false;
        return ignored.some((pattern) => typeof pattern === 'string' && patternToRegExp(pattern).test(name));
    } catch (error) {
        log.error('compat-check : isIgnored', error.message);
        return false;
    }
}

/**
 * Calcule les ecarts dans les deux sens
 * @param {Object} profile - Profil valide
 * @param {string[]} baseNames - Noms des parametres de la base
 * @returns {{ok: boolean, missing: Object[], optionalMissing: Object[], unexpected: string[]}}
 *   missing : entrees attendues et absentes (erreur) ; optionalMissing : entrees `optional` absentes (information) ;
 *   unexpected : parametres de la base ni pilotes ni `ignored` (signales) ; ok : aucune erreur ni signalement
 */
export function checkCompatibility(profile, baseNames) {
    try {
        if (!profile || typeof profile !== 'object' || !Array.isArray(baseNames)) {
            return { ok: false, missing: [], optionalMissing: [], unexpected: [], invalid: true };
        }
        const present = new Set(baseNames);
        const entries = collectProfileParameters(profile);
        const absent = entries.filter((entry) => entry.expected && !entry.variants.some((v) => present.has(v)));
        const known = new Set(entries.flatMap((entry) => entry.variants));
        const unexpected = [...present].filter((name) => !known.has(name) && !isIgnored(name, profile.ignored));
        const missing = absent.filter((entry) => !entry.optional);
        const optionalMissing = absent.filter((entry) => entry.optional);
        return { ok: missing.length === 0 && unexpected.length === 0, missing, optionalMissing, unexpected };
    } catch (error) {
        return { ok: false, missing: [], optionalMissing: [], unexpected: [], invalid: true };
    }
}

/**
 * @param {{variants: string[], source: string}} entry - Entree du profil
 * @returns {string} Texte du parametre attendu (variantes jointes par " ou ")
 */
function describeEntry(entry) {
    return `${entry.variants.map((v) => `« ${v} »`).join(' ou ')} (${entry.source})`;
}

/**
 * Messages en francais pour l'affichage
 * @param {{ok: boolean, missing: Object[], optionalMissing: Object[], unexpected: string[], invalid: (boolean|undefined)}} result
 * @returns {{level: string, summary: string, errors: string[], infos: string[], warnings: string[]}}
 *   level : "error" (au moins un attendu absent), "warning" (parametre de la base non couvert), "info" (seulement des
 *   optionnels absents), "ok" (aucun ecart), "unknown" (controle impossible)
 */
export function describeCompatibility(result) {
    if (!result || result.invalid) {
        return { level: 'unknown', summary: 'Compatibilité profil et base : contrôle impossible', errors: [], infos: [], warnings: [] };
    }
    const errors = result.missing.map((e) => `Paramètre attendu par le profil et absent de la base : ${describeEntry(e)}`);
    const infos = result.optionalMissing.map((e) => `Paramètre optionnel absent de la base : ${describeEntry(e)}`);
    const warnings = result.unexpected.map((n) => `Paramètre de la base que le profil ne pilote pas : « ${n} »`);
    const level = errors.length ? 'error' : warnings.length ? 'warning' : infos.length ? 'info' : 'ok';
    const parts = [];
    if (errors.length) parts.push(`${errors.length} erreur${errors.length > 1 ? 's' : ''}`);
    if (warnings.length) parts.push(`${warnings.length} signalement${warnings.length > 1 ? 's' : ''}`);
    if (infos.length) parts.push(`${infos.length} information${infos.length > 1 ? 's' : ''}`);
    const summary = `Compatibilité profil et base : ${parts.length ? parts.join(', ') : 'aucun écart'}`;
    return { level, summary, errors, infos, warnings };
}
