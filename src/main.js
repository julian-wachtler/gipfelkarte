/* Gipfelkarte Südtirol – Einstiegspunkt */
import 'maplibre-gl/dist/maplibre-gl.css';
import './styles/base.css';
import './styles/panel.css';
import './styles/card.css';
import './styles/extras.css';
import './styles/mobile.css';
import './styles/tours.css';

import {init as initMap} from './map.js';
import {init as initCard} from './card.js';
import {init as initAR} from './ar.js';
import {init as initMobile} from './mobile.js';
import {init as initControls} from './controls.js';
import {init as initTours} from './tours.js';
import {init as initPano} from './panorama.js';

initMap();
initCard();
initAR();
initMobile();
initTours();
initPano();
initControls();
