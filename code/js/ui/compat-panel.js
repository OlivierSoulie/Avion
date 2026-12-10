/**
 * @fileoverview Affichage du controle de compatibilite profil et base (US-004)
 * @module ui/compat-panel
 * @version 1.0
 * @description Ecoute l'evenement `profile-compat` (emis par profile-bootstrap a chaque activation de profil) et
 *              affiche un bandeau repliable sous le titre. Replie par defaut : il ne gene pas l'usage. L'element est
 *              cree ici, index.html n'est pas modifie. Texte insere par textContent uniquement.
 */

import { COMPAT_EVENT } from '../profile/profile-bootstrap.js';
import { describeCompatibility } from '../profile/compat-check.js';

export const PANEL_ID = 'compatPanel';

/**
 * @returns {HTMLElement} Conteneur du bandeau : sous le sous-titre de l'en-tete, sinon fin du corps
 */
function findHost() {
    return document.querySelector('.header-text') || document.body;
}

/**
 * @returns {HTMLElement} Bandeau existant, ou nouveau bandeau place dans l'en-tete
 */
function ensurePanel() {
    let panel = document.getElementById(PANEL_ID);
    if (!panel) {
        panel = document.createElement('details');
        panel.id = PANEL_ID;
        findHost().appendChild(panel);
    }
    return panel;
}

/**
 * @param {string} title - Intitule de la liste
 * @param {string[]} messages - Messages
 * @param {string} kind - Classe de la liste (error, warning, info)
 * @returns {HTMLElement|null} Liste, ou null si aucun message
 */
function buildList(title, messages, kind) {
    if (messages.length === 0) return null;
    const section = document.createElement('div');
    section.className = `compat-section compat-${kind}`;
    const heading = document.createElement('strong');
    heading.textContent = title;
    const list = document.createElement('ul');
    messages.forEach((message) => {
        const item = document.createElement('li');
        item.textContent = message;
        list.appendChild(item);
    });
    section.append(heading, list);
    return section;
}

/**
 * @param {HTMLElement} panel - Bandeau
 * @param {{level: string, summary: string, errors: string[], infos: string[], warnings: string[]}} view - Messages
 * @param {string} profileId - Profil actif
 * @returns {void}
 */
function fillPanel(panel, view, profileId) {
    panel.className = `compat-panel compat-level-${view.level}`;
    panel.replaceChildren();
    const summary = document.createElement('summary');
    summary.textContent = view.summary;
    panel.appendChild(summary);
    const body = document.createElement('div');
    body.className = 'compat-body';
    const intro = document.createElement('p');
    intro.className = 'compat-intro';
    intro.textContent = `Profil « ${profileId} » comparé aux paramètres de la base chargée.`;
    body.appendChild(intro);
    [
        buildList('Erreurs', view.errors, 'error'),
        buildList('Signalements', view.warnings, 'warning'),
        buildList('Informations', view.infos, 'info')
    ].forEach((section) => section && body.appendChild(section));
    panel.appendChild(body);
}

/**
 * Affiche le resultat d'un controle de compatibilite
 * @param {string} profileId - Profil actif
 * @param {Object} compat - Resultat de checkCompatibility
 * @returns {void}
 */
export function renderCompatibility(profileId, compat) {
    try {
        fillPanel(ensurePanel(), describeCompatibility(compat), profileId);
    } catch (error) {
        console.error('[ERROR] Affichage de la compatibilité :', error.message);
    }
}

/**
 * Branche l'affichage sur l'evenement de compatibilite (une seule fois)
 * @returns {void}
 */
export function initCompatPanel() {
    if (initCompatPanel.done) return;
    initCompatPanel.done = true;
    window.addEventListener(COMPAT_EVENT, (event) => {
        const detail = event.detail || {};
        renderCompatibility(detail.profileId, detail.compat);
    });
}
