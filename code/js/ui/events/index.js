/**
 * @fileoverview Point d'entrée du module Events
 * @module ui/events
 * @version 2.0
 * @description Gestion centralisée des event listeners
 *
 * Architecture :
 * - database-events.js  : Dropdown base de données (US-019, US-039)
 * - view-events.js      : Boutons de vue (data-view : Ext/Int/Config/Overview/PDF)
 * - misc-events.js      : Fonctionnalités diverses (Download JSON - US-021)
 * - ../controls/control-events.js : contrôles générés depuis le profil (select, bascule, radio, zones, réglage
 *   d'ambiance, immatriculation) par délégation, un gestionnaire par widget
 */

import { attachDatabaseEvents } from './database-events.js';
import { attachViewEvents } from './view-events.js';
import { attachMiscEvents } from './misc-events.js';
import { attachControlEvents } from '../controls/control-events.js';

/**
 * Attache tous les event listeners de l'application
 * @returns {void}
 */
export function attachEventListeners() {
    attachDatabaseEvents();  // Dropdown base de données
    attachControlEvents();   // Contrôles générés depuis le profil
    attachViewEvents();      // Boutons de vue
    attachMiscEvents();      // Fonctionnalités diverses
}

export { attachDatabaseEvents, attachViewEvents, attachMiscEvents, attachControlEvents };

export default {
    attachEventListeners,
    attachDatabaseEvents,
    attachViewEvents,
    attachMiscEvents,
    attachControlEvents
};
