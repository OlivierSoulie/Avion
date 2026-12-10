/**
 * @fileoverview Reglage d'ambiance interieure : lecture d'un signet et deduction (ADR-001 section 2.7)
 * @module profile/profile-preset
 * @version 1.0
 * @description Fonctions pures sur des signets deja extraits du XML : [{label, value}].
 */

/**
 * @param {Object} profile - Profil valide
 * @param {Object} [values] - Valeurs par cle de controle (etat, ou valeurs lues dans <Default>)
 * @returns {string|null} Suffixe du libelle des signets : '' sans `bookmarkSuffix`, separateur + valeur du controle, null si cette valeur est vide
 */
export function getPresetSuffix(profile, values = {}) {
    const suffix = profile.interiorPreset && profile.interiorPreset.bookmarkSuffix;
    if (!suffix) return '';
    const value = values && values[suffix.control];
    return value ? `${suffix.separator}${value}` : null;
}

/**
 * @param {Object} profile - Profil valide
 * @param {string} bookmarkLabel - Libelle complet d'un signet
 * @param {Object} [values] - Valeurs par cle de controle (utilisees seulement avec `bookmarkSuffix`)
 * @returns {string|null} Nom du reglage (libelle sans le prefixe ni le suffixe), ou null si le signet n'est pas un reglage
 */
export function getPresetName(profile, bookmarkLabel, values = {}) {
    const prefix = profile.interiorPreset && profile.interiorPreset.bookmarkPrefix;
    if (!prefix || typeof bookmarkLabel !== 'string' || !bookmarkLabel.startsWith(prefix)) return null;
    const rest = bookmarkLabel.slice(prefix.length);
    const suffix = getPresetSuffix(profile, values);
    if (suffix === '') return rest;
    if (suffix === null || !rest.endsWith(suffix)) return null;
    const name = rest.slice(0, rest.length - suffix.length);
    return name === '' ? null : name;
}

/**
 * @param {Object} profile - Profil valide
 * @param {string} name - Nom du reglage
 * @param {Object} [values] - Valeurs par cle de controle (utilisees seulement avec `bookmarkSuffix`)
 * @returns {string|null} Libelle complet du signet (prefixe + nom + suffixe), ou null si le suffixe n'est pas connu
 */
export function getPresetBookmarkLabel(profile, name, values = {}) {
    const suffix = getPresetSuffix(profile, values);
    if (suffix === null) return null;
    return `${profile.interiorPreset.bookmarkPrefix}${name}${suffix}`;
}

/**
 * @param {Object} profile - Profil valide
 * @param {string} part - Partie "Parametre.Valeur" d'un signet
 * @returns {boolean} true si la partie vise un controle `presetMember`
 */
export function isPresetMemberPart(profile, part) {
    const keys = Object.keys(parsePresetBookmark(profile, part));
    return keys.some((key) => (profile.controls || []).some((c) => c.key === key && c.presetMember));
}

/**
 * Associe chaque partie "Parametre.Valeur" d'un signet au controle dont une variante de `parameter` vaut `Parametre`
 * @param {Object} profile - Profil valide
 * @param {string} bookmarkValue - Valeur du signet
 * @returns {Object} Cle de controle vers valeur
 */
export function parsePresetBookmark(profile, bookmarkValue) {
    const result = {};
    String(bookmarkValue).split('/').forEach((part) => {
        const dot = part.indexOf('.');
        if (dot < 0) return;
        const name = part.slice(0, dot);
        const control = profile.controls.find((c) => (Array.isArray(c.parameter) ? c.parameter : [c.parameter]).includes(name));
        if (control) result[control.key] = part.slice(dot + 1);
    });
    return result;
}

/**
 * Deduit le reglage a partir des valeurs par defaut : premier signet (ordre du XML) dont les valeurs, pour les cles de
 * `matchOn`, egalent celles de la configuration (defaut DF-05 du 005 reproduit : seules ces cles sont comparees)
 * @param {Object} profile - Profil valide
 * @param {Array<{label: string, value: string}>} bookmarks - Signets de la base
 * @param {Object} config - Valeurs lues (cles de controles)
 * @returns {string|null} Nom du reglage, ou null
 */
export function findPresetFromConfig(profile, bookmarks, config) {
    try {
        const keys = (profile.interiorPreset && profile.interiorPreset.matchOn) || [];
        if (keys.length === 0 || !config || !keys.every((k) => config[k])) return null;
        for (const bookmark of bookmarks) {
            const name = getPresetName(profile, bookmark.label, config);
            if (name === null || !bookmark.value) continue;
            const values = parsePresetBookmark(profile, bookmark.value);
            if (keys.every((k) => values[k] === config[k])) return name;
        }
        return null;
    } catch (error) {
        return null;
    }
}
