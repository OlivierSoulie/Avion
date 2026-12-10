/**
 * Database Analyzer : analyse générique du XML d'une base (ADR-001, section 2.13).
 *
 * L'outil décrit ce que la base contient, par sa structure, sans connaître aucun nom
 * (ni paramètre, ni groupe, ni caméra, ni signet, ni schéma) et sans profil.
 * Il sert aussi à décrire une base inconnue (rapport d'analyse du lot 2).
 *
 * Structure renvoyée :
 *   { id, name, analyzedAt, summary, cameraGroups, parameters, bookmarkGroups,
 *     products, defaultConfiguration }
 *
 * Les fonctions de calcul (describeValueShape, groupBookmarks, findSharedOptionSets,
 * parseConfigurationParts) sont pures : elles reçoivent des listes déjà extraites.
 * Seules les fonctions d'extraction (extract*) lisent le document XML.
 *
 * Utilisation :
 *   import { analyzeDatabaseStructure } from './api/database-analyzer.js';
 *   const structure = await analyzeDatabaseStructure(databaseId);
 */

const SEGMENT_SEPARATOR = '_';
const NUMERIC_SEGMENT = /^-?\d+(\.\d+)?$/;
const MAX_ALTERNATIVES = 3;
const MIN_FIRST_SEGMENT_FAMILY = 3;
const MIN_SHAPE_FAMILY = 2;
const OTHER_GROUP_PATTERN = 'Divers';

// ======================================
// Fonctions pures
// ======================================

/**
 * Indique si un segment est numérique (entier ou décimal, signe admis)
 * @param {string} segment
 * @returns {boolean}
 */
function isNumericSegment(segment) {
    return NUMERIC_SEGMENT.test(segment);
}

/**
 * Décrit une position (un segment) commune à tous les libellés
 * @param {string[]} segments - Valeurs prises par la position, une par libellé
 * @returns {string} littéral commun, {n}, {A|B} ou {texte}
 */
function describeSegmentPosition(segments) {
    const distinct = [...new Set(segments)];
    if (distinct.length === 1) return distinct[0];
    if (segments.every(isNumericSegment)) return '{n}';
    if (distinct.length <= MAX_ALTERNATIVES && distinct.length < segments.length) {
        return `{${distinct.join('|')}}`;
    }
    return '{texte}';
}

/**
 * Calcule la forme de valeur d'une liste de libellés (découpés sur « _ »)
 * @param {string[]} labels - Libellés des options d'un paramètre
 * @returns {{shape: string|null, minSegments: number, maxSegments: number}}
 */
export function describeValueShape(labels) {
    try {
        if (!Array.isArray(labels) || labels.length === 0) {
            return { shape: null, minSegments: 0, maxSegments: 0 };
        }
        const split = labels.map(label => String(label).split(SEGMENT_SEPARATOR));
        const counts = split.map(segments => segments.length);
        const minSegments = Math.min(...counts);
        const maxSegments = Math.max(...counts);
        if (minSegments !== maxSegments) {
            return { shape: '{texte}', minSegments, maxSegments };
        }
        const positions = split[0].map((_, index) => describeSegmentPosition(split.map(s => s[index])));
        return { shape: positions.join(SEGMENT_SEPARATOR), minSegments, maxSegments };
    } catch (error) {
        console.error('[ERROR] describeValueShape:', error.message);
        return { shape: null, minSegments: 0, maxSegments: 0 };
    }
}

/**
 * Découpe la valeur d'une configuration « Paramètre.Valeur/Paramètre.Valeur »
 * @param {string|null} value
 * @returns {{parameter: string, value: string|null}[]}
 */
export function parseConfigurationParts(value) {
    try {
        if (typeof value !== 'string' || value === '') return [];
        return value.split('/').filter(part => part !== '').map(part => {
            const dot = part.indexOf('.');
            if (dot === -1) return { parameter: part, value: null };
            return { parameter: part.slice(0, dot), value: part.slice(dot + 1) };
        });
    } catch (error) {
        console.error('[ERROR] parseConfigurationParts:', error.message);
        return [];
    }
}

/**
 * Clé d'un jeu d'options : libellés triés (les symboles portent le nom du paramètre)
 * @param {{label: string}[]} options
 * @returns {string}
 */
function optionSetKey(options) {
    return JSON.stringify(options.map(option => option.label).sort());
}

/**
 * Pour chaque paramètre, liste les autres paramètres au jeu d'options identique
 * @param {{label: string, options: {label: string}[]}[]} parameters
 * @returns {Object<string, string[]>} libellé du paramètre vers la liste (vide si aucun)
 */
export function findSharedOptionSets(parameters) {
    try {
        const result = {};
        const byKey = new Map();
        const list = Array.isArray(parameters) ? parameters : [];
        list.forEach(param => {
            result[param.label] = [];
            if (!param.options || param.options.length === 0) return;
            const key = optionSetKey(param.options);
            if (!byKey.has(key)) byKey.set(key, []);
            byKey.get(key).push(param.label);
        });
        byKey.forEach(labels => {
            labels.forEach(label => {
                result[label] = labels.filter(other => other !== label);
            });
        });
        return result;
    } catch (error) {
        console.error('[ERROR] findSharedOptionSets:', error.message);
        return {};
    }
}

/**
 * Forme d'un signet : premier segment remplacé par {nom}, segments numériques par {n}
 * @param {string[]} segments
 * @returns {string}
 */
function bookmarkShape(segments) {
    return segments.map((segment, index) => {
        if (index === 0) return '{nom}';
        return isNumericSegment(segment) ? '{n}' : segment;
    }).join(SEGMENT_SEPARATOR);
}

/**
 * Plus long préfixe commun, par segments, en laissant au moins un segment libre
 * @param {string[][]} segmentLists
 * @returns {string[]}
 */
function commonSegmentPrefix(segmentLists) {
    const limit = Math.min(...segmentLists.map(s => s.length)) - 1;
    const prefix = [];
    for (let i = 0; i < limit; i++) {
        const candidate = segmentLists[0][i];
        if (!segmentLists.every(s => s[i] === candidate)) break;
        prefix.push(candidate);
    }
    return prefix;
}

/**
 * Paramètres fixés par tous les signets d'un groupe (dans l'ordre du premier signet)
 * @param {{label: string, value: string}[]} bookmarks
 * @returns {string[]}
 */
function parametersFixedByAll(bookmarks) {
    const lists = bookmarks.map(b => parseConfigurationParts(b.value).map(p => p.parameter));
    if (lists.length === 0) return [];
    return lists[0].filter(name => lists.every(list => list.includes(name)));
}

/**
 * Construit la description d'un groupe de signets
 * @param {string} pattern
 * @param {{label: string, value: string}[]} bookmarks
 * @returns {{pattern: string, count: number, labels: string[], parameters: string[]}}
 */
function buildBookmarkGroup(pattern, bookmarks) {
    return {
        pattern,
        count: bookmarks.length,
        labels: bookmarks.map(b => b.label),
        parameters: parametersFixedByAll(bookmarks)
    };
}

/**
 * Répartit des éléments par clé, dans l'ordre d'apparition
 * @param {Object[]} items
 * @param {function(Object): string} keyOf
 * @returns {Map<string, Object[]>}
 */
function bucketBy(items, keyOf) {
    const buckets = new Map();
    items.forEach(item => {
        const key = keyOf(item);
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key).push(item);
    });
    return buckets;
}

/**
 * Passe 1 : signets de même premier segment (famille d'au moins trois signets)
 * @param {{bookmark: Object, segments: string[]}[]} entries
 * @returns {{groups: Object[], rest: Object[]}}
 */
function groupByFirstSegment(entries) {
    const groups = [];
    const rest = [];
    bucketBy(entries, e => e.segments[0]).forEach(family => {
        if (family.length < MIN_FIRST_SEGMENT_FAMILY) {
            rest.push(...family);
            return;
        }
        const prefix = commonSegmentPrefix(family.map(e => e.segments));
        const pattern = `${prefix.join(SEGMENT_SEPARATOR)}${SEGMENT_SEPARATOR}{nom}`;
        groups.push(buildBookmarkGroup(pattern, family.map(e => e.bookmark)));
    });
    return { groups, rest };
}

/**
 * Passe 2 : signets de même forme (au moins deux signets)
 * @param {{bookmark: Object, segments: string[]}[]} entries
 * @returns {{groups: Object[], rest: Object[]}}
 */
function groupByShape(entries) {
    const groups = [];
    const rest = [];
    bucketBy(entries, e => bookmarkShape(e.segments)).forEach((family, shape) => {
        if (family.length < MIN_SHAPE_FAMILY) {
            rest.push(...family);
            return;
        }
        groups.push(buildBookmarkGroup(shape, family.map(e => e.bookmark)));
    });
    return { groups, rest };
}

/**
 * Regroupe les signets en trois passes : premier segment commun, forme commune, Divers
 * @param {{label: string, value: string}[]} bookmarks
 * @returns {{pattern: string, count: number, labels: string[], parameters: string[]}[]}
 */
export function groupBookmarks(bookmarks) {
    try {
        const list = Array.isArray(bookmarks) ? bookmarks : [];
        const entries = list.map(bookmark => ({
            bookmark,
            segments: bookmark.label.split(SEGMENT_SEPARATOR)
        }));
        // Un libellé d'un seul segment n'a ni préfixe ni forme à partager : Divers.
        const multi = entries.filter(e => e.segments.length > 1);
        const single = entries.filter(e => e.segments.length === 1);
        const first = groupByFirstSegment(multi);
        const second = groupByShape(first.rest);
        const groups = [...first.groups, ...second.groups];
        const others = [...second.rest, ...single];
        if (others.length > 0) {
            groups.push(buildBookmarkGroup(OTHER_GROUP_PATTERN, others.map(e => e.bookmark)));
        }
        return groups;
    } catch (error) {
        console.error('[ERROR] groupBookmarks:', error.message);
        return [];
    }
}

// ======================================
// Extraction du XML
// ======================================

/**
 * Lit les groupes de caméras, dans l'ordre du XML
 * @param {Document} xmlDoc
 * @returns {{id: string, name: string, cameraCount: number, cameras: {name: string, id: string}[]}[]}
 */
export function extractCameraGroups(xmlDoc) {
    const result = [];
    xmlDoc.querySelectorAll('Group').forEach(group => {
        const cameras = [];
        group.querySelectorAll('Camera').forEach(cam => {
            cameras.push({ name: cam.getAttribute('name'), id: cam.getAttribute('id') });
        });
        result.push({
            id: group.getAttribute('id'),
            name: group.getAttribute('name'),
            cameraCount: cameras.length,
            cameras
        });
    });
    return result;
}

/**
 * Lit les paramètres et leurs options, dans l'ordre du XML
 * @param {Document} xmlDoc
 * @returns {{label: string, options: {label: string, symbol: string}[]}[]}
 */
export function extractParameters(xmlDoc) {
    const result = [];
    xmlDoc.querySelectorAll('Parameter').forEach(param => {
        const options = [];
        param.querySelectorAll('Value').forEach(val => {
            options.push({ label: val.getAttribute('label'), symbol: val.getAttribute('symbol') });
        });
        result.push({ label: param.getAttribute('label'), options });
    });
    return result;
}

/**
 * Lit les signets de configuration
 * @param {Document} xmlDoc
 * @returns {{label: string, value: string}[]}
 */
export function extractBookmarks(xmlDoc) {
    const result = [];
    xmlDoc.querySelectorAll('ConfigurationBookmark').forEach(b => {
        result.push({ label: b.getAttribute('label'), value: b.getAttribute('value') || '' });
    });
    return result;
}

/**
 * Lit les produits (libellé, identifiant)
 * @param {Document} xmlDoc
 * @returns {{label: string, id: string}[]}
 */
export function extractProducts(xmlDoc) {
    const result = [];
    xmlDoc.querySelectorAll('Product').forEach(p => {
        result.push({ label: p.getAttribute('label'), id: p.getAttribute('id') });
    });
    return result;
}

/**
 * Lit la valeur de la configuration par défaut (élément <Default>)
 * @param {Document} xmlDoc
 * @returns {string}
 */
export function extractDefaultValue(xmlDoc) {
    const def = xmlDoc.querySelector('Default');
    return def ? (def.getAttribute('value') || '') : '';
}

// ======================================
// Assemblage
// ======================================

/**
 * Complète les paramètres : forme de valeur et paramètres au même jeu d'options
 * @param {{label: string, options: Object[]}[]} rawParameters
 * @returns {Object[]}
 */
function buildParameters(rawParameters) {
    const shared = findSharedOptionSets(rawParameters);
    return rawParameters.map(param => ({
        label: param.label,
        optionCount: param.options.length,
        options: param.options,
        valueShape: describeValueShape(param.options.map(o => o.label)),
        sharedWith: shared[param.label] || []
    }));
}

/**
 * Chiffres du résumé
 * @param {Object} parts - cameraGroups, parameters, bookmarks, products
 * @returns {Object}
 */
function buildSummary({ cameraGroups, parameters, bookmarks, products }) {
    return {
        groupCount: cameraGroups.length,
        cameraCount: cameraGroups.reduce((total, g) => total + g.cameraCount, 0),
        parameterCount: parameters.length,
        bookmarkCount: bookmarks.length,
        productCount: products.length
    };
}

/**
 * Analyse un document XML de base déjà chargé
 * `name` : attribut `name` de la racine du XML, instable, affichage seul (ne jamais identifier la base ni nommer un fichier)
 * @param {Document} xmlDoc
 * @param {string} databaseId
 * @returns {Object} Structure de la section 2.13
 */
export function analyzeXmlDocument(xmlDoc, databaseId) {
    const cameraGroups = extractCameraGroups(xmlDoc);
    const parameters = buildParameters(extractParameters(xmlDoc));
    const bookmarks = extractBookmarks(xmlDoc);
    const products = extractProducts(xmlDoc);
    const root = xmlDoc.documentElement;
    return {
        id: databaseId,
        name: root ? root.getAttribute('name') : null,
        analyzedAt: new Date().toISOString(),
        summary: buildSummary({ cameraGroups, parameters, bookmarks, products }),
        cameraGroups,
        parameters,
        bookmarkGroups: groupBookmarks(bookmarks),
        products,
        defaultConfiguration: parseConfigurationParts(extractDefaultValue(xmlDoc))
    };
}

/**
 * Analyse complète de la structure d'une base de données
 * @param {string} databaseId - ID de la base à analyser
 * @returns {Promise<Object>} Structure de la base
 */
export async function analyzeDatabaseStructure(databaseId) {
    try {
        // Import différé : xml-parser.js dépend du navigateur, les fonctions pures
        // de ce module doivent rester importables sous Node pour les tests.
        const { getDatabaseXML } = await import('./xml-parser.js');
        const xmlDoc = await getDatabaseXML(databaseId);
        return analyzeXmlDocument(xmlDoc, databaseId);
    } catch (error) {
        console.error('[ERROR] analyzeDatabaseStructure:', error.message);
        throw error;
    }
}

/**
 * Exporte la structure complète en JSON
 * @param {Object} structure - Structure analysée
 * @param {string} filename - Nom du fichier (optionnel)
 */
export function exportStructureAsJSON(structure, filename = 'database-schema.json') {
    const jsonString = JSON.stringify(structure, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
}
