/* =================================================================
   Schiri-Check – App-Logik
   - Fragen kommen aus questions.json (wird per Skript aus Excel erzeugt)
   - Fortschritt nur auf diesem Gerät (localStorage)
   ================================================================= */
(function () {
  'use strict';

  var SPEICHER = 'schiri-check-v1';

  // ---------- Hilfsfunktionen ----------
  function $(id) { return document.getElementById(id); }

  function zeigeScreen(name) {
    ['start', 'quiz', 'ende'].forEach(function (s) { $(s).hidden = (s !== name); });
    window.scrollTo(0, 0);
  }

  // Fisher-Yates-Mischen mit echtem Zufall (crypto), jedes Mal neu
  function zufallsZahl(max) {
    if (window.crypto && crypto.getRandomValues) {
      var grenze = Math.floor(0x100000000 / max) * max, a = new Uint32Array(1);
      do { crypto.getRandomValues(a); } while (a[0] >= grenze);
      return a[0] % max;
    }
    return Math.floor(Math.random() * max);
  }
  function mischen(liste) {
    var a = liste.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = zufallsZahl(i + 1);
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  // ---------- Speicher ----------
  // stand.bewertung: { <frage-id>: 'r' | 'f' }  – letzte Selbstbewertung
  // stand.durchgang: { reihenfolge: [ids], pos: n } – offener Durchgang "Alle Fragen"
  function laden() {
    try {
      var s = JSON.parse(localStorage.getItem(SPEICHER));
      if (s && typeof s === 'object') return { bewertung: s.bewertung || {}, durchgang: s.durchgang || null };
    } catch (e) { /* kaputter Speicher → neu anfangen */ }
    return { bewertung: {}, durchgang: null };
  }
  function speichern() {
    try { localStorage.setItem(SPEICHER, JSON.stringify(stand)); } catch (e) { /* z. B. privater Modus */ }
  }

  var stand = laden();
  var fragen = [];          // alle Fragen aus questions.json
  var nachId = {};          // id → Frage

  // aktueller Durchgang im Speicher
  var modus = null;         // 'alle' | 'fehler'
  var liste = [];           // ids in gemischter Reihenfolge
  var pos = 0;

  // ---------- Startseite ----------
  function zaehlen() {
    var gewusst = 0, fehler = 0;
    fragen.forEach(function (q) {
      if (stand.bewertung[q.id] === 'r') gewusst++;
      else if (stand.bewertung[q.id] === 'f') fehler++;
    });
    return { gewusst: gewusst, fehler: fehler };
  }

  function offenerDurchgang() {
    var d = stand.durchgang;
    if (!d || !Array.isArray(d.reihenfolge)) return null;
    // nur Fragen, die es im aktuellen Katalog noch gibt
    var ids = d.reihenfolge.filter(function (id) { return nachId[id]; });
    if (ids.length !== fragen.length || d.pos <= 0 || d.pos >= ids.length) return null;
    return { reihenfolge: ids, pos: d.pos };
  }

  function startseiteAktualisieren() {
    var z = zaehlen();
    $('uebersicht').innerHTML =
      '<strong>' + z.gewusst + '</strong> von ' + fragen.length + ' gewusst · ' +
      '<strong>' + z.fehler + '</strong> ' + (z.fehler === 1 ? 'Fehler' : 'Fehler') + ' offen';

    var d = offenerDurchgang();
    var weiter = $('btn-weiter');
    if (d) {
      weiter.hidden = false;
      weiter.textContent = 'Weitermachen · Frage ' + (d.pos + 1) + ' von ' + d.reihenfolge.length;
      $('btn-alle').textContent = 'Alle Fragen neu mischen';
      $('btn-alle').className = 'btn btn-dunkel';
    } else {
      weiter.hidden = true;
      $('btn-alle').textContent = 'Alle Fragen';
      $('btn-alle').className = 'btn btn-hell';
    }
    $('btn-fehler').textContent = z.fehler > 0 ? 'Fehler wiederholen (' + z.fehler + ')' : 'Fehler wiederholen';
    $('meldung').hidden = true;
  }

  function zurStartseite() {
    mikroStopp();
    startseiteAktualisieren();
    zeigeScreen('start');
  }

  // ---------- Durchgänge ----------
  function starteAlle() {
    modus = 'alle';
    liste = mischen(fragen.map(function (q) { return q.id; }));
    pos = 0;
    stand.durchgang = { reihenfolge: liste, pos: 0 };
    speichern();
    zeigeFrage();
  }

  function weitermachen() {
    var d = offenerDurchgang();
    if (!d) { starteAlle(); return; }
    modus = 'alle';
    liste = d.reihenfolge;
    pos = d.pos;
    zeigeFrage();
  }

  function starteFehler() {
    var ids = fragen.filter(function (q) { return stand.bewertung[q.id] === 'f'; })
                    .map(function (q) { return q.id; });
    if (ids.length === 0) {
      var m = $('meldung');
      m.textContent = 'Super, keine Fehler offen! Weiter so – ohne Schiri kein Spiel.';
      m.hidden = false;
      m.scrollIntoView({ block: 'nearest' });
      return;
    }
    modus = 'fehler';
    liste = mischen(ids);
    pos = 0;
    zeigeFrage();
  }

  // ---------- Frage anzeigen ----------
  function zeigeFrage() {
    var q = nachId[liste[pos]];
    $('fortschritt').textContent = (modus === 'fehler' ? 'Fehler ' : 'Frage ') + (pos + 1) + ' von ' + liste.length;
    $('frage-label').textContent = 'Frage ' + q.nr;
    $('frage-text').textContent = q.frage;
    $('antwort-feld').value = '';
    $('eingabe').hidden = false;
    $('aufloesung').hidden = true;
    zeigeScreen('quiz');
    $('frage-label').focus({ preventScroll: true });
  }

  function antwortZeigen() {
    mikroStopp();
    var q = nachId[liste[pos]];
    var eigene = $('antwort-feld').value.trim();
    var el = $('eigene-antwort');
    if (eigene) { el.textContent = eigene; el.classList.remove('leer'); }
    else { el.textContent = 'Keine Antwort eingegeben.'; el.classList.add('leer'); }
    $('loesung').textContent = q.antwort;
    $('eingabe').hidden = true;
    $('aufloesung').hidden = false;
    $('aufloesung').scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  function bewerten(richtig) {
    var id = liste[pos];
    stand.bewertung[id] = richtig ? 'r' : 'f';
    pos++;
    if (modus === 'alle') {
      stand.durchgang = pos < liste.length ? { reihenfolge: liste, pos: pos } : null;
    }
    speichern();
    if (pos < liste.length) zeigeFrage();
    else durchgangFertig();
  }

  function durchgangFertig() {
    var z = zaehlen();
    var titel, text;
    if (modus === 'alle') {
      titel = 'Durchgang geschafft!';
      text = 'Du hast alle ' + liste.length + ' Fragen beantwortet. ' + z.gewusst + ' davon hast du gewusst.' +
             (z.fehler > 0 ? ' Übe jetzt deine ' + z.fehler + ' Fehler.' : '');
    } else if (z.fehler === 0) {
      titel = 'Alle Fehler erledigt!';
      text = 'Stark! Du hast keine offenen Fehler mehr.';
    } else {
      titel = 'Runde geschafft!';
      text = 'Noch ' + z.fehler + (z.fehler === 1 ? ' Fehler' : ' Fehler') + ' offen. Einfach noch eine Runde – das sitzt bald.';
    }
    $('ende-titel').textContent = titel;
    $('ende-text').textContent = text;
    zeigeScreen('ende');
    $('ende-titel').focus({ preventScroll: true });
  }

  // ---------- Spracheingabe (Web Speech API) ----------
  var Erkennung = window.SpeechRecognition || window.webkitSpeechRecognition;
  var erkennung = null, hoertZu = false, textVorher = '';

  function mikroSetzen(an) {
    hoertZu = an;
    $('btn-mikro').classList.toggle('aktiv', an);
    $('btn-mikro').setAttribute('aria-pressed', an ? 'true' : 'false');
    $('mikro-text').textContent = an ? 'Zuhören beenden' : 'Antwort diktieren';
  }
  function mikroStopp() {
    if (erkennung && hoertZu) { try { erkennung.stop(); } catch (e) {} }
    mikroSetzen(false);
  }
  function mikroStart() {
    erkennung = new Erkennung();
    erkennung.lang = 'de-DE';
    erkennung.interimResults = true;
    erkennung.continuous = true;
    var feld = $('antwort-feld');
    textVorher = feld.value.trim();
    erkennung.onresult = function (ev) {
      var t = '';
      for (var i = 0; i < ev.results.length; i++) t += ev.results[i][0].transcript;
      feld.value = (textVorher ? textVorher + ' ' : '') + t.trim();
    };
    erkennung.onerror = function (ev) {
      mikroSetzen(false);
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        alert('Das Mikrofon ist nicht freigegeben. Bitte in den Browser-Einstellungen erlauben – oder die Antwort eintippen.');
      }
    };
    erkennung.onend = function () { mikroSetzen(false); };
    try { erkennung.start(); mikroSetzen(true); } catch (e) { mikroSetzen(false); }
  }
  if (Erkennung) {
    $('btn-mikro').hidden = false;
    $('btn-mikro').addEventListener('click', function () { hoertZu ? mikroStopp() : mikroStart(); });
  }

  // ---------- Zurücksetzen ----------
  var dialog = $('dialog-reset');
  $('btn-reset').addEventListener('click', function () {
    if (dialog.showModal) dialog.showModal();
    else if (confirm('Fortschritt zurücksetzen? Alle Bewertungen auf diesem Gerät werden gelöscht.')) zuruecksetzen();
  });
  $('btn-reset-nein').addEventListener('click', function () { dialog.close(); });
  $('btn-reset-ja').addEventListener('click', function () { dialog.close(); zuruecksetzen(); });
  function zuruecksetzen() {
    stand = { bewertung: {}, durchgang: null };
    speichern();
    startseiteAktualisieren();
    var m = $('meldung');
    m.textContent = 'Fortschritt zurückgesetzt. Viel Erfolg beim Neustart!';
    m.hidden = false;
  }

  // ---------- Knöpfe ----------
  $('btn-alle').addEventListener('click', starteAlle);
  $('btn-weiter').addEventListener('click', weitermachen);
  $('btn-fehler').addEventListener('click', starteFehler);
  $('btn-zeigen').addEventListener('click', antwortZeigen);
  $('btn-richtig').addEventListener('click', function () { bewerten(true); });
  $('btn-falsch').addEventListener('click', function () { bewerten(false); });
  $('btn-zurueck').addEventListener('click', zurStartseite);
  $('btn-ende-start').addEventListener('click', zurStartseite);

  // ---------- Fragen laden ----------
  function knoepfeAktiv(an) {
    ['btn-alle', 'btn-fehler', 'btn-weiter'].forEach(function (id) { $(id).disabled = !an; });
  }
  knoepfeAktiv(false);
  fetch('questions.json', { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (daten) {
      fragen = daten.fragen || [];
      fragen.forEach(function (q) { nachId[q.id] = q; });
      knoepfeAktiv(true);
      startseiteAktualisieren();
    })
    .catch(function () {
      $('uebersicht').textContent = 'Die Fragen konnten nicht geladen werden. Bitte einmal mit Internet öffnen.';
    });

  // ---------- Offline-Funktion ----------
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js'); });
  }
})();
