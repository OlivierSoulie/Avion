/**
 * @fileoverview Choix du profil en trois niveaux (ADR-001 section 2.2)
 * @module profile/profile-selector
 * @version 1.0
 * @description Fonctions pures sur des listes deja extraites du XML (aucun DOM, aucun reseau).
 *              Le nom de la base n'intervient qu'en dernier recours, si aucune signature ne correspond (G-5).
 */

import { log } from '../logger.js';
import { ID_PATTERN } from './profile-validator.js';

export const PROFILE_URL_PARAM = 'profile';

/**
 * Lit le parametre d'URL ?profile=<id>
 * @param {string} search - Partie "search" de l'URL (ex : "?profile=tbm")
 * @returns {{present: boolean, id: (string|null), valid: boolean}} present : parametre donne ; valid : motif respecte
 */
export function parseProfileParam(search) {
    try {
        const params = new URLSearchParams(typeof search === 'string' ? search : '');
        if (!params.has(PROFILE_URL_PARAM)) return { present: false, id: null, valid: false };
        const id = params.get(PROFILE_URL_PARAM);
        return { present: true, id, valid: ID_PATTERN.test(id) };
    } catch (error) {
        log.error('profile-selector : parseProfileParam', error.message);
        return { present: false, id: null, valid: false };
    }
}

/**
 * Teste la signature de detection d'un profil contre le contenu d'une base
 * @param {{parameters: string[], bookmarkPrefixes: string[]}} detect - Signature
 * @param {string[]} parameterNames - Noms des parametres de la base
 * @param {string[]} bookmarkNames - Noms des signets de la base
 * @returns {boolean} true si tous les parametres existent et chaque prefixe a au moins un signet
 */
export function matchesSignature(detect, parameterNames, bookmarkNames) {
    try {
        if (!detect || !Array.isArray(detect.parameters) || !Array.isArray(detect.bookmarkPrefixes)) return false;
        if (!Array.isArray(parameterNames) || !Array.isArray(bookmarkNames)) return false;
        const params = new Set(parameterNames);
        const paramsOk = detect.parameters.every((p) => params.has(p));
        const prefixesOk = detect.bookmarkPrefixes.every((prefix) => bookmarkNames.some((b) => b.startsWith(prefix)));
        return paramsOk && prefixesOk;
    } catch (error) {
        log.error('profile-selector : matchesSignature', error.message);
        return false;
    }
}

/**
 * Liste les identifiants des profils dont la signature est satisfaite
 * @param {Object<string, Object>} profiles - Profils charges, par identifiant
 * @param {string[]} parameterNames - Parametres de la base
 * @param {string[]} bookmarkNames - Signets de la base
 * @returns {string[]} Identifiants candidats, dans l'ordre de l'objet
 */
export function findCandidates(profiles, parameterNames, bookmarkNames) {
    try {
        if (!profiles || typeof profiles !== 'object') return [];
        return Object.keys(profiles).filter((id) => matchesSignature(profiles[id] && profiles[id].detect, parameterNames, bookmarkNames));
    } catch (error) {
        log.error('profile-selector : findCandidates', error.message);
        return [];
    }
}

/**
 * Liste les identifiants des profils dont un texte de detect.nameContains apparait dans le nom de la base
 * @param {Object<string, Object>} profiles - Profils charges, par identifiant
 * @param {string} baseName - Nom de la base (attribut name de la racine du XML)
 * @returns {string[]} Identifiants candidats par le nom, dans l'ordre de l'objet (inclusion sans casse)
 */
export function findCandidatesByName(profiles, baseName) {
    try {
        if (!profiles || typeof profiles !== 'object' || typeof baseName !== 'string' || baseName === '') return [];
        const name = baseName.toLowerCase();
        return Object.keys(profiles).filter((id) => {
            const list = profiles[id] && profiles[id].detect && profiles[id].detect.nameContains;
            return Array.isArray(list) && list.some((text) => typeof text === 'string' && text !== '' && name.includes(text.toLowerCase()));
        });
    } catch (error) {
        log.error('profile-selector : findCandidatesByName', error.message);
        return [];
    }
}

/**
 * Applique les niveaux de choix : explicite (URL), detection, repli (selecteur)
 * @param {Object} input
 * @param {string} [input.urlSearch] - Partie "search" de l'URL
 * @param {Object<string, Object>} [input.profiles] - Profils du registre, deja charges, par identifiant
 * @param {string[]} [input.parameterNames] - Parametres de la base
 * @param {string[]} [input.bookmarkNames] - Signets de la base
 * @param {string} [input.baseName] - Nom de la base, utilise seulement si aucune signature ne correspond
 * @returns {{status: string, profileId: (string|null), candidates: string[], message: string}}
 *   status : "explicit" (id a charger directement), "detected" (un seul profil),
 *   "detected-by-name" (aucune signature, un seul profil par le nom de la base),
 *   "invalid-id" (id d'URL refuse), "none" (selecteur : aucune signature), "ambiguous" (selecteur : plusieurs),
 *   "error" (entree inutilisable)
 */
export function selectProfile(input) {
    try {
        if (!input || typeof input !== 'object') {
            return { status: 'error', profileId: null, candidates: [], message: 'Entrée du sélecteur de profil invalide.' };
        }
        const param = parseProfileParam(input.urlSearch);
        if (param.present && !param.valid) {
            return {
                status: 'invalid-id',
                profileId: null,
                candidates: [],
                message: `Identifiant de profil refusé : « ${param.id} ». Il ne doit contenir que des lettres minuscules, des chiffres et des tirets.`
            };
        }
        if (param.present) {
            return { status: 'explicit', profileId: param.id, candidates: [], message: `Profil choisi par l'adresse de la page : ${param.id}` };
        }
        const candidates = findCandidates(input.profiles, input.parameterNames, input.bookmarkNames);
        if (candidates.length === 1) {
            return { status: 'detected', profileId: candidates[0], candidates, message: `Profil détecté : ${candidates[0]}` };
        }
        if (candidates.length === 0) {
            const byName = findCandidatesByName(input.profiles, input.baseName);
            if (byName.length === 1) {
                return { status: 'detected-by-name', profileId: byName[0], candidates: byName, message: `Profil choisi par le nom de la base : ${byName[0]}` };
            }
            return { status: 'none', profileId: null, candidates, message: 'Aucun profil ne correspond à cette base : choisir un profil dans la liste.' };
        }
        return {
            status: 'ambiguous',
            profileId: null,
            candidates,
            message: `Plusieurs profils conviennent à cette base (${candidates.join(', ')}) : choisir un profil dans la liste.`
        };
    } catch (error) {
        log.error('profile-selector : selectProfile', error.message);
        return { status: 'error', profileId: null, candidates: [], message: 'Le choix du profil a échoué.' };
    }
}
