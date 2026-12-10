/**
 * @fileoverview Selecteur de profil a l'ecran (ADR-001 section 2.2, niveau 3) et ligne d'information du profil actif
 * @module ui/profile-picker
 * @version 1.0
 * @description Quand aucun profil ou plusieurs profils correspondent a la base, le rendu attend le choix de
 *              l'utilisateur : pas de profil par defaut silencieux. Le choix vaut pour la base courante.
 */

import { ensureProfileForCurrentDatabase } from '../api/profile-session.js';
import { getDatabaseId } from '../api/index.js';
import { loadRegistry } from '../profile/profile-loader.js';
import { needsProfileChoice, buildProfileChoices, describeActiveProfile } from '../profile/profile-choices.js';

/** Choix de l'utilisateur, par base : { databaseId, profileId } */
let chosen = { databaseId: null, profileId: null };

/**
 * Affiche le selecteur et attend le choix
 * @param {string} message - Pourquoi le choix est demande
 * @param {Array<{id: string, label: string}>} choices - Profils proposes
 * @returns {Promise<string>} Identifiant choisi
 */
function askProfile(message, choices) {
    return new Promise((resolve) => {
        const overlay = document.createElement('div');
        overlay.id = 'profileSelector';
        overlay.className = 'profile-selector';
        const box = document.createElement('div');
        box.className = 'profile-selector-box';
        const text = document.createElement('p');
        text.textContent = message;
        const label = document.createElement('label');
        label.htmlFor = 'selectProfile';
        label.textContent = 'Profil';
        const select = document.createElement('select');
        select.id = 'selectProfile';
        select.className = 'form-control';
        select.dataset.control = 'profile';
        choices.forEach((choice) => {
            const option = document.createElement('option');
            option.value = choice.id;
            option.textContent = choice.label;
            select.appendChild(option);
        });
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'btn btn-primary';
        button.id = 'btnChooseProfile';
        button.textContent = 'Valider';
        button.addEventListener('click', () => {
            overlay.remove();
            resolve(select.value);
        });
        box.append(text, label, select, button);
        overlay.appendChild(box);
        document.body.appendChild(overlay);
    });
}

/**
 * @param {string} text - Ligne d'information (profil actif)
 * @returns {void}
 */
function showProfileInfo(text) {
    const info = document.getElementById('profileInfo');
    if (info) info.textContent = text;
}

/**
 * Active le profil de la base courante ; sans signature reconnue, ou avec plusieurs profils candidats, affiche le
 * selecteur et attend le choix
 * @returns {Promise<{ok: boolean, status: string, profileId: (string|null), candidates: string[], message: string}>}
 */
export async function ensureProfileWithPicker() {
    const databaseId = getDatabaseId();
    const remembered = chosen.databaseId === databaseId ? chosen.profileId : null;
    let result = await ensureProfileForCurrentDatabase(remembered ? { profileId: remembered } : {});
    if (needsProfileChoice(result)) {
        const registry = await loadRegistry();
        const choices = buildProfileChoices(registry.ok ? registry.value : null, result);
        if (choices.length === 0) return result;
        const profileId = await askProfile(result.message, choices);
        chosen = { databaseId, profileId };
        result = await ensureProfileForCurrentDatabase({ profileId });
    }
    showProfileInfo(describeActiveProfile(result));
    return result;
}
