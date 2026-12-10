/**
 * @fileoverview Choix proposes dans le selecteur de profil (ADR-001 section 2.2, niveau 3)
 * @module profile/profile-choices
 * @version 1.0
 * @description Fonctions pures : quels profils proposer quand la detection ne tranche pas, et quand le selecteur
 *              doit s'afficher.
 */

/** Statuts du selecteur de profil qui demandent un choix a l'utilisateur */
/** none, ambiguous : détection sans résultat net ; invalid-id, not-found : profil demandé par l'adresse inutilisable */
export const CHOICE_STATUSES = ['none', 'ambiguous', 'invalid-id', 'not-found'];

/**
 * @param {{ok: boolean, status: string}} result - Resultat d'activateProfileForXml
 * @returns {boolean} true si le selecteur de profil doit s'afficher
 */
export function needsProfileChoice(result) {
    return Boolean(result) && !result.ok && CHOICE_STATUSES.includes(result.status);
}

/**
 * @param {{profiles: Array<{id: string, label: string}>}} registry - Registre des profils
 * @param {{status: string, candidates: string[]}} result - Resultat d'activateProfileForXml
 * @returns {Array<{id: string, label: string}>} Candidats si plusieurs profils conviennent, sinon tous les profils du registre
 */
export function buildProfileChoices(registry, result) {
    const all = (registry && registry.profiles) || [];
    if (result.status === 'ambiguous' && Array.isArray(result.candidates) && result.candidates.length > 0) {
        return all.filter((p) => result.candidates.includes(p.id)).map((p) => ({ id: p.id, label: p.label || p.id }));
    }
    return all.map((p) => ({ id: p.id, label: p.label || p.id }));
}

/**
 * @param {{ok: boolean, status: string, profileId: (string|null), label?: string}} result - Resultat d'activateProfileForXml
 * @returns {string} Texte de la ligne d'information (profil actif), vide si aucun
 */
export function describeActiveProfile(result) {
    if (!result || !result.ok || !result.profileId) return '';
    return `Profil : ${result.label || result.profileId}`;
}
