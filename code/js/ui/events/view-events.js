/**
 * @fileoverview Event listeners pour les boutons de vue
 * @module ui/events/view-events
 * @version 1.0
 * @description Gère les boutons de vue (data-view) : une action par vue ; le nom d'avion du filigrane vient du profil
 */

import { updateConfig, getConfig, setImages, setLoading } from '../../state.js';
import { fetchOverviewImages } from '../../api/rendering.js';
import { renderOverviewMosaic } from '../mosaic.js';
import { loadAndDisplayPDFView } from '../pdf-view.js';
import { toggleViewControls } from '../../utils/validators.js';
import { getLabel } from '../../profile/profile-store.js';
import {
    showLoader,
    hideLoader,
    showSuccessToast,
    showError,
    showPlaceholder,
    disableControls,
    enableControls
} from '../loader.js';

/**
 * US-043: Masque le viewer PDF
 */
function hidePDFViewer() {
    const pdfViewWrapper = document.getElementById('pdfViewWrapper');
    if (pdfViewWrapper) {
        pdfViewWrapper.classList.add('hidden');
    }
}

/**
 * Marque le bouton de la vue comme actif, les autres non
 * @param {string} viewName - exterior, interior, configuration, overview ou pdf
 * @returns {void}
 */
function setActiveView(viewName) {
    document.querySelectorAll('[data-view]').forEach((button) => {
        button.classList.toggle('active', button.dataset.view === viewName);
    });
}

/**
 * Vues Exterieur et Interieur : etat, controles affiches, rendu
 * @param {string} viewName - exterior ou interior
 * @returns {Promise<void>}
 */
async function showStandardView(viewName) {
    hidePDFViewer();
    setActiveView(viewName);
    updateConfig('viewType', viewName);
    toggleViewControls(viewName);
    window.triggerRender();
}

/**
 * US-042 : vue Configuration (aucun controle ; regeneration forcee pour avoir les vignettes a jour, US-049)
 * @returns {Promise<void>}
 */
async function showConfigurationView() {
    hidePDFViewer();
    setActiveView('configuration');
    updateConfig('viewType', 'configuration');
    toggleViewControls('configuration');
    window.lastConfigHash = null;
    setImages([]);
    window.triggerRender();
}

/**
 * US-044 : vue Overview ; le filigrane (nom d'avion) vient de labels.airplaneName du profil
 * @returns {Promise<void>}
 */
async function showOverviewView() {
    try {
        hidePDFViewer();
        setActiveView('overview');
        toggleViewControls('overview');
        showLoader('Génération vue Overview...');
        disableControls();
        setLoading(true);

        const config = getConfig();
        const { imageA, imagesSecondary } = await fetchOverviewImages(config);
        const airplaneName = getLabel('airplaneName', config.version) || '';

        hideLoader();
        enableControls();
        setLoading(false);

        renderOverviewMosaic(imageA, imagesSecondary, airplaneName);
        showSuccessToast('Vue Overview générée avec succès !');
    } catch (error) {
        console.error('Erreur génération vue Overview:', error);
        hideLoader();
        enableControls();
        setLoading(false);
        showPlaceholder('Erreur lors de la génération de la vue Overview');
        showError('Erreur génération vue Overview: ' + error.message);
    }
}

/**
 * Vue PDF avec points chauds (controles exterieurs affichés pour modifier les couleurs)
 * @returns {Promise<void>}
 */
async function showPdfView() {
    try {
        setActiveView('pdf');
        updateConfig('viewType', 'pdf');
        toggleViewControls('pdf');
        showLoader('Génération vue PDF avec hotspots...');
        disableControls();
        setLoading(true);

        await loadAndDisplayPDFView();

        hideLoader();
        enableControls();
        setLoading(false);
        showSuccessToast('Vue PDF générée avec succès !');
    } catch (error) {
        console.error('Erreur génération vue PDF:', error);
        hideLoader();
        enableControls();
        setLoading(false);
        // Placeholder seulement (pas de popup)
        showPlaceholder('Erreur lors de la génération de la vue PDF. Voir console pour détails.');
    }
}

/** Action de chaque bouton de vue (jeu ferme de cinq vues, ADR-001 section 2.10) */
const VIEW_ACTIONS = {
    exterior: () => showStandardView('exterior'),
    interior: () => showStandardView('interior'),
    configuration: showConfigurationView,
    overview: showOverviewView,
    pdf: showPdfView
};

/**
 * Attache un ecouteur a chaque bouton de vue (attribut data-view)
 * @returns {void}
 */
export function attachViewEvents() {
    document.querySelectorAll('[data-view]').forEach((button) => {
        const action = VIEW_ACTIONS[button.dataset.view];
        if (action) button.addEventListener('click', action);
    });
}
