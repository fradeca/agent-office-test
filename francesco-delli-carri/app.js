/* Animazioni di scorrimento "a video": i valori di animazione seguono la
   posizione di scroll con un lerp (smorzamento) in requestAnimationFrame,
   così immagini, testi e strisce si muovono in modo continuo e fluido.
   Senza JS — o con movimento ridotto — tutta la pagina resta leggibile. */
(function () {
  "use strict";

  var yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  /* Due viste (Technical / Management): attiva anche con movimento ridotto,
     perché è un contenuto, non un'animazione. */
  (function initViews() {
    var tabs = {
      technical: document.getElementById("tab-technical"),
      management: document.getElementById("tab-management")
    };
    var panels = {
      technical: document.getElementById("panel-technical"),
      management: document.getElementById("panel-management")
    };
    if (!tabs.technical || !tabs.management || !panels.technical || !panels.management) return;
    function selectView(name) {
      Object.keys(tabs).forEach(function (key) {
        var on = key === name;
        tabs[key].classList.toggle("active", on);
        tabs[key].setAttribute("aria-selected", on ? "true" : "false");
        panels[key].classList.toggle("active", on);
        panels[key].hidden = !on;
      });
    }
    tabs.technical.addEventListener("click", function () { selectView("technical"); });
    tabs.management.addEventListener("click", function () { selectView("management"); });
    [tabs.technical, tabs.management].forEach(function (tab) {
      tab.addEventListener("keydown", function (e) {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        var next = tab === tabs.technical ? tabs.management : tabs.technical;
        selectView(next === tabs.management ? "management" : "technical");
        next.focus();
      });
    });
    selectView("technical");
  })();

  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced) {
    document.documentElement.classList.add("js-noanim");
    return;
  }
  document.documentElement.classList.add("js-anim");

  function clamp(v, min, max) { return Math.min(max, Math.max(min, v)); }

  /* --- Reveal on scroll --------------------------------------------- */
  var revealEls = document.querySelectorAll(".reveal, .reveal-card, .reveal-row");
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("inview");
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -8% 0px" });
    revealEls.forEach(function (el) { io.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add("inview"); });
  }

  /* --- Manifesto: parole che si "accendono" con lo scroll ----------- */
  var manifesto = document.getElementById("manifestoText");
  var words = [];
  if (manifesto) {
    var parts = manifesto.textContent.trim().split(/\s+/);
    manifesto.textContent = "";
    parts.forEach(function (word) {
      var span = document.createElement("span");
      span.className = "w";
      span.textContent = word;
      manifesto.appendChild(span);
      manifesto.appendChild(document.createTextNode(" "));
      words.push(span);
    });
  }

  /* --- Elementi con animazione legata (scrub) allo scroll ----------- */
  var progressBar = document.getElementById("progressBar");
  var hero = document.getElementById("hero");
  var heroWord = document.querySelector("[data-hero-word]");
  var heroPhoto = document.querySelector("[data-hero-photo]");
  var stripTrackEl = document.getElementById("stripTrack");
  var marqueeTrack = document.querySelector("[data-marquee]");
  var marqueeSpanW = marqueeTrack && marqueeTrack.children[0] ? marqueeTrack.children[0].offsetWidth : 0;

  /* Scene esperienza: foto + titolo gigante + testi si muovono a velocità
     diverse mentre la scena resta "appesa" (sticky) allo schermo. */
  var scenes = Array.prototype.map.call(document.querySelectorAll("[data-scene]"), function (scene) {
    return {
      root: scene,
      dir: parseFloat(scene.getAttribute("data-dir") || "1"),
      img: scene.querySelector("[data-scene-img]"),
      title: scene.querySelector("[data-scene-title]"),
      content: scene.querySelector("[data-scene-content]"),
      overlay: scene.querySelector("[data-scene-overlay]"),
      items: scene.querySelectorAll(".scene-list li")
    };
  });

  /* Sfondi fotografici delle sezioni + parole giganti che li attraversano */
  var bgShifts = Array.prototype.map.call(document.querySelectorAll("[data-bgshift]"), function (img) {
    return { el: img, root: img.closest("section") || img.parentElement };
  });
  var drifts = Array.prototype.map.call(document.querySelectorAll("[data-drift]"), function (el) {
    return { el: el, dir: parseFloat(el.getAttribute("data-drift") || "1"), root: el.closest("section") || el.parentElement };
  });
  function sectionProgress(root) {
    var r = root.getBoundingClientRect();
    return clamp((vhGlobal * 1.05 - r.top) / (r.height + vhGlobal * 0.35), 0, 1);
  }
  var vhGlobal = window.innerHeight;

  /* Striscia Ambiti: si sposta a mano (frecce, trascinamento col mouse,
     swipe col dito) — la pagina non la trascina più da sola. */
  if (stripTrackEl) {
    var stripPrev = document.getElementById("stripPrev");
    var stripNext = document.getElementById("stripNext");
    var stripCounter = document.getElementById("stripCounter");
    var stripPanels = stripTrackEl.querySelectorAll(".panel");
    function stripStep() { return stripPanels.length ? stripPanels[0].offsetWidth + 22 : 320; }
    function stripUpdateCounter() {
      if (!stripCounter || !stripPanels.length) return;
      var idx = clamp(Math.round(stripTrackEl.scrollLeft / stripStep()) + 1, 1, stripPanels.length);
      stripCounter.textContent = (idx < 10 ? "0" : "") + idx + " / " + (stripPanels.length < 10 ? "0" : "") + stripPanels.length;
    }
    if (stripPrev) stripPrev.addEventListener("click", function () { stripTrackEl.scrollBy({ left: -stripStep(), behavior: "smooth" }); });
    if (stripNext) stripNext.addEventListener("click", function () { stripTrackEl.scrollBy({ left: stripStep(), behavior: "smooth" }); });
    stripTrackEl.addEventListener("scroll", stripUpdateCounter, { passive: true });
    stripUpdateCounter();
    stripTrackEl.querySelectorAll("img").forEach(function (img) { img.setAttribute("draggable", "false"); });

    var dragging = false, dragStartX = 0, dragStartScroll = 0;
    stripTrackEl.addEventListener("pointerdown", function (e) {
      if (e.pointerType !== "mouse") return;
      dragging = true;
      dragStartX = e.clientX;
      dragStartScroll = stripTrackEl.scrollLeft;
      stripTrackEl.classList.add("dragging");
      try { stripTrackEl.setPointerCapture(e.pointerId); } catch (err) {}
    });
    stripTrackEl.addEventListener("pointermove", function (e) {
      if (!dragging) return;
      stripTrackEl.scrollLeft = dragStartScroll - (e.clientX - dragStartX);
    });
    function endDrag() { dragging = false; stripTrackEl.classList.remove("dragging"); }
    stripTrackEl.addEventListener("pointerup", endDrag);
    stripTrackEl.addEventListener("pointercancel", endDrag);
  }

  window.addEventListener("resize", function () {
    vhGlobal = window.innerHeight;
    marqueeSpanW = marqueeTrack && marqueeTrack.children[0] ? marqueeTrack.children[0].offsetWidth : 0;
  });

  var smoothed = window.scrollY || 0;

  function frame() {
    var target = window.scrollY || 0;
    smoothed += (target - smoothed) * 0.085;
    if (Math.abs(target - smoothed) < 0.05) smoothed = target;

    var vh = window.innerHeight;
    var maxScroll = Math.max(1, document.documentElement.scrollHeight - vh);

    if (progressBar) progressBar.style.width = (smoothed / maxScroll * 100).toFixed(2) + "%";

    /* Hero: la parola gigante scorre di lato, la foto si stabilizza */
    if (hero) {
      var hp = clamp(smoothed / (hero.offsetHeight * 0.85), 0, 1);
      if (heroWord) {
        heroWord.style.transform = "translateX(" + (-hp * heroWord.offsetWidth * 0.22).toFixed(1) + "px)";
      }
      if (heroPhoto) {
        var scale = 1.12 - hp * 0.12;
        heroPhoto.style.transform =
          "translateY(" + (hp * 36).toFixed(1) + "px) scale(" + scale.toFixed(3) + ")";
      }
    }

    /* Manifesto: accensione progressiva parola per parola */
    if (manifesto && words.length) {
      var mRect = manifesto.getBoundingClientRect();
      var mp = clamp((vh * 0.88 - mRect.top) / (mRect.height * 0.95), 0, 1);
      var lit = mp * words.length;
      for (var i = 0; i < words.length; i++) {
        var w = clamp(lit - i, 0, 1);
        words[i].style.opacity = (0.14 + w * 0.86).toFixed(2);
      }
    }

    /* Scene: progresso 0→1 mentre la scena sticky attraversa lo schermo */
    scenes.forEach(function (s) {
      var sRect = s.root.getBoundingClientRect();
      var total = s.root.offsetHeight - vh;
      if (total <= 0) return;
      /* Usa la posizione "smorzata" per restare in sincrono con le altre animazioni */
      var effTop = sRect.top + (target - smoothed);
      var p = clamp(-effTop / total, 0, 1);
      if (s.img) {
        s.img.style.transform =
          "scale(" + (1.22 - p * 0.15).toFixed(3) + ") translateY(" + ((0.5 - p) * 7).toFixed(2) + "%)";
      }
      if (s.title) {
        s.title.style.transform = "translateX(" + ((0.5 - p) * 36 * s.dir).toFixed(2) + "vw)";
      }
      if (s.overlay) s.overlay.style.opacity = (0.78 + p * 0.22).toFixed(2);
      if (s.content) {
        s.content.style.transform = "translateY(" + ((1 - p) * 46).toFixed(1) + "px)";
        s.content.style.opacity = clamp((p - 0.02) * 2.4, 0, 1).toFixed(2);
      }
      for (var i = 0; i < s.items.length; i++) {
        var local = clamp((p - (0.2 + i * 0.13)) / 0.16, 0, 1);
        s.items[i].style.opacity = (0.18 + local * 0.82).toFixed(2);
        s.items[i].style.transform = "translateY(" + ((1 - local) * 24).toFixed(1) + "px)";
      }
    });

    /* Sfondi foto: parallasse verticale dolce dentro la loro sezione */
    bgShifts.forEach(function (b) {
      var bp = sectionProgress(b.root);
      b.el.style.transform = "translateY(" + ((0.5 - bp) * 10).toFixed(2) + "%)";
    });
    /* Parole giganti: attraversano la foto in orizzontale con lo scroll */
    drifts.forEach(function (d) {
      var dp = sectionProgress(d.root);
      d.el.style.transform = "translateX(" + ((0.5 - dp) * 34 * d.dir).toFixed(2) + "vw)";
    });

    /* Marquee: scorre in continuazione con lo scroll */
    if (marqueeTrack && marqueeSpanW > 0) {
      var x = -(smoothed * 0.18) % marqueeSpanW;
      marqueeTrack.style.transform = "translateX(" + x.toFixed(1) + "px)";
    }

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
