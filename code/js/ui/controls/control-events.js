/**
 * @fileoverview Gestionnaire d'evenements generique des controles (ADR-001 section 2.11)
 * @module ui/controls/control-events
 * @version 1.0
 * @description Un ecouteur par conteneur (delegation) : il survit a la reconstruction des controles. L'evenement est
 *              rattache au controle par son data-control, puis route selon le widget ou le mecanisme.
 */

import { hasProfile, requireProfile } from '../../profile/profile-store.js';
import { ROOT_IDS, resolveControlKind } from './control-model.js';
import { IMMAT_MAX_LENGTH } from './control-markup.js';
import {
    changeControl,
    changeZone,
    changePaintScheme,
    changeDecor,
    changeFontType,
    changeStyle,
    changePreset,
    submitRegistration
} from './control-actions.js';
import { filterColorDropdown } from '../color-manager.js';

/**
 * @param {Event} event - Evenement du DOM
 * @returns {{info: Object, root: Element}|null} Nature et conteneur du controle touche
 */
function locate(event) {
    if (!hasProfile() || !event.target || !event.target.closest) return null;
    const root = event.target.closest('[data-control]');
    if (!root) return null;
    const info = resolveControlKind(requireProfile(), root.dataset.control);
    return info ? { info, root } : null;
}

/**
 * @param {Event} event - Evenement change d'un select ou d'un radio
 * @returns {void}
 */
function routeChange(event) {
    const found = locate(event);
    if (!found) return;
    const target = event.target;
    const { info } = found;
    if (target.type === 'radio' && !target.checked) return;
    if (info.kind === 'control') changeControl(info.item, target.value);
    else if (info.kind === 'zone') changeZone(info.item, target.value, target.selectedOptions[0] && target.selectedOptions[0].dataset.tag);
    else if (info.kind === 'paintScheme') changePaintScheme(target.value);
    else if (info.kind === 'decor') changeDecor(target.value);
    else if (info.kind === 'preset') changePreset(info.item, target.value);
    else if (info.kind === 'fontType') changeFontType(target.value);
    else if (info.kind === 'style') changeStyle(target.value);
}

/**
 * @param {Event} event - Evenement click : bouton de bascule ou envoi de l'immatriculation
 * @returns {void}
 */
function routeClick(event) {
    const found = locate(event);
    if (!found) return;
    const button = event.target.closest('button');
    if (!button) return;
    if (found.info.kind === 'control' && found.info.item.widget === 'toggle' && button.dataset.raw !== undefined) {
        changeControl(found.info.item, button.dataset.raw);
    } else if (button.id === 'btnSubmitImmat') {
        event.preventDefault();
        submitRegistration(document.getElementById('inputImmat').value);
    }
}

/**
 * @param {Event} event - Evenement input : recherche d'une zone ou saisie de l'immatriculation
 * @returns {void}
 */
function routeInput(event) {
    const found = locate(event);
    if (!found) return;
    const target = event.target;
    if (found.info.kind === 'zone' && target.classList.contains('search-input')) {
        filterColorDropdown(found.info.item.key, target.value);
    } else if (found.info.kind === 'immat' && target.id === 'inputImmat') {
        target.value = target.value.toUpperCase();
        document.getElementById('errorImmat').classList.toggle('hidden', target.value.length <= IMMAT_MAX_LENGTH);
    }
}

/**
 * Attache les ecouteurs aux quatre conteneurs de controles (une seule fois au demarrage)
 * @returns {void}
 */
export function attachControlEvents() {
    Object.values(ROOT_IDS).forEach((id) => {
        const root = document.getElementById(id);
        if (!root) return;
        root.addEventListener('change', routeChange);
        root.addEventListener('click', routeClick);
        root.addEventListener('input', routeInput);
    });
}
