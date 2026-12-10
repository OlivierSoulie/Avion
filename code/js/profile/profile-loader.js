/**
 * @fileoverview Telechargement du registre et des profils, avec cache par identifiant (ADR-001 section 2.11)
 * @module profile/profile-loader
 * @version 1.0
 * @description Le chargeur ne valide pas la structure (profile-validator.js) ; il verifie seulement
 *              que le JSON est lisible et que l'identifiant du profil egale celui demande.
 *              Chaque fonction renvoie {ok, value} ou {ok:false, error} et ne leve jamais.
 */

import { ID_PATTERN, validateRegistry } from './profile-validator.js';
import { log } from '../logger.js';

export const DEFAULT_PROFILES_BASE = 'profiles/';

const profileCache = new Map();
let registryCache = null;

/**
 * Vide les caches (changement d'application ou test)
 */
export function clearProfileCache() {
    profileCache.clear();
    registryCache = null;
}

/**
 * Telecharge et decode un fichier JSON
 * @param {string} url - Adresse relative ou absolue
 * @param {Function} fetchFn - Equivalent de fetch
 * @returns {Promise<Object>} Contenu decode
 * @throws {Error} Reponse non ok ou JSON illisible
 */
async function fetchJson(url, fetchFn) {
    const response = await fetchFn(url);
    if (!response || !response.ok) {
        throw new Error(`Téléchargement impossible : ${url} (HTTP ${response ? response.status : 'sans réponse'})`);
    }
    return response.json();
}

/**
 * Trace le détail technique d'un échec (console) et rend le message destiné à l'utilisateur
 * @param {string} message - Message en français pour un non-développeur
 * @param {string} detail - Détail technique, tracé dans la console seulement
 * @returns {{ok: false, error: string}}
 */
function failure(message, detail) {
    log.error('profile-loader :', detail);
    return { ok: false, error: message };
}

/**
 * Charge le registre des profils (index.json)
 * @param {Object} [options]
 * @param {Function} [options.fetchFn] - Defaut : fetch global
 * @param {string} [options.baseUrl] - Dossier des profils
 * @returns {Promise<{ok: boolean, value?: Object, error?: string}>}
 */
export async function loadRegistry(options = {}) {
    try {
        if (registryCache) return { ok: true, value: registryCache };
        const fetchFn = options.fetchFn || globalThis.fetch;
        const baseUrl = options.baseUrl || DEFAULT_PROFILES_BASE;
        if (typeof fetchFn !== 'function') return failure('Le navigateur ne permet pas de charger les profils.', 'fetch indisponible');
        const registry = await fetchJson(`${baseUrl}index.json`, fetchFn);
        const check = validateRegistry(registry);
        if (!check.valid) return failure('Le registre des profils est incorrect : voir la console du navigateur pour le détail.', `Registre invalide : ${check.errors.join(' ; ')}`);
        registryCache = registry;
        return { ok: true, value: registry };
    } catch (error) {
        return failure('Le registre des profils est introuvable ou illisible.', error.message);
    }
}

/**
 * Charge un profil par son identifiant (profiles/<id>.json), avec cache
 * @param {string} id - Identifiant (motif ^[a-z0-9-]+$)
 * @param {Object} [options] - Memes options que loadRegistry
 * @returns {Promise<{ok: boolean, value?: Object, error?: string}>}
 */
export async function loadProfile(id, options = {}) {
    try {
        if (typeof id !== 'string' || !ID_PATTERN.test(id)) return failure('Identifiant de profil incorrect.', `Identifiant de profil invalide : ${id}`);
        if (profileCache.has(id)) return { ok: true, value: profileCache.get(id) };
        const fetchFn = options.fetchFn || globalThis.fetch;
        const baseUrl = options.baseUrl || DEFAULT_PROFILES_BASE;
        if (typeof fetchFn !== 'function') return failure('Le navigateur ne permet pas de charger les profils.', 'fetch indisponible');
        const profile = await fetchJson(`${baseUrl}${id}.json`, fetchFn);
        if (!profile || profile.id !== id) {
            return failure(`Le fichier du profil « ${id} » ne porte pas le bon identifiant.`, `Le profil ${id}.json déclare l'id ${profile ? JSON.stringify(profile.id) : 'aucun'}`);
        }
        profileCache.set(id, profile);
        return { ok: true, value: profile };
    } catch (error) {
        return failure(`Le profil « ${id} » est introuvable ou illisible.`, error.message);
    }
}

/**
 * Charge tous les profils listes par le registre (pour la detection)
 * @param {Object} registry - Registre valide
 * @param {Object} [options] - Memes options que loadRegistry
 * @returns {Promise<{ok: boolean, value?: Object<string, Object>, error?: string}>} Profils par identifiant
 */
export async function loadAllProfiles(registry, options = {}) {
    try {
        if (!registry || !Array.isArray(registry.profiles)) return failure('Le registre des profils est incorrect.', 'Registre invalide');
        const results = await Promise.all(registry.profiles.map((p) => loadProfile(p.id, options)));
        const failed = results.find((r) => !r.ok);
        if (failed) return { ok: false, error: failed.error };
        const profiles = {};
        registry.profiles.forEach((p, i) => {
            profiles[p.id] = results[i].value;
        });
        return { ok: true, value: profiles };
    } catch (error) {
        return failure('Les profils n\'ont pas pu être chargés.', error.message);
    }
}
