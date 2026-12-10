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
import {init as initQuiz} from './quiz.js';
import {init as initAvh} from './avalmap.js';
import {init as initDraw} from './draw.js';
import {init as initWorld} from './world.js';
import {init as initSun} from './sunshade.js';
import {init as initFar} from './farview.js';
import {init as initRadar} from './radar.js';
import {init as initOrbit} from './orbit.js';
import {init as initWxTab} from './wxtab.js';
import {status} from './state.js';
import {t,translateDom} from './i18n.js';

translateDom();
initMap();
initCard();
initAR();
initMobile();
initTours();
initPano();
initQuiz();
initAvh();
initDraw();
initWorld();
initSun();
initFar();
initRadar();
initOrbit();
initWxTab();
initControls();

/* Offline: Service Worker nur im fertigen Build (im Dev-Server würde er alte Module ausliefern) */
if(import.meta.env.PROD&&'serviceWorker'in navigator){
  addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(e=>console.warn('Service Worker:',e)));
}
addEventListener('offline',()=>status(t('Offline – Karte und Daten aus dem Speicher, Wetter und Wege brauchen Netz.')));
addEventListener('online',()=>status(t('Wieder online.')));
