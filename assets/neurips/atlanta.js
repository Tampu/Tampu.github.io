/* NeurIPS 2026 Atlanta meeting page: format/topic selection, availability grid, request form. */
(function () {
  "use strict";

  var FORMATS = {
    one2one: "One-on-one meeting",
    lunch: "Group lunch",
    discussion: "Research discussion",
  };
  var TOPICS = {
    tables: "Reasoning over tables & semi-structured data",
    visual: "Multimodal reasoning over charts, diagrams & maps",
    grounding: "Evidence grounding, attribution & trustworthy AI",
    retrieval: "Table retrieval, multi-table QA & Text-to-SQL",
    generation: "Structure generation & information synchronization",
    applications: "Applied AI for healthcare & education",
  };
  var STORE = "neurips-atlanta-2026-gupta";
  var picks = new Set();
  var topics = new Set();
  var slots = new Set();

  var form = document.getElementById("interest");
  var panel = document.getElementById("panel");
  var bar = document.getElementById("picked-bar");
  var barCount = document.getElementById("picked-count");
  var err = document.getElementById("err");
  var sendBtn = document.getElementById("send");
  var formInView = false;

  function toggle(set, key) {
    if (set.has(key)) set.delete(key);
    else set.add(key);
  }

  function sync() {
    document.querySelectorAll("[data-pick]").forEach(function (el) {
      el.setAttribute("aria-pressed", picks.has(el.dataset.pick) ? "true" : "false");
    });
    document.querySelectorAll("[data-topic]").forEach(function (el) {
      el.setAttribute("aria-pressed", topics.has(el.dataset.topic) ? "true" : "false");
    });
    document.querySelectorAll("[data-slot]").forEach(function (el) {
      el.setAttribute("aria-pressed", slots.has(el.dataset.slot) ? "true" : "false");
    });
    var parts = [];
    if (picks.size) parts.push(picks.size + (picks.size === 1 ? " format" : " formats"));
    if (topics.size) parts.push(topics.size + (topics.size === 1 ? " topic" : " topics"));
    barCount.textContent = parts.join(" · ") + " selected";
    bar.classList.toggle("show", picks.size + topics.size > 0 && !formInView && !panel.classList.contains("is-sent"));
  }

  document.addEventListener("click", function (e) {
    var el = e.target.closest("[data-slot]");
    if (el) {
      toggle(slots, el.dataset.slot);
      return sync();
    }
    el = e.target.closest("[data-topic]");
    if (el) {
      toggle(topics, el.dataset.topic);
      return sync();
    }
    el = e.target.closest("[data-pick]");
    if (el) {
      toggle(picks, el.dataset.pick);
      sync();
    }
  });

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(
      function (entries) {
        formInView = entries[0].isIntersecting;
        sync();
      },
      { threshold: 0.15 },
    ).observe(document.getElementById("request"));
  }

  function val(name) {
    var el = form.elements[name];
    return el ? String(el.value || "").trim() : "";
  }

  // keep selections in page order
  function ordered(attr, set) {
    var seen = {};
    return Array.prototype.map
      .call(form.querySelectorAll("[data-" + attr + "]"), function (b) {
        return b.dataset[attr];
      })
      .filter(function (v) {
        if (!set.has(v) || seen[v]) return false;
        seen[v] = true;
        return true;
      });
  }

  function payload() {
    var f = ordered("pick", picks).map(function (k) {
      return FORMATS[k];
    });
    var t = ordered("topic", topics).map(function (k) {
      return TOPICS[k];
    });
    var a = ordered("slot", slots);
    return {
      submitted_at: new Date().toISOString(),
      page: "neurips-atlanta-2026",
      name: val("name"),
      email: val("email"),
      affiliation: val("affiliation"),
      role: val("role"),
      links: val("links"),
      formats: f.join("; ") || "Not specified",
      one_to_one: picks.has("one2one") ? "yes" : "",
      group_lunch: picks.has("lunch") ? "yes" : "",
      research_discussion: picks.has("discussion") ? "yes" : "",
      topics: t.join("; "),
      availability: a.join("; "),
      note: val("note"),
      source: new URLSearchParams(location.search).get("src") || document.referrer || "direct",
      _subject: "NeurIPS Atlanta meeting request: " + val("name"),
    };
  }

  function showSent(data, viaMail) {
    document.getElementById("done-title").textContent = viaMail ? "One more step" : "Request received";
    document.getElementById("done-msg").textContent = viaMail
      ? "Your email app should have opened with your request. Please send that email to complete it."
      : "Thank you. A confirmation will be sent to " + data.email + " once times are set.";
    panel.classList.add("is-sent");
    sync();
    panel.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function remember(data) {
    try {
      localStorage.setItem(
        STORE,
        JSON.stringify({
          picks: Array.from(picks),
          topics: Array.from(topics),
          slots: Array.from(slots),
          name: data.name,
          email: data.email,
          affiliation: data.affiliation,
          links: data.links,
          role: data.role,
        }),
      );
    } catch (e) {}
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    err.textContent = "";
    if (form.elements.website.value) return; // bot
    var data = payload();
    if (!data.name) {
      err.textContent = "Please enter your name.";
      form.elements.name.focus();
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
      err.textContent = "Please enter a valid email address.";
      form.elements.email.focus();
      return;
    }
    if (!picks.size) {
      err.textContent = "Please select at least one meeting format.";
      return;
    }

    var endpoint = (form.dataset.endpoint || "").trim();
    if (!endpoint) {
      var body = ["name", "email", "affiliation", "role", "links", "formats", "topics", "availability", "note"]
        .filter(function (k) {
          return data[k];
        })
        .map(function (k) {
          return k.charAt(0).toUpperCase() + k.slice(1) + ": " + data[k];
        })
        .join("\n");
      location.href = "mailto:" + form.dataset.email + "?subject=" + encodeURIComponent(data._subject) + "&body=" + encodeURIComponent(body);
      remember(data);
      showSent(data, true);
      return;
    }

    sendBtn.disabled = true;
    sendBtn.textContent = "Submitting…";
    var appsScript = /script\.google(usercontent)?\.com/.test(endpoint);
    fetch(endpoint, {
      method: "POST",
      mode: appsScript ? "no-cors" : "cors",
      headers: { Accept: "application/json" },
      body: new URLSearchParams(data),
    })
      .then(function (r) {
        if (!appsScript && !r.ok) throw new Error(r.status);
        remember(data);
        showSent(data, false);
      })
      .catch(function () {
        err.textContent = "The request couldn't be sent. Please try again, or email " + form.dataset.email + ".";
      })
      .finally(function () {
        sendBtn.disabled = false;
        sendBtn.textContent = "Submit request";
      });
  });

  document.getElementById("again").addEventListener("click", function () {
    panel.classList.remove("is-sent");
    sync();
    form.elements.name.focus({ preventScroll: true });
  });

  // gentle reveal of each section as it scrolls into view
  if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) {
            en.target.classList.add("in");
            io.unobserve(en.target);
          }
        });
      },
      { threshold: 0.12 },
    );
    document.querySelectorAll("main > section:not(.hero) .wrap").forEach(function (el) {
      el.classList.add("reveal");
      io.observe(el);
    });
  }

  // returning visitor: restore selections and details
  try {
    var saved = JSON.parse(localStorage.getItem(STORE) || "null");
    if (saved) {
      (saved.picks || []).forEach(function (k) {
        if (FORMATS[k]) picks.add(k);
      });
      (saved.topics || []).forEach(function (k) {
        if (TOPICS[k]) topics.add(k);
      });
      (saved.slots || []).forEach(function (v) {
        slots.add(v);
      });
      ["name", "email", "affiliation", "links"].forEach(function (k) {
        if (saved[k] && form.elements[k]) form.elements[k].value = saved[k];
      });
      if (saved.role) {
        var r = form.querySelector('input[name="role"][value="' + saved.role.replace(/"/g, "") + '"]');
        if (r) r.checked = true;
      }
    }
  } catch (e) {}
  sync();
})();
