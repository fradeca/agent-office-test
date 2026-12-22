"use strict";

// L'app web funziona interamente nel renderer: nessuna API Node esposta.
window.addEventListener("DOMContentLoaded", () => {
  document.documentElement.dataset.desktop = "true";
});
