/**
 * @fileoverview Acces au DOM des controles generes (ADR-001 section 2.11)
 * @module ui/controls/control-dom
 * @version 1.0
 * @description Transforme les noeuds virtuels de control-markup.js en elements, retrouve un controle par son
 *              data-control, remplit les listes et reporte l'etat sur les controles.
 */

import { isToggleOn } from './control-model.js';

/**
 * @param {Document} doc - Document
 * @param {Object|string} node - Noeud virtuel ou texte
 * @returns {Node} Element ou noeud de texte
 */
export function renderNode(doc, node) {
    if (typeof node === 'string') return doc.createTextNode(node);
    const element = doc.createElement(node.tag);
    Object.entries(node.attrs).forEach(([name, value]) => {
        if (value === true) element.setAttribute(name, '');
        else element.setAttribute(name, String(value));
    });
    node.children.forEach((child) => element.appendChild(renderNode(doc, child)));
    return element;
}

/**
 * Remplace le contenu d'un conteneur
 * @param {Element|null} container - Conteneur
 * @param {Array<Object|string>} nodes - Noeuds virtuels
 * @returns {void}
 */
export function fillContainer(container, nodes) {
    if (!container) return;
    container.replaceChildren(...nodes.map((node) => renderNode(container.ownerDocument, node)));
}

/**
 * @param {string} key - Valeur de data-control
 * @returns {Element|null} Conteneur du controle
 */
export function findControlRoot(key) {
    return document.querySelector(`[data-control="${key}"]`);
}

/**
 * @param {string} key - Valeur de data-control
 * @returns {HTMLSelectElement|null} Liste deroulante du controle
 */
export function findSelect(key) {
    const root = findControlRoot(key);
    return root ? root.querySelector('select') : null;
}

/**
 * @param {string} key - Valeur de data-control
 * @returns {HTMLInputElement[]} Boutons radio du controle
 */
export function findRadios(key) {
    const root = findControlRoot(key);
    return root ? Array.from(root.querySelectorAll('input[type="radio"]')) : [];
}

/**
 * @param {string} key - Valeur de data-control
 * @returns {{off: (HTMLElement|null), on: (HTMLElement|null)}} Boutons d'une bascule
 */
export function findToggleButtons(key) {
    const root = findControlRoot(key);
    return {
        off: root ? root.querySelector('[data-value="off"]') : null,
        on: root ? root.querySelector('[data-value="on"]') : null
    };
}

/**
 * @param {Element|null} select - Liste deroulante
 * @param {boolean} visible - true : afficher le groupe du controle
 * @returns {void}
 */
function setGroupVisible(select, visible) {
    const group = select && select.closest('.form-group');
    if (!group) return;
    group.classList.toggle('hidden', !visible);
    group.style.display = visible ? '' : 'none';
}

/**
 * Remplit une liste deroulante ; liste vide : le groupe est masque (parametre sans valeur)
 * Selection : valeur par defaut, ou libelle egal a la valeur par defaut, sinon premiere option
 * @param {HTMLSelectElement|null} select - Liste deroulante
 * @param {Array<{label: string, value: string}>} options - Options
 * @param {*} defaultValue - Valeur de l'etat
 * @returns {void}
 */
export function setSelectOptions(select, options, defaultValue) {
    if (!select) return;
    if (!options || options.length === 0) {
        setGroupVisible(select, false);
        return;
    }
    setGroupVisible(select, true);
    const effective = defaultValue || options[0].value;
    select.replaceChildren();
    let matched = false;
    options.forEach((option) => {
        const element = select.ownerDocument.createElement('option');
        element.value = option.value;
        element.textContent = option.label;
        if (!matched && (option.value === effective || option.label === effective)) {
            element.selected = true;
            matched = true;
        }
        select.appendChild(element);
    });
    if (!matched) select.selectedIndex = 0;
}

/**
 * @param {HTMLSelectElement|null} select - Liste deroulante
 * @param {*} value - Valeur voulue
 * @returns {void} Sans effet si la valeur n'est pas une option
 */
export function setSelectValue(select, value) {
    if (!select || value === null || value === undefined) return;
    if (Array.from(select.options).some((o) => o.value === value)) select.value = value;
}

/**
 * @param {string} key - Valeur de data-control d'une bascule
 * @param {*} current - Valeur de l'etat
 * @returns {void}
 */
export function setToggleState(key, current) {
    const { off, on } = findToggleButtons(key);
    if (!off || !on) return;
    const isOn = isToggleOn({ on: on.dataset.raw }, current);
    on.classList.toggle('active', isOn);
    off.classList.toggle('active', !isOn);
}

/**
 * @param {string} key - Valeur de data-control d'un radio
 * @param {*} current - Valeur de l'etat
 * @returns {void}
 */
export function setRadioState(key, current) {
    const radios = findRadios(key);
    if (!radios.some((radio) => radio.value === current)) return;
    radios.forEach((radio) => {
        radio.checked = radio.value === current;
    });
}

/**
 * Reporte la valeur de l'etat d'un controle du profil sur son element
 * @param {Object} control - Controle du profil
 * @param {*} value - Valeur de l'etat
 * @returns {void}
 */
export function setControlValue(control, value) {
    if (control.widget === 'toggle') setToggleState(control.key, value);
    else if (control.widget === 'radio') setRadioState(control.key, value);
    else setSelectValue(findSelect(control.key), value);
}

/**
 * Reporte l'etat sur tous les controles generes (controles, zones, schema, decor, reglage, type de police, style)
 * @param {Object} profile - Profil valide
 * @param {Object} config - Etat de la configuration
 * @returns {void}
 */
export function syncControlsFromState(profile, config) {
    (profile.controls || []).forEach((control) => setControlValue(control, config[control.key]));
    (profile.colorZones || []).forEach((zone) => setSelectValue(findSelect(zone.key), config[zone.key]));
    if (profile.interiorPreset) setSelectValue(findSelect(profile.interiorPreset.key), config[profile.interiorPreset.key]);
    setSelectValue(findSelect('paintScheme'), config.paintScheme);
    setSelectValue(findSelect('decor'), config.decor);
    setSelectValue(findSelect('style'), config.style);
    setRadioState('fontType', config.fontType);
}

/**
 * Reporte l'immatriculation de l'etat dans le champ de saisie (au demarrage et au changement de base)
 * @param {Object} config - Etat de la configuration
 * @returns {void}
 */
export function syncRegistrationInput(config) {
    const input = document.getElementById('inputImmat');
    if (input && config.immat) input.value = config.immat;
}
