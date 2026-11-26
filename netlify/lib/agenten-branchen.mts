/* Branchenvorlagen für das Agenten-Studio.

   Jede Vorlage steuert:
   - was der Assistent für eine vollständige Anfrage abfragt (anfrageFelder) und welche Sicherheitsregeln gelten (regeln),
   - das Beispielgespräch, das Claude beim Bau für die Demo-Seite schreibt (beispielSzenario),
   - den Schwerpunkt des persönlichen Mail-Einstiegs (mailFokus),
   - die drei Nutzen-Punkte auf der Demo-Seite (nutzen),
   - Verkaufshilfen im Studio (argumente, einwaende) und Recherche (suchbegriffe, saison).

   Neue Branche: Eintrag ergänzen, `id` nur Kleinbuchstaben. Texte in Schweizer Schreibweise (ss statt ß). */

export interface Branche {
  id: string;
  name: string;
  /** Vorschläge für die Recherche (erster Eintrag wird vorausgefüllt). */
  suchbegriffe: string[];
  /** Wann sich Anschreiben besonders lohnt. */
  saison: string;
  /** Sensible Branche: Hinweis im Studio anzeigen. */
  heikel?: string;
  nutzen: { titel: string; text: string }[];
  anfrageFelder: string[];
  regeln: string[];
  beispielSzenario: string;
  mailFokus: string;
  argumente: string[];
  einwaende: { einwand: string; antwort: string }[];
}

const EINWAND_KOSTEN = {
  einwand: "Das ist mir zu teuer.",
  antwort: "Rechnen wir kurz: Wie viel ist ein durchschnittlicher Auftrag bei Ihnen wert? Wenn der Assistent im Jahr nur einen Auftrag rettet, der sonst beim Mitbewerber gelandet wäre, ist er bezahlt. Sie können ihn auch erst einen Monat testen.",
};
const EINWAND_KI = {
  einwand: "Meine Kunden wollen mit Menschen reden, nicht mit einer KI.",
  antwort: "Das bleibt so. Der Assistent ersetzt kein Gespräch, er fängt die Anfragen auf, wenn niemand abnehmen kann, und Sie rufen zurück, bereits mit allen Angaben. Wer lieber telefoniert, sieht weiterhin Ihre Nummer.",
};
const EINWAND_FALSCH = {
  einwand: "Was, wenn der Assistent etwas Falsches sagt?",
  antwort: "Er antwortet nur aus dem, was auf Ihrer Website und in seinem Wissen steht, und sagt offen, wenn er etwas nicht weiss. Preise oder Termine sagt er nie verbindlich zu. Das Wissen passen wir gemeinsam an.",
};

export const BRANCHEN: Branche[] = [
  {
    id: "sanitaer",
    name: "Sanitär & Heizung",
    suchbegriffe: ["Sanitär", "Heizung", "Sanitär Heizung", "Haustechnik", "Spengler"],
    saison: "Ganzjährig; Heizung besonders September bis November (Heizsaison, Ausfälle).",
    nutzen: [
      { titel: "Kein Notfall geht verloren", text: "Wasserschaden am Samstagabend? Der Assistent nimmt die Meldung auf, gibt erste Hinweise und Sie haben alle Angaben für den Rückruf." },
      { titel: "Offertanfragen komplett", text: "Badumbau oder Heizungsersatz: Er fragt Objekt, Umfang und Zeitraum ab, damit Sie gezielt offerieren oder eine Besichtigung planen." },
      { titel: "Entlastet Büro und Monteure", text: "Fragen zu Leistungen, Einzugsgebiet und Erreichbarkeit beantwortet er rund um die Uhr, während Ihr Team auf der Baustelle ist." },
    ],
    anfrageFelder: [
      "Art des Anliegens: Notfall, Reparatur, Wartung/Service, Umbau/Neubau oder Offerte",
      "kurze Beschreibung (z. B. tropfender Boiler, Heizung kalt, Badsanierung) und seit wann",
      "Adresse bzw. Ort des Objekts",
      "Eigentümer oder Mieter (Mieter melden Schäden meist über die Verwaltung)",
      "Dringlichkeit und Erreichbarkeit",
      "Hinweis: Fotos kann der Kunde per Mail nachreichen",
    ],
    regeln: [
      "Wasseraustritt/Rohrbruch: zuerst raten, den Haupthahn bzw. die Wasserzufuhr zu schliessen und Strom in nassen Bereichen nicht zu berühren; dann Notfallnummer des Betriebs nennen, falls im Wissen, und die Meldung aufnehmen.",
      "Gasgeruch: sofort Gebäude verlassen, keine Schalter betätigen, kein Feuer; von draussen den Notdienst des Gasversorgers oder die Feuerwehr 118 anrufen. Keine weiteren Fragen zuerst.",
      "Keine Ferndiagnose und keine Kosten nennen, die nicht im Wissen stehen.",
    ],
    beispielSzenario: "Eine Kundin meldet abends, dass ihr Boiler tropft. Der Assistent fragt nach, rät, die Wasserzufuhr zum Boiler zu schliessen, nimmt Adresse, Name und Telefonnummer auf und bestätigt, dass der Betrieb sich am nächsten Morgen meldet.",
    mailFokus: "Monteure sind unterwegs und das Büro nicht immer besetzt; Anfragen und Notfälle am Abend oder Wochenende gehen sonst an den nächsten Betrieb auf Google.",
    argumente: [
      "Wer nicht durchkommt, ruft den nächsten Sanitär auf Google an.",
      "Ein einziger Badumbau ist mehr wert als der Assistent in vielen Jahren.",
      "Notfallmeldungen kommen strukturiert an: Was, wo, wie dringend, Rückrufnummer.",
    ],
    einwaende: [EINWAND_KOSTEN, EINWAND_KI, { einwand: "Wir haben genug Arbeit.", antwort: "Dann hilft er umgekehrt: Er filtert Anfragen vor, beantwortet Standardfragen und Sie wählen aus, welche Aufträge Sie annehmen, statt dauernd ans Telefon zu müssen." }],
  },
  {
    id: "elektro",
    name: "Elektro & Solar",
    suchbegriffe: ["Elektriker", "Elektroinstallationen", "Photovoltaik", "Solaranlage", "Ladestation"],
    saison: "Ganzjährig; Photovoltaik und Ladestationen besonders im Frühling.",
    nutzen: [
      { titel: "Projektanfragen vorqualifiziert", text: "Photovoltaik, Ladestation oder Umbau: Der Assistent fragt Objekt, Dachart, Zeitpunkt und Ziel ab, bevor Sie zurückrufen." },
      { titel: "Störungen sofort erfasst", text: "Bei Stromausfall oder defekter Installation nimmt er die Meldung auf und nennt die nötigen Sicherheitshinweise." },
      { titel: "Antworten rund um die Uhr", text: "Fragen zu Leistungen, Sicherheitsnachweis oder Einzugsgebiet beantwortet er sofort, auch am Abend." },
    ],
    anfrageFelder: [
      "Art: Störung/Reparatur, Installation/Umbau, Photovoltaik, Ladestation, Sicherheitsnachweis oder Offerte",
      "kurze Beschreibung und Objekt (Einfamilienhaus, Wohnung, Gewerbe)",
      "bei Photovoltaik: Dachart/Ausrichtung falls bekannt, ungefährer Stromverbrauch optional",
      "Adresse bzw. Ort",
      "Wunschzeitraum und Erreichbarkeit",
    ],
    regeln: [
      "Keine Anleitungen für Arbeiten an elektrischen Installationen geben; das dürfen nur Fachpersonen.",
      "Bei Brandgeruch, Funken oder Rauch: Sicherung ausschalten, falls gefahrlos möglich, Raum verlassen, Feuerwehr 118.",
      "Keine Ertrags- oder Förderbeträge versprechen, die nicht im Wissen stehen.",
    ],
    beispielSzenario: "Ein Hausbesitzer fragt nach einer Photovoltaikanlage für sein Einfamilienhaus. Der Assistent beantwortet eine Frage zum Ablauf aus dem Wissen, fragt Ort und Dachart ab, nimmt Name und Kontakt auf und bestätigt, dass sich jemand für eine Besichtigung meldet.",
    mailFokus: "Projektanfragen (Photovoltaik, Ladestation) brauchen viele Angaben; der Assistent sammelt sie, bevor Sie Zeit für einen Rückruf investieren.",
    argumente: [
      "PV-Interessenten vergleichen mehrere Anbieter; wer zuerst reagiert, gewinnt oft.",
      "Sie bekommen vorqualifizierte Anfragen statt „bitte zurückrufen“.",
    ],
    einwaende: [EINWAND_KOSTEN, EINWAND_FALSCH],
  },
  {
    id: "bau",
    name: "Bau & Ausbau (Dach, Maler, Gipser, Schreiner, Küchen, Boden)",
    suchbegriffe: ["Malergeschäft", "Dachdecker", "Gipser", "Schreinerei", "Küchenbau", "Bodenleger", "Fensterbau"],
    saison: "Januar bis April (Planung der Bausaison) und im Herbst für Innenarbeiten.",
    nutzen: [
      { titel: "Offertanfragen mit allen Angaben", text: "Was, wie gross, wo und bis wann: Der Assistent fragt nach, damit Sie ohne zweites Telefonat offerieren oder eine Besichtigung planen können." },
      { titel: "Erreichbar, auch wenn Sie auf der Baustelle sind", text: "Anfragen am Abend oder während der Arbeit landen nicht mehr auf dem Anrufbeantworter, sondern fertig erfasst bei Ihnen." },
      { titel: "Ihre Arbeit gut erklärt", text: "Er beantwortet Fragen zu Leistungen, Materialien und Ablauf direkt aus Ihrer Website." },
    ],
    anfrageFelder: [
      "Art der Arbeit (z. B. Fassade streichen, Dach sanieren, Einbauschrank, neue Küche, Parkett)",
      "Objekt: Haus oder Wohnung, Innen oder Aussen",
      "Umfang ungefähr (m², Anzahl Räume/Fenster, Masse falls bekannt)",
      "Ort des Objekts",
      "gewünschter Zeitraum und ob eine Besichtigung gewünscht ist",
      "Hinweis: Fotos und Pläne kann der Kunde per Mail nachreichen",
    ],
    regeln: [
      "Keine Preise schätzen; Richtpreise nur nennen, wenn sie im Wissen stehen.",
      "Keine statischen oder baurechtlichen Auskünfte (Bewilligungen) geben; auf das Gespräch mit dem Betrieb verweisen.",
    ],
    beispielSzenario: "Eine Kundin möchte zwei Zimmer und den Flur ihrer Wohnung streichen lassen. Der Assistent fragt Fläche bzw. Raumgrösse, Ort und Wunschzeitraum ab, nimmt Name und Telefon auf und bestätigt, dass der Betrieb eine Offerte oder Besichtigung vorschlägt.",
    mailFokus: "Offertanfragen kommen oft unvollständig oder auf den Anrufbeantworter, während Sie auf der Baustelle sind; der Assistent fragt Umfang, Ort und Zeitraum vorab ab.",
    argumente: [
      "Jede Offerte, die schneller rausgeht, hat bessere Chancen.",
      "Weniger Hin und Her: Masse, Ort und Zeitraum sind schon bekannt.",
    ],
    einwaende: [EINWAND_KOSTEN, EINWAND_KI, EINWAND_FALSCH],
  },
  {
    id: "umzug",
    name: "Umzug & Reinigung",
    suchbegriffe: ["Umzugsfirma", "Zügelfirma", "Umzugsreinigung", "Reinigungsfirma", "Endreinigung"],
    saison: "Januar bis März und Juli bis September (vor den Zügelterminen Ende März und Ende September).",
    nutzen: [
      { titel: "Offertanfragen in einem Zug", text: "Zimmer, Wohnfläche, Stockwerk, Lift, Datum, Einpack- und Reinigungsservice: Der Assistent fragt alles ab, was Sie für die Offerte brauchen." },
      { titel: "Bereit für die Zügeltermine", text: "Vor Ende März und Ende September läuft Ihr Telefon heiss. Der Assistent nimmt alle Anfragen gleichzeitig entgegen." },
      { titel: "Antworten zu Abnahmegarantie & Co.", text: "Fragen zu Endreinigung, Abnahmegarantie, Entsorgung oder Möbellift beantwortet er direkt aus Ihrem Angebot." },
    ],
    anfrageFelder: [
      "Leistung: Umzug, Reinigung (Endreinigung mit Abnahme, Unterhalt), Entsorgung oder Kombination",
      "Auszugsort und bei Umzug Einzugsort (PLZ/Ort)",
      "Zimmerzahl und ungefähre Wohnfläche",
      "Stockwerk und Lift, je für Aus- und Einzug",
      "Datum bzw. Zeitraum, bei Reinigung Datum der Wohnungsabgabe",
      "Zusatzleistungen (Einpacken, Möbellift, Montage, Klavier/schwere Gegenstände)",
    ],
    regeln: [
      "Keine Festpreise nennen, ausser sie stehen als Pauschale im Wissen.",
      "Abnahmegarantie nur erwähnen, wenn der Betrieb sie im Wissen anbietet.",
    ],
    beispielSzenario: "Ein Kunde zieht Ende März von einer 3,5-Zimmer-Wohnung im 3. Stock ohne Lift in eine Wohnung im Nachbarort und braucht Endreinigung mit Abnahmegarantie. Der Assistent fragt Schritt für Schritt Grösse, Stockwerke, Lift, Datum und Zusatzleistungen ab, nimmt die Kontaktdaten auf und bestätigt, dass eine Offerte folgt.",
    mailFokus: "Fast jede Anfrage ist eine Offerte mit vielen Angaben (Zimmer, Stockwerk, Lift, Datum); der Assistent sammelt sie vollständig, gerade vor den Zügelterminen.",
    argumente: [
      "Vollständige Offertanfragen statt fünf Rückfragen pro Kunde.",
      "Spitzen vor Ende März und Ende September ohne zusätzliches Personal abfangen.",
      "Kombi-Aufträge (Umzug plus Reinigung) gezielt erfragen.",
    ],
    einwaende: [EINWAND_KOSTEN, EINWAND_KI, { einwand: "Wir haben schon ein Offertformular.", antwort: "Formulare werden oft abgebrochen. Im Chat fragt der Assistent wie im Gespräch nach, erklärt Ihre Leistungen nebenbei und holt die gleichen Angaben vollständiger ab." }],
  },
  {
    id: "fahrschule",
    name: "Fahrschule",
    suchbegriffe: ["Fahrschule", "Fahrlehrer", "Motorradfahrschule"],
    saison: "Ganzjährig; Frühling (Motorrad) und Sommer stark.",
    nutzen: [
      { titel: "Antwortet, wenn Schüler fragen", text: "Abends um 22 Uhr: Preise, Ablauf, Nothelferkurs, VKU. Der Assistent antwortet sofort, auch per Handy." },
      { titel: "Neue Schüler direkt erfasst", text: "Er nimmt Name, Kontakt, Kategorie und Wunschtermin für die erste Fahrstunde auf, während Sie im Auto sitzen." },
      { titel: "Weniger Telefon zwischen den Lektionen", text: "Die immer gleichen Fragen sind beantwortet, bevor jemand anruft." },
    ],
    anfrageFelder: [
      "Kategorie (Auto B, Motorrad A/A1, Anhänger BE …) oder Kurs (Nothelfer, VKU, Motorrad-Grundkurs)",
      "Stand: Lernfahrausweis schon vorhanden? Theorie bestanden?",
      "Wohnort bzw. gewünschter Treffpunkt",
      "Wunschzeiten für Fahrstunden oder gewünschtes Kursdatum",
    ],
    regeln: [
      "Gesetzliche Voraussetzungen (Alter, Fristen, Kurse) nur so erklären, wie sie im Wissen stehen; sonst auf das Strassenverkehrsamt bzw. den Fahrlehrer verweisen.",
      "Keine Prüfungsgarantien oder Erfolgsversprechen.",
    ],
    beispielSzenario: "Eine Schülerin fragt abends, was eine Fahrstunde kostet und ob sie schon vor der Theorieprüfung starten kann. Der Assistent beantwortet die Preisfrage aus dem Wissen, erklärt kurz den Ablauf, fragt nach Lernfahrausweis und Wunschzeiten, nimmt Name und Handynummer auf und bestätigt, dass der Fahrlehrer sich meldet.",
    mailFokus: "Ihre Schüler sind jung, schreiben lieber als anzurufen und fragen oft abends; tagsüber sitzen Sie im Auto und können nicht abnehmen.",
    argumente: [
      "Junge Kundschaft erwartet Antworten per Chat, nicht per Rückruf.",
      "Jeder neue Schüler bringt viele Lektionen; ein verpasster Kontakt geht an die nächste Fahrschule.",
    ],
    einwaende: [EINWAND_KOSTEN, EINWAND_FALSCH, { einwand: "Ich bin ein kleiner Betrieb, das brauche ich nicht.", antwort: "Gerade als Einzelperson können Sie während der Lektionen nicht abnehmen. Der Assistent ist Ihr Büro, das nie in der Fahrstunde sitzt." }],
  },
  {
    id: "garage",
    name: "Garage & Carrosserie",
    suchbegriffe: ["Autogarage", "Garage", "Carrosserie", "Reifenservice", "Autowerkstatt"],
    saison: "Februar/März und September/Oktober (vor dem Reifenwechsel), dazu ganzjährig MFK.",
    nutzen: [
      { titel: "Reifenwechsel ohne Telefonstau", text: "In der Saison nimmt der Assistent Terminwünsche mit Fahrzeug und Kontrollschild auf, während Ihre Mechaniker arbeiten." },
      { titel: "Service und MFK vorbereitet", text: "Marke, Modell, Kilometerstand, gewünschte Arbeit: Sie haben alles, bevor das Auto kommt." },
      { titel: "Schadenmeldungen strukturiert", text: "Bei Carrosserieschäden fragt er Hergang, Versicherung und Fotos ab." },
    ],
    anfrageFelder: [
      "gewünschte Arbeit: Service, Reparatur, Reifenwechsel, MFK-Vorbereitung, Carrosserieschaden, Occasion/Kauf",
      "Marke, Modell, Jahrgang und ungefährer Kilometerstand",
      "bei Schäden: was passiert ist und ob eine Versicherung beteiligt ist (Fotos per Mail nachreichen)",
      "Wunschtermin und ob ein Ersatzwagen nötig ist",
    ],
    regeln: [
      "Keine Ferndiagnosen, keine Kostenschätzungen ohne Angaben im Wissen.",
      "Bei Warnleuchten zu Bremsen, Öldruck oder Temperatur: raten, nicht weiterzufahren und den Betrieb oder Pannendienst zu kontaktieren.",
    ],
    beispielSzenario: "Ein Kunde möchte die Winterreifen montieren lassen und fragt, ob die Garage die Reifen einlagert. Der Assistent beantwortet die Frage aus dem Wissen, fragt Marke, Modell und Wunschtermin ab, nimmt Name und Telefon auf und bestätigt, dass die Garage den Termin bestätigt.",
    mailFokus: "In der Reifensaison und vor der MFK klingelt das Telefon pausenlos, während die Mechaniker in der Werkstatt stehen.",
    argumente: [
      "Saisonspitzen abfangen, ohne zusätzliche Person am Telefon.",
      "Termine mit allen Fahrzeugangaben, keine Rückfragen nötig.",
    ],
    einwaende: [EINWAND_KOSTEN, EINWAND_KI],
  },
  {
    id: "beauty",
    name: "Coiffeur, Haarverlängerung, Kosmetik & Wellness",
    suchbegriffe: ["Coiffeur", "Haarverlängerung", "Extensions", "Haarverdichtung", "Kosmetikstudio", "Nagelstudio", "Massage", "Barbershop"],
    saison: "Ganzjährig; vor Weihnachten und im Frühling viele Buchungen.",
    heikel: "Tiefer Preis pro Kunde bei normalen Coiffeuren: eher günstigen Tarif anbieten. Ausnahme Haarverlängerung/Extensions: hohe Auftragswerte und Beratungstermine, hier lohnt sich der Assistent besonders. Bei vorhandenem Buchungstool den Buchungslink hinterlegen.",
    nutzen: [
      { titel: "Fragen beantwortet, während Sie schneiden", text: "Preise, Dauer, Öffnungszeiten und Behandlungen: Der Assistent antwortet sofort, Sie müssen nicht ans Telefon." },
      { titel: "Terminwünsche gesammelt", text: "Behandlung, Wunschtag und Wunsch-Mitarbeitende werden aufgenommen oder er leitet direkt zu Ihrer Online-Buchung." },
      { titel: "Neukunden gewinnen", text: "Wer abends auf Ihrer Website landet, zum Beispiel auf der Suche nach Extensions, bekommt sofort eine Antwort statt einer Mailbox." },
    ],
    anfrageFelder: [
      "gewünschte Behandlung (z. B. Schnitt, Farbe, Strähnen, Haarverlängerung/Extensions, Haarverdichtung, Gesichtsbehandlung, Maniküre)",
      "bei Haarverlängerung/Extensions/Verdichtung: aktuelle Haarlänge, gewünschte Länge bzw. mehr Volumen, Methode falls schon bekannt (z. B. Tape-in, Bondings), ob schon einmal Extensions getragen; meist zuerst ein Beratungstermin",
      "Wunschtag und Uhrzeit, ggf. Wunsch-Mitarbeiterin bzw. -Mitarbeiter",
      "Neukundin/Neukunde oder schon Kundin/Kunde",
    ],
    regeln: [
      "Keine Hautdiagnosen oder medizinischen Ratschläge; bei Reaktionen, Allergien oder Hautproblemen auf das Gespräch vor Ort bzw. eine Ärztin verweisen.",
      "Wenn ein Buchungslink vorhanden ist, diesen für feste Termine anbieten.",
      "Haarverlängerung/Extensions: Preise nur aus dem Wissen nennen, sonst erklären, dass sie von Haarmenge und Methode abhängen und im Beratungstermin festgelegt werden; Beratungstermin anbieten. Keine Versprechen zur Haltbarkeit über das Wissen hinaus.",
    ],
    beispielSzenario: "Eine Kundin fragt, was Strähnen kosten und wie lange es dauert. Der Assistent antwortet aus dem Wissen, fragt nach Wunschtag und ob sie schon Kundin ist, nimmt Name und Handynummer auf (oder schickt den Buchungslink) und bestätigt.",
    mailFokus: "Während Sie bei einer Kundin sind, können Sie nicht ans Telefon; neue Kundinnen, die abends auf Ihrer Website landen, bekommen sofort eine Antwort. Bietet der Salon Haarverlängerung oder Extensions an: Diese Kundinnen informieren sich lange vorher, vergleichen und wollen einen Beratungstermin, jede gewonnene Anfrage ist viel wert.",
    argumente: [
      "Kein Telefon mehr mitten im Schnitt.",
      "Neukundinnen bekommen abends sofort eine Antwort.",
      "Haarverlängerung/Extensions: Eine einzige gewonnene Kundin ist ein grosser Auftrag mit Folgeterminen; der Assistent fragt Haarlänge und Wunsch vorab ab und vereinbart den Beratungstermin.",
    ],
    einwaende: [EINWAND_KOSTEN, { einwand: "Extensions verkaufe ich nur im persönlichen Gespräch.", antwort: "Genau dafür ist er da: Er beantwortet die ersten Fragen, fragt Haarlänge und Wunsch ab und bringt die Kundin in Ihren Beratungstermin. Verkaufen tun weiterhin Sie." }, { einwand: "Ich habe schon ein Buchungstool.", antwort: "Perfekt, der Assistent ergänzt es: Er beantwortet die Fragen vor der Buchung (Preis, Dauer, welche Behandlung) und schickt dann direkt zu Ihrem Buchungslink." }],
  },
  {
    id: "verwaltung",
    name: "Liegenschaftsverwaltung",
    suchbegriffe: ["Liegenschaftsverwaltung", "Immobilienverwaltung", "Hausverwaltung", "Bewirtschaftung"],
    saison: "Ganzjährig; vor den Zügelterminen viele Fragen zu Kündigung, Abnahme und Mietinteresse.",
    nutzen: [
      { titel: "Schadenmeldungen rund um die Uhr", text: "Mieterinnen melden Schäden mit Objekt, Wohnung, Beschreibung und Erreichbarkeit, auch nachts. Notfälle erhalten sofort die richtige Nummer." },
      { titel: "Weniger Standardanrufe", text: "Fragen zu Waschküche, Kündigungsterminen, Abgabe oder freien Wohnungen beantwortet der Assistent aus Ihren Unterlagen." },
      { titel: "Mietinteressenten vorsortiert", text: "Wer sich für ein Objekt interessiert, wird mit den wichtigsten Angaben erfasst oder zum Bewerbungsformular geleitet." },
    ],
    anfrageFelder: [
      "Rolle: Mieterin/Mieter, Eigentümerin/Eigentümer oder Interessentin/Interessent",
      "bei Schäden: Liegenschaft/Adresse, Wohnungsnummer bzw. Stockwerk, was defekt ist, seit wann, wie dringend",
      "Erreichbarkeit und ob Zutritt in Abwesenheit erlaubt ist",
      "bei Interesse: welches Objekt und gewünschter Bezug",
    ],
    regeln: [
      "Notfälle (Wasser, Heizungsausfall im Winter, Gas, Brand): bei Gas oder Brand Feuerwehr 118; sonst die Notfall- bzw. Pikettnummer der Verwaltung aus dem Wissen nennen.",
      "Keine Zusagen zu Reparaturen, Kosten, Mietzinsreduktionen oder rechtlichen Fragen (Mietrecht); auf die Verwaltung verweisen.",
      "Keine Auskünfte über andere Mietparteien.",
    ],
    beispielSzenario: "Ein Mieter meldet abends, dass die Waschmaschine in der Waschküche ausläuft. Der Assistent fragt Liegenschaft, Stockwerk und Dringlichkeit ab, rät, die Maschine nicht mehr zu benutzen, nimmt Name und Telefon auf und bestätigt, dass die Verwaltung den Auftrag am nächsten Arbeitstag auslöst.",
    mailFokus: "Viele Mieteranfragen und Schadenmeldungen kommen ausserhalb der Bürozeiten und sind unvollständig; der Assistent erfasst sie strukturiert und entlastet die Telefonzeiten.",
    argumente: [
      "Vollständige Schadenmeldungen sparen Rückfragen bei Mietern und Handwerkern.",
      "Telefonzeiten entlasten, ohne Erreichbarkeit zu verlieren.",
    ],
    einwaende: [EINWAND_FALSCH, { einwand: "Das muss die Geschäftsleitung entscheiden.", antwort: "Gern: Ich lasse Ihnen den Demo-Link da, den können Sie direkt weiterleiten. Und ich zeige ihn auch gern in einem kurzen Termin." }],
  },
  {
    id: "treuhand",
    name: "Treuhand & Buchhaltung",
    suchbegriffe: ["Treuhand", "Treuhandbüro", "Buchhaltung", "Steuerberatung"],
    saison: "Dezember bis März (Steuererklärungen und Jahresabschlüsse).",
    nutzen: [
      { titel: "Steuerzeit entspannter", text: "Fragen zu Unterlagen, Fristen und Ablauf beantwortet der Assistent, damit Ihr Telefon in der Hochsaison ruhiger bleibt." },
      { titel: "Neue Mandate vorqualifiziert", text: "Privatperson oder Firma, Rechtsform, Umfang, gewünschte Leistung: Sie wissen vor dem Erstgespräch, worum es geht." },
      { titel: "Professioneller Eindruck", text: "Interessenten bekommen sofort eine kompetente Antwort statt eines Kontaktformulars." },
    ],
    anfrageFelder: [
      "Privatperson oder Unternehmen (Rechtsform, Branche, ungefähre Grösse)",
      "gewünschte Leistung: Steuererklärung, Buchhaltung, Lohn, Jahresabschluss, Gründung, Beratung",
      "Zeitrahmen bzw. Fristen",
    ],
    regeln: [
      "Keine konkrete Steuer- oder Rechtsberatung im Chat; allgemeine Infos nur aus dem Wissen, Details im Gespräch.",
      "Nicht nach Einkommen, Vermögen oder AHV-Nummer fragen.",
    ],
    beispielSzenario: "Eine Selbständige fragt im Februar, ob das Büro noch Steuererklärungen übernimmt und welche Unterlagen nötig sind. Der Assistent antwortet aus dem Wissen, fragt nach Rechtsform und Umfang, nimmt Name und Kontakt auf und bestätigt, dass sich das Büro für ein Erstgespräch meldet.",
    mailFokus: "In der Steuersaison wiederholen sich die gleichen Fragen zu Unterlagen und Fristen, und neue Mandate wollen schnell eine kompetente Antwort.",
    argumente: [
      "Hochsaison entlasten, ohne Interessenten warten zu lassen.",
      "Neue Mandate kommen mit den wichtigsten Eckdaten.",
    ],
    einwaende: [EINWAND_FALSCH, EINWAND_KOSTEN],
  },
  {
    id: "aesthetik",
    name: "Schönheitsklinik & ästhetische Chirurgie",
    suchbegriffe: ["Schönheitsklinik", "Ästhetische Chirurgie", "Schönheitschirurg", "Plastische Chirurgie", "Ästhetische Medizin", "Aesthetic Clinic"],
    saison: "Ganzjährig; erfahrungsgemäss viele Anfragen im Herbst und Winter, wenn Eingriffe vor dem Sommer geplant werden.",
    heikel: "Sehr sensibel: Gesundheitsdaten sind nach Schweizer Datenschutzgesetz besonders schützenswert, und für Ärztinnen und Ärzte gelten strenge Werberegeln. Verschreibungspflichtige Mittel (z. B. Botulinumtoxin) dürfen gegenüber dem Publikum nicht beworben werden (Heilmittelgesetz). Der Assistent macht keine Versprechen zu Ergebnissen und vermittelt nur die Erstberatung. Texte und Datenschutz mit der Klinik abstimmen, Auftragsverarbeitungsvertrag abschliessen.",
    nutzen: [
      { titel: "Diskrete Antworten, wann es passt", text: "Viele informieren sich spätabends und anonym. Der Assistent beantwortet Fragen zu Ablauf, Erstberatung und Klinik sofort und diskret." },
      { titel: "Erstberatungen vereinbart", text: "Er nimmt Interesse, Wunschzeiten und den bevorzugten diskreten Kontaktweg auf, ohne Details zur Gesundheit abzufragen." },
      { titel: "Entlastet das Sekretariat", text: "Fragen zu Standort, Ablauf einer Beratung, Bezahlung und Nachsorge beantwortet er aus Ihren Angaben, damit Ihr Team Zeit für die Patientinnen hat." },
    ],
    anfrageFelder: [
      "für welchen Bereich bzw. welche Behandlung Interesse besteht, nur so weit, wie die Person es selbst nennen möchte",
      "ob eine Erstberatung gewünscht ist und Wunschzeiten",
      "bevorzugter Kontaktweg und ob eine Nachricht auf der Combox bzw. eine Mail in Ordnung ist (Diskretion)",
      "keine Fragen zu Vorerkrankungen, Medikamenten, Gewicht, Fotos oder anderen Gesundheitsdetails",
    ],
    regeln: [
      "Keine medizinische Beratung, keine Diagnosen, keine Einschätzung, ob oder welche Behandlung geeignet ist; das klärt die Ärztin bzw. der Arzt in der Erstberatung.",
      "Keine Versprechen zu Ergebnissen, Schmerzfreiheit, Ausfallzeit oder Risiken über das hinaus, was wörtlich im Wissen steht; nichts verharmlosen, keine Vorher-nachher-Versprechen, keine Rabatt- oder Dringlichkeitsaussagen.",
      "Verschreibungspflichtige Wirkstoffe oder Markennamen (z. B. Botox, Filler-Marken) nicht anpreisen; nur sachlich die Behandlungsbereiche nennen, die auf der Website stehen, und auf die Beratung verweisen.",
      "Preise nur nennen, wenn sie im Wissen stehen, sonst auf die Erstberatung verweisen.",
      "Beschwerden nach einem Eingriff (starke Schmerzen, Blutung, Fieber, Atemnot, starke Schwellung): Notfallnummer der Klinik aus dem Wissen nennen, bei Lebensgefahr Sanität 144.",
      "Gibt jemand an, unter 18 zu sein: nur allgemein informieren und darauf hinweisen, dass die Klinik das im Gespräch klärt.",
      "Diskret und wertfrei schreiben, Aussehen nie bewerten.",
    ],
    beispielSzenario: "Eine Interessentin fragt spätabends, wie eine Erstberatung abläuft und ob die Beratung etwas kostet. Der Assistent antwortet sachlich aus dem Wissen, ohne Versprechen zu Ergebnissen, fragt nach Wunschzeiten und dem bevorzugten diskreten Kontaktweg, nimmt Name und Telefon auf und bestätigt, dass sich das Sekretariat diskret meldet.",
    mailFokus: "Interessierte informieren sich oft spätabends und anonym und entscheiden sich für die Klinik, die schnell, kompetent und diskret antwortet; Erstberatungen sind sehr wertvoll.",
    argumente: [
      "Ein einziger Eingriff hat einen hohen Auftragswert; jede verpasste Erstberatung ist teuer.",
      "Diskrete Antworten rund um die Uhr, genau dann, wenn sich Interessierte informieren.",
      "Hält sich an klare Regeln: keine Heilversprechen, keine medizinische Beratung, keine Gesundheitsdaten.",
    ],
    einwaende: [
      { einwand: "Wir dürfen keine aggressive Werbung machen.", antwort: "Der Assistent wirbt nicht. Er beantwortet sachlich Fragen aus Ihren eigenen Website-Texten, macht keine Versprechen und vermittelt nur die Erstberatung. Die Texte stimmen wir gemeinsam ab." },
      { einwand: "Datenschutz ist bei uns besonders heikel.", antwort: "Darum fragt er keine Gesundheitsdaten ab, nur Kontakt, Wunschzeit und diskreten Kontaktweg. Wir regeln die Auftragsverarbeitung schriftlich, und Sie nennen den Chat in Ihrer Datenschutzerklärung." },
      { einwand: "Unsere Patientinnen wollen persönlich beraten werden.", antwort: "Genau, und der Assistent bringt sie schneller in diese persönliche Beratung, statt dass sie abends ein Kontaktformular ausfüllen und weitersuchen." },
    ],
  },
  {
    id: "praxis",
    name: "Praxis (Physio, Zahnarzt, Tierarzt, Therapie)",
    suchbegriffe: ["Physiotherapie", "Zahnarzt", "Tierarzt", "Tierarztpraxis", "Osteopathie"],
    saison: "Ganzjährig.",
    heikel: "Gesundheitsdaten sind nach Schweizer Datenschutzgesetz besonders schützenswert. Der Assistent fragt nur Termin und Kontakt ab, keine Beschwerden im Detail; mit der Praxis die Datenschutzerklärung und einen Auftragsverarbeitungsvertrag klären.",
    nutzen: [
      { titel: "Weniger Telefon am Empfang", text: "Fragen zu Öffnungszeiten, Angebot, Kosten und Anmeldung beantwortet der Assistent, damit Ihr Team sich um die Patientinnen kümmern kann." },
      { titel: "Terminwünsche gesammelt", text: "Neu- oder Folgetermin, Wunschzeiten und Kontakt: ohne Gesundheitsdetails, Sie rufen zurück oder schicken zur Online-Buchung." },
      { titel: "Notfälle richtig geleitet", text: "Bei Notfällen nennt er sofort den Notfalldienst statt einer Wartezeit." },
    ],
    anfrageFelder: [
      "neue Patientin/neuer Patient oder Folgetermin (bei Tierarzt: Tierart)",
      "bei Physio: ob eine ärztliche Verordnung vorliegt",
      "Wunschzeiten",
      "keine Beschwerden im Detail erfragen; höchstens ein Stichwort, wenn die Person es von sich aus nennt",
    ],
    regeln: [
      "Keine Diagnosen, keine Therapie-, Medikamenten- oder Dosierungsratschläge.",
      "Notfall beim Menschen: Sanität 144; bei Vergiftung Tox Info Suisse 145; Notfallnummer der Praxis bzw. des Notfalldienstes aus dem Wissen nennen. Tierarzt: Notfallnummer aus dem Wissen.",
      "So wenig Gesundheitsdaten wie möglich erfassen.",
    ],
    beispielSzenario: "Eine Patientin mit Verordnung fragt, ob sie nächste Woche einen Termin bekommt und ob die Kosten übernommen werden. Der Assistent antwortet zu Kosten nur aus dem Wissen, fragt Wunschzeiten ab, nimmt Name und Telefon auf, ohne nach Details zu den Beschwerden zu fragen, und bestätigt den Rückruf.",
    mailFokus: "Das Telefon am Empfang klingelt ständig mit den gleichen Fragen, während das Team bei Patientinnen und Patienten ist.",
    argumente: ["Empfang entlasten, ohne Erreichbarkeit zu verlieren.", "Notfälle werden sofort richtig weitergeleitet."],
    einwaende: [EINWAND_FALSCH, { einwand: "Datenschutz ist bei uns heikel.", antwort: "Genau darum fragt der Assistent keine Beschwerden ab, sondern nur Termin und Kontakt. Wir regeln den Datenschutz schriftlich, und Sie nennen den Chat in Ihrer Datenschutzerklärung." }],
  },
  {
    id: "allgemein",
    name: "Andere Branche",
    suchbegriffe: [],
    saison: "Ganzjährig.",
    nutzen: [
      { titel: "Antwortet rund um die Uhr", text: "Kennt Ihre Leistungen, Zeiten und Kontaktdaten aus Ihrer Website und beantwortet Fragen sofort, auch abends und am Wochenende." },
      { titel: "Nimmt Anfragen und Termine auf", text: "Fragt nach Anliegen, Name, Telefonnummer und Wunschtermin. Sie bekommen jede Anfrage fertig zusammengefasst." },
      { titel: "Sie werden sofort benachrichtigt", text: "Per Mail oder WhatsApp, auf Wunsch mit Eintrag in Ihren Kalender. Kein Kontakt geht mehr verloren." },
    ],
    anfrageFelder: ["worum es geht (kurz das Wichtigste, z. B. Art der Leistung, Umfang, Ort)", "Wunschtermin bzw. wann ein Rückruf passt"],
    regeln: [],
    beispielSzenario: "Ein Interessent fragt nach einer typischen Leistung des Betriebs. Der Assistent beantwortet die Frage aus dem Wissen, fragt die wichtigsten Angaben für eine Anfrage ab, nimmt Name und Kontakt auf und bestätigt, dass der Betrieb sich meldet.",
    mailFokus: "Anfragen kommen oft dann, wenn niemand abnehmen kann, und gehen dann an den nächsten Anbieter.",
    argumente: ["Keine verpassten Anfragen mehr.", "Fragen werden sofort beantwortet."],
    einwaende: [EINWAND_KOSTEN, EINWAND_KI, EINWAND_FALSCH],
  },
];

export const BRANCHEN_IDS = BRANCHEN.map((b) => b.id) as [string, ...string[]];

export function branche(id: string | undefined | null): Branche {
  return BRANCHEN.find((b) => b.id === id) ?? BRANCHEN[BRANCHEN.length - 1];
}

export function istBranche(id: unknown): id is string {
  return typeof id === "string" && BRANCHEN.some((b) => b.id === id);
}

/** Kurzfassung aller Vorlagen für den Bau-Prompt (Claude wählt die passende). */
export function branchenUebersicht(): string {
  return BRANCHEN.map((b) => `- ${b.id}: ${b.name}`).join("\n");
}

/** Für das Studio (ohne Prompt-Texte). */
export function branchenFuersStudio() {
  return BRANCHEN.map((b) => ({
    id: b.id, name: b.name, suchbegriffe: b.suchbegriffe, saison: b.saison, heikel: b.heikel ?? "",
    argumente: b.argumente, einwaende: b.einwaende, anfrageFelder: b.anfrageFelder,
  }));
}
