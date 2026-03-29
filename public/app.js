// EU Rule - Minimal client-side JavaScript

(function () {
  "use strict";

  // Debounced search with live results
  const searchInputs = document.querySelectorAll('input[type="search"]');
  searchInputs.forEach(setupLiveSearch);

  function setupLiveSearch(input) {
    let dropdown = null;
    let timeout = null;

    input.addEventListener("input", function () {
      clearTimeout(timeout);
      const q = this.value.trim();
      if (q.length < 2) {
        removeDropdown();
        return;
      }
      timeout = setTimeout(() => fetchResults(q, input), 250);
    });

    input.addEventListener("blur", function () {
      setTimeout(removeDropdown, 200);
    });

    function fetchResults(query, anchor) {
      fetch("/api/search?q=" + encodeURIComponent(query))
        .then((r) => r.json())
        .then((results) => showDropdown(results, anchor))
        .catch(() => removeDropdown());
    }

    function showDropdown(results, anchor) {
      removeDropdown();
      if (results.length === 0) return;

      dropdown = document.createElement("div");
      dropdown.className = "search-dropdown";
      dropdown.style.cssText =
        "position:absolute;background:var(--pico-background-color,#fff);border:1px solid var(--eu-border,#d0d7de);border-radius:8px;max-height:300px;overflow-y:auto;z-index:100;box-shadow:0 4px 12px rgba(0,0,0,0.1);";

      results.slice(0, 8).forEach((law) => {
        const item = document.createElement("a");
        item.href = "/regulation/" + law.celex;
        item.style.cssText =
          "display:block;padding:0.5rem 1rem;text-decoration:none;border-bottom:1px solid #eee;font-size:0.9rem;";
        item.innerHTML =
          "<strong>" + escapeHtml(law.celex) + "</strong> " + escapeHtml(law.title);
        item.addEventListener("mousedown", (e) => e.preventDefault());
        dropdown.appendChild(item);
      });

      const parent = anchor.parentElement;
      parent.style.position = "relative";
      const rect = anchor.getBoundingClientRect();
      dropdown.style.width = rect.width + "px";
      dropdown.style.top = anchor.offsetTop + anchor.offsetHeight + "px";
      dropdown.style.left = anchor.offsetLeft + "px";
      parent.appendChild(dropdown);
    }

    function removeDropdown() {
      if (dropdown) {
        dropdown.remove();
        dropdown = null;
      }
    }
  }

  // Smooth scroll for anchor links
  document.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener("click", function (e) {
      const target = document.querySelector(this.getAttribute("href"));
      if (target) {
        e.preventDefault();
        target.scrollIntoView({ behavior: "smooth", block: "start" });
        history.replaceState(null, "", this.getAttribute("href"));
      }
    });
  });

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }
})();
