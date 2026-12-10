/**
 * @fileoverview Construction des payloads pour l'API Lumiscaphe
 * @module api/payload-builder
 * @version 1.0
 */

import { getDatabaseXML, getConfigFromLabel, findColorDataInXML, findCameraGroupId } from './xml-parser.js';
import { getDatabaseId } from './api-client.js';
import { extractAnchors, generateSurfaces } from '../utils/positioning.js';
import { generateMaterialsAndColors } from '../utils/colors.js';
import { log } from '../logger.js';
import { requireProfile } from '../profile/profile-store.js';
import { assembleConfigString, resolveDecorConfig } from '../profile/profile-emit.js';

// ======================================
// Fonctions atomiques (Single Responsibility)
// ======================================

/**
 * Extrait la configuration paint scheme depuis le XML
 * @param {XMLDocument} xmlDoc - Document XML
 * @param {Object} config - Configuration utilisateur
 * @returns {string} Configuration paint scheme formatée
 */
function extractPaintConfig(xmlDoc, config) {
    const paint = requireProfile().paint;

    // Extraire le nom court du paintScheme (pour chercher le bookmark)
    // V0.2-V0.5 : "Zephir_B-0_B-D_..." → "Zephir"
    // V0.6+     : "Zephir_1_B-0_B-D_..." → "Zephir" (ignorer l'index)
    const paintSchemeName = config.paintScheme.split('_')[0];

    // Récupérer le bookmark du schéma de peinture depuis le XML
    // Ce bookmark contient à la fois le paramètre de schéma ET les zones de couleur
    const paintBookmarkValue = getConfigFromLabel(xmlDoc, `${paint.bookmarkPrefix}${paintSchemeName}`);

    if (!paintBookmarkValue) {
        // Fallback si bookmark introuvable - utiliser le nom court + la valeur complète
        console.warn('   ⚠️ Bookmark introuvable, utilisation fallback');
        return `${paint.parameter}.${config.paintScheme}`; // Valeur complète pour fallback
    }

    // ⚠️ WORKAROUND V0.6 : Le bookmark contient le paramètre de schéma sans index
    // mais l'API attend avec l'index inséré (erreur dans la base V0.6)
    // On doit rajouter l'index dans la partie du paramètre de schéma
    const bookmarkParts = paintBookmarkValue.split('/');

    // Trouver et corriger la partie du paramètre de schéma
    let schemePart = bookmarkParts.find(p => p.startsWith(`${paint.parameter}.`));

    if (schemePart) {
        // Extraire l'index de config.paintScheme si présent
        // config.paintScheme = "Tehuano_6_A-0_A-D_..." → index = 6
        const configParts = config.paintScheme.split('_');
        const hasIndex = configParts.length >= 2 && /^\d+$/.test(configParts[1]);

        if (hasIndex) {
            const index = configParts[1];

            // Vérifier si le bookmark contient déjà l'index
            const schemeValue = schemePart.replace(`${paint.parameter}.`, '');
            const schemeValueParts = schemeValue.split('_');
            const bookmarkHasIndex = schemeValueParts.length >= 2 && /^\d+$/.test(schemeValueParts[1]);

            if (bookmarkHasIndex) {
                // Le bookmark contient déjà l'index, ne rien faire
            } else {
                // Le bookmark n'a pas d'index, l'ajouter
                const schemeName = schemeValueParts[0]; // "Tehuano"
                const restOfScheme = schemeValue.substring(schemeName.length + 1); // "A-0_A-D_..."

                schemePart = `${paint.parameter}.${schemeName}_${index}_${restOfScheme}`;
            }
        }
    }

    // Vérifier si les zones sont définies dans la config (elles le sont toujours après init)
    const zonesAreDefined = requireProfile().colorZones.every(zone => config[zone.key]);

    if (zonesAreDefined) {
        // Construire avec zones personnalisées + schemePart corrigé
        return buildPaintConfigWithZones(xmlDoc, config, schemePart);
    } else {
        // Utiliser le bookmark complet (zones pas encore initialisées)
        return paintBookmarkValue;
    }
}

/**
 * Construit la config paint scheme avec zones personnalisées
 * @param {XMLDocument} xmlDoc - Document XML
 * @param {Object} config - Configuration utilisateur
 * @param {string} schemePart - Partie du paramètre de schéma
 * @returns {string} Configuration complète avec zones
 */
function buildPaintConfigWithZones(xmlDoc, config, schemePart) {
    const profile = requireProfile();

    // IMPORTANT : L'ORDRE EST CRITIQUE ! L'ordre d'émission est celui de paint.zoneEmitOrder :
    // la zone A+ vient avant la zone A, sinon elle écraserait la zone A dans le parsing
    // (les deux deviennent "A" après retrait du "+")
    const emitOrder = profile.paint.zoneEmitOrder || profile.colorZones.map(zone => zone.key);

    const zoneParts = [];
    for (const key of emitOrder) {
        const zone = profile.colorZones.find(z => z.key === key);
        const colorData = findColorDataInXML(xmlDoc, zone.parameter, config[key]);
        if (colorData) zoneParts.push(`${zone.parameter}.${colorData}`);
    }

    // Reconstruire paintConfig avec zones + schéma (ordre du XML)
    return [...zoneParts, schemePart].filter(Boolean).join('/');
}

/**
 * Construit la configuration décor selon le format de la base
 * @param {XMLDocument} xmlDoc - Document XML pour détecter le format
 * @param {string} decorName - Valeur du décor (ex: "Studio_Ground_6" ou "Studio")
 * @returns {Object} {prefix, suffix, positionValue}
 */
function buildDecorConfig(xmlDoc, decorName) {
    // Formats de valeur : V0.2 {décor}_{caméra}_Tx_Ty_Tz_Rx_Ry_Rz, V0.3 à V0.9.1 {décor}_{Ground|Flight},
    // V0.9.2+ {décor}_{Ground|Flight}_{index} (voir resolveDecorConfig)
    const parameterName = requireProfile().scene.decor.parameter;
    const decorParam = xmlDoc.querySelector(`Parameter[label="${parameterName}"]`);
    const symbols = decorParam
        ? Array.from(decorParam.querySelectorAll('Value')).map(value => value.getAttribute('symbol') || '')
        : [];
    return resolveDecorConfig(decorName, symbols, parameterName);
}

/**
 * Extrait la partie du paramètre de schéma de peinture d'une config string
 * @param {string} configString - Configuration complète
 * @returns {string} Partie paint scheme
 */
function extractPaintSchemePart(configString) {
    const parameter = requireProfile().paint.parameter;
    return configString.split('/').find(part => part.startsWith(parameter)) || '';
}

/**
 * Construit la configuration string complète : segments dans l'ordre de `configuration.order` du profil
 * @param {XMLDocument} xmlDoc - Document XML
 * @param {Object} config - Configuration utilisateur
 * @returns {string} Configuration string complète
 */
export function buildConfigString(xmlDoc, config) {
    const profile = requireProfile();
    return assembleConfigString(profile, config, {
        paint: extractPaintConfig(xmlDoc, config),
        decor: buildDecorConfig(xmlDoc, config.decor)
    });
}

// ======================================
// Construction payloads
// ======================================

/**
 * Construit un payload BASE (logique commune aux 2 modes)
 * @param {Object} config - Configuration utilisateur
 * @param {string} mode - "normal" (cameraGroup) ou "singleCamera" (camera)
 * @returns {Promise<Object>} Payload prêt pour l'API
 */
async function buildPayloadBase(config, mode) {

    // 1. Télécharger le XML pour extraire les données
    const xmlDoc = await getDatabaseXML();

    // 2. Construire la config string complète (depuis XML)
    // US-049 : Si config.configurationString est fourni, l'utiliser directement (pour Prestige)
    const fullConfigStr = config.configurationString
        ? config.configurationString
        : buildConfigString(xmlDoc, config);

    // 3. Extraire la partie PaintScheme depuis la config string (pour les couleurs)
    // US-049 : Skip si skipExtras activé (vignettes Prestige)
    let materials = [];
    let materialMultiLayers = [];
    let surfaces = [];

    if (!config.skipExtras) {
        const paintSchemePart = extractPaintSchemePart(fullConfigStr) || `${requireProfile().paint.parameter}.${config.paintScheme}`;

        // 4. Générer les matériaux et couleurs
        const generated = generateMaterialsAndColors(
            config.immat,
            config.registrationStyle || config.style,
            fullConfigStr,
            paintSchemePart
        );
        materials = generated.materials;
        materialMultiLayers = generated.materialMultiLayers;

        // 5. Construire surfaces (positions des lettres d'immatriculation)
        // IMPORTANT : Nécessaire pour TOUS les modes (normal ET singleCamera)
        // Extraire le nom court du paintScheme pour les anchors
        // V0.2-V0.5 : "Zephir_B-0_..." → "Zephir"
        // V0.6+     : "Zephir_1_B-0_..." → "Zephir"
        const paintSchemeName = config.paintScheme.split('_')[0];

        // Extraire les anchors pour le positionnement (depuis XML)
        const anchors = extractAnchors(xmlDoc, paintSchemeName);
        // Générer les surfaces (positions des lettres)
        surfaces = generateSurfaces(config.immat, anchors);
    }

    // 6. Construire le mode (cameraGroup vs camera)
    let modeConfig;
    if (mode === 'singleCamera') {
        modeConfig = {
            image: {
                camera: config.cameraId  // Mode singulier avec camera au lieu de cameraGroup
            }
        };
    } else {
        // Mode normal : groupe de caméras
        const cameraGroupId = await findCameraGroupId(config.decor, config.viewType || "exterior");
        modeConfig = {
            images: {
                cameraGroup: cameraGroupId
            }
        };
    }

    // 7. Construire le payload final (structure identique au Python)
    const payload = {
        scene: [{
            database: getDatabaseId(),
            product: config.productId || null,  // US-049 [T049-3] : Support productId optionnel
            configuration: fullConfigStr,
            materials: materials,
            materialMultiLayers: materialMultiLayers,
            surfaces: surfaces
        }],
        mode: modeConfig,
        renderParameters: {
            width: config.imageWidth || (mode === 'singleCamera' ? 400 : 1920),
            height: config.imageHeight || (mode === 'singleCamera' ? 225 : 1080),
            superSampling: "2"
        },
        encoder: {
            jpeg: {
                quality: 80
            }
        }
    };

    // US-049 [T049-3] : Nettoyer product si null (ne pas envoyer dans le payload)
    if (!payload.scene[0].product) {
        delete payload.scene[0].product;
    }

    // US-049 : Nettoyer materials/materialMultiLayers/surfaces si skipExtras activé
    if (config.skipExtras) {
        delete payload.scene[0].materials;
        delete payload.scene[0].materialMultiLayers;
        delete payload.scene[0].surfaces;
    }

    return payload;
}

/**
 * Construit un payload pour l'API Lumiscaphe (mode normal - groupe de caméras)
 * @param {Object} config - Configuration utilisateur
 * @returns {Promise<Object>} Payload prêt pour l'API
 */
export async function buildPayload(config) {
    return buildPayloadBase(config, 'normal');
}

/**
 * Construit un payload pour une caméra unique
 * @param {Object} config - Configuration avec cameraId
 * @returns {Promise<Object>} Payload prêt pour l'API
 */
export async function buildPayloadForSingleCamera(config) {
    return buildPayloadBase(config, 'singleCamera');
}

/**
 * US-044 : Construit un payload pour une caméra du groupe Overview
 * @param {string} cameraId - ID de la caméra
 * @param {boolean} isMainImage - true = PNG transparent (caméra A), false = JPEG (caméras B/C/D)
 * @param {Object} config - Configuration utilisateur
 * @returns {Promise<Object>} Payload prêt pour l'API
 */
export async function buildOverviewPayload(cameraId, isMainImage, config) {

    // 1. Télécharger le XML pour extraire les données
    const xmlDoc = await getDatabaseXML();

    // 2. Construire la config string complète
    const fullConfigStr = buildConfigString(xmlDoc, config);

    // 3. Extraire la partie PaintScheme
    const paintSchemePart = extractPaintSchemePart(fullConfigStr) || `${requireProfile().paint.parameter}.${config.paintScheme}`;

    // 4. Générer les matériaux et couleurs
    const { materials, materialMultiLayers } = generateMaterialsAndColors(
        config.immat,
        config.registrationStyle || config.style,
        fullConfigStr,
        paintSchemePart
    );

    // 5. Générer les surfaces (positionnement des lettres)
    // Extraire le nom court du paintScheme pour les anchors
    // V0.2-V0.5 : "Zephir_B-0_..." → "Zephir"
    // V0.6+     : "Zephir_1_B-0_..." → "Zephir"
    const paintSchemeName = config.paintScheme.split('_')[0];
    const anchors = extractAnchors(xmlDoc, paintSchemeName);
    const surfaces = generateSurfaces(config.immat, anchors);

    // 6. Paramètres de rendu selon le type d'image
    let renderParams;
    let encoderParams;

    if (isMainImage) {
        // Image A : PNG transparent, 1920x1080, compression: 1
        // Doc API: background=false pour fond transparent, pngEncoder a SEULEMENT compression (1-9)
        renderParams = {
            width: 1920,
            height: 1080,
            superSampling: "2",
            background: false // false = fond transparent (Boolean selon spec API)
        };
        encoderParams = {
            png: {
                compression: 1 // Seul paramètre PNG selon spec officielle WebRender
            }
        };
    } else {
        // Images B/C/D : JPEG standard, 1920x1080
        renderParams = {
            width: 1920,
            height: 1080,
            superSampling: "2"
        };
        encoderParams = {
            jpeg: {
                quality: 80
            }
        };
    }

    // 7. Construire le payload final
    const payload = {
        scene: [{
            database: getDatabaseId(),
            configuration: fullConfigStr,
            materials: materials,
            materialMultiLayers: materialMultiLayers,
            surfaces: surfaces
        }],
        mode: {
            image: {
                camera: isMainImage ? {
                    id: cameraId,
                    sensor: {
                        background: "transparent" // String "transparent" pour PNG avec fond transparent
                    }
                } : cameraId // Images B/C/D : simple GUID string
            }
        },
        renderParameters: renderParams,
        encoder: encoderParams
    };

    return payload;
}
