/**
 * @fileoverview Modele des controles : fonctions pures sur le profil (ADR-001 sections 2.4, 2.6 et 2.11)
 * @module ui/controls/control-model
 * @version 1.0
 * @description Aucun acces au DOM. Decide quels blocs construire, avec quels identifiants, quelles valeurs de bascule
 *              et quels liens appliquer. Le DOM est produit par control-markup.js puis control-dom.js.
 */

/** Conteneurs de l'interface (identifiants du 005, non generes) */
export const ROOT_IDS = {
    exterior: 'controls-exterior',
    interior: 'controls-interior',
    commonActions: 'actions-common',
    interiorActions: 'actions-interior'
};

/**
 * @param {string} key - Cle de controle ou de zone
 * @returns {string} Cle avec majuscule initiale (suffixe des identifiants)
 */
export function capitalize(key) {
    const text = String(key);
    return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * @param {string} key - Cle de controle ou de zone
 * @returns {string} Identifiant du select (selectVersion, selectZoneA, ...)
 */
export function selectId(key) {
    return `select${capitalize(key)}`;
}

/**
 * @param {string} key - Cle de controle ou de zone
 * @returns {string} Identifiant du champ de recherche d'une zone
 */
export function searchId(key) {
    return `search${capitalize(key)}`;
}

/**
 * @param {string} key - Cle de controle
 * @param {string} side - "off" ou "on"
 * @returns {string} Identifiant d'un bouton de bascule
 */
export function toggleButtonId(key, side) {
    return `btn${capitalize(key)}${capitalize(side)}`;
}

/**
 * @param {Object} control - Controle du profil
 * @returns {string[]} Variantes du nom de parametre
 */
export function getParameterVariants(control) {
    return Array.isArray(control.parameter) ? control.parameter : [control.parameter];
}

/**
 * @param {Object} control - Controle du profil
 * @param {Set<string>} parameterNames - Parametres de la base
 * @returns {boolean} true si une variante du parametre existe dans la base
 */
export function isControlPresent(control, parameterNames) {
    return getParameterVariants(control).some((name) => parameterNames.has(name));
}

/**
 * Valeur "OFF" ou "FERME" d'un ensemble d'options (heuristique du 005, ADR-001 section 2.4)
 * @param {Array<{value: string}>} options - Options du parametre
 * @returns {string|null}
 */
export function findOffValue(options) {
    if (!Array.isArray(options) || options.length === 0) return null;
    const off = options.find((o) => o.value.toUpperCase().includes('OFF') || o.value.toUpperCase().includes('CLOSED'));
    return off ? off.value : options[0].value;
}

/**
 * Valeur "ON" ou "OUVERT" d'un ensemble d'options (heuristique du 005)
 * @param {Array<{value: string}>} options - Options du parametre
 * @returns {string|null}
 */
export function findOnValue(options) {
    if (!Array.isArray(options) || options.length === 0) return null;
    const on = options.find((o) => o.value.toUpperCase().includes('ON') || o.value.toUpperCase().includes('OPEN'));
    return on ? on.value : options.length > 1 ? options[1].value : options[0].value;
}

/**
 * Valeurs et libelles des deux boutons d'une bascule : `values` du profil, sinon deduites des options du XML
 * @param {Object} control - Controle du profil (widget toggle ou radio)
 * @param {Array<{label: string, value: string}>} options - Options lues dans le XML
 * @returns {{off: (string|null), on: (string|null), offLabel: string, onLabel: string}}
 */
export function resolveToggleValues(control, options) {
    const declared = control.values || {};
    const off = declared.off !== undefined ? declared.off : findOffValue(options);
    const on = declared.on !== undefined ? declared.on : findOnValue(options);
    return {
        off,
        on,
        offLabel: declared.offLabel !== undefined ? declared.offLabel : String(off),
        onLabel: declared.onLabel !== undefined ? declared.onLabel : String(on)
    };
}

/**
 * @param {{off: (string|null), on: (string|null)}} values - Valeurs resolues
 * @param {*} current - Valeur de l'etat
 * @returns {boolean} true si le bouton "on" est actif
 */
export function isToggleOn(values, current) {
    return current !== null && current !== undefined && current === values.on;
}

/**
 * Choix d'un radio : les deux valeurs du profil si `values` existe (comme le 005), sinon les options du XML
 * @param {Object} control - Controle du profil (widget radio)
 * @param {Array<{label: string, value: string}>} options - Options lues dans le XML
 * @returns {Array<{value: string, label: string}>}
 */
export function resolveRadioChoices(control, options) {
    if (control.values && control.values.off !== undefined && control.values.on !== undefined) {
        const values = resolveToggleValues(control, options);
        return [
            { value: values.off, label: values.offLabel },
            { value: values.on, label: values.onLabel }
        ];
    }
    return (options || []).map((o) => ({ value: o.value, label: o.label }));
}

/**
 * Regroupe des controles par `group`, dans l'ordre de premiere apparition ; sans `group`, le libelle sert de titre
 * @param {Object[]} controls - Controles dans l'ordre du profil
 * @returns {Array<{title: string, controls: Object[]}>}
 */
export function groupControls(controls) {
    const groups = [];
    controls.forEach((control) => {
        const title = control.group || control.label;
        const existing = groups.find((g) => g.title === title);
        if (existing) existing.controls.push(control);
        else groups.push({ title, controls: [control] });
    });
    return groups;
}

/**
 * Blocs de l'accordeon exterieur, dans l'ordre de `configuration.order` : les groupes de controles, la peinture (suivie
 * des zones) et l'immatriculation ; ce qui n'est pas dans la liste vient a la suite
 * @param {Object} profile - Profil valide
 * @param {Object[]} controls - Controles exterieurs a construire
 * @param {Object[]} [zones] - Zones a construire (presentes dans la base) ; par defaut toutes celles du profil
 * @returns {Array<{type: string, title?: string, controls?: Object[], zones?: Object[]}>}
 */
export function planExteriorBlocks(profile, controls, zones = profile.colorZones || []) {
    const blocks = [];
    const placed = new Set();
    const addControl = (control) => {
        if (placed.has(control.key)) return;
        placed.add(control.key);
        const title = control.group || control.label;
        const block = blocks.find((b) => b.type === 'group' && b.title === title);
        if (block) block.controls.push(control);
        else blocks.push({ type: 'group', title, controls: [control] });
    };
    const addMechanism = (type) => {
        if (blocks.some((b) => b.type === type)) return;
        blocks.push({ type });
        if (type === 'paint' && zones.length > 0) blocks.push({ type: 'zones', zones });
    };
    const order = (profile.configuration && profile.configuration.order) || [];
    order.forEach((entry) => {
        const control = controls.find((c) => c.key === entry);
        if (control) addControl(control);
        else if (entry === 'paint' && profile.paint) addMechanism('paint');
        else if (entry === 'registrationStyle' && profile.registration) addMechanism('registration');
    });
    controls.forEach(addControl);
    if (profile.paint) addMechanism('paint');
    if (profile.registration) addMechanism('registration');
    return blocks;
}

/**
 * Zones de couleur a construire : celles dont une variante du parametre existe dans la base (meme regle que les controles)
 * @param {Object} profile - Profil valide
 * @param {Set<string>} parameterNames - Parametres de la base
 * @returns {Object[]}
 */
export function planColorZones(profile, parameterNames) {
    return (profile.colorZones || []).filter((zone) => isControlPresent(zone, parameterNames));
}

/**
 * Blocs de l'accordeon interieur : le reglage d'ambiance, puis les groupes ; les controles sans groupe vont a la
 * barre d'actions de l'interieur
 * @param {Object} profile - Profil valide
 * @param {Object[]} controls - Controles interieurs a construire
 * @returns {{blocks: Array<{type: string, title?: string, controls?: Object[]}>, actions: Object[]}}
 */
export function planInteriorBlocks(profile, controls) {
    const blocks = [];
    if (profile.interiorPreset) blocks.push({ type: 'preset' });
    groupControls(controls.filter((c) => c.group)).forEach((g) => blocks.push({ type: 'group', ...g }));
    return { blocks, actions: controls.filter((c) => !c.group) };
}

/**
 * Plan complet de l'interface a construire pour un profil et une base
 * @param {Object} profile - Profil valide
 * @param {Set<string>} parameterNames - Parametres de la base
 * @returns {{exterior: Object[], interior: Object[], interiorActions: Object[], commonActions: {decor: boolean, controls: Object[]}}}
 */
export function planInterface(profile, parameterNames) {
    const present = (section) => (profile.controls || []).filter((c) => c.section === section && isControlPresent(c, parameterNames));
    const interior = planInteriorBlocks(profile, present('interior'));
    return {
        exterior: planExteriorBlocks(profile, present('exterior'), planColorZones(profile, parameterNames)),
        interior: interior.blocks,
        interiorActions: interior.actions,
        commonActions: { decor: Boolean(profile.scene && profile.scene.decor), controls: present('common') }
    };
}

/**
 * Nature de l'element dont la cle vient d'un attribut data-control
 * @param {Object} profile - Profil valide
 * @param {string} key - Valeur de data-control
 * @returns {{kind: string, item?: Object}|null} kind : control, zone, paintScheme, decor, preset, fontType, style, immat
 */
export function resolveControlKind(profile, key) {
    const control = (profile.controls || []).find((c) => c.key === key);
    if (control) return { kind: 'control', item: control };
    const zone = (profile.colorZones || []).find((z) => z.key === key);
    if (zone) return { kind: 'zone', item: zone };
    if (profile.interiorPreset && profile.interiorPreset.key === key) return { kind: 'preset', item: profile.interiorPreset };
    return ['paintScheme', 'decor', 'fontType', 'style', 'immat'].includes(key) ? { kind: key } : null;
}

/**
 * @param {*} when - Condition `when` d'un lien
 * @param {{colorTag: (string|undefined)}} context - Contexte du changement
 * @returns {boolean} true si la condition est absente ou satisfaite
 */
export function isLinkActive(when, context) {
    if (!when) return true;
    if (when.colorTag !== undefined) return context.colorTag === when.colorTag;
    return false;
}

/**
 * Mises a jour d'etat provoquees par un changement, par les liens `follows` (deux formes : avec `when.colorTag`, sans
 * condition) ; un lien en suit un autre (chaine) sans jamais repasser deux fois par la meme cle
 * @param {Object} profile - Profil valide
 * @param {string} sourceKey - Cle qui vient de changer
 * @param {*} value - Nouvelle valeur
 * @param {{colorTag: (string|undefined)}} [context] - Contexte (etiquette de la couleur choisie)
 * @returns {Array<{key: string, value: *}>} Mises a jour a appliquer, dans l'ordre
 */
export function computeLinkedUpdates(profile, sourceKey, value, context = {}) {
    const items = [...(profile.controls || []), ...(profile.colorZones || [])];
    const updates = [];
    const visited = new Set([sourceKey]);
    const queue = [sourceKey];
    while (queue.length > 0) {
        const current = queue.shift();
        items
            .filter((item) => item.link && item.link.follows === current && !visited.has(item.key))
            .filter((item) => isLinkActive(item.link.when, context))
            .forEach((item) => {
                visited.add(item.key);
                updates.push({ key: item.key, value });
                queue.push(item.key);
            });
    }
    return updates;
}

/**
 * Valeur de l'immatriculation par defaut pour une version (effet `defaultRegistrationFromVersion`)
 * @param {string|null} labelValue - Resultat de getLabel('defaultRegistration', version)
 * @param {{hasCustomImmat: boolean, immat: (string|null)}} config - Etat
 * @returns {string|null} Nouvelle immatriculation, ou null si rien ne change
 */
export function computeDefaultRegistration(labelValue, config) {
    if (config.hasCustomImmat || !labelValue || labelValue === config.immat) return null;
    return labelValue;
}

/**
 * @param {Object} registration - profile.registration
 * @param {string} fontType - Type de police
 * @returns {Array<{value: string, label: string}>} Styles du type de police ("Style X")
 */
export function listStyleOptions(registration, fontType) {
    const styles = (registration && registration.styles && registration.styles[fontType]) || [];
    return styles.map((style) => ({ value: style, label: `Style ${style}` }));
}

/**
 * @param {Object} registration - profile.registration
 * @returns {string[]} Types de police declares, dans l'ordre du profil
 */
export function listFontTypes(registration) {
    return Object.keys((registration && registration.styles) || {});
}

/**
 * Mises a jour d'etat d'un reglage d'ambiance : les controles `presetMember`, plus tout controle present dans le signet.
 * Avec `interiorPreset.bookmarkSuffix` : seulement les membres presents dans le signet
 * @param {Object} profile - Profil valide
 * @param {Object} presetValues - Valeurs du signet par cle de controle (parsePresetBookmark)
 * @returns {Array<{key: string, value: string}>}
 */
export function computePresetUpdates(profile, presetValues) {
    const memberKeys = (profile.controls || []).filter((c) => c.presetMember).map((c) => c.key);
    if (profile.interiorPreset && profile.interiorPreset.bookmarkSuffix) {
        return memberKeys.filter((key) => Object.hasOwn(presetValues, key)).map((key) => ({ key, value: presetValues[key] }));
    }
    const keys = [...new Set([...memberKeys, ...Object.keys(presetValues)])];
    return keys.map((key) => ({ key, value: presetValues[key] }));
}

/**
 * Disponibilite d'une vue : candidats de groupes de cameras a chercher dans le XML
 * @param {string} viewName - exterior, interior, configuration, overview ou pdf
 * @param {Object|null} view - Description de la vue dans le profil
 * @returns {{names: string[], partial: boolean}|null} null : aucune verification XML (vue pdf)
 */
export function getViewGroupCandidates(viewName, view) {
    if (!view || viewName === 'pdf') return null;
    if (viewName === 'exterior') {
        const names = [view.groupPattern ? view.groupPattern.split('{')[0] : null, view.fallbackGroup].filter(Boolean);
        return { names, partial: true };
    }
    return view.group ? { names: [view.group], partial: false } : null;
}

/**
 * @param {Map<string, number>} groups - Groupes de la base et leur nombre de cameras
 * @param {{names: string[], partial: boolean}|null} candidates - Resultat de getViewGroupCandidates
 * @returns {boolean} true si un groupe candidat existe avec au moins une camera
 */
export function hasUsableGroup(groups, candidates) {
    if (!candidates) return true;
    return candidates.names.some((name) => {
        if (!candidates.partial) return (groups.get(name) || 0) > 0;
        return Array.from(groups).some(([groupName, count]) => groupName.startsWith(name) && count > 0);
    });
}

/**
 * @param {Object} profile - Profil valide
 * @param {string} viewName - Nom de vue
 * @param {Map<string, number>} groups - Groupes de la base et leur nombre de cameras
 * @returns {boolean} true si la vue est decrite par le profil et ses groupes existent dans la base
 */
export function isViewAvailable(profile, viewName, groups) {
    const view = (profile.views && profile.views[viewName]) || null;
    if (!view) return false;
    return hasUsableGroup(groups, getViewGroupCandidates(viewName, view));
}

/**
 * @param {{exterior: Object[], interior: Object[], interiorActions: Object[], commonActions: {controls: Object[]}}} plan - Resultat de planInterface
 * @returns {Object[]} Tous les controles du plan, dans l'ordre d'affichage
 */
export function listPlannedControls(plan) {
    const fromBlocks = (blocks) => blocks.filter((b) => b.type === 'group').flatMap((b) => b.controls);
    return [...plan.commonActions.controls, ...fromBlocks(plan.exterior), ...plan.interiorActions, ...fromBlocks(plan.interior)];
}
