/**
 * @fileoverview Fonctions de génération de rendus Extérieur/Intérieur/Overview
 * @module api/rendering
 * @version 1.0
 */

import { buildPayload, buildPayloadForSingleCamera, buildOverviewPayload } from './payload-builder.js';
import { callLumiscapheAPI, downloadImages } from './api-client.js';
import { findCameraGroupId, getDatabaseXML, getCameraGroupOverview } from './xml-parser.js';
import { setLastPayload } from '../state.js';
import { requireProfile, getView } from '../profile/profile-store.js';
import { pickCameras } from '../profile/profile-views.js';

/**
 * FONCTION PRINCIPALE : Génère les rendus via l'API
 * Orchestre la construction du payload, l'appel API et le téléchargement
 *
 * US-042: Retourne maintenant un tableau d'objets {url, cameraId}
 * @param {Object} config - La configuration actuelle
 * @returns {Promise<Array<Object>>} Tableau d'objets {url, cameraId, cameraName, groupName}
 * @throws {Error} Si la génération échoue
 */
export async function fetchRenderImages(config) {

    try {
        // Détecter si format V0.1/V0.2 (coordonnées dans decor) pour vue extérieure
        // V0.2 : {decorName}_{cameraName}_Tx_Ty_Tz_Rx_Ry_Rz (au moins 8 segments)
        // V0.9.2+ : {decorName}_{Ground|Flight}_{index} (exactement 3 segments) → NE PAS traiter comme V0.2
        const isV01V02Format = config.viewType === 'exterior' &&
                               config.decor &&
                               config.decor.split('_').length >= 8;

        if (isV01V02Format) {
            return await fetchRenderImagesSingle(config);
        }

        // Format V0.3+ et V0.9.2+ : Mode groupe de caméras (logique actuelle)

        // 1. Construire le payload (ASYNC - télécharge le XML pour le camera group ID)
        const payload = await buildPayload(config);

        // US-021 : Sauvegarder le payload pour téléchargement ultérieur
        setLastPayload(payload);

        // 2. Appeler l'API (retourne maintenant {url, cameraId})
        const images = await callLumiscapheAPI(payload);

        // 3. Valider les images
        const validatedImages = await downloadImages(images);

        // 4. Enrichir avec les métadonnées (groupName, cameraName)
        const groupId = await findCameraGroupId(config.decor, config.viewType);
        const xmlDoc = await getDatabaseXML();
        const group = xmlDoc.querySelector(`Group[id="${groupId}"]`);
        const groupName = group ? group.getAttribute('name') : '';

        const enrichedImages = validatedImages.map((img, index) => {
            // Chercher la caméra correspondante dans le XML
            const cameraId = img.cameraId;
            let cameraName = '';

            if (cameraId) {
                const cameraElement = xmlDoc.querySelector(`Camera[id="${cameraId}"]`);
                cameraName = cameraElement ? (cameraElement.getAttribute('name') || '') : '';
            }

            return {
                ...img,
                cameraName: cameraName || `Camera ${index + 1}`,
                groupName: groupName
            };
        });

        return enrichedImages;

    } catch (error) {
        console.error('❌ Échec de la génération:', error);
        throw error;
    }
}

/**
 * V0.1/V0.2 : Génère UNE SEULE image avec la caméra spécifiée dans le décor
 * Format décor : {decorName}_{cameraName}_Tx_Ty_Tz_Rx_Ry_Rz
 * @param {Object} config - Configuration avec decor au format V0.1/V0.2
 * @returns {Promise<Array<Object>>} Tableau avec une seule image {url, cameraId, cameraName}
 */
async function fetchRenderImagesSingle(config) {

    // Parser le décor : {decorName}_{cameraName}_Tx_Ty_Tz_Rx_Ry_Rz
    const parts = config.decor.split('_');

    if (parts.length < 8) {
        throw new Error(`Format décor V0.1/V0.2 invalide : "${config.decor}". Attendu : {decorName}_{cameraName}_Tx_Ty_Tz_Rx_Ry_Rz`);
    }

    const decorName = parts[0]; // Ex: "Fjord"
    const cameraName = parts[1]; // Ex: "001" ou nom de caméra


    // Trouver l'ID de la caméra dans le XML
    const xmlDoc = await getDatabaseXML();
    const cameraElement = xmlDoc.querySelector(`Camera[name="${cameraName}"]`);

    if (!cameraElement) {
        throw new Error(`Caméra "${cameraName}" non trouvée dans le XML`);
    }

    const cameraId = cameraElement.getAttribute('id');

    // Construire le payload avec la caméra unique (utiliser buildPayloadForSingleCamera)
    const payload = await buildPayloadForSingleCamera({
        ...config,
        cameraId: cameraId  // ID de la caméra spécifiée dans le nom du décor
    });

    setLastPayload(payload);

    // Appeler l'API
    const images = await callLumiscapheAPI(payload);
    const validatedImages = await downloadImages(images);

    // Enrichir avec métadonnées
    const enrichedImages = validatedImages.map(img => ({
        ...img,
        cameraName: cameraName,
        groupName: 'Single Camera (V0.1/V0.2)'
    }));

    return enrichedImages;
}

/**
 * US-044 : Génère les rendus Overview (1 PNG transparent + 3 JPEG)
 * @param {Object} config - La configuration actuelle
 * @returns {Promise<Object>} Objet {imageA: {url, metadata}, imagesSecondary: [{url, metadata}, ...]}
 * @throws {Error} Si la génération échoue
 */
export async function fetchOverviewImages(config) {

    try {
        // 1. Récupérer les caméras du groupe de la vue Overview (views.overview du profil)
        requireProfile();
        const view = getView('overview');
        if (!view) throw new Error('Vue "overview" absente du profil');
        const cameras = await getCameraGroupOverview();

        if (cameras.length === 0) {
            throw new Error(`Aucune caméra trouvée dans le groupe ${view.group}`);
        }

        // Caméra principale (PNG transparent) et caméras secondaires (JPEG), aux indices du profil
        const mainCamera = cameras[view.mainIndex];

        // 2. Appel API pour la caméra principale (PNG transparent)
        const payloadA = await buildOverviewPayload(mainCamera.id, true, config);
        setLastPayload(payloadA); // Sauvegarder le dernier payload
        const imageAData = await callLumiscapheAPI(payloadA);
        const imageAValidated = await downloadImages(imageAData);

        // 3. Appels API pour les caméras secondaires (JPEG)
        const secondaryCameras = pickCameras(cameras, view.secondaryIndices);
        const secondaryPromises = secondaryCameras.map(async (camera) => {
            const payload = await buildOverviewPayload(camera.id, false, config);
            const imageData = await callLumiscapheAPI(payload);
            return downloadImages(imageData);
        });

        const imagesSecondaryArrays = await Promise.all(secondaryPromises);
        const imagesSecondary = imagesSecondaryArrays.flat(); // Aplatir les tableaux

        // 4. Enrichir avec métadonnées
        const imageA = {
            url: imageAValidated[0].url,
            cameraId: mainCamera.id,
            cameraName: mainCamera.name,
            groupName: view.group
        };

        const enrichedSecondary = imagesSecondary.map((img, index) => ({
            url: img.url,
            cameraId: secondaryCameras[index].id,
            cameraName: secondaryCameras[index].name,
            groupName: view.group
        }));

        return {
            imageA: imageA,
            imagesSecondary: enrichedSecondary
        };

    } catch (error) {
        console.error('❌ Échec génération vue Overview:', error);
        throw error;
    }
}
