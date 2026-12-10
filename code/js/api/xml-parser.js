/**
 * @fileoverview Module de parsing et extraction de données depuis le XML de la base de données
 * @module api/xml-parser
 * @version 1.0
 */

import { API_BASE_URL } from '../config.js';
import { getDatabaseId, registerXMLCacheInvalidator } from './api-client.js';
import { requireProfile, getControls, getView } from '../profile/profile-store.js';
import { getEmittedName } from '../profile/profile-emit.js';
import { applyOptionFormat, humanizeLabel } from '../profile/profile-formats.js';
import { getPresetName, getPresetBookmarkLabel, isPresetMemberPart, parsePresetBookmark, findPresetFromConfig } from '../profile/profile-preset.js';
import { expandPattern, getExteriorGroupNames, getMinimumCameraCount, pickCameras } from '../profile/profile-views.js';

// ======================================
// Cache XML
// ======================================
let cachedXML = null;

/**
 * Invalide le cache XML pour forcer le rechargement
 * Utilisé lors du changement de base de données (US-019)
 */
export function invalidateXMLCache() {
    cachedXML = null;
}

// Enregistrer le callback d'invalidation au chargement du module
registerXMLCacheInvalidator(invalidateXMLCache);

/**
 * Récupère et met en cache le XML de la base de données
 * @returns {Promise<XMLDocument>} Le document XML parsé
 * @throws {Error} Si le téléchargement ou le parsing échoue
 */
export async function getDatabaseXML() {
    if (cachedXML) {
        return cachedXML;
    }
    const databaseId = getDatabaseId();
    const url = `${API_BASE_URL}/Database?databaseId=${databaseId}`;

    try {
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }

        const xmlText = await response.text();
        cachedXML = new DOMParser().parseFromString(xmlText, 'text/xml');

        // Vérifier qu'il n'y a pas d'erreur de parsing
        const parserError = cachedXML.querySelector('parsererror');
        if (parserError) {
            throw new Error('Erreur de parsing XML: ' + parserError.textContent);
        }

        return cachedXML;
    } catch (error) {
        console.error('[ERROR] XML téléchargement:', error.message);
        throw error;
    }
}

// ======================================
// Lecture du profil
// ======================================

/**
 * @param {string} name - Vue du profil (exterior, interior, configuration, overview, pdf)
 * @returns {Object} Description de la vue
 * @throws {Error} Aucun profil, ou vue absente du profil
 */
function requireView(name) {
    requireProfile();
    const view = getView(name);
    if (!view) throw new Error(`Vue "${name}" absente du profil`);
    return view;
}

/**
 * @param {NodeList|Array} groups - Groupes de cameras du XML
 * @param {string} name - Nom exact
 * @returns {Element|null}
 */
function findGroupByName(groups, name) {
    for (const group of groups) {
        if (group.getAttribute('name') === name) return group;
    }
    return null;
}

// ======================================
// Recherche de groupes et caméras
// ======================================

/**
 * Trouve l'ID d'un groupe de caméras selon le décor et le type de vue (noms de groupes lus dans `views`)
 * @param {string} decorName - Valeur du décor
 * @param {string} viewType - Type de vue ("exterior", "interior", "configuration")
 * @returns {Promise<string>} L'ID du groupe caméra
 * @throws {Error} Si aucun groupe n'est trouvé
 */
export async function findCameraGroupId(decorName, viewType = "exterior") {
    const xmlDoc = await getDatabaseXML();
    const groups = xmlDoc.querySelectorAll('Group');

    if (viewType === "interior") {
        const name = requireView('interior').group;
        const group = findGroupByName(groups, name);
        if (group) return group.getAttribute('id');
        throw new Error(`Groupe caméra "${name}" introuvable dans le XML`);
    }

    if (viewType === "configuration") {
        const name = requireView('configuration').group;
        const group = findGroupByName(groups, name);
        if (group) return group.getAttribute('id');
        throw new Error(`Groupe caméra "${name}" introuvable`);
    }

    const names = getExteriorGroupNames(requireView('exterior'), decorName);
    const exact = findGroupByName(groups, names.exact);
    if (exact) return exact.getAttribute('id');

    for (const group of groups) {
        if ((group.getAttribute('name') || '').includes(names.contains)) return group.getAttribute('id');
    }

    const fallback = findGroupByName(groups, names.fallback);
    if (fallback) return fallback.getAttribute('id');

    throw new Error(`Groupe caméra introuvable pour décor: ${decorName}`);
}

/**
 * Récupère la liste des caméras d'un groupe de caméras avec leurs ratios
 * @param {string} groupId - ID du groupe de caméras
 * @returns {Promise<Array<Object>>} Liste des caméras {id, name, index, ratioType, width, height}
 * @throws {Error} Si le groupe n'est pas trouvé
 */
export async function getCameraListFromGroup(groupId) {
    const xmlDoc = await getDatabaseXML();

    // Trouver le groupe
    const group = xmlDoc.querySelector(`Group[id="${groupId}"]`);
    if (!group) {
        throw new Error(`Group ${groupId} not found in XML`);
    }


    // Récupérer toutes les caméras du groupe
    const cameras = [];

    // Pour le groupe Configuration, les caméras sont directement dans le groupe (balises <Camera>)
    const cameraElements = group.querySelectorAll('Camera');


    for (let index = 0; index < cameraElements.length; index++) {
        const camera = cameraElements[index];
        const cameraId = camera.getAttribute('id');
        const cameraName = camera.getAttribute('name') || `Camera ${index + 1}`;

        if (cameraId) {
            // Récupérer le ratio de la caméra
            try {
                const sensorInfo = await getCameraSensorInfo(cameraId);

                // Définir les tailles de rendu selon le ratio
                const sizes = sensorInfo.ratioType === '16:9'
                    ? { width: 400, height: 225 }
                    : { width: 100, height: 100 };

                cameras.push({
                    id: cameraId,
                    name: cameraName,
                    index: index,
                    ratioType: sensorInfo.ratioType,
                    width: sizes.width,
                    height: sizes.height
                });
            } catch (error) {
                console.warn(`⚠️ Erreur récupération sensor pour ${cameraId}:`, error);
                cameras.push({
                    id: cameraId,
                    name: cameraName,
                    index: index,
                    ratioType: '1:1',
                    width: 100,
                    height: 100
                });
            }
        }
    }

    return cameras;
}

/**
 * Récupère les informations du sensor d'une caméra
 * @param {string} cameraId - ID de la caméra
 * @returns {Promise<Object>} Informations du sensor { sensorId, sensorName, width, height, ratio, ratioType }
 * @throws {Error} Si la caméra ou le sensor n'est pas trouvé
 */
export async function getCameraSensorInfo(cameraId) {
    const xmlDoc = await getDatabaseXML();

    // Trouver la caméra
    const camera = xmlDoc.querySelector(`Camera[id="${cameraId}"]`);
    if (!camera) {
        throw new Error(`Camera ${cameraId} not found in XML`);
    }

    // Récupérer le sensorId
    const sensorId = camera.getAttribute('sensorId');
    if (!sensorId) {
        throw new Error(`Camera ${cameraId} has no sensorId attribute`);
    }

    // Trouver le sensor
    const sensor = xmlDoc.querySelector(`Sensor[id="${sensorId}"]`);
    if (!sensor) {
        throw new Error(`Sensor ${sensorId} not found in XML`);
    }

    // Extraire les dimensions
    const width = parseFloat(sensor.getAttribute('width'));
    const height = parseFloat(sensor.getAttribute('height'));

    if (isNaN(width) || isNaN(height)) {
        throw new Error(`Sensor ${sensorId} has invalid width or height`);
    }

    // Calculer le ratio
    const ratio = width / height;

    // Déterminer le type de ratio (16:9 ≈ 1.778, 1:1 = 1.0)
    const ratioType = Math.abs(ratio - 1.0) < 0.01 ? '1:1' : '16:9';

    return {
        sensorId,
        sensorName: sensor.getAttribute('name') || 'Unknown',
        width,
        height,
        ratio,
        ratioType
    };
}

/**
 * US-044 : Récupère les caméras du groupe de la vue Overview (`views.overview.group`) depuis le XML
 * @returns {Promise<Array<Object>>} Caméras {id, name, sensorWidth, sensorHeight}
 * @throws {Error} Si le groupe n'existe pas ou n'a aucune caméra
 */
export async function getCameraGroupOverview() {
    const groupName = requireView('overview').group;
    const xmlDoc = await getDatabaseXML();
    const overviewGroup = findGroupByName(xmlDoc.querySelectorAll('Group'), groupName);

    if (!overviewGroup) {
        throw new Error(`❌ Groupe caméra "${groupName}" introuvable dans le XML`);
    }

    // Récupérer toutes les caméras du groupe
    const cameraElements = overviewGroup.querySelectorAll('Camera');

    if (cameraElements.length === 0) {
        throw new Error(`❌ Aucune caméra trouvée dans le groupe "${groupName}"`);
    }

    // Parser les caméras et récupérer leurs sensors
    const cameras = [];
    for (let i = 0; i < cameraElements.length; i++) {
        const camera = cameraElements[i];
        const cameraId = camera.getAttribute('id');
        const cameraName = camera.getAttribute('name') || `Camera ${i + 1}`;

        if (!cameraId) {
            console.warn(`   ⚠️ Caméra sans ID à l'index ${i}, ignorée`);
            continue;
        }

        try {
            const sensorInfo = await getCameraSensorInfo(cameraId);
            cameras.push({
                id: cameraId,
                name: cameraName,
                sensorWidth: sensorInfo.width,
                sensorHeight: sensorInfo.height
            });
        } catch (error) {
            console.error(`   ❌ Erreur récupération sensor pour caméra ${cameraId}:`, error);
            throw new Error(`Impossible de récupérer le sensor de la caméra ${cameraName}`);
        }
    }

    return cameras;
}

// ======================================
// Extraction de configurations
// ======================================

/**
 * Récupère la configuration complète depuis le XML
 * Porte la logique Python lignes 201-208 de generate_full_render.py
 * @param {XMLDocument} xmlRoot - Le document XML parsé
 * @param {string} targetLabel - Le label du bookmark à chercher (ex: "Exterior_Sirocco")
 * @returns {string|null} La valeur du bookmark ou null si non trouvé
 */
export function getConfigFromLabel(xmlRoot, targetLabel) {

    const nodes = xmlRoot.querySelectorAll('ConfigurationBookmark');

    for (const node of nodes) {
        const label = node.getAttribute('label');
        if (label === targetLabel) {
            const value = node.getAttribute('value');
            if (value) {
                return value;
            }
        }
    }

    console.warn(`   ⚠️ Label '${targetLabel}' introuvable dans le XML`);
    return null;
}

/**
 * Trouve la chaîne complète d'une couleur dans le XML
 * Format: SocataWhite-29017-#dcdcd7-#D9D7C8-A+-29017-socata-white-solid-light
 * @param {XMLDocument} xmlRoot - Le document XML parsé
 * @param {string} parameterLabel - Le label du paramètre (ex: "Exterior_Colors_ZoneA")
 * @param {string} colorName - Le nom de la couleur (ex: "SocataWhite")
 * @returns {string|null} La chaîne complète de couleur ou null si non trouvée
 */
export function findColorDataInXML(xmlRoot, parameterLabel, colorName) {
    // Trouver le paramètre en parcourant tous les Parameter (évite problème échappement CSS)
    let param = null;
    const allParams = xmlRoot.querySelectorAll('Parameter');
    for (const p of allParams) {
        if (p.getAttribute('label') === parameterLabel) {
            param = p;
            break;
        }
    }

    if (!param) {
        console.warn(`   ⚠️ Paramètre ${parameterLabel} non trouvé`);
        return null;
    }

    // Chercher dans les valeurs (attribut label, pas textContent !)
    const values = param.querySelectorAll('Value');

    for (const value of values) {
        const colorStr = value.getAttribute('label');

        if (!colorStr) continue;

        // Vérifier si ça commence par le nom de couleur
        if (colorStr.startsWith(colorName + '-') || colorStr === colorName) {
            return colorStr;
        }
    }

    console.warn(`   ⚠️ Couleur ${colorName} non trouvée dans ${parameterLabel}`);
    return null;
}

/**
 * Fonction générique pour extraire les options d'un Parameter du XML
 * Utilisable pour tous les dropdowns (intérieur ET extérieur)
 * @param {XMLDocument} xmlDoc - Le document XML de la database
 * @param {string} parameterLabel - Le label du Parameter
 * @param {boolean} formatLabel - Si true, formate le label (ex: "BeigeGray_2242" → "Beige Gray"). Si false, utilise le label brut
 * @returns {Array} Tableau d'options [{label, value}]
 */
export function extractParameterOptions(xmlDoc, parameterLabel, formatLabel = true) {
    const parameter = xmlDoc.querySelector(`Parameter[label="${parameterLabel}"]`);
    if (!parameter) {
        console.warn(`Parameter ${parameterLabel} non trouvé dans le XML`);
        return [];
    }

    const values = parameter.querySelectorAll('Value');
    const options = [];

    values.forEach(value => {
        const rawLabel = value.getAttribute('label');
        const symbol = value.getAttribute('symbol');

        if (rawLabel && symbol) {
            // Extraire la valeur après le point : "Interior_Carpet.XXX" → "XXX"
            const configValue = symbol.split('.')[1] || rawLabel;
            const displayLabel = formatLabel ? humanizeLabel(rawLabel) : rawLabel;
            options.push({ label: displayLabel, value: configValue });
        }
    });

    return options;
}

// ======================================
// Extraction des options, pilotée par le profil
// ======================================

/**
 * @param {Object} control - Contrôle du profil
 * @returns {string[]} Variantes du nom de paramètre
 */
function getVariants(control) {
    return Array.isArray(control.parameter) ? control.parameter : [control.parameter];
}

/**
 * @param {XMLDocument} xmlDoc - Document XML
 * @param {Object} control - Contrôle du profil
 * @returns {boolean} true si une variante du paramètre existe dans la base
 */
function hasControlParameter(xmlDoc, control) {
    return getVariants(control).some((name) => xmlDoc.querySelector(`Parameter[label="${name}"]`));
}

/**
 * Options d'un contrôle : première variante présente dans la base qui porte des valeurs, mise en forme selon `format`
 * @param {XMLDocument} xmlDoc - Document XML
 * @param {Object} control - Contrôle du profil
 * @returns {Array<{label: string, value: string}>}
 */
function readControlOptions(xmlDoc, control) {
    for (const name of getVariants(control)) {
        if (!xmlDoc.querySelector(`Parameter[label="${name}"]`)) continue;
        const options = extractParameterOptions(xmlDoc, name, control.format === 'humanize');
        if (options.length > 0) return applyOptionFormat(control.format, options);
    }
    return [];
}

/**
 * @param {XMLDocument} xmlDoc - Document XML
 * @returns {Array<{label: string, value: string}>} Réglages d'ambiance de la base : signets de préfixe `interiorPreset.bookmarkPrefix`
 */
function readPresetBookmarks(xmlDoc) {
    const preset = requireProfile().interiorPreset;
    if (!preset) return [];
    const nodes = xmlDoc.querySelectorAll(`ConfigurationBookmark[label^="${preset.bookmarkPrefix}"]`);
    return Array.from(nodes).map((node) => ({ label: node.getAttribute('label'), value: node.getAttribute('value') }));
}

/**
 * @param {XMLDocument} xmlDoc - Document XML
 * @param {Object} [values] - Valeurs par clé de contrôle (état) : avec `interiorPreset.bookmarkSuffix`, seuls les signets de l'avion affiché sont gardés
 * @returns {Array<{label: string, value: string}>} Options du réglage d'ambiance (nom du réglage)
 */
export function readPresetOptions(xmlDoc, values = {}) {
    const profile = requireProfile();
    return readPresetBookmarks(xmlDoc)
        .map((bookmark) => getPresetName(profile, bookmark.label, values))
        .filter((name) => name !== null)
        .map((name) => ({ label: name, value: name }));
}

/**
 * @param {XMLDocument} xmlDoc - Document XML
 * @param {string} name - Nom du réglage
 * @param {Object} values - Valeurs par clé de contrôle (état)
 * @returns {Element|null} Signet du réglage, ou null s'il n'existe pas
 */
function findPresetBookmark(xmlDoc, name, values) {
    const label = getPresetBookmarkLabel(requireProfile(), name, values);
    return label === null ? null : xmlDoc.querySelector(`ConfigurationBookmark[label="${label}"]`);
}

/**
 * @param {XMLDocument} xmlDoc - Document XML
 * @returns {Array<{label: string, value: string}>} Schémas de peinture (libellé court, valeur complète)
 */
function readPaintOptions(xmlDoc) {
    const paint = requireProfile().paint;
    if (!paint) return [];
    return applyOptionFormat('paintScheme', extractParameterOptions(xmlDoc, paint.parameter, false));
}

/**
 * @param {XMLDocument} xmlDoc - Document XML
 * @returns {Array<{label: string, value: string}>} Décors (libellé court, valeur complète)
 */
function readDecorOptions(xmlDoc) {
    const decor = requireProfile().scene && requireProfile().scene.decor;
    if (!decor) return [];
    const raw = extractParameterOptions(xmlDoc, decor.parameter, false);
    if (raw.length === 0) {
        console.warn('⚠️ Paramètre de décor non trouvé');
        return [];
    }
    return applyOptionFormat(decor.format, raw);
}

/**
 * @param {XMLDocument} xmlDoc - Document XML
 * @param {Object[]} controls - Contrôles à lire
 * @returns {Object} Options par clé de contrôle
 */
function readOptionsForControls(xmlDoc, controls) {
    const options = {};
    controls.forEach((control) => {
        options[control.key] = readControlOptions(xmlDoc, control);
    });
    return options;
}

/**
 * Options des listes déroulantes extérieur et des bascules, depuis le XML et le profil
 * @param {XMLDocument} xmlDoc - Le document XML de la database
 * @returns {Object} Options par clé de contrôle, plus paintScheme, prestige, decor, styleSlanted, styleStraight
 */
export function getExteriorOptionsFromXML(xmlDoc) {
    const profile = requireProfile();
    const styles = (profile.registration && profile.registration.styles) || {};
    return {
        ...readOptionsForControls(xmlDoc, getControls()),
        paintScheme: readPaintOptions(xmlDoc),
        prestige: readPresetOptions(xmlDoc),
        decor: readDecorOptions(xmlDoc),
        styleSlanted: [...(styles.slanted || [])],
        styleStraight: [...(styles.straight || [])]
    };
}

/**
 * Options des listes déroulantes intérieur, depuis le XML et le profil
 * @param {XMLDocument} xmlDoc - Le document XML de la database
 * @returns {Object} Options par clé de contrôle de la section intérieur, plus prestige
 */
export function getInteriorOptionsFromXML(xmlDoc) {
    return {
        ...readOptionsForControls(xmlDoc, getControls('interior')),
        prestige: readPresetOptions(xmlDoc)
    };
}

/**
 * Parse le signet d'un réglage d'ambiance : valeurs des contrôles qu'il remplit
 * @param {XMLDocument} xmlDoc - Le document XML parsé
 * @param {string} prestigeName - Nom du réglage
 * @param {Object} [values] - Valeurs par clé de contrôle (état), pour le suffixe du signet
 * @returns {Object} Valeurs par clé de contrôle
 * @throws {Error} Si le signet n'est pas trouvé ou n'a pas de valeur
 */
export function getInteriorPrestigeConfig(xmlDoc, prestigeName, values = {}) {
    const profile = requireProfile();
    const bookmark = findPresetBookmark(xmlDoc, prestigeName, values);

    if (!bookmark) {
        throw new Error(`Prestige "${prestigeName}" introuvable dans le XML`);
    }

    const value = bookmark.getAttribute('value');
    if (!value) {
        throw new Error(`Prestige "${prestigeName}" sans valeur dans le XML`);
    }

    return parsePresetBookmark(profile, value);
}

/**
 * Déduit le réglage d'ambiance utilisé à partir des valeurs par défaut (clés `interiorPreset.matchOn`)
 * @param {XMLDocument} xmlDoc - Document XML
 * @param {Object} interiorConfig - Valeurs lues (clés de contrôles)
 * @returns {string|null} Nom du réglage trouvé ou null
 */
export function findPrestigeFromInteriorConfig(xmlDoc, interiorConfig) {
    return findPresetFromConfig(requireProfile(), readPresetBookmarks(xmlDoc), interiorConfig);
}

// ======================================
// Utilitaires supplémentaires
// ======================================

/**
 * Récupère la configuration par défaut depuis le XML
 * Cherche la balise <Default value="..." /> dans le XML
 * @returns {Promise<string|null>} La config string par défaut ou null si non trouvée
 */
export async function getDefaultConfig() {

    try {
        const xmlDoc = await getDatabaseXML();

        // Chercher la balise <Default>
        const defaultNode = xmlDoc.querySelector('Default');

        if (defaultNode) {
            const defaultValue = defaultNode.getAttribute('value');
            if (defaultValue) {
                return defaultValue;
            }
        }

        console.warn('⚠️ Balise <Default> non trouvée dans le XML');
        return null;

    } catch (error) {
        console.error('❌ Erreur récupération config par défaut:', error);
        return null;
    }
}

/**
 * Récupère la liste des bases de données disponibles depuis l'API
 * Endpoint: GET https://wr-daher.lumiscaphe.com/Databases
 * @returns {Promise<Array<{name: string, id: string}>>} Liste des bases disponibles
 * @throws {Error} Si l'appel API échoue
 */
export async function fetchDatabases() {
    const url = `${API_BASE_URL}/Databases`;

    try {
        const response = await fetch(url);

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`HTTP ${response.status}: ${response.statusText} - ${errorText}`);
        }

        const xmlText = await response.text();
        const xmlDoc = new DOMParser().parseFromString(xmlText, 'text/xml');

        const parserError = xmlDoc.querySelector('parsererror');
        if (parserError) {
            throw new Error('Erreur de parsing XML: ' + parserError.textContent);
        }

        const databases = [];
        const databaseNodes = xmlDoc.querySelectorAll('database');

        databaseNodes.forEach((node) => {
            const name = node.getAttribute('name');
            const id = node.getAttribute('id');
            if (name && id) {
                databases.push({ name, id });
            }
        });

        return databases;

    } catch (error) {
        console.error('[ERROR] Bases de données:', error.message);
        throw error;
    }
}

/**
 * Parse une couleur depuis le format XML
 * Format: SocataWhite-29017-#dcdcd7-#D9D7C8-A+-29017-socata-white-solid-light
 * @param {string} colorStr - La chaîne de couleur à parser
 * @returns {Object|null} Objet avec { name, htmlColor, tag, keywords } ou null si invalide
 */
export function parseColorString(colorStr) {
    const parts = colorStr.split('-');

    if (parts.length < 5) {
        // Ne pas logger ici, c'est géré par l'appelant
        return null;
    }

    // Le tag peut être "A+", "noA+", ou vide
    const rawTag = parts[4] || '';
    const tag = rawTag === 'A+' ? 'A+' : '';  // Seul "A+" est valide, "noA+" = pas de tag

    // US-033 : Extraire les tags individuels depuis parts[5:]
    // Exemple: ["29017", "socata", "white", "solid", "light"]
    const tags = parts.slice(5).filter(t => t.length > 0);

    return {
        name: parts[0],              // AlbeilleBlack
        code: parts[1],              // 22505
        contrastColor: parts[2],     // #414142
        htmlColor: parts[3],         // #424243
        tag: tag,                    // "A+" ou ""
        keywords: parts.slice(5).join('-'), // Gardé pour compatibilité
        tags: tags                   // US-033 : ["22505", "albeille", "black", "dark", "metallic"]
    };
}

/**
 * Parse les valeurs d'un signet de schéma de peinture
 * Extrait les couleurs par défaut pour chaque zone depuis un signet
 * @param {Document} xmlDoc - Le document XML
 * @param {string} schemeName - Nom court du schéma
 * @returns {Object|null} Couleurs par clé de zone (ex : {zoneA: "SocataWhite", ...}) ou null si non trouvé
 */
export function parsePaintSchemeBookmark(xmlDoc, schemeName) {
    const profile = requireProfile();
    const bookmarkLabel = `${profile.paint.bookmarkPrefix}${schemeName}`;
    let targetBookmark = null;

    // Parcourir tous les ConfigurationBookmark pour trouver le bon
    const allBookmarks = xmlDoc.querySelectorAll('ConfigurationBookmark');
    for (const b of allBookmarks) {
        if (b.getAttribute('label') === bookmarkLabel) {
            targetBookmark = b;
            break;
        }
    }

    if (!targetBookmark) {
        console.warn(`⚠️ ConfigurationBookmark "${bookmarkLabel}" non trouvé`);
        return null;
    }

    const valueStr = targetBookmark.getAttribute('value');
    if (!valueStr) {
        console.warn(`⚠️ Bookmark "${bookmarkLabel}" sans attribut value`);
        return null;
    }

    // Parser les parties "Paramètre de zone.{couleur}"
    const zones = {};
    for (const part of valueStr.split('/')) {
        const zone = (profile.colorZones || []).find((z) => part.startsWith(`${z.parameter}.`));
        if (!zone) continue;
        const colorStr = part.slice(zone.parameter.length + 1);
        const parsedColor = parseColorString(colorStr);
        zones[zone.key] = parsedColor ? parsedColor.name : colorStr.split('-')[0];
    }

    return zones;
}

/**
 * Récupère les listes de couleurs pour chaque zone du profil depuis le XML
 * @returns {Promise<Object>} Couleurs par clé de zone, ex : {zoneA: [{name, htmlColor, tag, ...}, ...], ...}
 */
export async function getExteriorColorZones() {
    try {
        const profile = requireProfile();
        const xmlDoc = await getDatabaseXML();

        const zones = {};
        (profile.colorZones || []).forEach((z) => { zones[z.key] = []; });

        for (const zone of profile.colorZones || []) {
            let param = null;
            const allParams = xmlDoc.querySelectorAll('Parameter');
            for (const p of allParams) {
                if (p.getAttribute('label') === zone.parameter) {
                    param = p;
                    break;
                }
            }

            if (!param) continue;

            for (const value of param.querySelectorAll('Value')) {
                // Les couleurs sont dans l'attribut label, pas dans textContent !
                const colorStr = value.getAttribute('label');
                if (!colorStr) continue;

                const parsedColor = parseColorString(colorStr);
                if (parsedColor) zones[zone.key].push(parsedColor);
            }
        }

        return zones;

    } catch (error) {
        console.error('[ERROR] Zones de couleurs:', error.message);
        throw error;
    }
}

// ======================================
// US-040: Validation de configuration
// ======================================

/**
 * Contrôles dont une valeur renseignée mais invalide est remplacée (reprise du 005) ; les autres ne sont pas validés
 */
const REPLACED_IF_SET_AND_INVALID = ['doorPilot', 'doorPassenger', 'sunglass', 'tablet'];

/**
 * Remplace une valeur par la première option quand elle n'est pas dans la liste (liste non vide)
 * @param {Object} validated - Configuration en cours de validation
 * @param {string} key - Clé d'état
 * @param {Array<{label: string, value: string}>} options - Options de la base
 * @param {string[]} corrections - Messages de correction
 * @param {string} label - Nom affiché dans le message
 */
function replaceByFirstOption(validated, key, options, corrections, label) {
    if (options.length === 0 || options.find((o) => o.value === validated[key])) return;
    corrections.push(`${label}: "${validated[key]}" invalide → "${options[0].value}"`);
    validated[key] = options[0].value;
}

/**
 * Valide une valeur renseignée : correspondance par valeur, puis par libellé, puis première option
 * @param {Object} validated - Configuration en cours de validation
 * @param {string} key - Clé d'état
 * @param {Array<{label: string, value: string}>} options - Options de la base
 * @param {string[]} corrections - Messages de correction
 * @param {string} label - Nom affiché dans le message
 */
function replaceIfSetAndInvalid(validated, key, options, corrections, label) {
    const currentValue = validated[key];
    if (!currentValue || options.length === 0 || options.find((o) => o.value === currentValue)) return;
    const matchByLabel = options.find((o) => o.label === currentValue);
    const replacement = matchByLabel ? matchByLabel.value : options[0].value;
    corrections.push(matchByLabel
        ? `${label}: "${currentValue}" → "${replacement}" (match par label)`
        : `${label}: "${currentValue}" invalide → "${replacement}"`);
    validated[key] = replacement;
}

/**
 * Valide une configuration pour la base de données actuelle
 * Remplace par la première option les valeurs invalides ; une valeur de repli n'est plus imposée quand un
 * paramètre manque (amendement A5) : l'absence est un écart du contrôle de compatibilité.
 * @param {Object} config - Configuration à valider
 * @returns {Promise<{config: Object, corrections: Array<string>}>} Config validée + corrections appliquées
 */
export async function validateConfigForDatabase(config) {
    const profile = requireProfile();
    const xmlDoc = await getDatabaseXML();
    const corrections = [];
    const validatedConfig = { ...config };
    const exteriorOptions = getExteriorOptionsFromXML(xmlDoc);

    // 1. Valeurs strictes : version, schéma de peinture, réglage d'ambiance, hélice
    // Avec `bookmarkSuffix`, la liste dépend de l'avion et le réglage peut être vide : il n'est pas corrigé
    const presetKey = profile.interiorPreset && !profile.interiorPreset.bookmarkSuffix && profile.interiorPreset.key;
    const strict = [
        ['version', exteriorOptions.version],
        ['paintScheme', exteriorOptions.paintScheme],
        [presetKey, exteriorOptions.prestige],
        ['spinner', exteriorOptions.spinner]
    ];
    strict.forEach(([key, options]) => {
        if (key) replaceByFirstOption(validatedConfig, key, options || [], corrections, key);
    });

    // 2. Décor et bascules : validés seulement si le paramètre existe dans la base
    const decorParameter = profile.scene && profile.scene.decor && profile.scene.decor.parameter;
    if (decorParameter) {
        if (!xmlDoc.querySelector(`Parameter[label="${decorParameter}"]`)) {
            corrections.push(`${decorParameter}: Parameter absent → Valeur ignorée dans payload`);
        } else {
            replaceIfSetAndInvalid(validatedConfig, 'decor', exteriorOptions.decor, corrections, decorParameter);
        }
    }
    REPLACED_IF_SET_AND_INVALID.forEach((key) => {
        const control = getControls().find((c) => c.key === key);
        if (!control) return;
        const name = getEmittedName(control);
        if (!hasControlParameter(xmlDoc, control)) {
            corrections.push(`${name}: Parameter absent → Valeur ignorée dans payload`);
        } else {
            replaceIfSetAndInvalid(validatedConfig, key, exteriorOptions[key], corrections, name);
        }
    });

    return { config: validatedConfig, corrections };
}

// ======================================
// US-049 : Support Produits et Prestige
// ======================================

/**
 * US-049 [T049-1] : Récupère l'ID d'un produit par son nom
 * @param {string} productName - Nom du produit (ex: "PresetThumbnail", "TBM 960 980")
 * @returns {Promise<string>} ID du produit
 * @throws {Error} Si le produit n'est pas trouvé dans le XML
 */
export async function getProductIdByName(productName) {

    try {
        const xmlDoc = await getDatabaseXML();
        const products = xmlDoc.querySelectorAll('Product');


        for (let product of products) {
            const label = product.getAttribute('label');  // 🔧 CORRECTION : "label" pas "name"
            if (label === productName) {
                const id = product.getAttribute('id');
                return id;
            }
        }

        // Produit non trouvé
        throw new Error(`Produit "${productName}" introuvable dans le XML`);

    } catch (error) {
        console.error(`❌ Erreur récupération produit "${productName}":`, error);
        throw error;
    }
}

/**
 * US-049 [T049-2] : Récupère tous les noms de réglages d'ambiance disponibles (signets de préfixe `interiorPreset.bookmarkPrefix`)
 * @returns {Promise<Array<string>>} Noms des réglages
 */
export async function getAllPrestigeNames() {
    try {
        const xmlDoc = await getDatabaseXML();
        return readPresetOptions(xmlDoc).map((option) => option.value);
    } catch (error) {
        console.error('❌ Erreur récupération noms prestige:', error);
        throw error;
    }
}

/**
 * US-049 [T049-4] : Parse le signet d'un réglage d'ambiance et retourne ses parties dans l'ordre du XML
 * @param {Document} xmlDoc - Document XML parsé
 * @param {string} prestigeName - Nom du réglage
 * @param {Object} [values] - Valeurs par clé de contrôle (état), pour le suffixe du signet
 * @returns {Array<string>} Tableau ordonné des parties "Paramètre.Valeur"
 * @throws {Error} Si le signet n'est pas trouvé
 */
export function parsePrestigeBookmarkOrdered(xmlDoc, prestigeName, values = {}) {
    const profile = requireProfile();
    const bookmark = findPresetBookmark(xmlDoc, prestigeName, values);

    if (!bookmark) {
        throw new Error(`Bookmark prestige "${prestigeName}" introuvable dans le XML`);
    }

    const value = bookmark.getAttribute('value');
    if (!value) {
        throw new Error(`Bookmark prestige "${prestigeName}" sans valeur dans le XML`);
    }

    // IMPORTANT : Garder l'ordre du signet XML
    const parts = value.split('/').filter(m => m.trim().length > 0);
    return profile.interiorPreset.bookmarkSuffix ? parts.filter((part) => isPresetMemberPart(profile, part)) : parts;
}

// ======================================
// PDF View : Récupération des caméras
// ======================================

/**
 * Récupère l'ID de la caméra principale de la vue PDF (`views.pdf.mainCamera` : groupe par motif et indice)
 * @returns {Promise<string>} ID de la caméra
 * @throws {Error} Si le groupe n'existe pas ou n'a pas assez de caméras
 */
export async function getPDFCameraId() {
    try {
        const pdf = requireView('pdf');
        const groupName = expandPattern(pdf.mainCamera.groupPattern, { decor: pdf.decor });
        const xmlDoc = await getDatabaseXML();
        const group = findGroupByName(xmlDoc.querySelectorAll('Group'), groupName);

        if (!group) {
            throw new Error(`Groupe caméra "${groupName}" introuvable dans le XML`);
        }

        const cameras = await getCameraListFromGroup(group.getAttribute('id'));
        const minimum = getMinimumCameraCount([pdf.mainCamera.index]);

        if (cameras.length < minimum) {
            throw new Error(`Le groupe "${groupName}" doit contenir au moins ${minimum} caméras (trouvé: ${cameras.length})`);
        }

        return cameras[pdf.mainCamera.index].id;

    } catch (error) {
        console.error('❌ Erreur récupération caméra PDF:', error);
        throw error;
    }
}

/**
 * Récupère les caméras de la mosaïque PDF (`views.pdf.group`, indices `views.pdf.cameraIndices`)
 * @returns {Promise<Array<Object>>} Caméras {id, name, index, ...} aux indices demandés
 * @throws {Error} Si le groupe n'existe pas ou n'a pas assez de caméras
 */
export async function getPDFCameras() {
    try {
        const pdf = requireView('pdf');
        const xmlDoc = await getDatabaseXML();
        const group = findGroupByName(xmlDoc.querySelectorAll('Group'), pdf.group);

        if (!group) {
            throw new Error(`Groupe caméra "${pdf.group}" introuvable dans le XML`);
        }

        const cameras = await getCameraListFromGroup(group.getAttribute('id'));
        const minimum = getMinimumCameraCount(pdf.cameraIndices);

        if (cameras.length < minimum) {
            throw new Error(`Le groupe "${pdf.group}" doit contenir au moins ${minimum} caméras pour la mosaïque PDF (trouvé: ${cameras.length})`);
        }

        return pickCameras(cameras, pdf.cameraIndices);

    } catch (error) {
        console.error('❌ Erreur récupération caméras PDF mosaïque:', error);
        throw error;
    }
}
