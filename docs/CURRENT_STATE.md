# Stato Corrente

Questo documento descrive lo stato tecnico implementato oggi. Non e un diario del refactor: per quello vedere `docs/REFACTORING_SUMMARY.md`.

## Sintesi

Where's My Money? e una web app statica, local-first, senza backend e senza build system, basata su ES Modules nativi (`<script type="module">`). I dati vivono in `localStorage`; l'app e pensata prima di tutto per uso quotidiano su Android.

Lo spacchettamento primario di `app/js/core/app.js` e completato e tutti i moduli in `app/js/` (eccetto `core/config.js`, lasciato script classico per compatibilita con il deploy multi-canale di `.github/workflows/pages.yml`) usano `import`/`export` ESM espliciti. Lo stato volatile dei controller e consolidato in strutture esplicite e resettabili (`AppState`, `WeakMap`/`WeakSet`, oggetti `volatileState`), senza salvare stato nascosto su nodi DOM.

## Architettura

| Area | File principali | Responsabilita |
| --- | --- | --- |
| Boot e stato | `core/app.js`, `core/app-state.js`, `core/app-wiring.js`, `core/app-wiring-modal.js` | Entrypoint `<script type="module">`, stato iniziale esplicito, option factory e collegamento tra controller, stato condiviso, history e DOM. |
| Config e dominio statico | `core/config.js`, `domain/categories.js` | Script classico per config runtime multi-canale (`SPESA_TRACKER_CONFIG`) e registro unico `Catalog` (categorie, metodi di pagamento e colori centralizzati). |
| Persistenza e dati derivati | `data/schema-normalizer.js`, `data/csv-codec.js`, `data/storage.js`, `data/expense-store.js`, `domain/expense-query.js`, `core/app-refresh.js` | Normalizzazione schema, codec CSV, storage protetto, cache UI, modelli filtrati/statistici e policy di refresh post-commit. |
| Inserimento e spese | `domain/parser.js`, `domain/expense-actions.js`, `input/expense-submit-controller.js`, `input/expense-input-controller.js`, `input/input-bar-controller.js` | Parser testuale, add/update/delete, submit rapido, dettatura, focus mobile e layout barra input. |
| Timeline e filtri | `timeline/timeline-view.js`, `timeline/timeline-controller.js`, `timeline/timeline-selection-controller.js`, `domain/filters.js`, `filters/filter-view.js`, `filters/quick-filter-controller.js`, `filters/filter-controller.js` | Rendering timeline, selezione multipla volatile, modello filtrato, pannello filtri, filtro rapido, slider, badge e ricerca. |
| Statistiche | `domain/stats.js`, `stats/stats-view.js`, `stats/stats-charts.js`, `stats/stats-controller.js` | Periodi, aggregazioni, template statistiche e configurazione Chart.js. |
| Modale modifica | `modal/modal-view.js`, `modal/modal-form-controller.js`, `modal/modal-mobile-controller.js`, `modal/modal-interactions.js`, `modal/modal-controller.js` | Form modifica, dropdown, tag, picker mobile, focus/blur e lifecycle modale. |
| Navigazione e stack UI | `navigation/navigation-controller.js`, `navigation/ui-stack.js`, `navigation/history-controller.js`, `navigation/ui-stack-effects.js`, `navigation/ui-stack-controller.js` | Navigazione pagine, scroll per pagina, decisioni `popstate`, esecuzione history e cleanup DOM. |
| Impostazioni e feedback | `settings/settings-view.js`, `settings/settings-actions.js`, `settings/release-modal-controller.js`, `settings/export-modal-controller.js`, `settings/settings-controller.js`, `ui/confirm-dialog.js`, `ui/confirm-controller.js`, `ui/download-controller.js`, `ui/theme-controller.js`, `ui/toast-controller.js` | Import/export, modale `Esporta`, modale `Versioni`, conferme, download, tema, toast e pagina impostazioni. |
| Helper UI | `ui/ui-utils.js`, `ui/header-title-controller.js` | Formattazione importi/date, escape HTML, parsing importi nei form e toggle titolo/data dell'header. |

Chart.js e incluso localmente in `app/vendor/chart.umd.min.js`. Il codice sorgente `app/` registra `stable-launch-service-worker.js` solo quando e servito da `/stable/`; il service worker ha scope `./`, cachea gli asset della stable scoped e serve a far partire la preferenza di avvio verso una release scelta anche offline. `/` e `/dev/` restano senza controllo offline diretto.

La baseline PWA/offline e completata: `releases.json` descrive le versioni pubblicate, `releases/v2026.05.30/` resta la prima baseline verificata dal maintainer su Android, `releases/v2026.11.29/` resta disponibile come stabile storica e `releases/v2026.12.11/` e la release consigliata corrente. I manifest dichiarano `scope` esplicito; le release versionate registrano `service-worker.js` solo dal proprio path e usano cache offline namespaced per gli asset locali della singola release. Le impostazioni leggono `releases.json` e mostrano una sezione `Versioni` con un pulsante che apre una finestra dedicata per installare `stable/latest` o una release consigliata, senza applicare aggiornamenti automatici. Quando l'utente sceglie una versione, il path scelto (`stable/` o `releases/v.../`) viene salvato come preferenza di avvio; prima della navigazione vengono consumate le entry history interne della finestra versioni e della pagina impostazioni, poi la pagina corrente viene sostituita. Cosi il back non puo riaprire una versione precedente e non trova stati interni invisibili da chiudere. Se una vecchia pagina torna da bfcache, il controllo `pageshow` la rimanda alla versione scelta. Se la PWA e installata da `/stable/`, il launcher offline permette alla stable scoped di avviarsi anche offline quanto basta per leggere la preferenza e reindirizzare alla release.

## Dati Locali

La chiave stabile e `spesa-tracker-data`. Puo essere sovrascritta da `window.SPESA_TRACKER_CONFIG.storageKey`; la dev pubblicata accanto alla stabile usa una chiave separata.

Struttura principale:

```js
{
  schemaVersion: 1,
  spese: [],
  impostazioni: {
    tema: "auto",
    valuta: "EUR",
    simbolo: "\u20ac",
    ultimoBackup: null
  }
}
```

Una spesa contiene normalmente:

- `id`;
- `importo`;
- `descrizione`;
- `categoria`;
- `metodo`;
- `data`;
- `tags`;
- `nota`;
- `creatoIl` e `modificatoIl`.

`data/storage.js` normalizza letture e import: importi numerici, date valide, tag senza `#`, impostazioni con fallback e id duplicati rigenerati. Le scritture ritornano risultati espliciti `{ success, ... }`.

Gli importi vengono salvati come numeri ma visualizzati con una regola compatta: senza centesimi quando l'importo e intero, con due decimali sotto 100 quando servono, e arrotondati all'intero piu vicino da 100 in su.

Se il JSON locale e corrotto o incompatibile, i nuovi salvataggi vengono bloccati per evitare perdita dati silenziosa. La pagina impostazioni permette l'export del raw.

La cancellazione multipla dalla timeline crea uno snapshot locale prima del commit. JSON e CSV possono essere generati anche da un subset temporaneo di spese selezionate senza cambiare schema dati.

L'export Default genera un backup JSON completo. L'export configurabile, aperto dalle impostazioni con il pulsante `Custom` e mostrato come finestra `Esporta`, salva preferenze locali dedicate per formato, contenuti e ultimo export riuscito: al primo uso seleziona automaticamente tutte le spese, poi riapplica gli ultimi filtri esportati e seleziona tutte le spese filtrate da quello snapshot. Nella finestra dedicata i toggle `Ultima Selezione` e `Ultimi Filtri` permettono di riapplicare rispettivamente gli id esportati o il risultato dei filtri salvati nell'ultimo export riuscito; lo stato dei toggle e derivato dalla selezione corrente e non salva bozze. Se `Dati` e disattivato il conteggio mostra 0 spese selezionate. JSON puo includere o escludere impostazioni e il segnaposto delle future personalizzazioni, mentre CSV esporta solo dati tabellari e forza temporaneamente la checklist ai soli dati; tornando da CSV a JSON vengono ripristinati i contenuti selezionati prima del passaggio a CSV. CSV e supportato per interoperabilita con fogli di calcolo e preserva i campi principali attuali, ma resta meno adatto a futuri dati complessi.

## Funzioni Implementate

### Inserimento Rapido

L'utente scrive testo libero nella barra inferiore. Il parser estrae importo, tag, metodo e categoria probabile; se la descrizione resta vuota usa `Spesa`. Le keyword di categoria e metodo vengono riconosciute solo come termini interi, quindi una keyword breve come `bus` non viene letta dentro parole piu lunghe come `busta`.

Una direttiva `.<categoria>` senza spazio dopo il punto forza la categoria e viene rimossa dalla descrizione. Sono accettati id o nomi in forma compatta, anche con trattino; se sono presenti piu direttive valide prevale l'ultima.

Sono gestiti importi con punto, virgola, valuta esplicita e frasi con piu numeri, per esempio `pizza 4 formaggi 8 euro`. La dettatura vocale usa `SpeechRecognition` o `webkitSpeechRecognition` quando disponibili. Su iPhone/WebKit, quando `#expense-input` e attivo, i tap esterni a `#input-bar` (che non siano drag verticali di scroll oltre 10 px o tap su un altro campo input/textarea/select) sfocano l'input e richiudono la tastiera, mentre eventuali `mousedown`/`click` sintetici residui finiti fuori da `#input-bar` durante lo spostamento iniziale vengono soppressi senza aprire card sottostanti; `InputBarController` attiva subito `ios-expense-input-active` nascondendo `#bottom-nav` con `display: none`, esegue il pre-lift sincrono di `#input-bar` nella zona centrale libera (`top ~ 164 px`, o `96 px` su viewport compatte, con fallback dopo `650 ms` per tastiere hardware) durante `focus` nascondendola temporaneamente con `body.ios-input-bar-prelift` (`opacity: 0` e `caret-color: transparent` su `#expense-input`) fino al posizionamento sopra la tastiera dove riappare con fade-in di `120 ms`, calcola `fixedViewportHeight = Math.max(innerHeight, clientHeight)` per mantenere `bottomInset` allineato al bordo tastiera anche nelle PWA standalone in cui `window.innerHeight` si riduce ma il contenitore `position: fixed` resta ancorato a `clientHeight`, usa `font-size: 16px` su WebKit iOS per evitare zoom/riposizionamento automatico al focus, mantiene una baseline viewport per riconoscere il restringimento tastiera con polling a `120 ms` + sync `requestAnimationFrame` per `500 ms` durante le transizioni tastiera, applica `--vv-offset-top` tramite `transform`/`translate` compositati su header, banner e pannello filtri senza ritardare o bloccare l'offset prima che `vv.height` si riduca, e al blur mantiene `--vv-offset-top` con `body.vv-keyboard-settling` fino al rientro della tastiera (o timeout di sicurezza a `450 ms`) bloccando lo scroll fuori da `#app-main`.

### Timeline

La timeline mostra spese raggruppate per giorno, ordinate dalla piu recente. Il riepilogo mostra totali di oggi, settimana corrente e mese; il totale settimanale considera solo il periodo lunedi-domenica della settimana corrente, senza includere settimane future. Con filtri attivi mostra anche il riepilogo filtrato. Le card aprono la modale di modifica.

Una pressione lunga su una card entra in modalita selezione e seleziona quella spesa. In modalita selezione il click sulle card alterna selezionata/non selezionata, il riepilogo mostra numero e totale delle spese selezionate, il titolo dell'header resta invariato, il pulsante cerca resta nella posizione normale e il toggle tema dell'header viene sostituito dal toggle `Seleziona tutte`. Le azioni copia negli appunti, export configurabile ed eliminazione con conferma vivono nella bottom nav come set dedicato disponibile solo in timeline; il pulsante `Esporta` apre la finestra `Esporta` sopra la timeline conservando la selezione corrente. Se il pannello filtri e semi-aperto o completamente aperto, i pulsanti `Esporta` ed `Elimina` lo chiudono completamente prima di aprire la finestra o la conferma, consumando gli stati history dei filtri prima del nuovo stato UI. I pulsanti Timeline, Statistiche e Impostazioni restano raggiungibili con uno swipe orizzontale che cambia l'intero set di tre bottoni, senza scroll parziale; su desktop lo stesso cambio set e disponibile con hover sulla bottom nav e rotellina verticale. Se la modalita selezione e attiva e l'utente prova ad aprire Impostazioni dalla bottom nav, l'app chiede `Uscire da Selezione?`: `Annulla` resta nella pagina corrente, `Esci` annulla la selezione e poi apre Impostazioni. Se filtri, ricerca filtri o selezione hanno stati history gia aperti, la navigazione a Impostazioni viene rimandata finche i popstate programmati per chiuderli sono rientrati; cosi il back successivo da Impostazioni torna alla Timeline invece di chiudere l'app. In statistiche resta disponibile solo il set principale della bottom nav; tornando da quella pagina alla timeline il set principale resta visibile finche l'utente non richiede di nuovo il set azioni con lo swipe. La modalita resta visibile anche passando alle statistiche, con header e barra pagine evidenziati, ma `Seleziona tutte` resta disponibile solo in timeline. `Seleziona tutte` lavora come toggle sul filtrato corrente: aggiunge le spese filtrate non ancora selezionate, oppure deseleziona solo quelle filtrate quando sono gia tutte selezionate, senza toccare eventuali spese selezionate fuori filtro. Durante la modalita selezione il pannello filtri mostra la sezione `☑️ Selezione` e il filtro speciale `Selezionate`, disponibile in timeline e statistiche. Un tap attiva o disattiva l'inclusione verde dello snapshot delle spese selezionate; una pressione lunga attiva o disattiva l'esclusione rossa per mostrare tutte le altre spese. Passando direttamente da verde a rosso o da rosso a verde lo snapshot resta invariato anche se nel frattempo cambia la selezione; viene rinnovato dopo il ritorno a neutro e una nuova attivazione.

### Filtri

Quando il pannello completamente aperto viene chiuso del tutto dal pulsante filtri nell'header, la successiva apertura compatta riparte dalla posizione iniziale, con il contenuto dei filtri scrollato in alto.

I filtri sono condivisi tra timeline e statistiche:

- ricerca testuale su descrizione e nota; i termini preceduti da `#` cercano invece i tag per prefisso e possono essere combinati con il testo in qualsiasi ordine. Tutto il testo e tutti i tag indicati devono corrispondere;
- range data;
- importo minimo/massimo;
- categorie con stato tri-state neutro/incluso/escluso;
- metodi di pagamento con stato tri-state neutro/incluso/escluso.
- selezionate, disponibile solo durante la modalita selezione timeline.

Per categorie, metodi e filtro `Selezionate`, un tap attiva o disattiva l'inclusione verde, mentre una pressione lunga attiva o disattiva l'esclusione rossa. Un tap su un elemento rosso lo rende verde; una pressione lunga su un elemento verde lo rende rosso. Se un gruppo non contiene inclusioni verdi, restano ammesse tutte le voci tranne quelle rosse; se contiene almeno un'inclusione, passano solo le voci verdi non escluse. Categorie e metodi si combinano tra loro, quindi per esempio si possono mostrare i soli pagamenti con carta escludendo contemporaneamente la categoria `bollette`. Gli stati esclusi fanno parte anche degli snapshot temporanei dei filtri usati dall'export custom, senza cambiare lo schema delle spese o il backup dati.

Il pannello ha uno stato compatto e uno completamente aperto. I contenuti dei filtri restano gli stessi in entrambi gli stati: nel pannello compatto lo spazio scrollabile visibile e ridotto alla zona della ricerca e il resto dei controlli si raggiunge scrollando internamente, senza mostrare la barra laterale di scroll. La barra riassuntiva inferiore del pannello resta fuori dallo scroll ed e sempre visibile quando i filtri sono aperti. Il badge del pulsante filtri mostra il numero di filtri attivi.

La pressione prolungata sul pulsante filtri salva i filtri correnti come filtro rapido quando il pannello e completamente aperto; il filtro speciale `Selezionate` viene sempre escluso dallo snapshot. Con pannello chiuso o compatto, se la configurazione corrente e diversa dal filtro rapido, la pressione lunga memorizza esattamente quella configurazione e applica il rapido. Quando invece i filtri coincidono gia con il rapido, la pressione lunga ripristina l'ultima configurazione diversa osservata prima di raggiungere quella corrispondenza. La regola vale sia se il rapido e stato applicato con pressione lunga sia se la stessa combinazione e stata raggiunta modificando i filtri a mano. Un reset e trattato come una nuova base esplicita: dopo aver resettato e riattivato il filtro rapido, la disattivazione ripristina zero filtri. Il gesto scatta dopo 450 ms e la durata viene verificata anche al rilascio vicino alla soglia, evitando una zona morta tra la soppressione del tap nativo e l'attivazione del filtro rapido. Lo snapshot rapido e persistito solo in `localStorage` sotto `${Storage.KEY}:quick-filter`, mentre lo snapshot di ritorno resta volatile per la sessione corrente.

Il riepilogo nella tendina filtri viene aggiornato anche dopo aggiunta, modifica o cancellazione di spese, non solo quando cambiano i filtri. Quando il pannello filtri e completamente aperto, la barra di inserimento rapido viene nascosta temporaneamente e resta nascosta anche se si passa alle statistiche e poi si torna alla timeline senza chiudere i filtri; su desktop questo stato non blocca lo scroll della pagina sottostante.

L'area interna del pannello filtri resta scrollabile anche nello stato compatto; le barre di scroll laterali restano nascoste. Pannello filtri e modali/overlay applicano lock verticale sullo scroll (`overflow-x: hidden`, `overscroll-behavior`, `touch-action: pan-y` e guard `touchmove` ad asse verticale) e i selettori di periodo usano una griglia a 2 colonne `minmax(0, 1fr)` con input normalizzati per evitare overflow su iOS/WebKit. Sui dispositivi Apple touch (iPhone/iPad), i selettori data del pannello filtri aggiornano i filtri su `change` e `blur` senza forzare `blur()` durante `change`, evitando che il picker nativo si richiuda subito dopo la scelta automatica della data odierna. Se una ricerca filtri e attiva e l'utente tocca un controllo interno dell'app, per esempio una spesa o il pulsante di espansione del pannello filtri, l'interazione di ricerca viene rilasciata prima del blur della tastiera senza consumare subito lo stato history del pannello; quello stato viene ripulito quando si chiudono i filtri, cosi i back successivi chiudono eventuali pannelli/modali, filtri e infine l'app senza passaggi invisibili.

### Modifica Spesa

La modale modifica descrizione, importo, pagamento, categoria, tag, nota, data e ora. La descrizione vive direttamente nell'header della modale come titolo editabile monoriga (`#edit-descrizione`, `maxlength="32"` con sanitizzazione di eventuali a capo incollati, preservando senza troncare eventuali descrizioni storiche piu lunghe finche non vengono modificate) la cui larghezza cliccabile si adatta dinamicamente al testo del titolo (`.modal-title-wrap` / `.modal-title-sizer`) con un piccolo margine destro per facilitare il posizionamento del cursore a fine parola e senza cambio di sfondo/bordo al focus. Nel corpo seguono: `Importo (€)` e `Pagamento` affiancati; `Categoria` a meta colonna sulla sinistra con spazio libero a destra; `Tag` e `Nota` a larghezza piena; infine `Data` e `Ora` affiancati in fondo. Le label del form hanno `pointer-events: none` e `ModalMobileController.bindStrictFieldTouchGuard` blocca eventuali tap sullo sfondo reindirizzati dalla touch adjustment mobile verso campi vicini, riducendo le selezioni accidentali. Quando `Categoria` (al 2° tap editabile), `Tag` (quando editabile) o `Nota` entrano in scrittura, `ModalMobileController.bindFocusScrollAlignment` scorre `.modal-body` verso l'alto fino a portare il campo in prima riga bloccando l'altezza di `#edit-modal` per mantenere fermo `.modal-header` (con `overflow: clip` su `.overlay`/`.modal` e azzeramento di eventuali scroll antenati); passando direttamente a un altro di quei tre campi riallinea subito il nuovo campo in prima riga, e quando nessun campo editabile resta selezionato — oppure quando su Android si chiude la tastiera con il tasto indietro lasciando aperto `Pagamento`, `Categoria` o `Tag` in sola lettura — la modale torna alla posizione base. Categoria, metodo e tag usano dropdown ricercabili custom con 3 elementi visibili (108 px) e larghezza allineata alla mezza colonna (per `Tag` sul lato destro, allineato a `Pagamento`/`Ora`, con chip inseriti che si riempiono da destra a sinistra; mentre `Categoria` e aperto la label `Tag` e il campo `Aggiungi tag...` si spostano nella colonna destra tornando a sinistra alla chiusura di `Categoria`): `Pagamento` e `Tag` ordinano le voci con la piu recente in cima (`🕐`) seguita dalle altre in ordine di frequenza decrescente (senza stellina sui piu frequenti). Al primo tap (quando sono presenti opzioni o tag disponibili) la tendina si apre in sola lettura senza aprire la tastiera; su dispositivi Apple touch (`iPhone`/`iPad`) il primo tap rimuove anche il focus da eventuali campi testuali gia attivi (`importo`, `descrizione`, `nota`) e sblocca `readonly` subito dopo lasciando il campo della tendina non focalizzato, cosi il secondo tap attiva nativamente `<textarea>` e apre la tastiera (e `Tag` senza suggerimenti parte gia pronto al primo tap), mentre tap esterni chiudono la tendina senza bloccare lo scroll verticale. Su desktop e Android il passaggio a edit usa `enableEditing` con annullamento drag oltre 10 px. Sui campi nativi `Data` (`#edit-data`) e `Ora` (`#edit-ora`), i dispositivi Apple touch saltano il blocco `pointerdown`/`showPicker()` e il `blur()` su `change` per lasciare intatto il picker nativo iOS. La cancellazione richiede conferma.

Su desktop, il tasto Invio nei campi testuali della modale conferma la modifica. Nei dropdown ricercabili e nel campo tag, Invio resta dedicato alla selezione del suggerimento o alla creazione del tag.

I workaround mobile rimasti per la modale riguardano picker nativi, cleanup della selezione, blur su ritorno/chiusura tastiera, stack history delle interazioni interne, guard touch sui campi e allineamento scroll mirato di `Categoria`, `Tag` e `Nota` in prima riga.

### Navigazione e Mobile

Le pagine principali sono Timeline, Statistiche e Impostazioni. Lo scroll e ricordato separatamente per pagina. Il contenitore principale mantiene effettivo il proprio offset sotto header e pannello filtri, senza collasso del margine. Aprendo o chiudendo i filtri compatti, la Timeline conserva la stessa coordinata di scroll: se vicino al fondo l'apertura limita automaticamente lo scroll al nuovo massimo, viene ricordata anche la posizione precedente e ripristinata in chiusura quando l'utente non ha scrollato volontariamente nel pannello aperto. Il comportamento usa misure e snapshot reali, senza dipendere da dimensioni fisse. Altezza e opacita del riepilogo, margine del contenuto, sfumatura e ingresso/uscita del pannello cambiano nella stessa transizione; in chiusura la sfumatura passa subito dallo stato compatto a quello normale con un fade coordinato, mentre lo scroll anchoring viene sospeso per tutti i 200 ms del riassetto. Durante uno swipe orizzontale la pagina corrente e quella adiacente seguono il dito gia prima del rilascio; lo slide viene completato quando supera la soglia di distanza oppure quando il rilascio e riconosciuto come un flick breve, rapido e prevalentemente orizzontale; una soglia aggiuntiva accetta micro-flick da almeno 12 px solo quando raggiungono 0,45 px/ms, altrimenti torna elasticamente alla pagina iniziale. L'assestamento dura 240 ms e usa una curva con decelerazione finale piu lunga, per rendere il cambio pagina piu calmo e leggibile. Se un nuovo swipe inizia durante questa animazione, la transizione precedente viene conclusa subito e la nuova gesture prende immediatamente il controllo dalla pagina appena raggiunta. Verso sinistra si avanza e verso destra si torna indietro; gesture prevalentemente verticali o iniziate su controlli interattivi vengono ignorate, mentre ai bordi viene applicata una lieve resistenza. Il cambio tramite bottom nav usa una classe di ingresso dedicata; lo swipe rimuove quella classe e conclude esclusivamente lo slide, evitando che il fade verticale standard riparta durante il cleanup. I banner sticky di Timeline e Statistiche condividono la stessa altezza e lo stesso raggio degli angoli. Durante il gesto i banner e i rispettivi fondali sfumati vengono mantenuti alla loro quota nel viewport indipendentemente dallo scroll salvato; al completamento la pagina target rientra nel layout normale e recupera il proprio scroll verticale mentre la compensazione del banner e ancora attiva; quest ultima viene rimossa solo dopo aver stabilizzato il layout, evitando posizioni intermedie legate allo scroll della pagina di partenza; con i filtri compatti aperti la sfumatura ridotta sotto il pannello viene compensata usando la posizione reale e il padding interno della pagina target e risulta gia presente nell'anteprima laterale, mentre la barra di inserimento segue orizzontalmente la Timeline. La pagina target viene renderizzata una sola volta quando entra nell'anteprima: nelle Statistiche questo avvia le stesse animazioni Chart.js della navigazione tramite bottoni e il completamento dello swipe riusa quel rendering senza farle ripartire.
Il posizionamento usa l'altezza DOM corrente del pannello; i 6 px aggiuntivi restano una compensazione interna del riepilogo collassato, cosi pannello e contenuto rimangono visivamente continui anche nei passaggi tra stato compatto e avanzato. Su tutte le viste principali `body` resta ancorato al viewport (`position: fixed; inset: 0`) e i banner riassuntivi di Timeline (`#timeline-summary`) e Statistiche (`.stats-sticky-header`) con i rispettivi fondali sfumati usano posizionamento `fixed` coordinato con `--app-main-top` e `translate: 0 var(--vv-offset-top, 0px)`, evitando spostamenti o rimbalzi durante lo scroll su iOS; la transizione su `top` dei banner e dei fondali e limitata a `#app-main.filter-layout-transition`, il fade di ingresso `.page-nav-enter` anima solo l'opacita, e durante lo swipe orizzontale `.page-swipe-layer` passa banner e fondali in `position: absolute` senza transizioni, ripristinando il layout prima di riabilitare la `transition` in `resetSwipeBanners` cosi il banner non scatta verticalmente neppure in caso di swipe annullato.

Il titolo dell'header alterna al click il nome dell'app e la data odierna in formato italiano, con dissolvenza in uscita e in entrata e supporto anche a Invio/Spazio da tastiera. Il toggle resta temporaneo e non viene salvato.

Il back button chiude, in ordine di priorita:

- conferma aperta;
- interazione interna della finestra `Esporta`;
- finestra `Esporta`;
- finestra versioni aperta;
- interazione interna della modale;
- modale;
- ricerca filtri;
- input rapido attivo;
- pannello filtri completamente aperto;
- pannello filtri;
- modalita selezione timeline;
- pagina corrente tornando alla timeline.
- filtri attivi, resettandoli prima del back finale che puo chiudere l'app.

Le decisioni sono in `ui-stack.js`; l'esecuzione concreta di push/back/go/replace e in `history-controller.js`.

Quando un'azione chiude piu livelli UI programmando uno o piu `back()`/`go()`, eventuali navigazioni successive devono aspettare il rientro dei popstate soppressi. Il caso coperto oggi e l'uscita da modalita selezione verso Impostazioni: selezione e filtri vengono chiusi prima, poi la pagina Impostazioni viene aperta solo quando la history si e stabilizzata.

### Statistiche

Le statistiche supportano periodo settimana, mese, anno e custom. Mostrano totale, numero spese, media giornaliera, grafico categorie, grafico temporale, dettaglio categorie e top spese. I filtri non-data si applicano anche alle statistiche. Ogni categoria usa un colore fisso nel grafico a torta e nel dettaglio categorie, indipendentemente dall'ordine dei totali; `Trasporti` usa il rosso, `Abbigliamento` il verde e `Viaggi` un blu dedicato per restare chiaramente distinguibili.

La pagina statistiche e di sola lettura: oggi non apre direttamente la modifica di una spesa.

### Impostazioni

La pagina impostazioni include:

- tema chiaro, scuro o automatico;
- card unica per import/export dati;
- export Default con conferma semplice e JSON completo;
- export configurabile con finestra dedicata `Esporta`, scelta formato, checklist contenuti, selezione tramite timeline e preferenze locali salvate;
- import JSON/CSV con preview;
- finestra versioni alimentata da `releases.json`, con installazione manuale di `stable/latest` o della release scelta;
- scelta esplicita tra aggiungere e sostituire;
- snapshot locale prima di import in aggiunta, import in sostituzione, cambio versione o cancellazione completa;
- snapshot locale prima di cancellazione multipla dalla timeline;
- ripristino dall'ultimo snapshot locale disponibile;
- export raw se lo storage locale non e leggibile;
- info su numero spese, periodo coperto e spazio usato;
- versione/canale corrente visibili nel footer delle impostazioni;
- cancellazione completa con conferma.
- opzione nella conferma di cancellazione completa per rimuovere anche lo snapshot locale.

La finestra `Esporta` entra nello stack UI: il back la chiude prima di finestre e pannelli sottostanti. Se la tendina formato e aperta, il back chiude solo quella interazione e lascia aperta `Esporta`. All'apertura dalle impostazioni seleziona automaticamente tutte le spese se non esiste ancora un export configurabile riuscito; dagli ingressi successivi applica gli ultimi filtri usati in un export riuscito e seleziona tutte le spese filtrate da quello snapshot. Se `Esporta` viene chiusa mentre l'utente resta nella pagina Impostazioni, la selezione temporanea usata dalla finestra viene annullata automaticamente. Quando viene aperta dal pulsante `Esporta` della modalita selezione timeline, resta sulla timeline e conserva la selezione corrente invece di ripristinare l'ultimo export. I toggle `Ultima Selezione` e `Ultimi Filtri` riapplicano l'ultima selezione esportata o tutte le spese corrispondenti agli ultimi filtri salvati; `Ultimi Filtri` sostituisce subito tutti i filtri correnti con lo snapshot dell'ultimo export, resta attivo solo quando i filtri correnti corrispondono a quello snapshot e tutte le spese filtrate da quello snapshot sono selezionate, e quando viene spento ripristina sia la selezione sia i filtri precedenti alla sua attivazione. Cosi una modifica manuale dei filtri o della selezione lo deseleziona. Se i due insiemi coincidono possono risultare attivi insieme, altrimenti l'uno esclude l'altro. Il pulsante `Seleziona` chiude la finestra e porta alla timeline in modalita selezione, conservando esattamente la selezione corrente della finestra, anche quando e vuota; quando ci sono filtri attivi mostra il badge rosso con il conteggio. Gli auto-scroll e gli allineamenti automatici della tendina `Formato` in `Esporta` sono stati rimossi per riprogettarli da zero.

Il toggle tema nell'header resta temporaneo; il tema persistente si cambia nelle impostazioni.

## Test

Il runner locale e:

```powershell
node tests/run-tests.js
```

Esegue direttamente le suite Node in formato ES Module nativo (senza `vm.runInContext`), resettando lo stato volatile tra un test e l'altro. Copre storage, parser, filtri, statistiche, cache/query, refresh, input rapido, timeline, selezione timeline, filtri UI, modale, impostazioni, conferme, tema, toast, stack UI/history, grafo ES Modules, script di manutenzione PWA/release (`scripts/sync-precache.js`, `scripts/cut-release.js`) e wiring applicativo.

Mancano ancora test automatici su browser mobile reale, tastiera Android reale e interazioni DOM complete.

## Limiti Noti

- `/` e `/dev/` non registrano service worker; `/stable/` registra solo un launcher scoped, non una release immutabile.
- Le cache offline versionate esistono in cartelle release immutabili, oggi `releases/v2026.05.30/`, `releases/v2026.06.03/`, `releases/v2026.06.12/`, `releases/v2026.07.14/`, `releases/v2026.11.29/` e `releases/v2026.12.11/`; ogni nuova release richiede una nuova cartella e un nuovo cache namespace.
- La UI versioni copre il flusso guidato minimo; eventuali migrazioni dati tra versioni andranno progettate quando cambiera lo schema.
- Categorie e metodi sono statici.
- Non esistono ancora cestino, swipe su card o formati TSV/Markdown per la copia/export.
- La pagina statistiche non permette ancora di aprire/modificare una spesa.
- Desktop e iOS sono usabili ma meno rifiniti dell'esperienza Android.
- Su iOS Safari e PWA standalone (`display: standalone`), la barra nativa della tastiera con frecce e spunta di conferma (`^` `v` `✓`) e gestita da WebKit/iOS e non puo essere nascosta tramite HTML/CSS/JavaScript senza un wrapper nativo (es. Swift/Capacitor).
- Accessibilita e semantica dei controlli custom sono migliorabili.
