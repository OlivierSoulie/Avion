/**
 * @fileoverview Assemblage de la chaine `configuration` envoyee a Snapshot (ADR-001 section 2.4, amendements A5 et A7)
 * @module profile/profile-emit
 * @version 1.0
 * @description Fonctions pures. La chaine est assemblee en parcourant `configuration.order` : chaque entree produit
 *              son segment, que le parametre existe ou non dans la base. Le nom emis est la premiere entree de
 *              `parameter`. Les parties qui dependent du XML (peinture, decor) sont calculees par l'appelant.
 */

import { getDecorBaseNameForPosition } from './profile-views.js';

/**
 * @param {Object} control - Controle du profil
 * @returns {string} Nom emis : premiere entree de `parameter`
 */
export function getEmittedName(control) {
    return Array.isArray(control.parameter) ? control.parameter[0] : control.parameter;
}

/**
 * Valeur emise pour un controle : `fallback` si l'etat est vide ; sans `fallback`, valeur brute de l'etat
 * (y compris null ou undefined, qui s'ecrivent "null" ou "undefined" comme dans le 005)
 * @param {Object} control - Controle du profil
 * @param {*} value - Valeur de l'etat
 * @returns {*}
 */
export function getEmittedValue(control, value) {
    return control.fallback !== undefined ? value || control.fallback : value;
}

/**
 * Valeur du parametre de position : valeur imposee a l'interieur, sinon valeur issue du decor
 * @param {Object} scene - profile.scene
 * @param {string} viewType - Vue courante
 * @param {string} decorPositionValue - Nom de base du decor
 * @returns {string}
 */
export function resolvePositionValue(scene, viewType, decorPositionValue) {
    return viewType === 'interior' ? scene.position.interiorValue : decorPositionValue;
}

/**
 * @param {Object} backplate - profile.scene.backplate
 * @param {string} viewType - Vue courante
 * @param {string} decorPositionValue - Nom de base du decor
 * @returns {boolean} true si l'arriere-plan est actif (vue et decor de la regle `onWhen`, casse ignoree sur le decor)
 */
export function isBackplateOn(backplate, viewType, decorPositionValue) {
    const rule = backplate.onWhen;
    if (!rule || viewType !== rule.view) return false;
    const decor = String(decorPositionValue).toLowerCase();
    return rule.decors.some((d) => d.toLowerCase() === decor);
}

/**
 * Assemble la chaine `configuration` complete
 * @param {Object} profile - Profil valide
 * @param {Object} config - Etat de la configuration (cles de controles, viewType, registrationStyle)
 * @param {{paint: string, decor: {prefix: string, suffix: string, positionValue: string}}} parts - Parties calculees depuis le XML
 * @returns {string} Segments separes par "/"
 */
export function assembleConfigString(profile, config, parts) {
    const segments = profile.configuration.order.map((entry) => {
        if (entry === 'paint') return parts.paint;
        if (entry === 'decor') return `${parts.decor.prefix}.${parts.decor.suffix}`;
        if (entry === 'position') {
            const position = resolvePositionValue(profile.scene, config.viewType, parts.decor.positionValue);
            return `${profile.scene.position.parameter}.${position}`;
        }
        if (entry === 'registrationStyle') {
            return config.registrationStyle ? `${profile.registration.styleParameter}.${config.registrationStyle}` : null;
        }
        if (entry === 'backplate') {
            const backplate = profile.scene.backplate;
            const on = isBackplateOn(backplate, config.viewType, parts.decor.positionValue);
            return `${backplate.parameter}.${on ? backplate.on : backplate.off}`;
        }
        const control = profile.controls.find((c) => c.key === entry);
        if (!control) return null;
        return `${getEmittedName(control)}.${getEmittedValue(control, config[entry])}`;
    });
    return segments.filter(Boolean).join('/');
}

/**
 * Echappe une chaine pour l'inserer dans une expression reguliere
 * @param {string} text
 * @returns {string}
 */
function escapeRegExp(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Resout la valeur emise du decor selon le format de la base (V0.2, V0.3 a V0.9.1, V0.9.2 et suivants).
 * Reprend buildDecorConfig du 005 ; le nom du parametre vient du profil (`scene.decor.parameter`).
 * @param {string} decorName - Valeur du decor de l'etat
 * @param {Array<(string|null)>} symbols - Attributs `symbol` des valeurs du parametre de decor, ordre du XML (vide si absent)
 * @param {string} parameterName - Nom du parametre de decor
 * @returns {{prefix: string, suffix: string, positionValue: string}}
 */
export function resolveDecorConfig(decorName, symbols, parameterName) {
    const baseName = getDecorBaseNameForPosition(decorName);
    const prefix = parameterName;
    if (!Array.isArray(symbols) || symbols.length === 0) return { prefix, suffix: decorName, positionValue: baseName };

    const stripPrefix = new RegExp(`^${escapeRegExp(parameterName)}\\.`, 'i');
    const suffixes = symbols.map((s) => (s || '').replace(stripPrefix, ''));
    const firstValue = (symbols[0] || '').replace(stripPrefix, '');
    const startsWithBase = (suffix) => suffix.toLowerCase().startsWith(`${baseName.toLowerCase()}_`);

    if (/^[A-Za-z]+_[A-Za-z0-9]+_[\d\-_]+$/.test(firstValue)) {
        const match = suffixes.find(startsWithBase);
        return { prefix, suffix: match !== undefined ? match : firstValue, positionValue: baseName };
    }
    const exact = suffixes.find((s) => s.toLowerCase() === decorName.toLowerCase());
    if (exact !== undefined) return { prefix, suffix: exact, positionValue: baseName };
    const variant = suffixes.find(startsWithBase);
    if (variant !== undefined) return { prefix, suffix: variant, positionValue: baseName };
    if (!decorName || decorName.trim() === '') return { prefix, suffix: firstValue, positionValue: firstValue.split('_')[0] };
    return { prefix, suffix: `${decorName}_Ground`, positionValue: baseName };
}
