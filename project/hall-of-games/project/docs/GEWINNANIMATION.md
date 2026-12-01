# Gemeinsame Gewinnanimation

`project/src/client/app/hog-victory.js` ist die eine, wiederverwendbare
Gewinnanimation für Hall of Games. Neue Spielansichten laden sie nach
`channel-theme.js`:

```html
<script defer src="../../app/hog-victory.js"></script>
```

Nach dem Rendern eines serverautoritativen Spielstands wird sie ohne eigene
Effektkopie ausgelöst:

```js
HogVictory.playForWinner(state, { sound: !!Client.pageData.sound });
```

`playForWinner` spielt ausschließlich bei `phase: 'finished'` und
`winner: 'you'`. `play` bleibt verfügbar, falls ein Spiel einen anders
benannten Siegerzustand hat. Das Modul schützt selbst gegen parallele Läufe.
