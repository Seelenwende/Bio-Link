/* KI-Assistent – Chatfenster zum Einbinden auf der Website eines Betriebs.

   Einbinden (eine Zeile vor </body>):
     <script src="https://DEINE-SEITE/agenten/widget.js" data-agent="AGENT-ID" async></script>

   Optionen (als data-Attribute am Script-Tag):
     data-offen="1"             Fenster beim Laden öffnen
     data-ziel="#chat"          im angegebenen Element anzeigen statt als schwebende Blase
     data-datenschutz="URL"     Link zur Datenschutzerklärung des Betriebs im Fuss des Fensters
   Von aussen steuerbar: window.KIAssistent.oeffnen() / .schliessen() */
(function () {
  "use strict";
  var script = document.currentScript || document.querySelector("script[data-agent]");
  if (!script) return;
  var AGENT = script.getAttribute("data-agent") || "";
  if (!/^[A-Za-z0-9_-]{10,16}$/.test(AGENT)) return;
  var API = new URL(script.src, location.href).origin + "/api/agenten";
  var ZIEL = script.getAttribute("data-ziel");
  var AUTO_OFFEN = script.getAttribute("data-offen") === "1";
  var DATENSCHUTZ = script.getAttribute("data-datenschutz") || "";
  var SPEICHER = "kia:" + AGENT;

  var cfg = null;
  var verlauf = []; // [{ role: "user"|"assistant", content }]
  var wartet = false;
  var offen = false;

  function lies() {
    try { return JSON.parse(sessionStorage.getItem(SPEICHER) || "null"); } catch (e) { return null; }
  }
  function merke() {
    try { sessionStorage.setItem(SPEICHER, JSON.stringify(verlauf.slice(-30))); } catch (e) { /* privat */ }
  }

  function textFarbe(hex) {
    var h = hex.replace("#", "");
    var r = parseInt(h.substr(0, 2), 16), g = parseInt(h.substr(2, 2), 16), b = parseInt(h.substr(4, 2), 16);
    var lum = [r, g, b].map(function (c) { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
    var L = 0.2126 * lum[0] + 0.7152 * lum[1] + 0.0722 * lum[2];
    return L > 0.45 ? "#111827" : "#ffffff";
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; });
  }
  function formatiere(s) {
    var t = esc(s);
    t = t.replace(/\bhttps?:\/\/[^\s<]+[^\s<.,;:!?)]/g, function (u) { return '<a href="' + u + '" target="_blank" rel="noopener">' + u + "</a>"; });
    t = t.replace(/(^|[\s(])([\w.+-]+@[\w-]+\.[\w.-]+\w)/g, '$1<a href="mailto:$2">$2</a>');
    return t.replace(/\n/g, "<br>");
  }

  var CSS = [
    ":host{all:initial}",
    "*{box-sizing:border-box;font-family:ui-sans-serif,system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif}",
    ".blase{position:fixed;right:20px;bottom:20px;z-index:2147483000;width:60px;height:60px;border-radius:50%;border:0;cursor:pointer;background:var(--f);color:var(--ft);box-shadow:0 10px 30px -8px rgba(0,0,0,.45);display:grid;place-items:center;transition:transform .15s}",
    ".blase:hover{transform:scale(1.06)}",
    ".blase svg{width:28px;height:28px}",
    ".gruss{position:fixed;right:20px;bottom:92px;z-index:2147483000;max-width:260px;background:#fff;color:#111827;border-radius:14px;padding:12px 14px;font-size:14px;line-height:1.4;box-shadow:0 10px 30px -10px rgba(0,0,0,.35);cursor:pointer}",
    ".gruss button{position:absolute;top:2px;right:6px;border:0;background:none;color:#6b7280;font-size:16px;cursor:pointer}",
    ".fenster{position:fixed;right:20px;bottom:92px;z-index:2147483001;width:380px;max-width:calc(100vw - 24px);height:600px;max-height:calc(100vh - 116px);background:#fff;color:#111827;border-radius:18px;box-shadow:0 24px 60px -16px rgba(0,0,0,.45);display:flex;flex-direction:column;overflow:hidden}",
    ":host(.inline) .fenster{position:relative;right:auto;bottom:auto;width:100%;max-width:none;height:100%;max-height:none;box-shadow:0 18px 50px -20px rgba(0,0,0,.35)}",
    ".kopf{background:var(--f);color:var(--ft);padding:14px 14px 14px 16px;display:flex;align-items:center;gap:12px}",
    ".kopf .logo{width:40px;height:40px;border-radius:50%;background:#fff;display:grid;place-items:center;overflow:hidden;flex:none}",
    ".kopf .logo img{max-width:86%;max-height:86%;object-fit:contain}",
    ".kopf .logo span{font-weight:700;color:var(--f);font-size:17px}",
    ".kopf .name{font-weight:650;font-size:15px;line-height:1.2}",
    ".kopf .sub{font-size:12px;opacity:.85;display:flex;align-items:center;gap:6px}",
    ".kopf .sub i{width:7px;height:7px;border-radius:50%;background:#4ade80;display:inline-block}",
    ".kopf .knopf{margin-left:auto;border:0;background:transparent;color:inherit;cursor:pointer;padding:6px;border-radius:8px;opacity:.85;font-size:13px}",
    ".kopf .knopf:hover{opacity:1;background:rgba(255,255,255,.15)}",
    ".kopf .knopf + .knopf{margin-left:0}",
    ".liste{flex:1;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:10px;background:#f6f7f9}",
    ".msg{max-width:85%;padding:10px 13px;border-radius:16px;font-size:14.5px;line-height:1.45;white-space:normal;word-wrap:break-word}",
    ".msg a{color:inherit;text-decoration:underline}",
    ".bot{background:#fff;border:1px solid #e5e7eb;border-bottom-left-radius:5px;align-self:flex-start}",
    ".ich{background:var(--f);color:var(--ft);border-bottom-right-radius:5px;align-self:flex-end}",
    ".fehler{background:#fef2f2;color:#991b1b;border:1px solid #fecaca;align-self:center;font-size:13px}",
    ".ok{align-self:flex-start;font-size:12.5px;color:#047857;background:#ecfdf5;border:1px solid #a7f3d0;border-radius:999px;padding:4px 10px}",
    ".tippt{display:flex;gap:4px;padding:14px}",
    ".tippt i{width:7px;height:7px;border-radius:50%;background:#9ca3af;animation:h 1.2s infinite}",
    ".tippt i:nth-child(2){animation-delay:.15s}.tippt i:nth-child(3){animation-delay:.3s}",
    "@keyframes h{0%,60%,100%{transform:translateY(0);opacity:.5}30%{transform:translateY(-4px);opacity:1}}",
    ".chips{display:flex;flex-wrap:wrap;gap:6px;padding:0 16px 10px;background:#f6f7f9}",
    ".chips button{border:1px solid var(--f);color:var(--f);background:#fff;border-radius:999px;padding:7px 12px;font-size:13px;cursor:pointer}",
    ".chips button:hover{background:var(--f);color:var(--ft)}",
    "form{display:flex;gap:8px;padding:10px;border-top:1px solid #e5e7eb;background:#fff}",
    "textarea{flex:1;resize:none;border:1px solid #d1d5db;border-radius:12px;padding:10px 12px;font-size:16px;line-height:1.35;max-height:120px;outline:none;color:#111827;background:#fff}",
    "textarea:focus{border-color:var(--f);box-shadow:0 0 0 3px color-mix(in srgb,var(--f) 20%,transparent)}",
    "form button{border:0;border-radius:12px;background:var(--f);color:var(--ft);width:44px;cursor:pointer;display:grid;place-items:center}",
    "form button:disabled{opacity:.5;cursor:default}",
    "form button svg{width:20px;height:20px}",
    ".fuss{font-size:11px;color:#6b7280;text-align:center;padding:0 10px 8px;background:#fff}",
    ".fuss a{color:inherit}",
    "@media (max-width:520px){:host(:not(.inline)) .fenster{right:0;bottom:0;width:100vw;max-width:100vw;height:100%;max-height:100%;border-radius:0}.gruss{right:12px}}",
    "[hidden]{display:none!important}",
  ].join("");

  var ICON_CHAT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>';
  var ICON_ZU = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  var ICON_SENDEN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

  var host, root, el = {};
  var T = { schliessen: "Schliessen" };

  function baue() {
    host = document.createElement("div");
    host.setAttribute("data-ki-assistent", AGENT);
    var ziel = ZIEL ? document.querySelector(ZIEL) : null;
    if (ziel) {
      host.className = "inline";
      host.style.cssText = "display:block;width:100%;height:100%";
      ziel.appendChild(host);
    } else {
      document.body.appendChild(host);
    }
    root = host.attachShadow({ mode: "open" });
    if (cfg.land === "DE" || cfg.land === "AT") T.schliessen = "Schlie\u00dfen";
    var farbe = /^#[0-9a-f]{6}$/i.test(cfg.farbe) ? cfg.farbe : "#2563eb";
    var sie = cfg.anrede !== "du";
    var initial = esc((cfg.betrieb || "?").trim().charAt(0).toUpperCase());
    root.innerHTML =
      "<style>" + CSS + ":host{--f:" + farbe + ";--ft:" + textFarbe(farbe) + "}</style>" +
      (ziel ? "" :
        '<div class="gruss" hidden><button type="button" aria-label="' + T.schliessen + '">×</button><span></span></div>' +
        '<button class="blase" type="button" aria-label="Chat öffnen">' + ICON_CHAT + "</button>") +
      '<section class="fenster" role="dialog" aria-label="Chat mit ' + esc(cfg.assistentName || cfg.betrieb) + '"' + (ziel ? "" : " hidden") + ">" +
        '<header class="kopf"><div class="logo">' + (cfg.logo ? '<img alt="" src="' + esc(cfg.logo) + '">' : "<span>" + initial + "</span>") + "</div>" +
          '<div><div class="name">' + esc(cfg.assistentName || cfg.betrieb || "Assistent") + '</div><div class="sub"><i></i>' + esc(cfg.betrieb || "") + " · KI-Assistent</div></div>" +
          '<button class="knopf neu" type="button" title="Neues Gespräch">Neu</button>' +
          (ziel ? "" : '<button class="knopf zu" type="button" aria-label="Chat ' + T.schliessen.toLowerCase() + '">' + ICON_ZU + "</button>") +
        "</header>" +
        '<div class="liste" aria-live="polite"></div>' +
        '<div class="chips"></div>' +
        '<form><textarea rows="1" maxlength="1500" placeholder="' + (sie ? "Ihre Nachricht …" : "Deine Nachricht …") + '" aria-label="Nachricht"></textarea>' +
          '<button type="submit" aria-label="Senden">' + ICON_SENDEN + "</button></form>" +
        '<div class="fuss">KI-Assistent – Antworten können Fehler enthalten' + (DATENSCHUTZ ? ' · <a href="' + esc(DATENSCHUTZ) + '" target="_blank" rel="noopener">Datenschutz</a>' : "") + "</div>" +
      "</section>";

    el.fenster = root.querySelector(".fenster");
    el.liste = root.querySelector(".liste");
    el.chips = root.querySelector(".chips");
    el.form = root.querySelector("form");
    el.text = root.querySelector("textarea");
    el.senden = root.querySelector("form button");
    el.blase = root.querySelector(".blase");
    el.gruss = root.querySelector(".gruss");

    var logoImg = root.querySelector(".kopf .logo img");
    if (logoImg) logoImg.addEventListener("error", function () { logoImg.parentNode.innerHTML = "<span>" + initial + "</span>"; });

    if (el.blase) el.blase.addEventListener("click", function () { offen ? schliessen() : oeffnen(); });
    var zu = root.querySelector(".zu");
    if (zu) zu.addEventListener("click", schliessen);
    root.querySelector(".neu").addEventListener("click", neuStarten);
    if (el.gruss) {
      el.gruss.querySelector("span").textContent = cfg.begruessung || "";
      el.gruss.addEventListener("click", function (e) {
        el.gruss.hidden = true;
        if (e.target.tagName !== "BUTTON") oeffnen();
      });
    }
    el.form.addEventListener("submit", function (e) { e.preventDefault(); sende(el.text.value); });
    el.text.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sende(el.text.value); }
    });
    el.text.addEventListener("input", function () {
      el.text.style.height = "auto";
      el.text.style.height = Math.min(120, el.text.scrollHeight) + "px";
    });
    root.addEventListener("keydown", function (e) { if (e.key === "Escape" && !ZIEL) schliessen(); });

    var gespeichert = lies();
    verlauf = Array.isArray(gespeichert) && gespeichert.length ? gespeichert : [{ role: "assistant", content: cfg.begruessung || "Hallo! Wie kann ich helfen?" }];
    zeichne();
    if (ziel || AUTO_OFFEN) oeffnen();
    else if (verlauf.length === 1 && cfg.begruessung) setTimeout(function () { if (!offen && el.gruss) el.gruss.hidden = false; }, 2500);
  }

  function zeichne() {
    el.liste.innerHTML = "";
    verlauf.forEach(function (m) { blase(m.role === "user" ? "ich" : "bot", m.content); });
    var nochKeineFrage = !verlauf.some(function (m) { return m.role === "user"; });
    el.chips.innerHTML = "";
    if (nochKeineFrage) {
      (cfg.vorschlaege || []).forEach(function (v) {
        var b = document.createElement("button");
        b.type = "button";
        b.textContent = v;
        b.addEventListener("click", function () { sende(v); });
        el.chips.appendChild(b);
      });
    }
    el.chips.hidden = !el.chips.children.length;
    unten();
  }

  function blase(art, text) {
    var d = document.createElement("div");
    d.className = "msg " + art;
    d.innerHTML = formatiere(text);
    el.liste.appendChild(d);
    unten();
    return d;
  }
  function unten() { el.liste.scrollTop = el.liste.scrollHeight; }

  function oeffnen() {
    offen = true;
    el.fenster.hidden = false;
    if (el.gruss) el.gruss.hidden = true;
    if (el.blase) { el.blase.innerHTML = ICON_ZU; el.blase.setAttribute("aria-label", "Chat " + T.schliessen.toLowerCase()); }
    unten();
    if (!ZIEL || window.innerWidth > 700) setTimeout(function () { el.text.focus(); }, 50);
  }
  function schliessen() {
    if (ZIEL) return;
    offen = false;
    el.fenster.hidden = true;
    if (el.blase) { el.blase.innerHTML = ICON_CHAT; el.blase.setAttribute("aria-label", "Chat öffnen"); el.blase.focus(); }
  }
  function neuStarten() {
    if (wartet) return;
    verlauf = [{ role: "assistant", content: cfg.begruessung || "Hallo! Wie kann ich helfen?" }];
    merke();
    zeichne();
    el.text.focus();
  }

  function warte(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function holeAntwort(job) {
    var bis = Date.now() + 120000;
    function runde(pause) {
      return warte(pause).then(function () {
        return fetch(API + "/status?job=" + encodeURIComponent(job)).then(function (r) { return r.json(); });
      }).then(function (d) {
        if (d.status === "pending") {
          if (Date.now() > bis) throw new Error("Die Antwort dauert zu lange. Bitte noch einmal versuchen.");
          return runde(900);
        }
        if (d.status === "done") return d;
        throw new Error(d.error || "Etwas ist schiefgelaufen.");
      });
    }
    return runde(700);
  }

  function sende(roh) {
    var text = String(roh || "").trim().slice(0, 1500);
    if (!text || wartet) return;
    wartet = true;
    el.senden.disabled = true;
    el.text.value = "";
    el.text.style.height = "auto";
    verlauf.push({ role: "user", content: text });
    merke();
    zeichne();
    var tippt = document.createElement("div");
    tippt.className = "msg bot tippt";
    tippt.innerHTML = "<i></i><i></i><i></i>";
    tippt.setAttribute("aria-label", "schreibt …");
    el.liste.appendChild(tippt);
    unten();

    fetch(API + "/send", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: AGENT, turns: verlauf.slice(-30) }),
    })
      .then(function (r) { return r.json().then(function (d) { if (!r.ok) throw new Error(d.error || "Senden fehlgeschlagen."); return d; }); })
      .then(function (d) { return holeAntwort(d.job); })
      .then(function (d) {
        tippt.remove();
        verlauf.push({ role: "assistant", content: d.reply });
        merke();
        blase("bot", d.reply);
        if (d.anfrage) {
          var ok = document.createElement("div");
          ok.className = "ok";
          ok.textContent = "✓ Anfrage an " + (cfg.betrieb || "den Betrieb") + " übermittelt";
          el.liste.appendChild(ok);
          unten();
        }
      })
      .catch(function (err) {
        tippt.remove();
        // Nachricht zurück ins Feld, damit nichts verloren geht.
        verlauf.pop();
        merke();
        zeichne();
        el.text.value = text;
        blase("fehler", err && err.message ? err.message : "Keine Verbindung. Bitte noch einmal versuchen.");
      })
      .then(function () {
        wartet = false;
        el.senden.disabled = false;
      });
  }

  function start() {
    fetch(API + "/agent?id=" + encodeURIComponent(AGENT))
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d || !d.agent || d.agent.status !== "fertig") return;
        cfg = d.agent;
        baue();
        window.KIAssistent = { oeffnen: oeffnen, schliessen: schliessen, neu: neuStarten };
        document.dispatchEvent(new CustomEvent("ki-assistent:bereit", { detail: cfg }));
      })
      .catch(function () { /* Assistent nicht erreichbar: Website bleibt wie sie ist */ });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
