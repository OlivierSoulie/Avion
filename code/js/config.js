/**
 * @fileoverview Configuration globale et constantes TECHNIQUES uniquement
 * @module config
 * @version 2.0
 * @description Contient UNIQUEMENT les constantes techniques qui ne changent pas.
 *              Toutes les valeurs de configuration viennent du XML (source de vérité).
 */

// ======================================
// Configuration API
// ======================================

export const API_BASE_URL = "https://wr-daher.lumiscaphe.com";

export const IMAGE_WIDTH = 1920;
export const IMAGE_HEIGHT = 1080;

// ======================================
// Paramètres physiques (positionnement immatriculation)
// Ces valeurs sont des constantes physiques, pas des valeurs de config
// ======================================

export const CHAR_WIDTHS = {
    'W': 0.30,
    'M': 0.30,
    'I': 0.05,
    '1': 0.09,
    '-': 0.15,
    'DEFAULT': 0.20
};

export const SPACING = 0.05;

// ======================================
// Constantes UI
// ======================================

/**
 * Sélecteurs DOM des éléments non générés (identifiants du 005, ADR-001 section 2.11).
 * Les contrôles de paramètres sont générés depuis le profil et portent data-control="<clé>".
 */
export const SELECTORS = {
    CONTROLS_EXTERIOR: 'controls-exterior',
    CONTROLS_INTERIOR: 'controls-interior',
    SELECT_DATABASE: 'selectDatabase',
    INPUT_IMMAT: 'inputImmat',
    ERROR_IMMAT: 'errorImmat',
    BTN_SUBMIT_IMMAT: 'btnSubmitImmat',

    // Vues (attribut data-view)
    BTN_VIEW_EXTERIOR: 'btnViewExterior',
    BTN_VIEW_INTERIOR: 'btnViewInterior',
    BTN_VIEW_CONFIGURATION: 'btnViewConfiguration',
    BTN_VIEW_OVERVIEW: 'btnViewOverview',
    BTN_VIEW_PDF: 'btnViewPDF',

    // Actions
    ACTIONS_COMMON: 'actions-common',
    ACTIONS_INTERIOR: 'actions-interior',
    BTN_DOWNLOAD_JSON: 'btnDownloadJSON',
    BTN_BULK_DOWNLOAD: 'btnBulkDownload',
    BTN_CANCEL_SELECTION: 'btnCancelSelection',
    BTN_DOWNLOAD_SELECTED: 'btnDownloadSelected'
};

/**
 * Messages d'erreur standards
 */
export const ERROR_MESSAGES = {
    NO_PAYLOAD: 'Aucune configuration générée. Veuillez d\'abord générer un rendu.',
    CONFIG_NOT_FOUND: 'La configuration demandée n\'a pas été trouvée.',
    SERVER_ERROR: 'Erreur serveur. Veuillez réessayer plus tard.',
    TIMEOUT: 'La génération a pris trop de temps. Veuillez réessayer.',
    CONNECTION_ERROR: 'Impossible de contacter le serveur. Vérifiez votre connexion.',
    GENERAL_ERROR: 'Une erreur est survenue lors de la génération du rendu.',
    NO_DATABASE: 'Aucune base disponible',
    DATABASE_LOAD_ERROR: 'Impossible de charger les bases de données. Vérifiez votre connexion.',
    PRESTIGE_LOAD_ERROR: 'Erreur lors du chargement du réglage d\'ambiance',
    COLOR_ZONE_ERROR: 'Erreur lors de l\'initialisation des zones de couleurs'
};

/**
 * Messages de succès
 */
export const SUCCESS_MESSAGES = {
    RENDER_GENERATED: 'Rendu généré avec succès !',
    JSON_DOWNLOADED: 'JSON téléchargé avec succès !'
};

/**
 * Timeouts (en millisecondes)
 */
export const TIMEOUTS = {
    RENDER_DEBOUNCE: 300,
    ERROR_HIDE: 3000
};

/**
 * Codes HTTP
 */
export const HTTP_STATUS = {
    OK: 200,
    NOT_FOUND: 404,
    SERVER_ERROR: 500
};
