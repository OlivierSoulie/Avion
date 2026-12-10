/**
 * @fileoverview Gestion des zones de couleurs
 * @module ui/color-manager
 * @version 2.0
 * @description Listes deroulantes des zones de couleur : autant que de lignes de `colorZones` dans le profil
 *              (ADR-001 section 2.5). Aucun nom de zone dans ce fichier.
 */

import { getExteriorColorZones, getDatabaseXML, parsePaintSchemeBookmark } from '../api/index.js';
import { getConfig, updateConfig } from '../state.js';
import { requireProfile } from '../profile/profile-store.js';
import { findSelect, setSelectValue } from './controls/control-dom.js';
import { filterColors, getSchemeShortName } from './controls/color-filter.js';

// ======================================
// Cache des couleurs
// ======================================

/**
 * Cache des couleurs de chaque zone, par cle de zone, sans filtre de tag
 * Permet le filtrage par recherche sans reinterroger l'API
 */
export let colorZonesData = {};

// ======================================
// Fonctions principales
// ======================================

/**
 * Zones du profil effectivement construites dans le DOM (une zone au parametre absent de la base ne l'est pas)
 * @param {Object} profile - Profil valide
 * @returns {Object[]}
 */
function builtZones(profile) {
    return (profile.colorZones || []).filter((zone) => findSelect(zone.key));
}

/**
 * Initialise les zones de couleurs depuis le XML
 * Peuple les listes et synchronise avec le schema de peinture actuel
 * @returns {Promise<void>}
 */
export async function initColorZones() {
    try {
        const profile = requireProfile();
        const zones = await getExteriorColorZones();
        colorZonesData = zones;

        builtZones(profile).forEach((zone) => {
            const colors = zone.filterTag ? (zones[zone.key] || []).filter((color) => color.tag === zone.filterTag) : zones[zone.key] || [];
            populateColorZone(zone.key, colors);
        });

        const currentScheme = getConfig().paintScheme;
        if (currentScheme) {
            await syncZonesWithPaintScheme(getSchemeShortName(currentScheme));
        } else {
            // Repli : premiere couleur de chaque zone
            builtZones(profile).forEach((zone) => {
                const first = findSelect(zone.key) && findSelect(zone.key).options[0];
                if (first) updateConfig(zone.key, first.value);
            });
        }
    } catch (error) {
        console.error('Erreur initialisation zones de couleurs:', error);
    }
}

/**
 * Peuple la liste d'une zone de couleur
 * @param {string} zoneKey - Cle de la zone
 * @param {Array} colors - Liste des couleurs parsees
 * @returns {void}
 */
export function populateColorZone(zoneKey, colors) {
    const select = findSelect(zoneKey);
    if (!select) {
        console.warn(`Liste de la zone ${zoneKey} non trouvee dans le DOM`);
        return;
    }
    select.replaceChildren();
    colors.forEach((color) => {
        const option = select.ownerDocument.createElement('option');
        option.value = color.name;
        option.textContent = color.name;
        // Donnees completes dans les attributs data
        option.dataset.htmlColor = color.htmlColor;
        option.dataset.tag = color.tag;
        select.appendChild(option);
    });
    if (colors.length > 0) select.value = colors[0].name;
}

/**
 * Synchronise les zones de couleurs avec un schema de peinture
 * Appele quand l'utilisateur change le schema
 * @param {string} schemeName - Nom court du schema
 * @returns {Promise<void>}
 */
export async function syncZonesWithPaintScheme(schemeName) {
    try {
        const xmlDoc = await getDatabaseXML();
        const zoneColors = parsePaintSchemeBookmark(xmlDoc, schemeName);

        if (!zoneColors) {
            console.warn('Impossible de parser le signet, zones non synchronisees');
            return;
        }

        builtZones(requireProfile()).forEach((zone) => {
            const colorName = zoneColors[zone.key];
            if (!colorName) return;
            setSelectValue(findSelect(zone.key), colorName);
            updateConfig(zone.key, colorName);
        });
    } catch (error) {
        console.error('Erreur synchronisation zones:', error);
    }
}

/**
 * Filtre la liste d'une zone selon un terme de recherche (nom et tags de couleur, casse ignoree)
 * @param {string} zoneKey - Cle de la zone
 * @param {string} searchTerm - Terme de recherche
 * @returns {void}
 */
export function filterColorDropdown(zoneKey, searchTerm) {
    const dropdown = findSelect(zoneKey);
    const colors = colorZonesData[zoneKey];
    if (!dropdown || !colors) {
        console.error('Zone inconnue:', zoneKey);
        return;
    }
    const currentValue = dropdown.value;
    const filtered = filterColors(colors, searchTerm);
    if (filtered === null) {
        populateColorZone(zoneKey, colors);
        dropdown.value = currentValue;
    } else if (filtered.length > 0) {
        populateColorZone(zoneKey, filtered);
        dropdown.value = currentValue;
    } else {
        const empty = dropdown.ownerDocument.createElement('option');
        empty.value = '';
        empty.textContent = 'Aucune correspondance';
        dropdown.replaceChildren(empty);
    }
}
