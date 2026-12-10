/**
 * @fileoverview Chargement de la configuration par défaut depuis le XML
 * @module api/config-loader
 * @version 2.0
 * @description Module dédié au chargement et application de la configuration par défaut d'une base.
 *              Les contrôles, leurs valeurs et leurs libellés viennent du profil (ADR-001 section 2.11).
 */

import { parseDefaultConfigString } from '../profile/profile-default-parser.js';
import { requireProfile } from '../profile/profile-store.js';
import { getDefaultConfig, getDatabaseXML, findPrestigeFromInteriorConfig } from './index.js';
import { getConfig, updateConfig } from '../state.js';
import { syncZonesWithPaintScheme } from '../ui/color-manager.js';
import { showError } from '../ui/index.js';
import { ensureProfileWithPicker } from '../ui/profile-picker.js';
import { buildInterface, showPresetOptions } from '../ui/controls/interface-builder.js';
import { syncControlsFromState } from '../ui/controls/control-dom.js';
import { applyViewAvailability } from '../ui/controls/view-availability.js';
import { getSchemeShortName } from '../ui/controls/color-filter.js';

/**
 * Déduit le réglage d'ambiance depuis les valeurs par défaut (interiorPreset.matchOn)
 * @param {Object} profile - Profil actif
 * @param {Object} parsedConfig - Valeurs lues dans <Default> (modifié : le réglage trouvé est ajouté)
 * @returns {Promise<void>}
 */
async function deducePreset(profile, parsedConfig) {
    const preset = profile.interiorPreset;
    if (!preset || !preset.key) return;
    const xmlDoc = await getDatabaseXML();
    const found = findPrestigeFromInteriorConfig(xmlDoc, parsedConfig);
    // Avec `bookmarkSuffix`, "aucune correspondance" s'ecrit aussi : la couleur de la base precedente ne doit pas rester
    if (found || preset.bookmarkSuffix) {
        parsedConfig[preset.key] = found;
        updateConfig(preset.key, found);
    }
    if (preset.bookmarkSuffix) showPresetOptions(profile, xmlDoc);
}

/**
 * Charge la configuration par défaut depuis le XML et met à jour l'interface
 * Appelé au démarrage et lors du changement de base de données
 *
 * Workflow:
 * 1. Choisit et active le profil de la base (URL, détection, sélecteur) ; sans profil, affiche pourquoi et s'arrête
 * 2. Construit l'interface (contrôles, listes) depuis le profil et le XML
 * 3. Récupère la configuration par défaut (balise <Default>) et la lit avec le profil
 * 4. Met à jour l'état puis les contrôles, synchronise les zones de couleurs
 * 5. Masque les vues que le profil ou la base ne fournit pas
 *
 * @async
 * @returns {Promise<boolean>} true si chargement réussi, false sinon
 */
export async function loadDefaultConfigFromXML() {
    try {
        const profileResult = await ensureProfileWithPicker();
        if (!profileResult.ok) {
            console.error('Profil non activé :', profileResult.message);
            showError(profileResult.message);
            return false;
        }

        await buildInterface();

        const defaultConfigString = await getDefaultConfig();
        if (!defaultConfigString) {
            console.warn('Pas de config par défaut dans le XML');
            return false;
        }

        const profile = requireProfile();
        const parsedConfig = parseDefaultConfigString(profile, defaultConfigString);
        Object.entries(parsedConfig).forEach(([key, value]) => {
            if (value) updateConfig(key, value);
        });
        await deducePreset(profile, parsedConfig);

        syncControlsFromState(profile, getConfig());
        if (parsedConfig.paintScheme) {
            // Resynchroniser les zones avec le schéma chargé du XML (nom court cherché dans les signets)
            await syncZonesWithPaintScheme(getSchemeShortName(parsedConfig.paintScheme));
        }

        await applyViewAvailability();
        return true;
    } catch (error) {
        console.error('Erreur chargement config par défaut:', error);
        return false;
    }
}
