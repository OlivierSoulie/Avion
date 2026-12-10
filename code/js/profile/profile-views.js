/**
 * @fileoverview Groupes de cameras, motifs et decors lus dans `views` (ADR-001 section 2.9)
 * @module profile/profile-views
 * @version 1.0
 * @description Fonctions pures. Les jetons de motif sont `{decor}` et `{paintScheme}` ; rien d'autre.
 */

/**
 * Remplace les jetons d'un motif
 * @param {string} pattern - Motif (ex : "Groupe_{decor}")
 * @param {{decor: (string|undefined), paintScheme: (string|undefined)}} tokens - Valeurs des jetons
 * @returns {string}
 */
export function expandPattern(pattern, tokens) {
    return String(pattern)
        .split('{decor}').join(tokens.decor === undefined ? '{decor}' : tokens.decor)
        .split('{paintScheme}').join(tokens.paintScheme === undefined ? '{paintScheme}' : tokens.paintScheme);
}

/**
 * Nom de base d'un decor dans la recherche de groupe de cameras (formats de valeur V0.2, V0.3 a V0.9.1, V0.9.2 et suivants)
 * @param {string} decorName - Valeur du decor
 * @returns {string}
 */
export function getDecorBaseNameForGroup(decorName) {
    if (/^[A-Za-z]+_[\d\-_]+$/.test(decorName)) return decorName.split('_')[0];
    if (/^[A-Za-z]+_(Ground|Flight)_\d+$/.test(decorName)) return decorName.split('_')[0];
    if (/^[A-Za-z]+_(Ground|Flight)$/.test(decorName)) return decorName.split('_')[0];
    return decorName;
}

/**
 * Nom de base d'un decor pour la valeur du parametre de position (sans le format V0.2)
 * @param {string} decorName - Valeur du decor
 * @returns {string}
 */
export function getDecorBaseNameForPosition(decorName) {
    if (/^[A-Za-z]+_(Ground|Flight)_\d+$/.test(decorName)) return decorName.split('_')[0];
    if (/^[A-Za-z]+_(Ground|Flight)$/.test(decorName)) return decorName.split('_')[0];
    return decorName;
}

/**
 * Noms de groupes a chercher pour la vue exterieure, dans l'ordre : nom exact, nom contenant, repli
 * @param {Object} exteriorView - profile.views.exterior
 * @param {string} decorName - Valeur du decor
 * @returns {{exact: string, contains: string, fallback: string}}
 */
export function getExteriorGroupNames(exteriorView, decorName) {
    const decor = getDecorBaseNameForGroup(decorName);
    return {
        exact: expandPattern(exteriorView.groupPattern, { decor }),
        contains: expandPattern(exteriorView.groupContains, { decor }),
        fallback: exteriorView.fallbackGroup
    };
}

/**
 * Nombre minimal de cameras exige d'un groupe : plus grand indice demande, plus un (amendement A2)
 * @param {number[]} indices - Indices demandes
 * @returns {number}
 */
export function getMinimumCameraCount(indices) {
    return Math.max(...indices) + 1;
}

/**
 * @param {Array} cameras - Cameras du groupe
 * @param {number[]} indices - Indices voulus
 * @returns {Array} Les cameras aux indices demandes (les indices hors liste sont ignores)
 */
export function pickCameras(cameras, indices) {
    return indices.map((i) => cameras[i]).filter(Boolean);
}

/**
 * Noms de camera de la vue Configuration pour une immatriculation : prefixe et nom exact pour un schema
 * @param {string} pattern - views.configuration.registrationCameraPattern
 * @param {string} paintScheme - Nom court du schema courant
 * @returns {{prefix: string, exact: string}}
 */
export function getRegistrationCameraNames(pattern, paintScheme) {
    return { prefix: pattern.split('{')[0], exact: expandPattern(pattern, { paintScheme }) };
}

/**
 * @param {Object} registration - profile.registration
 * @returns {string[]} Tous les styles, penches puis droits
 */
export function listRegistrationStyles(registration) {
    const styles = (registration && registration.styles) || {};
    return [...(styles.slanted || []), ...(styles.straight || [])];
}

/**
 * Points chauds d'un schema de peinture dans le fichier consolide de la vue PDF ; schema absent : schema par defaut
 * du profil (views.pdf.defaultPaintScheme, defaut DF du 005 reproduit)
 * @param {Object} pdfData - Contenu du fichier de points chauds, par nom court de schema
 * @param {string} paintScheme - Nom court du schema courant
 * @param {string} defaultScheme - views.pdf.defaultPaintScheme
 * @returns {{data: (Object|undefined), usedDefault: boolean}}
 */
export function pickHotspotData(pdfData, paintScheme, defaultScheme) {
    if (pdfData && pdfData[paintScheme]) return { data: pdfData[paintScheme], usedDefault: false };
    return { data: pdfData ? pdfData[defaultScheme] : undefined, usedDefault: true };
}
