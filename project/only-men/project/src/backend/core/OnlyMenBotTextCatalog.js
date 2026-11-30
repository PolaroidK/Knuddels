// Redaktionelle Ausgangstexte und Platzhalter der tatsächlichen OnlyMen-Ereignisse.
OM.core.botTextDefinitions = [
    { key: 'morning', label: 'Begrüßung · Morgen (5–11 Uhr)', greeting: true, tokens: ['Nick', 'Channel'], defaults: [
        'Guten Morgen, {Nick}! Starte entspannt in den Tag – schön, dass du bei {Channel} bist.',
        'Moin {Nick}! Ein nettes Gespräch passt zu jeder Tageszeit. Willkommen bei {Channel}.',
        'Guten Morgen, {Nick}! Vielleicht beginnt dein Tag heute mit einem sympathischen „Hey“.',
        'Schön, dich am Morgen zu sehen, {Nick}. Mach es dir bei {Channel} gemütlich.',
        'Ein neuer Tag, ein neues Kennenlernen. Guten Morgen und willkommen, {Nick}!'
    ] },
    { key: 'day', label: 'Begrüßung · Tag (11–18 Uhr)', greeting: true, tokens: ['Nick', 'Channel'], defaults: [
        'Hallo {Nick}, schön, dass du bei {Channel} bist! Zeit für nette Gespräche unter Männern.',
        'Willkommen, {Nick}! Vielleicht wartet hier schon jemand, mit dem die Zeit wie im Flug vergeht.',
        'Schön, dass du vorbeischaust, {Nick}. Ein entspanntes „Hallo“ ist ein guter Anfang.',
        'Eine kleine Pause vom Alltag? Herzlich willkommen bei {Channel}, {Nick}!',
        'Guten Tag, {Nick}! Fühl dich wohl, schau dich um und lerne nette Männer kennen.'
    ] },
    { key: 'evening', label: 'Begrüßung · Abend (18–23 Uhr)', greeting: true, tokens: ['Nick', 'Channel'], defaults: [
        'Guten Abend, {Nick}! Mach es dir bei {Channel} gemütlich.',
        'Schön, dass du heute Abend dabei bist, {Nick}. Vielleicht wird aus einem „Hey“ ein langes Gespräch.',
        'Willkommen zum Feierabend, {Nick}! Hier ist Platz für entspannte Gespräche und ein bisschen Knistern.',
        'Ein guter Abend beginnt mit netten Menschen. Schön, dass du da bist, {Nick}!',
        'Guten Abend, {Nick}! Schau dich um und genieße deine Zeit bei {Channel}.'
    ] },
    { key: 'night', label: 'Begrüßung · Nacht (23–5 Uhr)', greeting: true, tokens: ['Nick', 'Channel'], defaults: [
        'Willkommen zur späten Stunde, {Nick}. Mach es dir bei {Channel} gemütlich.',
        'Noch wach, {Nick}? Schön, dass du die Nacht mit uns teilst.',
        'Manche guten Gespräche beginnen erst spät. Willkommen bei {Channel}, {Nick}!',
        'Hallo Nachtschwärmer {Nick}! Fühl dich wohl und komm entspannt ins Gespräch.',
        'Die Nacht hat ihren eigenen Charme. Schön, dass du da bist, {Nick}!'
    ] },
    { key: 'interest', label: 'Interesse erhalten · privat', tokens: ['Nick'], defaults: ['[OnlyMen] {Nick} zeigt Interesse an deiner Kontaktanzeige. Sprich die Person gern im Channel an.'] },
    { key: 'report', label: 'Neue Meldung ans Team · privat', tokens: [], defaults: ['Neue vertrauliche Meldung. Öffne die Verwaltung mit /om.'] },
    { key: 'updatePrepare', label: 'Öffentliche Update-Ansage', single: true, tokens: ['Sekunden'], defaults: ['OnlyMen wird in etwa {Sekunden} Sekunden aktualisiert. Bitte speichere offene Entwürfe.'] },
    { key: 'updateRestart', label: 'Butler-Meldung beim Neustart', single: true, tokens: [], defaults: ['OnlyMen wird aktualisiert und ist gleich wieder verfügbar.'] }
];
