/**
 * @fileoverview Construction de l'interface du configurateur a partir du profil (ADR-001 section 2.11)
 * @module ui/controls/interface-builder
 * @version 1.0
 * @description Lit le profil et le XML de la base courante, construit les contrôles (barre commune, accordeons
 *              exterieur et interieur, actions interieures), les remplit puis reporte l'etat. Rappele a chaque
 *              changement de base : les conteneurs sont vides puis reconstruits.
 */

import { requireProfile } from '../../profile/profile-store.js';
import { extractParameterNames } from '../../profile/profile-bootstrap.js';
import { getDatabaseXML, getExteriorOptionsFromXML, readPresetOptions } from '../../api/index.js';
import { getConfig, updateConfig } from '../../state.js';
import {
    ROOT_IDS,
    planInterface,
    listPlannedControls,
    resolveToggleValues,
    resolveRadioChoices,
    listStyleOptions
} from './control-model.js';
import { buildAccordion, buildControls, buildDecorGroup } from './control-markup.js';
import { fillContainer, findSelect, setSelectOptions, syncControlsFromState, syncRegistrationInput } from './control-dom.js';
import { initColorZones } from '../color-manager.js';

/**
 * @param {Object} options - Options lues dans le XML, par cle de controle
 * @returns {function(Object): {toggle: Object, choices: Array}} Donnees resolues d'un controle
 */
function makeResolver(options) {
    return (control) => ({
        toggle: resolveToggleValues(control, options[control.key]),
        choices: resolveRadioChoices(control, options[control.key])
    });
}

/**
 * Dessine les contenus du plan dans les quatre conteneurs
 * @param {Object} profile - Profil valide
 * @param {Object} plan - Resultat de planInterface
 * @param {function} resolve - Donnees resolues d'un controle
 * @returns {void}
 */
function renderPlan(profile, plan, resolve) {
    const root = (id) => document.getElementById(id);
    const common = plan.commonActions;
    fillContainer(root(ROOT_IDS.commonActions), [...(common.decor ? [buildDecorGroup()] : []), ...buildControls(common.controls, resolve)]);
    fillContainer(root(ROOT_IDS.interiorActions), buildControls(plan.interiorActions, resolve));
    fillContainer(root(ROOT_IDS.exterior), buildAccordion(profile, plan.exterior, resolve));
    fillContainer(root(ROOT_IDS.interior), buildAccordion(profile, plan.interior, resolve));
}

/**
 * Liste des styles de la police courante : premiere option choisie, puis etat mis a jour
 * @param {string} fontType - Type de police
 * @returns {void}
 */
export function applyStyleOptions(fontType) {
    const profile = requireProfile();
    const options = listStyleOptions(profile.registration, fontType);
    setSelectOptions(findSelect('style'), options, null);
    if (options.length > 0) updateConfig('style', options[0].value);
}

/**
 * Liste des reglages d'ambiance de l'avion affiche (profil avec `interiorPreset.bookmarkSuffix`) : valeur de l'etat
 * selectionnee, aucune selection quand l'etat est vide
 * @param {Object} profile - Profil valide
 * @param {XMLDocument} xmlDoc - XML de la base courante
 * @returns {void} Sans effet si la liste n'existe pas
 */
export function showPresetOptions(profile, xmlDoc) {
    const preset = profile.interiorPreset;
    const select = preset && findSelect(preset.key);
    if (!select) return;
    const config = getConfig();
    const current = config[preset.key];
    setSelectOptions(select, readPresetOptions(xmlDoc, config), current);
    if (!current) select.selectedIndex = -1;
}

/**
 * Remplit les listes deroulantes des controles construits
 * @param {Object} profile - Profil valide
 * @param {Object[]} controls - Controles construits
 * @param {Object} options - Options lues dans le XML
 * @returns {void}
 */
function populateSelects(profile, controls, options) {
    const config = getConfig();
    controls.filter((c) => c.widget === 'select').forEach((c) => setSelectOptions(findSelect(c.key), options[c.key], config[c.key]));
    setSelectOptions(findSelect('paintScheme'), options.paintScheme, config.paintScheme);
    setSelectOptions(findSelect('decor'), options.decor, config.decor);
    if (profile.interiorPreset) setSelectOptions(findSelect(profile.interiorPreset.key), options.prestige, config[profile.interiorPreset.key]);
    if (profile.registration) applyStyleOptions(config.fontType);
}

/**
 * Construit l'interface de la base courante a partir du profil actif
 * @returns {Promise<void>}
 * @throws {Error} Si le XML de la base ne peut pas etre lu
 */
export async function buildInterface() {
    const profile = requireProfile();
    const xmlDoc = await getDatabaseXML();
    const options = getExteriorOptionsFromXML(xmlDoc);
    const plan = planInterface(profile, new Set(extractParameterNames(xmlDoc)));
    renderPlan(profile, plan, makeResolver(options));
    populateSelects(profile, listPlannedControls(plan), options);
    await initColorZones();
    syncControlsFromState(profile, getConfig());
    syncRegistrationInput(getConfig());
}
