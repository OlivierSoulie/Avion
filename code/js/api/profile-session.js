/**
 * @fileoverview Profil de la base courante pour l'application
 * @module api/profile-session
 * @version 1.1
 * @description Lit le XML de la base courante, choisit et active le profil (URL, detection, message), puis prepare
 *              l'etat de l'application. Appele au demarrage et a chaque changement de base.
 */

import { getDatabaseXML } from './xml-parser.js';
import { activateProfileForXml } from '../profile/profile-bootstrap.js';
import { getProfile } from '../profile/profile-store.js';
import { initStateFromProfile } from '../state.js';
import { log } from '../logger.js';

/**
 * @param {string} profileId - Identifiant de profil
 * @returns {string} Chaine de requete qui force ce profil (meme chemin que ?profile=<id>)
 */
export function forcedProfileSearch(profileId) {
    return `?profile=${encodeURIComponent(profileId)}`;
}

/**
 * @param {Object} [options]
 * @param {string} [options.profileId] - Profil choisi par l'utilisateur dans le selecteur (remplace la detection)
 * @returns {Promise<{ok: boolean, status: string, profileId: (string|null), candidates: string[], message: string}>}
 */
export async function ensureProfileForCurrentDatabase(options = {}) {
    try {
        const xmlDoc = await getDatabaseXML();
        const urlSearch = options.profileId
            ? forcedProfileSearch(options.profileId)
            : typeof window !== 'undefined' && window.location ? window.location.search : '';
        const result = await activateProfileForXml(xmlDoc, { urlSearch });
        if (result.ok) initStateFromProfile(getProfile());
        return result;
    } catch (error) {
        log.error('Profil non choisi :', error.message);
        return { ok: false, status: 'error', profileId: null, candidates: [], message: 'Impossible de choisir un profil pour cette base (détail dans la console du navigateur).' };
    }
}
