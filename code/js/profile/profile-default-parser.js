/**
 * @fileoverview Parseur de la balise <Default> (remplace config-parser.js du 005)
 * @module profile/profile-default-parser
 * @version 1.0
 * @description Associe chaque partie "Parametre.Valeur" de la chaine par defaut a la cle d'etat dont une variante
 *              de `parameter` correspond (ADR-001 section 2.11). Fonction pure : le profil est passe en argument.
 */

import { log } from '../logger.js';

/**
 * Liste les paires (nom de parametre, fonction d'ecriture) pour un profil
 * @param {Object} profile - Profil valide
 * @returns {Array<{name: string, write: function(Object, string): void}>}
 */
function buildReaders(profile) {
    const readers = [];
    const add = (name, write) => {
        if (typeof name === 'string') readers.push({ name, write });
    };
    if (profile.paint) add(profile.paint.parameter, (out, v) => { out.paintScheme = v; });
    if (profile.interiorPreset && profile.interiorPreset.parameter) {
        // Le nom du reglage est la partie avant le premier "_" (reprise de config-parser.js du 005)
        add(profile.interiorPreset.parameter, (out, v) => { out[profile.interiorPreset.key] = v.split('_')[0]; });
    }
    const scene = profile.scene || {};
    if (scene.position) add(scene.position.parameter, (out, v) => { out.decor = v; });
    if (scene.decor) add(scene.decor.parameter, (out, v) => { out.decor = v.split('_')[0]; });
    (profile.controls || []).forEach((control) => {
        const variants = Array.isArray(control.parameter) ? control.parameter : [control.parameter];
        variants.forEach((name) => add(name, (out, v) => { out[control.key] = v; }));
    });
    return readers;
}

/**
 * Parse une chaine <Default> : "Parametre.Valeur/Parametre.Valeur/..."
 * Les parties inconnues du profil sont ignorees. Une partie plus tardive ecrase une plus ancienne de meme cle
 * (le 005 range `Position` et `Decor` dans la meme cle, la derniere partie gagne).
 * @param {Object} profile - Profil valide
 * @param {string} configString - Valeur de la balise <Default>
 * @returns {Object} Cles d'etat lues (controles, paintScheme, decor, cle du reglage d'ambiance)
 */
export function parseDefaultConfigString(profile, configString) {
    try {
        const result = {};
        if (!profile || typeof configString !== 'string') return result;
        const readers = buildReaders(profile);
        configString.split('/').forEach((part) => {
            const reader = readers.find((r) => part.startsWith(`${r.name}.`));
            if (reader) reader.write(result, part.slice(reader.name.length + 1));
        });
        return result;
    } catch (error) {
        log.error('profile-default-parser : parseDefaultConfigString', error.message);
        return {};
    }
}
