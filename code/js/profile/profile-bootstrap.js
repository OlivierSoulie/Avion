/**
 * @fileoverview Choix et activation du profil pour une base (ADR-001 sections 2.2 et 2.11)
 * @module profile/profile-bootstrap
 * @version 1.0
 * @description Charge le registre et les profils, applique le selecteur sur les noms extraits du XML, valide puis
 *              active le profil choisi (setProfile). Ne touche ni a l'interface ni a l'etat de l'application.
 *              Le nom de la base (attribut name de la racine) n'intervient qu'en dernier recours.
 */

import { loadRegistry, loadProfile, loadAllProfiles } from './profile-loader.js';
import { selectProfile, parseProfileParam } from './profile-selector.js';
import { setProfile } from './profile-store.js';
import { checkCompatibility } from './compat-check.js';
import { log } from '../logger.js';

/** Evenement emis sur `window` quand un profil est active : detail = { profileId, compat } */
export const COMPAT_EVENT = 'profile-compat';

/**
 * Calcule le controle de compatibilite et le publie (aucune interface importee ici : l'affichage ecoute l'evenement)
 * @param {Object} profile - Profil active
 * @param {Object} xmlDoc - Document XML de la base
 * @returns {Object} Resultat de checkCompatibility
 */
function publishCompatibility(profile, xmlDoc) {
    const compat = checkCompatibility(profile, extractParameterNames(xmlDoc));
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
        window.dispatchEvent(new CustomEvent(COMPAT_EVENT, { detail: { profileId: profile.id, compat } }));
    }
    return compat;
}

/**
 * @param {Object} profile - Profil actif
 * @returns {string} Libellé lisible (champ `label`), à défaut l'identifiant
 */
export function profileLabel(profile) {
    return profile && typeof profile.label === 'string' && profile.label.trim() !== '' ? profile.label : profile.id;
}

/**
 * @param {Object} xmlDoc - Document XML de la base (querySelectorAll)
 * @param {string} selector - Selecteur CSS
 * @returns {string[]} Valeurs de l'attribut `label` des elements trouves
 */
function readLabels(xmlDoc, selector) {
    return Array.from(xmlDoc.querySelectorAll(selector)).map((node) => node.getAttribute('label')).filter(Boolean);
}

/**
 * @param {Object} xmlDoc - Document XML de la base
 * @returns {string[]} Noms des parametres
 */
export function extractParameterNames(xmlDoc) {
    return readLabels(xmlDoc, 'Parameter');
}

/**
 * @param {Object} xmlDoc - Document XML de la base
 * @returns {string[]} Noms des signets de configuration
 */
export function extractBookmarkNames(xmlDoc) {
    return readLabels(xmlDoc, 'ConfigurationBookmark');
}

/**
 * @param {Object} xmlDoc - Document XML de la base
 * @returns {string} Attribut name de l'element racine, chaine vide si absent
 */
export function extractBaseName(xmlDoc) {
    const root = xmlDoc && xmlDoc.documentElement;
    return (root && typeof root.getAttribute === 'function' && root.getAttribute('name')) || '';
}

/**
 * Cherche le profil a activer : URL, puis signature, puis nom de la base ; sinon un message qui dit pourquoi
 * @param {Object} xmlDoc - Document XML de la base
 * @param {string} urlSearch - Partie "search" de l'URL
 * @param {Object} options - Options de profile-loader (fetchFn, baseUrl)
 * @returns {Promise<{status: string, profileId: (string|null), candidates: string[], message: string}>}
 */
async function chooseProfile(xmlDoc, urlSearch, options) {
    const param = parseProfileParam(urlSearch);
    if (param.present) return selectProfile({ urlSearch });
    const registry = await loadRegistry(options);
    if (!registry.ok) return { status: 'error', profileId: null, candidates: [], message: registry.error };
    const profiles = await loadAllProfiles(registry.value, options);
    if (!profiles.ok) return { status: 'error', profileId: null, candidates: [], message: profiles.error };
    return selectProfile({
        urlSearch,
        profiles: profiles.value,
        parameterNames: extractParameterNames(xmlDoc),
        bookmarkNames: extractBookmarkNames(xmlDoc),
        baseName: extractBaseName(xmlDoc)
    });
}

/**
 * Choisit, valide et active le profil de la base courante
 * @param {Object} xmlDoc - Document XML de la base
 * @param {Object} [options]
 * @param {string} [options.urlSearch] - Partie "search" de l'URL
 * @param {Function} [options.fetchFn] - Equivalent de fetch
 * @param {string} [options.baseUrl] - Dossier des profils
 * @returns {Promise<{ok: boolean, status: string, profileId: (string|null), label?: string, candidates: string[], message: string}>}
 *   label : libellé lisible du profil actif (repli : identifiant)
 *   ok false : aucun profil n'est active ; `message` dit pourquoi (aucun, plusieurs, invalide, erreur de chargement)
 */
export async function activateProfileForXml(xmlDoc, options = {}) {
    try {
        const choice = await chooseProfile(xmlDoc, options.urlSearch || '', options);
        if (!choice.profileId) return { ok: false, status: choice.status, profileId: null, candidates: choice.candidates || [], message: choice.message };
        const loaded = await loadProfile(choice.profileId, options);
        if (!loaded.ok) {
            const status = choice.status === 'explicit' ? 'not-found' : 'error';
            return { ok: false, status, profileId: choice.profileId, candidates: [], message: loaded.error };
        }
        const applied = setProfile(loaded.value);
        if (!applied.ok) {
            log.error(`Profil ${choice.profileId} invalide :`, applied.errors.join(' ; '));
            return { ok: false, status: 'invalid-profile', profileId: choice.profileId, candidates: [], message: `Le profil « ${choice.profileId} » est incorrect et ne peut pas être utilisé (détail dans la console du navigateur).` };
        }
        const compat = publishCompatibility(loaded.value, xmlDoc);
        return { ok: true, status: choice.status, profileId: choice.profileId, label: profileLabel(loaded.value), candidates: choice.candidates || [], message: choice.message, compat };
    } catch (error) {
        log.error('Erreur de choix du profil :', error.message);
        return { ok: false, status: 'error', profileId: null, candidates: [], message: 'Le choix du profil a échoué (détail dans la console du navigateur).' };
    }
}
