/**
 * @fileoverview Constructeurs de controles : un par widget, un pour les zones, un par mecanisme (ADR-001 section 2.11)
 * @module ui/controls/control-markup
 * @version 1.0
 * @description Fonctions pures qui renvoient des noeuds virtuels {tag, attrs, children} ; control-dom.js les transforme
 *              en elements du DOM. Classes CSS du 005 reemployees (form-group, form-control, toggle-group, toggle-btn,
 *              radio-group, radio-label, accordion-*). Contrat DOM : chaque controle porte data-control="<cle>" ;
 *              une bascule porte deux boutons data-value="off" et data-value="on" ; un select est l'unique select de son
 *              conteneur ; un radio est un input[type=radio] du conteneur, value = valeur d'option du XML (A13).
 *              Les titres de section (Peinture, Zones Personnalisees, Immatriculation, Decor) sont du vocabulaire
 *              d'interface en code (A6, A15).
 */

import { capitalize, selectId, searchId, toggleButtonId, listFontTypes } from './control-model.js';

/** Longueur maximale de l'immatriculation (contrainte du champ, comme le 005) */
export const IMMAT_MAX_LENGTH = 6;

/**
 * @param {string} tag - Nom de balise
 * @param {Object} [attrs] - Attributs (valeur false ou undefined : omis)
 * @param {Array<Object|string>} [children] - Enfants
 * @returns {{tag: string, attrs: Object, children: Array}}
 */
export function h(tag, attrs = {}, children = []) {
    const kept = {};
    Object.entries(attrs).forEach(([name, value]) => {
        if (value !== false && value !== undefined && value !== null) kept[name] = value;
    });
    return { tag, attrs: kept, children };
}

function formGroup(key, children) {
    return h('div', { class: 'form-group', 'data-control': key }, children);
}

/**
 * Liste deroulante (widget select)
 * @param {Object} control - Controle du profil
 * @returns {Object} Noeud virtuel
 */
export function buildSelectGroup(control) {
    const id = selectId(control.key);
    return formGroup(control.key, [h('label', { for: id }, [control.label]), h('select', { id, name: control.key, class: 'form-control' })]);
}

/**
 * Bascule a deux boutons (widget toggle) ; la valeur brute de chaque bouton est dans data-raw
 * @param {Object} control - Controle du profil
 * @param {{off: *, on: *, offLabel: string, onLabel: string}} values - Valeurs resolues
 * @returns {Object} Noeud virtuel
 */
export function buildToggleGroup(control, values) {
    const button = (side, raw, text) =>
        h('button', { type: 'button', class: side === 'off' ? 'toggle-btn active' : 'toggle-btn', id: toggleButtonId(control.key, side), 'data-value': side, 'data-raw': raw }, [text]);
    return formGroup(control.key, [h('label', {}, [control.label]), h('div', { class: 'toggle-group' }, [button('off', values.off, values.offLabel), button('on', values.on, values.onLabel)])]);
}

/**
 * Boutons radio (widget radio)
 * @param {Object} control - Controle du profil
 * @param {Array<{value: string, label: string}>} choices - Choix
 * @returns {Object} Noeud virtuel
 */
export function buildRadioGroup(control, choices) {
    const radios = choices.map((choice, index) =>
        h('label', { class: 'radio-label' }, [h('input', { type: 'radio', name: `radio-${control.key}`, value: choice.value, checked: index === 0 }), h('span', {}, [choice.label])])
    );
    return formGroup(control.key, [h('label', {}, [control.label]), h('div', { class: 'radio-group' }, radios)]);
}

/**
 * Zone de couleur : champ de recherche et liste deroulante
 * @param {Object} zone - Zone du profil
 * @returns {Object} Noeud virtuel
 */
export function buildZoneGroup(zone) {
    const id = selectId(zone.key);
    return formGroup(zone.key, [
        h('label', { for: id }, [zone.label]),
        h('input', { type: 'text', id: searchId(zone.key), class: 'form-control search-input', placeholder: 'Rechercher...', autocomplete: 'off' }),
        h('select', { id, name: zone.key, class: 'form-control' })
    ]);
}

/**
 * @param {Object} control - Controle du profil
 * @param {Object} resolved - Donnees resolues : { toggle: valeurs, choices: choix }
 * @returns {Object} Noeud virtuel du controle, selon son widget
 */
export function buildControl(control, resolved) {
    if (control.widget === 'toggle') return buildToggleGroup(control, resolved.toggle);
    if (control.widget === 'radio') return buildRadioGroup(control, resolved.choices);
    return buildSelectGroup(control);
}

/**
 * Section d'accordeon
 * @param {string} title - Titre
 * @param {Array<Object>} children - Contenu
 * @param {boolean} active - true : section ouverte
 * @returns {Object} Noeud virtuel
 */
export function buildAccordionSection(title, children, active) {
    return h('div', { class: active ? 'accordion-section active' : 'accordion-section' }, [
        h('div', { class: 'accordion-header' }, [h('span', {}, [title]), h('span', { class: 'accordion-icon' }, ['▼'])]),
        h('div', { class: 'accordion-content' }, children)
    ]);
}

/**
 * Selecteur du schema de peinture (mecanisme paint)
 * @returns {Object} Noeud virtuel de la section
 */
export function buildPaintContent() {
    return [formGroup('paintScheme', [h('label', { for: selectId('paintScheme') }, ['Schéma']), h('select', { id: selectId('paintScheme'), name: 'paintScheme', class: 'form-control' })])];
}

/**
 * Contenu de la section du reglage d'ambiance (interiorPreset)
 * @param {Object} preset - profile.interiorPreset
 * @returns {Array<Object>}
 */
export function buildPresetContent(preset) {
    const id = selectId(preset.key);
    return [formGroup(preset.key, [h('label', { for: id }, [preset.fieldLabel || preset.label]), h('select', { id, name: preset.key, class: 'form-control' })])];
}

/**
 * Selecteur de decor (barre d'actions communes)
 * @returns {Object} Noeud virtuel
 */
export function buildDecorGroup() {
    return formGroup('decor', [h('label', { for: selectId('decor') }, ['Décor']), h('select', { id: selectId('decor'), name: 'decor', class: 'form-control' })]);
}

/**
 * Contenu de la section d'immatriculation : numero, type de police, style
 * @param {Object} registration - profile.registration
 * @returns {Array<Object>}
 */
export function buildRegistrationContent(registration) {
    const fontRadios = listFontTypes(registration).map((fontType, index) =>
        h('label', { class: 'radio-label' }, [
            h('input', { type: 'radio', name: 'fontType', value: fontType, id: `radio${capitalize(fontType)}`, checked: index === 0 }),
            h('span', {}, [capitalize(fontType)])
        ])
    );
    return [
        formGroup('immat', [
            h('label', { for: 'inputImmat' }, ['Numéro']),
            h('div', { class: 'input-group' }, [
                h('input', { type: 'text', id: 'inputImmat', name: 'immat', class: 'form-control', maxlength: String(IMMAT_MAX_LENGTH) }),
                h('button', { type: 'button', class: 'btn btn-primary', id: 'btnSubmitImmat' }, ['Envoyer'])
            ]),
            h('span', { class: 'form-error hidden', id: 'errorImmat' }, [`Maximum ${IMMAT_MAX_LENGTH} caractères alphanumériques`])
        ]),
        formGroup('fontType', [h('label', {}, ['Type Police']), h('div', { class: 'radio-group' }, fontRadios)]),
        formGroup('style', [h('label', { for: selectId('style') }, ['Style']), h('select', { id: selectId('style'), name: 'style', class: 'form-control' })])
    ];
}

/**
 * Noeuds d'une liste de controles
 * @param {Object[]} controls - Controles du profil
 * @param {function(Object): Object} resolve - Donne { toggle, choices } pour un controle
 * @returns {Array<Object>}
 */
export function buildControls(controls, resolve) {
    return controls.map((control) => buildControl(control, resolve(control)));
}

/**
 * Sections de l'accordeon pour une liste de blocs ; la premiere est ouverte
 * @param {Object} profile - Profil valide
 * @param {Array<Object>} blocks - Blocs du plan (control-model)
 * @param {function(Object): Object} resolve - Donne { toggle, choices } pour un controle
 * @returns {Array<Object>} Noeuds virtuels
 */
export function buildAccordion(profile, blocks, resolve) {
    return blocks.map((block, index) => {
        const active = index === 0;
        if (block.type === 'group') return buildAccordionSection(block.title, buildControls(block.controls, resolve), active);
        if (block.type === 'paint') return buildAccordionSection('Peinture', buildPaintContent(), active);
        if (block.type === 'zones') return buildAccordionSection('Zones Personnalisées', (block.zones || profile.colorZones).map(buildZoneGroup), active);
        if (block.type === 'registration') return buildAccordionSection('Immatriculation', buildRegistrationContent(profile.registration), active);
        return buildAccordionSection(profile.interiorPreset.label, buildPresetContent(profile.interiorPreset), active);
    });
}
