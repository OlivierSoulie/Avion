/**
 * @fileoverview Fenêtre « Documentation XML » : affiche la structure générique d'une base
 * @module ui/config-schema-modal
 * @version 2.0
 *
 * Lit la structure renvoyée par api/database-analyzer.js (ADR-001, section 2.13) :
 *   { id, name, analyzedAt, summary, cameraGroups, parameters, bookmarkGroups,
 *     products, defaultConfiguration }
 * Aucun nom de base, de paramètre, de groupe, de caméra ou de signet n'est écrit ici.
 *
 * Les fonctions de rendu (render*, escapeHtml, groupParametersBySharedOptions) sont pures :
 * elles reçoivent des données et renvoient du HTML (chaîne). Les imports du navigateur
 * (api, loader) sont différés dans les fonctions DOM pour que le module reste importable
 * sous Node (tests unitaires).
 */

import { API_BASE_URL } from '../config.js';

// Structure actuelle (partagée avec utils/json-export.js et app.js)
export let currentDatabaseStructure = null;

const SECTION_IDS = ['configSummary', 'configCameraGroups', 'configParameters',
    'configBookmarks', 'configProducts', 'configDefault'];
const ALL_SCHEMAS_FILE = 'all-databases-schema.json';

// ======================================
// Fonctions pures de rendu
// ======================================

/**
 * Échappe une valeur pour l'insérer dans du HTML (texte ou attribut)
 * @param {*} value
 * @returns {string}
 */
export function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/**
 * Message vide ou d'erreur d'une section
 * @param {string} text
 * @param {string} [kind] - 'empty' ou 'error'
 * @returns {string}
 */
export function renderNotice(text, kind = 'empty') {
    return `<p class="config-notice config-notice-${escapeHtml(kind)}">${escapeHtml(text)}</p>`;
}

/**
 * URL du XML d'une base
 * @param {string} databaseId
 * @returns {string}
 */
export function buildXmlUrl(databaseId) {
    return `${API_BASE_URL}/Database?databaseId=${encodeURIComponent(databaseId)}`;
}

/**
 * Nom et identifiant de la base, côte à côte (le nom renvoyé par le serveur n'est pas stable)
 * @param {{id: string, name: string}} structure
 * @returns {{name: string, idHtml: string}}
 */
export function renderDatabaseIdentity(structure) {
    const name = structure && structure.name ? String(structure.name) : '-';
    if (!structure || !structure.id) return { name, idHtml: '-' };
    const id = escapeHtml(structure.id);
    const idHtml = `<a href="${escapeHtml(buildXmlUrl(structure.id))}" target="_blank" rel="noopener noreferrer" class="db-id-link">${id}</a>`;
    return { name, idHtml };
}

/**
 * Libellé de date en français, tiret si absente ou invalide
 * @param {string} isoDate
 * @returns {string}
 */
export function formatAnalyzedAt(isoDate) {
    if (!isoDate) return '-';
    const date = new Date(isoDate);
    return Number.isNaN(date.getTime()) ? '-' : date.toLocaleString('fr-FR');
}

/**
 * Résumé chiffré (groupes, caméras, paramètres, signets, produits)
 * @param {Object} summary
 * @returns {string}
 */
export function renderSummary(summary) {
    if (!summary) return renderNotice('Aucun résumé');
    const items = [
        ['Groupes de caméras', summary.groupCount],
        ['Caméras', summary.cameraCount],
        ['Paramètres', summary.parameterCount],
        ['Signets', summary.bookmarkCount],
        ['Produits', summary.productCount]
    ];
    return items.map(([label, count]) => `
        <div class="config-summary-item">
            <span class="config-summary-count">${escapeHtml(count ?? 0)}</span>
            <span class="config-summary-label">${label}</span>
        </div>`).join('');
}

/**
 * Une caméra : nom et identifiant
 * @param {{name: string, id: string}} camera
 * @returns {string}
 */
function renderCamera(camera) {
    return `<li><span class="cam-name">${escapeHtml(camera.name)}</span><span class="cam-id">${escapeHtml(camera.id)}</span></li>`;
}

/**
 * Un groupe de caméras avec ses caméras
 * @param {Object} group
 * @returns {string}
 */
function renderCameraGroup(group) {
    const cameras = Array.isArray(group.cameras) ? group.cameras : [];
    const list = cameras.length > 0 ? `<ul class="cameras-list">${cameras.map(renderCamera).join('')}</ul>` : '';
    return `
        <div class="config-camera-group">
            <h4>${escapeHtml(group.name)}</h4>
            <div class="pattern">Identifiant : ${escapeHtml(group.id)}</div>
            <div class="count">${escapeHtml(group.cameraCount ?? cameras.length)} caméra(s)</div>
            ${list}
        </div>`;
}

/**
 * Groupes de caméras, dans l'ordre du XML
 * @param {Object[]} cameraGroups
 * @returns {string}
 */
export function renderCameraGroups(cameraGroups) {
    if (!Array.isArray(cameraGroups) || cameraGroups.length === 0) return renderNotice('Aucun groupe de caméras');
    return cameraGroups.map(renderCameraGroup).join('');
}

/**
 * Regroupe les paramètres qui partagent exactement le même jeu d'options (champ sharedWith),
 * dans l'ordre du XML : un groupe par jeu d'options, ou un paramètre seul.
 * @param {Object[]} parameters
 * @returns {{names: string[], parameter: Object}[]} parameter = premier paramètre du groupe
 */
export function groupParametersBySharedOptions(parameters) {
    if (!Array.isArray(parameters)) return [];
    const done = new Set();
    const groups = [];
    parameters.forEach(param => {
        if (done.has(param.label)) return;
        const shared = Array.isArray(param.sharedWith) ? param.sharedWith : [];
        const names = [param.label, ...shared.filter(other => !done.has(other))];
        names.forEach(name => done.add(name));
        groups.push({ names, parameter: param });
    });
    return groups;
}

/**
 * Forme de valeur d'un paramètre
 * @param {{shape: string|null, minSegments: number, maxSegments: number}} valueShape
 * @returns {string}
 */
export function formatValueShape(valueShape) {
    if (!valueShape || !valueShape.shape) return 'Forme : sans objet';
    const span = valueShape.minSegments === valueShape.maxSegments
        ? `${valueShape.minSegments} segment(s)`
        : `${valueShape.minSegments} à ${valueShape.maxSegments} segments`;
    return `Forme : ${valueShape.shape} (${span})`;
}

/**
 * Une option : libellé, symbole en infobulle
 * @param {{label: string, symbol: string}} option
 * @returns {string}
 */
function renderOption(option) {
    return `<div class="config-option-item" title="${escapeHtml(option.symbol)}">${escapeHtml(option.label)}</div>`;
}

/**
 * Un groupe de paramètres au même jeu d'options
 * @param {{names: string[], parameter: Object}} group
 * @returns {string}
 */
function renderParameterGroup(group) {
    const param = group.parameter;
    const options = Array.isArray(param.options) ? param.options : [];
    const names = group.names.map(escapeHtml).join('<br>');
    const sharedNote = group.names.length > 1
        ? `<div class="config-parameter-description">Jeu d'options partagé par ${group.names.length} paramètres</div>`
        : '';
    return `
        <div class="config-parameter-item">
            <div class="config-parameter-header">
                <span class="config-parameter-name">${names}</span>
                <span class="config-parameter-count">${escapeHtml(options.length)} option(s)</span>
            </div>
            <div class="config-parameter-pattern">${escapeHtml(formatValueShape(param.valueShape))}</div>
            ${sharedNote}
            <div class="config-parameter-options">${options.map(renderOption).join('')}</div>
        </div>`;
}

/**
 * Paramètres (les jeux d'options partagés sont regroupés)
 * @param {Object[]} parameters
 * @returns {string}
 */
export function renderParameters(parameters) {
    const groups = groupParametersBySharedOptions(parameters);
    if (groups.length === 0) return renderNotice('Aucun paramètre');
    return groups.map(renderParameterGroup).join('');
}

/**
 * Un groupe de signets
 * @param {{pattern: string, count: number, labels: string[], parameters: string[]}} group
 * @returns {string}
 */
function renderBookmarkGroup(group) {
    const labels = Array.isArray(group.labels) ? group.labels : [];
    const params = Array.isArray(group.parameters) ? group.parameters : [];
    const fixed = params.length > 0
        ? `<div class="config-parameter-description">Paramètres fixés par tous les signets : ${params.map(escapeHtml).join(', ')}</div>`
        : '';
    return `
        <div class="config-parameter-item">
            <div class="config-parameter-header">
                <span class="config-parameter-name">${escapeHtml(group.pattern)}</span>
                <span class="config-parameter-count">${escapeHtml(group.count ?? labels.length)} signet(s)</span>
            </div>
            ${fixed}
            <div class="config-parameter-options">${labels.map(label => `<div class="config-option-item" title="${escapeHtml(label)}">${escapeHtml(label)}</div>`).join('')}</div>
        </div>`;
}

/**
 * Groupes de signets
 * @param {Object[]} bookmarkGroups
 * @returns {string}
 */
export function renderBookmarkGroups(bookmarkGroups) {
    if (!Array.isArray(bookmarkGroups) || bookmarkGroups.length === 0) return renderNotice('Aucun signet');
    return bookmarkGroups.map(renderBookmarkGroup).join('');
}

/**
 * Produits (libellé, identifiant)
 * @param {{label: string, id: string}[]} products
 * @returns {string}
 */
export function renderProducts(products) {
    if (!Array.isArray(products) || products.length === 0) return renderNotice('Aucun produit');
    return products.map(product => `
        <div class="config-product-item">
            <div>${escapeHtml(product.label)}</div>
            <div class="config-product-id">${escapeHtml(product.id)}</div>
        </div>`).join('');
}

/**
 * Configuration par défaut : une ligne Paramètre = Valeur par partie
 * @param {{parameter: string, value: string|null}[]} parts
 * @returns {string}
 */
export function renderDefaultConfiguration(parts) {
    if (!Array.isArray(parts) || parts.length === 0) return renderNotice('Aucune configuration par défaut');
    return parts.map(part => `
        <div class="config-default-item">
            <span class="config-default-name">${escapeHtml(part.parameter)}</span>
            <span class="config-default-value">${escapeHtml(part.value ?? '-')}</span>
        </div>`).join('');
}

/**
 * Contenu HTML de chaque section, par identifiant de conteneur
 * @param {Object} structure
 * @returns {Object<string, string>}
 */
export function renderStructureSections(structure) {
    return {
        configSummary: renderSummary(structure.summary),
        configCameraGroups: renderCameraGroups(structure.cameraGroups),
        configParameters: renderParameters(structure.parameters),
        configBookmarks: renderBookmarkGroups(structure.bookmarkGroups),
        configProducts: renderProducts(structure.products),
        configDefault: renderDefaultConfiguration(structure.defaultConfiguration)
    };
}

/**
 * Nom du fichier d'export d'une base : l'identifiant suivi de "-schema.json" (le `name` du XML est instable)
 * @param {{id: string, name: string}} structure
 * @returns {string}
 */
export function buildSchemaFileName(structure) {
    return structure && structure.id ? `${structure.id}-schema.json` : 'database-schema.json';
}

/**
 * Enveloppe de l'export de toutes les bases
 * @param {Object[]} structures
 * @param {string} generatedAt - date ISO
 * @returns {{generatedAt: string, databaseVersions: Object[]}}
 */
export function buildAllSchemasExport(structures, generatedAt) {
    return { generatedAt, databaseVersions: structures };
}

// ======================================
// Chargement (réseau) : un XML par identifiant (DF-16 : getDatabaseXML ignore l'id)
// ======================================

/**
 * Télécharge et lit le XML d'une base par son identifiant
 * @param {string} databaseId
 * @returns {Promise<Document>}
 */
async function fetchDatabaseDocument(databaseId) {
    const response = await fetch(buildXmlUrl(databaseId));
    if (!response.ok) throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    const xmlDoc = new DOMParser().parseFromString(await response.text(), 'text/xml');
    if (xmlDoc.querySelector('parsererror')) throw new Error('Erreur de parsing XML');
    return xmlDoc;
}

/**
 * Analyse une base par son identifiant (XML propre à cet identifiant)
 * @param {string} databaseId
 * @returns {Promise<Object>}
 */
export async function analyzeDatabaseById(databaseId) {
    const { analyzeXmlDocument } = await import('../api/database-analyzer.js');
    return analyzeXmlDocument(await fetchDatabaseDocument(databaseId), databaseId);
}

// ======================================
// Fonctions DOM
// ======================================

/**
 * Remplit un conteneur
 * @param {string} id
 * @param {string} html
 */
function setSectionHtml(id, html) {
    const el = document.getElementById(id);
    if (el) el.innerHTML = html;
}

/**
 * Remplit toutes les sections avec le même message
 * @param {string} html
 */
function setAllSections(html) {
    SECTION_IDS.forEach(id => setSectionHtml(id, html));
}

/**
 * Affiche nom, identifiant et date d'analyse
 * @param {Object} structure
 */
function renderIdentityFields(structure) {
    const { name, idHtml } = renderDatabaseIdentity(structure);
    const nameEl = document.getElementById('configDbName');
    const idEl = document.getElementById('configDbId');
    const dateEl = document.getElementById('configAnalyzedAt');
    if (nameEl) nameEl.textContent = name;
    if (idEl) idEl.innerHTML = idHtml;
    if (dateEl) dateEl.textContent = formatAnalyzedAt(structure.analyzedAt);
}

/**
 * Affiche la structure de la base dans la fenêtre
 * @param {Object} structure - Structure renvoyée par l'analyseur
 */
export function renderDatabaseStructure(structure) {
    if (!structure) {
        console.error('[ERROR] Structure de base invalide');
        return;
    }
    renderIdentityFields(structure);
    const sections = renderStructureSections(structure);
    Object.entries(sections).forEach(([id, html]) => setSectionHtml(id, html));
}

/**
 * Ouvre la fenêtre, analyse la base courante et affiche sa structure
 */
export async function openConfigSchemaModal() {
    const modal = document.getElementById('configSchemaModal');
    if (!modal) return;
    modal.classList.remove('hidden');
    try {
        setAllSections(renderNotice('Chargement...'));
        const { getDatabaseId } = await import('../api/index.js');
        currentDatabaseStructure = await analyzeDatabaseById(getDatabaseId());
        // Le nom du XML alterne selon l'unité de rendu : on garde celui de la liste des bases.
        const listedName = document.getElementById('selectDatabase')?.selectedOptions[0]?.text;
        if (listedName) currentDatabaseStructure.name = listedName;
        renderDatabaseStructure(currentDatabaseStructure);
    } catch (error) {
        console.error('[ERROR] Analyse de la base:', error.message);
        setAllSections(renderNotice(`Erreur : ${error.message}`, 'error'));
    }
}

/**
 * Ferme la fenêtre
 */
export function closeConfigSchemaModal() {
    const modal = document.getElementById('configSchemaModal');
    if (modal) modal.classList.add('hidden');
}

/**
 * Télécharge un objet en JSON
 * @param {Object} data
 * @param {string} filename
 */
async function downloadJson(data, filename) {
    const { exportStructureAsJSON } = await import('../api/database-analyzer.js');
    exportStructureAsJSON(data, filename);
}

/**
 * Exporte la base courante (structure générique)
 */
export async function exportCurrentDatabaseSchema() {
    const { showSuccessToast, showError } = await import('./loader.js');
    if (!currentDatabaseStructure) {
        showError('Aucune base analysée');
        return;
    }
    await downloadJson(currentDatabaseStructure, buildSchemaFileName(currentDatabaseStructure));
    showSuccessToast('Schéma exporté !');
}

/**
 * Analyse chaque base de la liste, une à une (XML propre à chaque identifiant)
 * @param {{id: string, name: string}[]} databases
 * @param {function(number, number): void} onProgress
 * @returns {Promise<Object[]>}
 */
async function analyzeEachDatabase(databases, onProgress) {
    const structures = [];
    for (let i = 0; i < databases.length; i++) {
        onProgress(i + 1, databases.length);
        const structure = await analyzeDatabaseById(databases[i].id);
        structure.name = databases[i].name || structure.name;
        structures.push(structure);
    }
    return structures;
}

/**
 * Exporte toutes les bases en un seul fichier JSON
 */
export async function exportAllDatabaseSchemas() {
    const { showSuccessToast, showError } = await import('./loader.js');
    const btn = document.getElementById('exportAllSchemasBtn');
    const originalText = btn ? btn.textContent : '';
    try {
        const { fetchDatabases } = await import('../api/index.js');
        const databases = await fetchDatabases();
        if (btn) btn.disabled = true;
        const structures = await analyzeEachDatabase(databases, (index, total) => {
            if (btn) btn.textContent = `Analyse ${index}/${total}...`;
        });
        await downloadJson(buildAllSchemasExport(structures, new Date().toISOString()), ALL_SCHEMAS_FILE);
        showSuccessToast(`${databases.length} bases exportées !`);
    } catch (error) {
        console.error('[ERROR] Export des bases:', error.message);
        showError(`Erreur export: ${error.message}`);
    } finally {
        if (btn) {
            btn.textContent = originalText;
            btn.disabled = false;
        }
    }
}

/**
 * Branche un écouteur de clic sur un élément s'il existe
 * @param {string} id
 * @param {function(): void} handler
 */
function onClick(id, handler) {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', handler);
}

/**
 * Initialise les écouteurs de la fenêtre
 */
export function initConfigSchemaModal() {
    onClick('configSchemaBtn', openConfigSchemaModal);
    onClick('configSchemaClose', closeConfigSchemaModal);
    onClick('closeConfigSchemaBtn', closeConfigSchemaModal);
    onClick('configSchemaBackdrop', closeConfigSchemaModal);
    onClick('exportCurrentSchemaBtn', exportCurrentDatabaseSchema);
    onClick('exportAllSchemasBtn', exportAllDatabaseSchemas);
}
