/**
 * @fileoverview Modal plein écran pour images
 * @module ui/modal
 * @version 1.0
 * @description Gère le modal plein écran avec navigation et métadonnées
 */

import { downloadImage } from './download.js';

// ======================================
// État du modal (privé au module)
// ======================================

let currentImages = [];
let currentMetadata = [];
let currentFilenames = [];
let currentIndex = 0;

// ======================================
// US-020 : Plein écran
// ======================================

/**
 * Ouvre le modal plein écran avec l'image à l'index donné
 * @param {number} imageIndex - Index de l'image à afficher
 * @public
 */
export function openFullscreen(imageIndex) {
    const modal = document.getElementById('fullscreenModal');
    const image = document.getElementById('fullscreenImage');
    const counter = document.getElementById('fullscreenCounter');
    const metadata = document.getElementById('fullscreenMetadata');

    // US-044 : Récupérer les images de la mosaïque active (standard OU overview OU PDF)
    const mosaicGrid = document.getElementById('mosaicGrid');
    const overviewMosaic = document.getElementById('overviewMosaic');
    const pdfViewWrapper = document.querySelector('.pdf-view-wrapper');
    const pdfMosaicWrapper = document.querySelector('.pdf-mosaic-wrapper');

    let images = [];

    // Chercher d'abord dans mosaicGrid (vues Extérieur/Intérieur/Configuration)
    if (mosaicGrid && !mosaicGrid.classList.contains('hidden')) {
        images = mosaicGrid.querySelectorAll('img');
    }
    // Sinon chercher dans overviewMosaic (vue Overview)
    else if (overviewMosaic && !overviewMosaic.classList.contains('hidden')) {
        images = overviewMosaic.querySelectorAll('img.overview-main-image, img.overview-secondary-image');
    }
    // Sinon chercher dans pdfViewWrapper (vue PDF simple)
    else if (pdfViewWrapper && !pdfViewWrapper.classList.contains('hidden')) {
        images = pdfViewWrapper.querySelectorAll('img');
    }
    // Sinon chercher dans pdfMosaicWrapper (vue PDF mosaïque)
    else if (pdfMosaicWrapper && !pdfMosaicWrapper.classList.contains('hidden')) {
        images = pdfMosaicWrapper.querySelectorAll('img');
    }

    if (images.length === 0) return;

    // Stocker les URLs, métadonnées et filenames
    currentImages = Array.from(images).map(img => img.src);
    currentMetadata = Array.from(images).map(img => ({
        groupName: img.dataset.groupName || '',
        cameraName: img.dataset.cameraName || '',
        cameraId: img.dataset.cameraId || ''
    }));

    // US-044 : Générer les filenames pour téléchargement
    currentFilenames = Array.from(images).map((img, idx) => {
        // Déterminer le type de vue à partir du parent
        let viewType = 'image';

        // Détecter vue PDF (simple ou mosaïque)
        if ((pdfViewWrapper && !pdfViewWrapper.classList.contains('hidden')) ||
            (pdfMosaicWrapper && !pdfMosaicWrapper.classList.contains('hidden'))) {
            // Pour la mosaïque PDF, différencier les 3 vues
            if (pdfMosaicWrapper) {
                const viewNames = ['vue_pdf_profil_hotspots.png', 'vue_pdf_dessus_hotspots.png', 'vue_pdf_dessous_hotspots.png'];
                return viewNames[idx] || 'vue_pdf_hotspots.png';
            }
            return 'vue_pdf_hotspots.png';
        }

        // Détecter vue Overview
        if (img.classList.contains('overview-main-image') || img.classList.contains('overview-secondary-image')) {
            const letter = img.classList.contains('overview-main-image') ? 'A' : String.fromCharCode(66 + idx - 1); // B, C, D
            return `overview_${letter}.png`;
        }

        // Détecter vues standard (Extérieur/Intérieur/Configuration)
        const mosaicGrid = document.getElementById('mosaicGrid');
        if (mosaicGrid && mosaicGrid.classList.contains('exterior')) {
            viewType = 'vue_exterieur';
        } else if (mosaicGrid && mosaicGrid.classList.contains('interior')) {
            viewType = 'vue_interieur';
        } else if (mosaicGrid && mosaicGrid.classList.contains('configuration')) {
            viewType = 'configuration';
        }

        return `${viewType}_${idx + 1}.png`;
    });

    currentIndex = imageIndex;

    // Afficher l'image
    updateFullscreenImage();

    // Afficher la modal
    modal.classList.remove('hidden');

    // Bloquer le scroll du body
    document.body.style.overflow = 'hidden';
}

/**
 * Ferme le modal plein écran
 * @public
 */
export function closeFullscreen() {
    const modal = document.getElementById('fullscreenModal');
    modal.classList.add('hidden');

    // Restaurer le scroll du body
    document.body.style.overflow = '';
}

/**
 * Navigation vers l'image précédente en plein écran
 * @public
 */
export function fullscreenPrev() {
    if (currentImages.length === 0) return;

    currentIndex = (currentIndex - 1 + currentImages.length) % currentImages.length;
    updateFullscreenImage();
}

/**
 * Navigation vers l'image suivante en plein écran
 * @public
 */
export function fullscreenNext() {
    if (currentImages.length === 0) return;

    currentIndex = (currentIndex + 1) % currentImages.length;
    updateFullscreenImage();
}

/**
 * Met à jour l'affichage du modal (image + compteur + métadonnées)
 * @private
 */
function updateFullscreenImage() {
    const image = document.getElementById('fullscreenImage');
    const counter = document.getElementById('fullscreenCounter');
    const metadata = document.getElementById('fullscreenMetadata');
    const btnPrev = document.getElementById('fullscreenPrev');
    const btnNext = document.getElementById('fullscreenNext');

    if (!image || !counter || !metadata) return;

    // Mettre à jour l'image et le compteur
    image.src = currentImages[currentIndex];
    counter.textContent = `${currentIndex + 1} / ${currentImages.length}`;

    // Masquer les boutons de navigation si une seule image
    const isSingleImage = currentImages.length === 1;
    if (btnPrev) btnPrev.style.display = isSingleImage ? 'none' : '';
    if (btnNext) btnNext.style.display = isSingleImage ? 'none' : '';

    // Mettre à jour les métadonnées
    const meta = currentMetadata[currentIndex];
    if (meta && (meta.groupName || meta.cameraName || meta.cameraId)) {
        const lines = [
            ['Groupe:', meta.groupName],
            ['Caméra:', meta.cameraName],
            ['ID:', meta.cameraId]
        ].filter(([, value]) => value).map(([title, value]) => {
            const row = document.createElement('div');
            const strong = document.createElement('strong');
            strong.textContent = title;
            row.append(strong, document.createTextNode(` ${value}`));
            return row;
        });
        metadata.replaceChildren(...lines);
        metadata.style.display = 'block';
    } else {
        metadata.style.display = 'none';
    }
}

// ======================================
// Initialisation des event listeners
// ======================================

/**
 * US-044 : Télécharge l'image actuellement affichée dans le modal
 * @private
 */
async function downloadCurrentImage() {
    if (currentImages.length === 0 || currentIndex < 0 || currentIndex >= currentImages.length) {
        console.error('❌ Aucune image à télécharger');
        return;
    }

    const imageUrl = currentImages[currentIndex];
    const filename = currentFilenames[currentIndex] || `image_${currentIndex + 1}.png`;

    try {
        await downloadImage(imageUrl, filename);
    } catch (error) {
        console.error(`Erreur téléchargement depuis le modal :`, error);
    }
}

/**
 * Initialise les event listeners pour le plein écran
 * @public
 */
export function initFullscreen() {
    const btnClose = document.getElementById('fullscreenClose');
    const btnPrev = document.getElementById('fullscreenPrev');
    const btnNext = document.getElementById('fullscreenNext');
    const btnDownload = document.getElementById('fullscreenDownload');
    const backdrop = document.getElementById('fullscreenBackdrop');

    // Bouton fermer
    if (btnClose) {
        btnClose.addEventListener('click', closeFullscreen);
    }

    // Navigation prev/next
    if (btnPrev) {
        btnPrev.addEventListener('click', fullscreenPrev);
    }

    if (btnNext) {
        btnNext.addEventListener('click', fullscreenNext);
    }

    // US-044 : Bouton téléchargement
    if (btnDownload) {
        btnDownload.addEventListener('click', (e) => {
            e.stopPropagation();
            downloadCurrentImage();
        });
    }

    // Clic sur le backdrop pour fermer
    if (backdrop) {
        backdrop.addEventListener('click', closeFullscreen);
    }

    // Touches clavier : ESC pour fermer, flèches pour naviguer
    document.addEventListener('keydown', (e) => {
        const modal = document.getElementById('fullscreenModal');
        if (!modal.classList.contains('hidden')) {
            if (e.key === 'Escape') {
                closeFullscreen();
            } else if (e.key === 'ArrowLeft') {
                fullscreenPrev();
            } else if (e.key === 'ArrowRight') {
                fullscreenNext();
            }
        }
    });
}
