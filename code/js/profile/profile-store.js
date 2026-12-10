/**
 * @fileoverview Profil courant et accesseurs (ADR-001 section 2.11)
 * @module profile/profile-store
 * @version 1.0
 * @description Garde le profil valide courant. Les accesseurs renvoient null (ou une liste vide)
 *              quand aucun profil n'est charge ou quand l'element demande n'existe pas.
 */

import { validateProfile } from './profile-validator.js';

let currentProfile = null;

function listControls() {
    return currentProfile && Array.isArray(currentProfile.controls) ? currentProfile.controls : [];
}

function listColorZones() {
    return currentProfile && Array.isArray(currentProfile.colorZones) ? currentProfile.colorZones : [];
}

/**
 * Definit le profil courant apres validation
 * @param {Object} profile - Profil lu
 * @returns {{ok: boolean, errors: string[]}} ok false : le profil precedent est conserve
 */
export function setProfile(profile) {
    try {
        const check = validateProfile(profile);
        if (!check.valid) return { ok: false, errors: check.errors };
        currentProfile = profile;
        return { ok: true, errors: [] };
    } catch (error) {
        return { ok: false, errors: [error.message] };
    }
}

/**
 * Oublie le profil courant
 */
export function clearProfile() {
    currentProfile = null;
}

/**
 * @returns {boolean} true si un profil est charge
 */
export function hasProfile() {
    return currentProfile !== null;
}

/**
 * @returns {Object|null} Profil courant
 */
export function getProfile() {
    return currentProfile;
}

/**
 * @returns {Object} Profil courant
 * @throws {Error} Aucun profil charge (le profil se choisit avant toute requete)
 */
export function requireProfile() {
    if (currentProfile === null) throw new Error('Aucun profil de base charge');
    return currentProfile;
}

/**
 * @param {string} key - Cle de controle
 * @returns {Object|null} Controle, ou null
 */
export function getControl(key) {
    return listControls().find((c) => c.key === key) || null;
}

/**
 * @param {string} [section] - exterior, interior ou common ; absent : tous
 * @returns {Object[]} Controles dans l'ordre du profil
 */
export function getControls(section) {
    return listControls().filter((c) => section === undefined || c.section === section);
}

/**
 * @param {string} key - Cle de controle ou de zone
 * @returns {string[]} Variantes du nom de parametre, ordre du profil ; liste vide si cle inconnue
 */
export function getParameterVariants(key) {
    const item = getControl(key) || listColorZones().find((z) => z.key === key);
    if (!item) return [];
    return Array.isArray(item.parameter) ? [...item.parameter] : [item.parameter];
}

/**
 * Nom emis dans la requete : premiere entree de la liste (ADR-001 section 2.4, amendement A7)
 * @param {string} key - Cle de controle ou de zone
 * @returns {string|null} Nom, ou null si cle inconnue
 */
export function getParameterName(key) {
    const variants = getParameterVariants(key);
    return variants.length > 0 ? variants[0] : null;
}

/**
 * @returns {Object[]} Zones de couleur dans l'ordre d'affichage
 */
export function getColorZones() {
    return [...listColorZones()];
}

/**
 * @param {string} name - exterior, interior, configuration, overview ou pdf
 * @returns {Object|null} Description de la vue, ou null (vue absente : masquee)
 */
export function getView(name) {
    const views = currentProfile && currentProfile.views;
    return (views && views[name]) || null;
}

/**
 * Resout un libelle de famille (labels.airplaneName, labels.defaultRegistration)
 * @param {string} name - Cle de labels
 * @param {string} [version] - Version courante (ex : "Version.960")
 * @returns {string|null} Texte du premier match versionContains, sinon de l'entree default, sinon null
 */
export function getLabel(name, version) {
    const rules = currentProfile && currentProfile.labels && currentProfile.labels[name];
    if (!Array.isArray(rules)) return null;
    const text = (rule) => (rule.name !== undefined ? rule.name : rule.value);
    const matched = typeof version === 'string' ? rules.find((r) => r.versionContains && version.includes(r.versionContains)) : null;
    if (matched) return text(matched);
    const fallback = rules.find((r) => r.default !== undefined);
    return fallback ? (typeof fallback.default === 'string' ? fallback.default : text(fallback)) : null;
}
