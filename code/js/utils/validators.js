/**
 * @fileoverview Aides d'interface generiques
 * @module utils/validators
 * @version 2.0
 * @description Visibilite des sections selon la vue, viewer PDF, accordeon. Les controles viennent du profil
 *              (ui/controls/) : ce fichier ne cite aucun nom de parametre, de vue de la base ni de valeur.
 */

// ======================================
// Gestion de visibilité des éléments
// ======================================

/**
 * Masque le viewer PDF
 * Utilisé lors du changement d'onglet
 */
export function hidePDFViewer() {
    const pdfViewWrapper = document.querySelector('.pdf-view-wrapper');
    if (pdfViewWrapper) {
        pdfViewWrapper.remove();
    }
}

/**
 * Toggle l'affichage des contrôles selon le type de vue
 * Gère l'affichage conditionnel des sections de contrôles et d'actions
 *
 * @param {string} viewType - Type de vue: 'exterior', 'interior', 'configuration', 'overview', 'pdf'
 */
export function toggleViewControls(viewType) {
    const controlsExterior = document.getElementById('controls-exterior');
    const controlsInterior = document.getElementById('controls-interior');
    const actionsCommon = document.getElementById('actions-common');
    const actionsInterior = document.getElementById('actions-interior');
    const actionsPanel = document.querySelector('.viewport-actions-panel');

    if (!controlsExterior || !controlsInterior) {
        console.warn('Sections controls-exterior ou controls-interior non trouvées');
        return;
    }

    if (viewType === 'exterior') {
        // Afficher contrôles extérieur, masquer contrôles intérieur
        controlsExterior.style.display = 'block';
        controlsInterior.style.display = 'none';

        // Afficher actions communes (Décor + Portes), masquer actions intérieur spécifiques
        if (actionsCommon) actionsCommon.style.display = 'flex';
        if (actionsInterior) actionsInterior.style.display = 'none';

        // Afficher le panneau d'actions (flex pour alignement horizontal)
        if (actionsPanel) actionsPanel.style.display = 'flex';

    } else if (viewType === 'interior') {
        // Masquer contrôles extérieur, afficher contrôles intérieur
        controlsExterior.style.display = 'none';
        controlsInterior.style.display = 'block';

        // Afficher actions communes (Décor + Portes) ET actions intérieur spécifiques
        if (actionsCommon) actionsCommon.style.display = 'flex';
        if (actionsInterior) actionsInterior.style.display = 'flex';

        // Afficher le panneau d'actions (flex pour alignement horizontal)
        if (actionsPanel) actionsPanel.style.display = 'flex';

    } else if (viewType === 'configuration') {
        // US-042: Vue Configuration - masquer tous les contrôles (pas de personnalisation)
        controlsExterior.style.display = 'none';
        controlsInterior.style.display = 'none';

        // Masquer toutes les actions
        if (actionsCommon) actionsCommon.style.display = 'none';
        if (actionsInterior) actionsInterior.style.display = 'none';

        // Masquer le panneau d'actions (vide)
        if (actionsPanel) actionsPanel.style.display = 'none';
    } else if (viewType === 'overview') {
        // US-044: Vue Overview - masquer tous les contrôles (pas de personnalisation)
        controlsExterior.style.display = 'none';
        controlsInterior.style.display = 'none';

        // Masquer toutes les actions
        if (actionsCommon) actionsCommon.style.display = 'none';
        if (actionsInterior) actionsInterior.style.display = 'none';

        // Masquer le panneau d'actions (vide)
        if (actionsPanel) actionsPanel.style.display = 'none';

    } else if (viewType === 'pdf') {
        // Vue PDF avec hotspots - afficher les contrôles extérieurs pour modifier les couleurs
        controlsExterior.style.display = 'block';
        controlsInterior.style.display = 'none';

        // Masquer toutes les actions (pas besoin de décor, portes, etc.)
        if (actionsCommon) actionsCommon.style.display = 'none';
        if (actionsInterior) actionsInterior.style.display = 'none';

        // Masquer le panneau d'actions
        if (actionsPanel) actionsPanel.style.display = 'none';
    }
}

/**
 * Initialise le système d'accordéon pour les sections de configuration
 * Délégation : un seul écouteur, valable pour les sections reconstruites à chaque changement de base
 * Ferme automatiquement les autres sections de la même zone (extérieur/intérieur)
 * @returns {void}
 */
export function initAccordion() {
    document.addEventListener('click', (event) => {
        const header = event.target.closest && event.target.closest('.accordion-header');
        if (!header) return;
        const section = header.parentElement;
        const isActive = section.classList.contains('active');
        const parentSection = section.closest('.controls-view-section');
        if (!parentSection) return;
        parentSection.querySelectorAll('.accordion-section').forEach((s) => s.classList.remove('active'));
        if (!isActive) section.classList.add('active');
    });
}
