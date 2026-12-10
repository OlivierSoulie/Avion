/**
 * @fileoverview Gestion de l'état global de l'application
 * @module state
 * @version 2.0
 * @description Toutes les valeurs de configuration viennent du XML via loadDefaultConfigFromXML()
 */

import { IMAGE_WIDTH, IMAGE_HEIGHT } from './config.js';

// ======================================
// État global de l'application
// Les clés de contrôles, de zones et du réglage d'ambiance viennent du profil (initStateFromProfile).
// Toutes les valeurs sont initialisées à null et chargées depuis le XML.
// ======================================

const state = {
    // Configuration actuelle - TOUTES les valeurs viennent du XML
    config: {
        // Mécanismes communs à toutes les familles (clés d'état, pas des noms de paramètres)
        paintScheme: null,
        decor: null,

        // Immatriculation (valeurs de départ posées par initStateFromProfile ; l'immatriculation par défaut
        // est posée selon la version, par labels.defaultRegistration)
        fontType: null,
        style: null,
        immat: null,
        hasCustomImmat: false,

        // Dimensions images (constantes techniques)
        imageWidth: IMAGE_WIDTH,
        imageHeight: IMAGE_HEIGHT,

        // Vue (état UI)
        viewType: "exterior"
    },

    // Images du carrousel
    images: [],

    // Index de l'image courante
    currentImageIndex: 0,

    // État de chargement
    loading: false,

    // Erreur éventuelle
    error: null,

    // Dernière configuration valide (pour retry)
    lastValidConfig: null,

    // Dernier payload envoyé à l'API
    lastPayload: null,

    // Dernier payload Hotspot envoyé à l'API
    lastHotspotPayload: null,

    // Payloads PDF caméra 0
    pdfCamera0SnapshotPayload: null,
    pdfCamera0HotspotPayload: null
};

// ======================================
// Getters
// ======================================

export function getState() {
    return state;
}

export function getConfig() {
    return state.config;
}

export function getImages() {
    return state.images;
}

export function getCurrentImageIndex() {
    return state.currentImageIndex;
}

export function isLoading() {
    return state.loading;
}

export function getError() {
    return state.error;
}

export function getLastPayload() {
    return state.lastPayload;
}

export function getLastHotspotPayload() {
    return state.lastHotspotPayload;
}

export function getViewType() {
    return state.config.viewType;
}

// ======================================
// Setters
// ======================================

export function updateConfig(key, value) {
    if (state.config.hasOwnProperty(key)) {
        state.config[key] = value;
    } else {
        console.warn(`La clé "${key}" n'existe pas dans la configuration`);
    }
}

/**
 * Prepare l'etat a partir du profil : ajoute les cles absentes (controles, zones de couleur, reglage d'ambiance),
 * a null ; les valeurs deja presentes sont gardees (changement de base). Pose le type de police et le style de depart.
 * @param {Object} profile - Profil valide
 * @returns {void}
 */
export function initStateFromProfile(profile) {
    if (!profile) return;
    const keys = [
        ...(profile.controls || []).map((c) => c.key),
        ...(profile.colorZones || []).map((z) => z.key)
    ];
    if (profile.interiorPreset && profile.interiorPreset.key) keys.push(profile.interiorPreset.key);
    keys.forEach((key) => {
        if (!Object.prototype.hasOwnProperty.call(state.config, key)) state.config[key] = null;
    });
    const registration = profile.registration;
    if (registration && state.config.fontType === null) {
        state.config.fontType = registration.defaultFontType;
        const styles = registration.styles && registration.styles[registration.defaultFontType];
        if (state.config.style === null && styles && styles.length > 0) state.config.style = styles[0];
    }
}

export function setConfig(newConfig) {
    state.config = { ...state.config, ...newConfig };
}

export function setImages(images) {
    state.images = images;
    state.currentImageIndex = 0;
}

export function setCurrentImageIndex(index) {
    if (index >= 0 && index < state.images.length) {
        state.currentImageIndex = index;
    } else {
        console.warn(`Index ${index} hors limites (0-${state.images.length - 1})`);
    }
}

export function setLoading(isLoading) {
    state.loading = isLoading;
}

export function setError(error) {
    state.error = error;
}

export function setLastPayload(payload) {
    state.lastPayload = payload;
}

export function setLastHotspotPayload(payload) {
    state.lastHotspotPayload = payload;
}

export function getPDFCamera0SnapshotPayload() {
    return state.pdfCamera0SnapshotPayload;
}

export function setPDFCamera0SnapshotPayload(payload) {
    state.pdfCamera0SnapshotPayload = payload;
}

export function getPDFCamera0HotspotPayload() {
    return state.pdfCamera0HotspotPayload;
}

export function setPDFCamera0HotspotPayload(payload) {
    state.pdfCamera0HotspotPayload = payload;
}

export function saveLastValidConfig() {
    state.lastValidConfig = { ...state.config };
}

export function restoreLastValidConfig() {
    if (state.lastValidConfig) {
        state.config = { ...state.lastValidConfig };
    }
}

// ======================================
// Utilitaires
// ======================================

export function areConfigsEqual(config1, config2) {
    if (!config1 || !config2) return false;
    const keys1 = Object.keys(config1);
    const keys2 = Object.keys(config2);
    if (keys1.length !== keys2.length) return false;
    return keys1.every(key => config1[key] === config2[key]);
}

export function hashConfig(config) {
    return JSON.stringify(config);
}
