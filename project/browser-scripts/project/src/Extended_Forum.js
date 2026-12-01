// ==UserScript==
// @name         Polaroid Extended Forum
// @namespace    de.solvex.browserscripts
// @version      1.0
// @description  Übersichtliches Knuddels-Forum mit geordneten Themen, lesbaren Beiträgen und eigener lokaler Merkliste.
// @author       Polaroid
// @match        https://forum.knuddels.de/*
// @grant        GM_getValue
// @grant        GM_setValue
// @run-at       document-start
// @updateURL    none
// @downloadURL  none
// ==/UserScript==

// Die Funktionsbereiche liegen in project/src/forum/ und werden beim Build
// zu diesem einen installierbaren Script zusammengesetzt.
(function() {
'use strict';
if (location.protocol !== 'https:' || location.hostname !== 'forum.knuddels.de') return;
if (window.__polaroidExtendedForum) { window.__polaroidExtendedForum.refresh(); return; }

/*__BROWSER_SCRIPTS_MODULES__*/
})();
