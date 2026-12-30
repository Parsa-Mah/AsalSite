(function (root) {
  "use strict";

  const DEFAULT_LOCALE = "fr";
  const LOCALE_PATTERN = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;
  const PLACEHOLDER_PATTERN = /\{([a-zA-Z0-9_]+)\}/g;
  const SAFE_ATTRIBUTES = new Set(["aria-label", "title", "placeholder", "alt"]);
  const catalogs = Object.create(null);
  let catalogBaseUrl = "";

  if (
    typeof document !== "undefined" &&
    document.currentScript &&
    document.currentScript.src
  ) {
    catalogBaseUrl = new URL("../i18n/", document.currentScript.src).href;
  }

  function validateLocale(locale) {
    if (typeof locale !== "string" || !LOCALE_PATTERN.test(locale)) {
      throw new TypeError("Invalid locale: " + String(locale));
    }
    return locale;
  }

  function validateStrings(strings) {
    if (!strings || typeof strings !== "object" || Array.isArray(strings)) {
      throw new TypeError("Locale strings must be an object");
    }
    const entries = Object.entries(strings);
    if (entries.length === 0) {
      throw new TypeError("Locale strings must not be empty");
    }
    for (const [key, value] of entries) {
      if (typeof value !== "string" || !value.trim()) {
        throw new TypeError("Invalid locale string: " + key);
      }
    }
  }

  function register(locale, strings) {
    validateLocale(locale);
    validateStrings(strings);
    catalogs[locale] = Object.assign(Object.create(null), strings);
  }

  async function load(locale) {
    validateLocale(locale);
    if (Object.prototype.hasOwnProperty.call(catalogs, locale)) {
      return catalogs[locale];
    }
    if (!catalogBaseUrl) {
      throw new Error("No catalog base URL available");
    }
    const response = await fetch(new URL(locale + ".json", catalogBaseUrl), {
      credentials: "same-origin",
    });
    if (!response.ok) {
      throw new Error(
        "Failed to load locale catalog " + locale + ": " + response.status
      );
    }
    const catalog = await response.json();
    if (
      !catalog ||
      catalog.schemaVersion !== 1 ||
      catalog.locale !== locale ||
      (catalog.dir !== "ltr" && catalog.dir !== "rtl") ||
      typeof catalog.label !== "string" ||
      !catalog.label.trim()
    ) {
      throw new Error("Invalid locale catalog: " + locale);
    }
    try {
      validateStrings(catalog.strings);
    } catch (error) {
      throw new Error("Invalid locale catalog " + locale + ": " + error.message);
    }
    register(locale, catalog.strings);
    return catalogs[locale];
  }

  function has(locale, key) {
    return (
      Object.prototype.hasOwnProperty.call(catalogs, locale) &&
      Object.prototype.hasOwnProperty.call(catalogs[locale], key)
    );
  }

  function t(locale, key, params) {
    const requested =
      typeof locale === "string" && locale ? locale : DEFAULT_LOCALE;
    let template;
    if (has(requested, key)) {
      template = catalogs[requested][key];
    } else if (has(DEFAULT_LOCALE, key)) {
      template = catalogs[DEFAULT_LOCALE][key];
    } else {
      return String(key);
    }
    if (typeof template !== "string") {
      return String(key);
    }
    return template.replace(PLACEHOLDER_PATTERN, (match, name) => {
      if (params && Object.prototype.hasOwnProperty.call(params, name)) {
        return String(params[name]);
      }
      return match;
    });
  }

  function apply(rootNode, locale) {
    const doc =
      rootNode && rootNode.nodeType === 9
        ? rootNode
        : rootNode && rootNode.ownerDocument
          ? rootNode.ownerDocument
          : typeof document !== "undefined"
            ? document
            : null;
    if (!doc) {
      return;
    }
    const scope = rootNode || doc;
    const lang =
      locale ||
      (doc.documentElement && doc.documentElement.lang) ||
      DEFAULT_LOCALE;

    const textElements = [];
    const attributeElements = [];
    if (scope.nodeType === 1 && typeof scope.getAttribute === "function") {
      if (scope.getAttribute("data-i18n")) {
        textElements.push(scope);
      }
      if (scope.getAttribute("data-i18n-attr")) {
        attributeElements.push(scope);
      }
    }
    textElements.push(...scope.querySelectorAll("[data-i18n]"));
    attributeElements.push(...scope.querySelectorAll("[data-i18n-attr]"));

    textElements.forEach((element) => {
      const key = element.getAttribute("data-i18n");
      if (key) {
        element.textContent = t(lang, key);
      }
    });

    attributeElements.forEach((element) => {
      const pairs = element.getAttribute("data-i18n-attr");
      if (!pairs) {
        return;
      }
      pairs.split(";").forEach((pair) => {
        const separator = pair.indexOf(":");
        if (separator === -1) {
          return;
        }
        const attribute = pair.slice(0, separator).trim().toLowerCase();
        const key = pair.slice(separator + 1).trim();
        if (SAFE_ATTRIBUTES.has(attribute) && key) {
          element.setAttribute(attribute, t(lang, key));
        }
      });
    });
  }

  root.AsalI18n = {
    defaultLocale: DEFAULT_LOCALE,
    register,
    load,
    has,
    t,
    apply,
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
