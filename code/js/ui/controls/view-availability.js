/**
 * @fileoverview Boutons de vue : une vue absente du profil, ou dont les groupes de cameras manquent dans la base, est masquee
 * @module ui/controls/view-availability
 * @version 1.0
 * @description Remplace checkViewAvailability du 005 : les noms de groupes viennent de `views` du profil
 *              (ADR-001 section 2.9). Les boutons gardent les identifiants du 005 et l'attribut data-view.
 */

import { requireProfile } from '../../profile/profile-store.js';
import { getDatabaseXML } from '../../api/index.js';
import { isViewAvailable } from './control-model.js';

/**
 * @param {XMLDocument} xmlDoc - Document XML de la base
 * @returns {Map<string, number>} Groupes de cameras nommes et leur nombre de cameras
 */
function readCameraGroups(xmlDoc) {
    const groups = new Map();
    xmlDoc.querySelectorAll('Group').forEach((group) => {
        const name = group.getAttribute('name');
        if (name) groups.set(name, group.querySelectorAll('Camera').length);
    });
    return groups;
}

/**
 * Masque ou affiche chaque bouton de vue selon le profil et la base courante
 * @returns {Promise<void>}
 */
export async function applyViewAvailability() {
    try {
        const profile = requireProfile();
        const groups = readCameraGroups(await getDatabaseXML());
        document.querySelectorAll('[data-view]').forEach((button) => {
            const available = isViewAvailable(profile, button.dataset.view, groups);
            button.classList.toggle('hidden', !available);
            button.disabled = !available;
        });
    } catch (error) {
        console.warn('Erreur vérification des vues:', error);
    }
}
