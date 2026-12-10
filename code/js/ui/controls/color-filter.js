/**
 * @fileoverview Fonctions pures des zones de couleur : recherche et nom court de schema
 * @module ui/controls/color-filter
 * @version 1.0
 */

/**
 * Filtre des couleurs : nom ou tag contenant le terme, casse ignoree (US-033 du 005)
 * @param {Array<{name: string, tags?: string[]}>} colors - Couleurs de la zone
 * @param {string} searchTerm - Terme de recherche
 * @returns {Array|null} Couleurs retenues ; null si le terme est vide (tout afficher)
 */
export function filterColors(colors, searchTerm) {
    const term = String(searchTerm || '').toLowerCase().trim();
    if (term === '') return null;
    return colors.filter((color) => {
        if (color.name.toLowerCase().includes(term)) return true;
        return Array.isArray(color.tags) && color.tags.some((tag) => tag.toLowerCase().includes(term));
    });
}

/**
 * Nom court d'un schema de peinture, cherche dans les signets (partie avant le premier "_")
 * V0.2 a V0.5 : "Tehuano_B-0_..." donne "Tehuano" ; V0.6 et suivantes : "Tehuano_6_B-0_..." donne "Tehuano"
 * @param {string} schemeValue - Valeur complete du schema
 * @returns {string}
 */
export function getSchemeShortName(schemeValue) {
    return String(schemeValue).split('_')[0];
}
