// Zustand und Grenzen der Parallelmeldungen.
import { baseVariables, getNickSearchValue } from './case-context.mjs';

// Meldungen ab (Startzeitpunkt dieser Meldung - X Minuten) gelten als parallel
// Meldungen ab (Startzeitpunkt dieser Meldung - X Minuten) gelten als parallel
export var PARALLEL_WINDOW_MINUTES = 10;

export var PARALLEL_DETAIL_LIMIT = 8;

export var PARALLEL_REFRESH_INTERVAL = 10000;

// Nachlauf im Hintergrund
export var PARALLEL_RESOLVE_TTL = 60000;

// Detailabruf ohne Startzeit später erneut versuchen
export var parallelState = {
    initialized: false,
    baseline: false,
    running: false,
    timer: null,
    collapsed: false,
    ownIDs: null,
    from: null,
    lastCheck: null,
    lastCases: [],
    known: {},      // id -> Signatur des letzten Durchlaufs
    marks: {},      // id -> 'new' | 'changed'
    resolved: {}    // id -> zwischengespeicherter Detailabruf
};

// Suchadresse für den Gemeldeten – ohne types-Parameter sucht das Meldesystem über alle Typen
export function buildParallelSearchUri()
{
    return baseVariables.BaseUri + '/ac/ac_search.pl?domain=knuddels.de&mode=search'
         + '&involvednick=' + getNickSearchValue((baseVariables.reportedUser ?? '').trim())
         + '&involvementtype=1&state=2&page=0';
}
