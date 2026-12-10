/**
 * @fileoverview Formateurs de libelles et de listes d'options (ADR-001 section 2.4, champ `format`)
 * @module profile/profile-formats
 * @version 1.0
 * @description Fonctions pures sur des listes d'options {label, value} deja lues dans le XML.
 *              Reprennent le tri et le formatage du configurateur 005 (xml-parser.js) sans nom de parametre.
 */

import { log } from '../logger.js';

/**
 * Compare deux options par index croissant ; sans index : en dernier (reprise du 005)
 * @param {{index: (number|null)}} a
 * @param {{index: (number|null)}} b
 * @returns {number}
 */
function compareByIndex(a, b) {
    const indexA = a.index ?? Infinity;
    const indexB = b.index ?? Infinity;
    return indexA - indexB;
}

/**
 * @param {string} rawLabel - Libelle brut
 * @returns {string} Libelle lisible : "BlackOnyx_5557_Suede_Premium" donne "Black Onyx"
 */
export function humanizeLabel(rawLabel) {
    const namePart = rawLabel.split('_')[0];
    const cleanName = namePart.replace(/\d+/g, '');
    return cleanName.replace(/([A-Z])/g, ' $1').trim();
}

/**
 * Extrait l'index numerique d'un segment : "Alize_2_B-0" donne 2 ; sans index : null
 * @param {string} rawLabel - Libelle de schema de peinture
 * @returns {number|null}
 */
export function extractPaintSchemeIndex(rawLabel) {
    const parts = rawLabel.split('_');
    if (parts.length >= 2 && /^\d+$/.test(parts[1])) return parseInt(parts[1], 10);
    return null;
}

/**
 * Format `paintScheme` : libelle court (avant le premier "_"), valeur complete, tri par index sinon par libelle
 * @param {Array<{label: string, value: string}>} rawOptions - Options brutes (label brut)
 * @returns {Array<{label: string, value: string}>}
 */
export function formatPaintSchemeOptions(rawOptions) {
    const withIndex = rawOptions.map((opt) => ({
        label: opt.label.split('_')[0],
        value: opt.value,
        index: extractPaintSchemeIndex(opt.label)
    }));
    if (withIndex.some((opt) => opt.index !== null)) {
        withIndex.sort(compareByIndex);
    } else {
        withIndex.sort((a, b) => a.label.localeCompare(b.label));
    }
    return withIndex.map((opt) => ({ label: opt.label, value: opt.value }));
}

/**
 * Format `spinner` : libelle sans index final ("Nom_1" donne "Nom"), tri par index s'il y en a, sinon ordre du XML
 * @param {Array<{label: string, value: string}>} rawOptions
 * @returns {Array<{label: string, value: string}>}
 */
export function formatSpinnerOptions(rawOptions) {
    const trailingIndex = (rawLabel) => {
        const parts = rawLabel.split('_');
        return parts.length >= 2 && /^\d+$/.test(parts[parts.length - 1]) ? parts : null;
    };
    const withIndex = rawOptions.map((opt) => {
        const parts = trailingIndex(opt.label);
        return {
            label: parts ? parts.slice(0, -1).join('_') : opt.label,
            value: opt.value,
            index: parts ? parseInt(parts[parts.length - 1], 10) : null
        };
    });
    if (withIndex.some((opt) => opt.index !== null)) withIndex.sort(compareByIndex);
    return withIndex.map((opt) => ({ label: opt.label, value: opt.value }));
}

/**
 * Nom court d'un decor : "Fjord_Flight_2" et "Studio_Ground" donnent le nom seul ; V0.2 : "StudioFlight_360_..." garde "StudioFlight"
 * @param {string} rawLabel - Libelle brut du decor
 * @returns {string}
 */
export function extractDecorName(rawLabel) {
    const withIndex = rawLabel.match(/^([A-Za-z]+)_(Flight|Ground)_\d+$/);
    if (withIndex) return withIndex[1];
    const plain = rawLabel.match(/^([A-Za-z]+)_(Flight|Ground)$/);
    if (plain) return plain[1];
    const coordinates = rawLabel.match(/^([A-Za-z]+(?:Flight|Ground)?)_\d+/);
    if (coordinates) return coordinates[1];
    return rawLabel;
}

/**
 * @param {string} rawLabel
 * @returns {number|null} Index du decor ("Fjord_Flight_2" donne 2) ou null
 */
export function extractDecorIndex(rawLabel) {
    const match = rawLabel.match(/^[A-Za-z]+_(Flight|Ground)_(\d+)$/);
    return match ? parseInt(match[2], 10) : null;
}

/**
 * Format `decor` : libelle court, valeur complete, tri par index s'il y en a, sinon ordre du XML
 * @param {Array<{label: string, value: string}>} rawOptions
 * @returns {Array<{label: string, value: string}>}
 */
export function formatDecorOptions(rawOptions) {
    const withIndex = rawOptions.map((opt) => ({
        label: extractDecorName(opt.label),
        value: opt.value,
        index: extractDecorIndex(opt.label)
    }));
    if (withIndex.some((opt) => opt.index !== null)) withIndex.sort(compareByIndex);
    return withIndex.map((opt) => ({ label: opt.label, value: opt.value }));
}

/**
 * Format `beforeUnderscore` : libelle limite a la partie avant le premier "_"
 * @param {Array<{label: string, value: string}>} rawOptions
 * @returns {Array<{label: string, value: string}>}
 */
export function formatBeforeUnderscore(rawOptions) {
    return rawOptions.map((opt) => ({ label: opt.label.split('_')[0], value: opt.value }));
}

/**
 * Applique le format d'un controle a des options brutes (label brut).
 * `raw` et `humanize` sont traites a la lecture du XML (humanize formate le libelle) : ils ne changent rien ici.
 * @param {string} [format] - raw, humanize, beforeUnderscore, paintScheme, decor ou spinner
 * @param {Array<{label: string, value: string}>} options
 * @returns {Array<{label: string, value: string}>}
 */
export function applyOptionFormat(format, options) {
    try {
        if (!Array.isArray(options)) return [];
        if (format === 'spinner') return formatSpinnerOptions(options);
        if (format === 'beforeUnderscore') return formatBeforeUnderscore(options);
        if (format === 'paintScheme') return formatPaintSchemeOptions(options);
        if (format === 'decor') return formatDecorOptions(options);
        return options;
    } catch (error) {
        log.error('profile-formats : applyOptionFormat', error.message);
        return [];
    }
}
