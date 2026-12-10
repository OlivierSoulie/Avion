/**
 * @fileoverview Actions d'un changement de controle : etat, liens, effets nommes, reglage d'ambiance
 * @module ui/controls/control-actions
 * @version 1.0
 * @description Une action met a jour l'etat, applique les liens `follows` du profil, reporte l'etat sur les controles
 *              puis demande un rendu. Aucune cle de controle n'est ecrite ici : tout vient du profil.
 */

import { updateConfig, getConfig } from '../../state.js';
import { requireProfile, getLabel } from '../../profile/profile-store.js';
import { getDatabaseXML, getInteriorPrestigeConfig, readPresetOptions } from '../../api/index.js';
import { computeLinkedUpdates, computeDefaultRegistration, computePresetUpdates } from './control-model.js';
import { syncControlsFromState } from './control-dom.js';
import { applyStyleOptions, showPresetOptions } from './interface-builder.js';
import { syncZonesWithPaintScheme } from '../color-manager.js';
import { getSchemeShortName } from './color-filter.js';
import { showError, hideError } from '../loader.js';

/** Delai d'affichage du message d'erreur du reglage d'ambiance (ms) */
const ERROR_DISPLAY_MS = 3000;

function requestRender() {
    window.triggerRender();
}

/**
 * Effet nomme `defaultRegistrationFromVersion` : immatriculation par defaut de la version (labels.defaultRegistration)
 * @param {string} version - Version choisie
 * @returns {void}
 */
export function applyDefaultRegistration(version) {
    const next = computeDefaultRegistration(getLabel('defaultRegistration', version), getConfig());
    if (next === null) return;
    updateConfig('immat', next);
    const input = document.getElementById('inputImmat');
    if (input) input.value = next;
}

/** Effets nommes du profil (mots-cles fermes, ADR-001 section 2.4) */
const EFFECTS = { defaultRegistrationFromVersion: applyDefaultRegistration };

/**
 * Applique une valeur a une cle d'etat, puis ses liens
 * @param {string} key - Cle de controle ou de zone
 * @param {*} value - Nouvelle valeur
 * @param {{colorTag: (string|undefined)}} [context] - Contexte (etiquette de la couleur choisie)
 * @returns {void}
 */
export function applyValue(key, value, context = {}) {
    const profile = requireProfile();
    updateConfig(key, value);
    computeLinkedUpdates(profile, key, value, context).forEach((update) => updateConfig(update.key, update.value));
    syncControlsFromState(profile, getConfig());
}

/**
 * Changement d'un controle du profil (select, bascule ou radio) : etat, liens, effet nomme, harmonie de l'avion, rendu
 * Le rendu est demande de facon synchrone, sauf pour le controle `interiorPreset.bookmarkSuffix.control`
 * @param {Object} control - Controle du profil
 * @param {*} value - Nouvelle valeur
 * @returns {Promise<void>}
 */
export async function changeControl(control, value) {
    const profile = requireProfile();
    applyValue(control.key, value);
    if (control.onChange && EFFECTS[control.onChange]) EFFECTS[control.onChange](value);
    const suffix = profile.interiorPreset && profile.interiorPreset.bookmarkSuffix;
    if (suffix && suffix.control === control.key) await reapplyPreset(profile);
    requestRender();
}

/**
 * Changement d'une zone de couleur
 * @param {Object} zone - Zone du profil
 * @param {string} value - Couleur choisie
 * @param {string|undefined} colorTag - Etiquette de la couleur choisie
 * @returns {void}
 */
export function changeZone(zone, value, colorTag) {
    applyValue(zone.key, value, { colorTag });
    requestRender();
}

/**
 * Changement du schema de peinture : zones synchronisees avec le signet du schema
 * @param {string} schemeValue - Valeur complete du schema
 * @returns {Promise<void>}
 */
export async function changePaintScheme(schemeValue) {
    updateConfig('paintScheme', schemeValue);
    await syncZonesWithPaintScheme(getSchemeShortName(schemeValue));
    requestRender();
}

/**
 * @param {string} decor - Decor choisi
 * @returns {void}
 */
export function changeDecor(decor) {
    updateConfig('decor', decor);
    requestRender();
}

/**
 * Changement du type de police : liste des styles, premier style choisi
 * @param {string} fontType - Type de police
 * @returns {void}
 */
export function changeFontType(fontType) {
    updateConfig('fontType', fontType);
    applyStyleOptions(fontType);
    requestRender();
}

/**
 * @param {string} style - Style choisi
 * @returns {void}
 */
export function changeStyle(style) {
    updateConfig('style', style);
    requestRender();
}

/**
 * Execute une action sur le reglage d'ambiance ; une erreur affiche un message temporaire, sans interrompre le rendu
 * @param {function(): Promise<void>} action - Action asynchrone
 * @returns {Promise<void>}
 */
async function runPresetAction(action) {
    try {
        await action();
    } catch (error) {
        console.error('Erreur lecture du reglage d\'ambiance:', error);
        showError('Erreur lors du chargement du réglage d\'ambiance');
        setTimeout(() => hideError(), ERROR_DISPLAY_MS);
    }
}

/**
 * Changement du reglage d'ambiance (mode fillMembers) : chaque controle membre prend la valeur du signet
 * @param {Object} preset - profile.interiorPreset
 * @param {string} name - Reglage choisi
 * @returns {Promise<void>}
 */
export async function changePreset(preset, name) {
    updateConfig(preset.key, name);
    await runPresetAction(async () => {
        const profile = requireProfile();
        const xmlDoc = await getDatabaseXML();
        computePresetUpdates(profile, getInteriorPrestigeConfig(xmlDoc, name, getConfig())).forEach((update) => updateConfig(update.key, update.value));
        syncControlsFromState(profile, getConfig());
        // Force la regeneration de la vue Configuration
        window.lastConfigHash = null;
    });
    requestRender();
}

/**
 * Changement d'avion : la couleur choisie est gardee et ses materiaux sont ceux du nouvel avion ; si le nouvel avion
 * n'a pas cette couleur, l'harmonie est videe et les materiaux ne changent pas. La liste est celle du nouvel avion.
 * @param {Object} profile - Profil valide (avec `interiorPreset.bookmarkSuffix`)
 * @returns {Promise<void>}
 */
async function reapplyPreset(profile) {
    const key = profile.interiorPreset.key;
    await runPresetAction(async () => {
        const xmlDoc = await getDatabaseXML();
        const name = getConfig()[key];
        if (readPresetOptions(xmlDoc, getConfig()).some((option) => option.value === name)) {
            computePresetUpdates(profile, getInteriorPrestigeConfig(xmlDoc, name, getConfig())).forEach((update) => updateConfig(update.key, update.value));
        } else {
            updateConfig(key, null);
        }
        showPresetOptions(profile, xmlDoc);
        syncControlsFromState(profile, getConfig());
        window.lastConfigHash = null;
    });
}

/**
 * Validation de l'immatriculation saisie : l'etat change seulement si la valeur est differente
 * @param {string} value - Immatriculation saisie
 * @returns {void}
 */
export function submitRegistration(value) {
    if (value === getConfig().immat) return;
    updateConfig('immat', value);
    updateConfig('hasCustomImmat', true);
    requestRender();
}
