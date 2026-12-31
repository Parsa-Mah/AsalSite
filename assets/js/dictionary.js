(function () {
  "use strict";

  const root = document.getElementById("dict-root");
  if (!root) {
    return;
  }

  const data = window.AsalDictionary;
  const params = new URLSearchParams(window.location.search);
  const rawQuery = (params.get("mot") || params.get("word") || "").trim();

  function normalizeWord(value) {
    return String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z]/g, "");
  }

  function make(tag, className, text) {
    const node = document.createElement(tag);
    if (className) {
      node.className = className;
    }
    if (text !== undefined) {
      node.textContent = text;
    }
    return node;
  }

  function makeLink(href, text, external) {
    const link = document.createElement("a");
    link.href = href;
    link.textContent = text;
    if (external) {
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.appendChild(make("span", "visually-hidden", " (nouvel onglet)"));
    }
    return link;
  }

  function renderState(title, message) {
    const section = make("section", "dict-entry");
    section.appendChild(make("p", "eyebrow", "Dictionnaire · Le Mot"));
    section.appendChild(make("h1", "dict-word", title));
    section.appendChild(make("p", "dict-state-text", message));
    const actions = make("p", "dict-back");
    const link = makeLink("../wordle/index.html", "Aller au jeu Le Mot", false);
    actions.appendChild(link);
    section.appendChild(actions);
    root.replaceChildren(section);
    root.hidden = false;
    document.title =
      title === "Dictionnaire"
        ? "Dictionnaire — Asal Mahtab"
        : `${title} — Dictionnaire — Asal Mahtab`;
  }

  if (
    !data ||
    typeof data !== "object" ||
    Array.isArray(data) ||
    Object.keys(data).length === 0
  ) {
    renderState(
      "Dictionnaire",
      "Le dictionnaire n’a pas pu être chargé. Rechargez la page pour réessayer."
    );
    return;
  }

  if (!rawQuery) {
    renderState(
      "Dictionnaire",
      "Ouvrez un mot depuis le jeu Le Mot pour afficher sa définition, son niveau estimé et ses exemples."
    );
    return;
  }

  const key = normalizeWord(rawQuery);
  const displayQuery = rawQuery.length > 24 ? rawQuery.slice(0, 24) + "…" : rawQuery;
  if (!key || !Object.prototype.hasOwnProperty.call(data, key)) {
    renderState(
      "Mot introuvable",
      `Aucune entrée pour «\u00a0${displayQuery}\u00a0». Ce dictionnaire reprend les 1\u00a0352 réponses du jeu Le Mot.`
    );
    return;
  }

  const entry = data[key];
  const article = make("article", "dict-entry");
  article.appendChild(make("p", "eyebrow", "Dictionnaire · Le Mot"));
  article.appendChild(make("h1", "dict-word", entry.word));

  const meta = make("ul", "dict-meta");
  meta.setAttribute("role", "list");
  if (entry.category) {
    const item = make("li");
    item.appendChild(make("span", "dict-pos", entry.category));
    meta.appendChild(item);
  }
  if (entry.level) {
    const item = make("li");
    const level = make("span", "dict-level");
    level.appendChild(document.createTextNode("Niveau estimé "));
    level.appendChild(make("strong", null, entry.level));
    level.appendChild(make("span", "visually-hidden", " (niveau CECRL estimé, non officiel)"));
    item.appendChild(level);
    meta.appendChild(item);
  }
  if (entry.formOf) {
    const item = make("li");
    const form = make("span", "dict-form");
    form.appendChild(document.createTextNode("Forme conjuguée de «\u00a0"));
    const formLink = makeLink(`?mot=${encodeURIComponent(entry.formOf.slug)}`, entry.formOf.word, false);
    form.appendChild(formLink);
    form.appendChild(document.createTextNode("\u00a0»"));
    item.appendChild(form);
    meta.appendChild(item);
  }
  if (meta.childNodes.length > 0) {
    article.appendChild(meta);
  }

  const senses = Array.isArray(entry.senses) ? entry.senses : [];
  if (senses.length > 0) {
    const list = make("ol", "dict-senses");
    list.setAttribute("role", "list");
    senses.forEach((sense, index) => {
      const item = make("li", "dict-sense");
      const multiple = senses.length > 1;
      const register = typeof sense.register === "string" ? sense.register.trim() : "";

      if (multiple || (register && register !== "courant")) {
        const parts = [];
        if (multiple) {
          parts.push(`Sens ${index + 1}`);
        }
        if (register) {
          parts.push(register);
        }
        item.appendChild(make("p", "dict-sense-meta", parts.join(" · ")));
      }

      if (sense.gloss) {
        item.appendChild(make("p", "dict-gloss", sense.gloss));
      }
      if (sense.definition) {
        item.appendChild(make("p", "dict-definition", sense.definition));
      }
      if (sense.example) {
        item.appendChild(make("p", "dict-example", `«\u00a0${sense.example}\u00a0»`));
      }
      if (Array.isArray(sense.synonyms) && sense.synonyms.length > 0) {
        item.appendChild(make("p", "dict-synonyms", `Synonymes\u00a0: ${sense.synonyms.join(", ")}`));
      }
      list.appendChild(item);
    });
    article.appendChild(list);
  }

  if (entry.level) {
    article.appendChild(
      make(
        "p",
        "dict-note",
        "Niveau CECRL estimé à partir de la fréquence du mot (indice de difficulté Dicode / Lexique 3.83). C’est une indication, pas un niveau officiel."
      )
    );
  }

  const source = make("p", "dict-source");
  source.appendChild(document.createTextNode("Définitions\u00a0: "));
  const slug = typeof entry.sourceSlug === "string" ? entry.sourceSlug : key;
  const dicodeLink = makeLink(
    `https://dicode.fr/mot/${encodeURIComponent(slug)}`,
    "Dicode (dicode.fr)",
    true
  );
  source.appendChild(dicodeLink);
  source.appendChild(document.createTextNode(", Nuagic SAS, sous licence "));
  const licenseLink = makeLink(
    "https://creativecommons.org/licenses/by-sa/4.0/",
    "CC\u00a0BY-SA\u00a04.0",
    true
  );
  source.appendChild(licenseLink);
  source.appendChild(
    document.createTextNode(
      ". Définitions adaptées par AsalSite (sélection des sens, niveau CECRL estimé) à partir des définitions générées par l’IA de Dicode, non relues par un lexicographe. Source lexicale\u00a0: Lexique 3.83 (New & Pallier)."
    )
  );
  article.appendChild(source);

  const back = make("p", "dict-back");
  back.appendChild(makeLink("../wordle/index.html", "Aller au jeu Le Mot", false));
  article.appendChild(back);

  root.replaceChildren(article);
  root.hidden = false;
  document.title = `${entry.word} — Dictionnaire — Asal Mahtab`;
})();
