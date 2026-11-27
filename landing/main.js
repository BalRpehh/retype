(function () {
  "use strict";

  /* Mobile navigation */

  var navToggle = document.querySelector(".nav-toggle");
  var siteNav = document.getElementById("site-nav");

  function closeNav() {
    if (!navToggle || !siteNav) {
      return;
    }
    siteNav.classList.remove("is-open");
    navToggle.setAttribute("aria-expanded", "false");
    navToggle.textContent = "Menu";
  }

  if (navToggle && siteNav) {
    navToggle.addEventListener("click", function () {
      var isOpen = siteNav.classList.toggle("is-open");
      navToggle.setAttribute("aria-expanded", String(isOpen));
      navToggle.textContent = isOpen ? "Close" : "Menu";
    });

    siteNav.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", closeNav);
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        closeNav();
      }
    });

    document.addEventListener("click", function (event) {
      if (!siteNav.classList.contains("is-open")) {
        return;
      }
      if (
        event.target instanceof Node &&
        !siteNav.contains(event.target) &&
        !navToggle.contains(event.target)
      ) {
        closeNav();
      }
    });
  }

  /* Copy-to-clipboard buttons */

  function fallbackCopy(text) {
    var textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.className = "clipboard-proxy";
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);

    var copied = false;
    try {
      copied = document.execCommand("copy");
    } catch {
      copied = false;
    }

    textarea.remove();
    return copied;
  }

  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // Fall through to the selection-based copy path.
      }
    }
    return fallbackCopy(text);
  }

  document.querySelectorAll("[data-copy-target]").forEach(function (button) {
    button.addEventListener("click", async function () {
      var targetId = button.getAttribute("data-copy-target");
      var target = targetId ? document.getElementById(targetId) : null;
      if (!target) {
        return;
      }

      var original = button.textContent;
      var copied = await copyText(target.textContent || "");

      button.textContent = copied ? "Copied" : "Select";
      button.disabled = true;
      window.setTimeout(function () {
        button.textContent = original;
        button.disabled = false;
      }, 1600);
    });
  });

  /* Animated typing preview */

  var codeEl = document.getElementById("demo-code");
  var wpmEl = document.getElementById("demo-wpm");
  var accuracyEl = document.getElementById("demo-accuracy");
  var timeEl = document.getElementById("demo-time");
  var progressLabel = document.getElementById("demo-progress-label");
  var progressFill = document.getElementById("demo-progress-fill");

  if (!codeEl || !wpmEl || !accuracyEl || !timeEl || !progressLabel || !progressFill) {
    return;
  }

  var segments = [
    { text: "const ", cls: "tok-keyword" },
    { text: "greet", cls: "tok-name" },
    { text: " = (", cls: "tok-punctuation" },
    { text: "name", cls: "tok-type" },
    { text: ": ", cls: "tok-punctuation" },
    { text: "string", cls: "tok-type" },
    { text: ") => {", cls: "tok-punctuation" },
    { text: "\n  ", cls: "" },
    { text: "return", cls: "tok-keyword" },
    { text: " ", cls: "" },
    { text: "`Hello, ${name}!`", cls: "tok-string" },
    { text: ";\n", cls: "tok-punctuation" },
    { text: "};", cls: "tok-punctuation" },
  ];

  var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var characters = [];
  var nodes = [];
  var caretEl = document.createElement("span");
  var typed = 0;
  var startedAt = 0;
  var typeTimer = null;
  var restartTimer = null;

  caretEl.className = "demo-caret";
  caretEl.setAttribute("aria-hidden", "true");

  function formatTime(ms) {
    var totalSeconds = Math.max(0, Math.floor(ms / 1000));
    var minutes = Math.floor(totalSeconds / 60);
    var seconds = totalSeconds % 60;
    return minutes + ":" + String(seconds).padStart(2, "0");
  }

  function moveCaret() {
    codeEl.insertBefore(caretEl, nodes[typed] || null);
  }

  function buildCode() {
    codeEl.replaceChildren();
    characters = [];
    nodes = [];
    typed = 0;
    startedAt = 0;

    segments.forEach(function (segment) {
      Array.from(segment.text).forEach(function (character) {
        var span = document.createElement("span");
        span.className = "demo-ch pending" + (segment.cls ? " " + segment.cls : "");
        span.textContent = character;
        codeEl.appendChild(span);
        characters.push(character);
        nodes.push(span);
      });
    });

    codeEl.appendChild(caretEl);
    moveCaret();
    updateMetrics();
  }

  function updateMetrics() {
    var elapsed = startedAt ? Date.now() - startedAt : 0;
    var minutes = elapsed / 60000;
    var wpm = minutes > 0 ? Math.round(typed / 5 / minutes) : 0;

    wpmEl.textContent = String(Math.max(0, Math.min(199, wpm)));
    accuracyEl.textContent = "100%";
    timeEl.textContent = formatTime(elapsed);
    progressLabel.textContent = typed + " / " + characters.length;
    progressFill.style.width = (characters.length ? (typed / characters.length) * 100 : 0) + "%";
  }

  function finishDemo() {
    typeTimer = null;
    updateMetrics();
    restartTimer = window.setTimeout(startDemo, 3600);
  }

  function typeNext() {
    typeTimer = null;

    if (typed >= characters.length) {
      finishDemo();
      return;
    }

    if (!startedAt) {
      startedAt = Date.now();
    }

    var span = nodes[typed];
    span.classList.remove("pending");
    span.classList.add("correct");
    typed += 1;

    // Match the extension's auto-skip indent: after a newline, jump over
    // leading whitespace so the preview shows the feature in action.
    if (characters[typed - 1] === "\n") {
      while (typed < characters.length && (characters[typed] === " " || characters[typed] === "\t")) {
        nodes[typed].classList.remove("pending");
        nodes[typed].classList.add("skipped");
        typed += 1;
      }
    }

    moveCaret();
    updateMetrics();

    if (typed >= characters.length) {
      finishDemo();
      return;
    }

    var delay = 150 + Math.random() * 35;
    typeTimer = window.setTimeout(typeNext, delay);
  }

  function startDemo() {
    window.clearTimeout(typeTimer);
    window.clearTimeout(restartTimer);
    typeTimer = null;
    restartTimer = null;

    buildCode();

    if (reducedMotion) {
      nodes.forEach(function (node) {
        node.classList.remove("pending");
        node.classList.add("correct");
      });
      typed = characters.length;
      startedAt = 0;
      moveCaret();
      wpmEl.textContent = "72";
      accuracyEl.textContent = "100%";
      timeEl.textContent = "0:11";
      progressLabel.textContent = typed + " / " + characters.length;
      progressFill.style.width = "100%";
      return;
    }

    typeTimer = window.setTimeout(typeNext, 700);
  }

  startDemo();
})();
