import sanitizeHtmlLib, { type IOptions } from "sanitize-html";

const CONTROL_AND_SPACE_RE = /[\u0000-\u001F\u007F\s]+/g;
const SAFE_URL_RE = /^(https?:\/\/|mailto:|\/(?!\/)|#)/i;
const SAFE_CSS_VALUE_RE = /^(?!.*(?:url\s*\(|expression\s*\(|javascript:|vbscript:|@import|behavior\s*:|-moz-binding))[^<>]*$/i;

/**
 * Validates that a URL uses an explicitly allowed safe protocol
 * (http://, https://, mailto:, relative single-slash /, or hash fragment #).
 */
export function isSafeUrl(rawUrl: string): boolean {
  if (!rawUrl) return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  // Strip ASCII control characters and whitespace before checking protocol prefix
  const normalized = trimmed.replace(CONTROL_AND_SPACE_RE, "");
  return SAFE_URL_RE.test(normalized);
}

/**
 * Escapes plain text for safe interpolation into HTML templates.
 */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const ALLOWED_CSS_PROPERTIES: Record<string, RegExp[]> = {
  color: [SAFE_CSS_VALUE_RE],
  "background-color": [SAFE_CSS_VALUE_RE],
  background: [SAFE_CSS_VALUE_RE],
  "font-family": [SAFE_CSS_VALUE_RE],
  "font-size": [SAFE_CSS_VALUE_RE],
  "font-weight": [SAFE_CSS_VALUE_RE],
  "font-style": [SAFE_CSS_VALUE_RE],
  "text-align": [/^(left|right|center|justify|start|end)$/i],
  "text-decoration": [SAFE_CSS_VALUE_RE],
  "line-height": [SAFE_CSS_VALUE_RE],
  "letter-spacing": [SAFE_CSS_VALUE_RE],
  margin: [SAFE_CSS_VALUE_RE],
  "margin-top": [SAFE_CSS_VALUE_RE],
  "margin-bottom": [SAFE_CSS_VALUE_RE],
  "margin-left": [SAFE_CSS_VALUE_RE],
  "margin-right": [SAFE_CSS_VALUE_RE],
  padding: [SAFE_CSS_VALUE_RE],
  "padding-top": [SAFE_CSS_VALUE_RE],
  "padding-bottom": [SAFE_CSS_VALUE_RE],
  "padding-left": [SAFE_CSS_VALUE_RE],
  "padding-right": [SAFE_CSS_VALUE_RE],
  width: [SAFE_CSS_VALUE_RE],
  "max-width": [SAFE_CSS_VALUE_RE],
  "min-width": [SAFE_CSS_VALUE_RE],
  height: [SAFE_CSS_VALUE_RE],
  "max-height": [SAFE_CSS_VALUE_RE],
  border: [SAFE_CSS_VALUE_RE],
  "border-radius": [SAFE_CSS_VALUE_RE],
  "border-color": [SAFE_CSS_VALUE_RE],
  "border-width": [SAFE_CSS_VALUE_RE],
  "border-style": [SAFE_CSS_VALUE_RE],
  display: [/^(block|inline|inline-block|flex|inline-flex|grid|none|table|table-cell|table-row)$/i],
  "list-style-type": [SAFE_CSS_VALUE_RE],
  "vertical-align": [SAFE_CSS_VALUE_RE],
};

const NOTE_SANITIZE_OPTIONS: IOptions = {
  allowedTags: [
    // Rich text & structure
    "p", "br", "div", "span", "b", "strong", "i", "em", "u", "s", "strike",
    "del", "ins", "sub", "sup", "a", "ul", "ol", "li", "h1", "h2", "h3", "h4",
    "h5", "h6", "blockquote", "pre", "code", "hr", "mark", "font", "small", "label",
    // Tables
    "table", "thead", "tbody", "tfoot", "tr", "th", "td", "colgroup", "col",
    // Media & interactive blocks used by Notes editor (images, voice notes, task checklists, vault cards)
    "img", "audio", "input", "button",
    "svg", "path", "line", "circle", "rect", "polyline", "polygon",
  ],
  disallowedTagsMode: "discard",
  nonTextTags: ["style", "script", "textarea", "option", "noscript", "iframe", "object", "embed"],
  allowedAttributes: {
    "*": ["class", "style", "dir", "title", "contenteditable", "data-*"],
    a: ["href", "target", "rel"],
    img: ["src", "alt", "width", "height", "loading"],
    audio: ["src", "controls", "preload"],
    font: ["face", "size", "color"],
    td: ["colspan", "rowspan", "align", "valign", "width", "height"],
    th: ["colspan", "rowspan", "align", "valign", "width", "height"],
    col: ["span", "width"],
    colgroup: ["span", "width"],
    ol: ["start", "type"],
    input: ["type", "checked", "disabled"],
    button: ["type", "disabled"],
    svg: ["viewbox", "viewBox", "width", "height", "fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin"],
    path: ["d", "fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin"],
    line: ["x1", "y1", "x2", "y2", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin"],
    circle: ["cx", "cy", "r", "fill", "stroke", "stroke-width"],
    rect: ["x", "y", "width", "height", "rx", "ry", "fill", "stroke", "stroke-width"],
    polyline: ["points", "fill", "stroke", "stroke-width"],
    polygon: ["points", "fill", "stroke", "stroke-width"],
  },
  allowedSchemes: ["http", "https", "mailto"],
  allowedSchemesByTag: {
    img: ["http", "https"],
    audio: ["http", "https"],
  },
  allowedSchemesAppliedToAttributes: ["href", "src", "cite"],
  allowProtocolRelative: false,
  allowedStyles: {
    "*": ALLOWED_CSS_PROPERTIES,
  },
  parser: {
    lowerCaseAttributeNames: false,
  },
  transformTags: {
    a: (tagName, attribs) => {
      const next = { ...attribs };
      if (next.href && !isSafeUrl(next.href)) {
        delete next.href;
      }
      if (next.target === "_blank") {
        next.rel = "noopener noreferrer";
      }
      return { tagName, attribs: next };
    },
    img: (tagName, attribs) => {
      const next = { ...attribs };
      if (next.src && !isSafeUrl(next.src)) {
        delete next.src;
      }
      return { tagName, attribs: next };
    },
    audio: (tagName, attribs) => {
      const next = { ...attribs };
      if (next.src && !isSafeUrl(next.src)) {
        delete next.src;
      }
      return { tagName, attribs: next };
    },
    input: (tagName, attribs) => {
      // Only allow checkbox inputs for task lists
      const next: Record<string, string> = { type: "checkbox" };
      if ("checked" in attribs) next.checked = attribs.checked;
      if ("disabled" in attribs) next.disabled = attribs.disabled;
      if (attribs.class) next.class = attribs.class;
      return { tagName, attribs: next };
    },
    div: (tagName, attribs) => {
      const next = { ...attribs };
      if (next["data-urls"]) {
        try {
          const parsed = JSON.parse(next["data-urls"]);
          if (Array.isArray(parsed)) {
            const safeUrls = parsed.filter((u): u is string => typeof u === "string" && isSafeUrl(u));
            next["data-urls"] = JSON.stringify(safeUrls);
          } else {
            delete next["data-urls"];
          }
        } catch {
          delete next["data-urls"];
        }
      }
      return { tagName, attribs: next };
    },
  },
};

/**
 * Sanitizes rich-text Note HTML on both server (API routes) and client (editor hydration)
 * using a strict allowlist to neutralize Stored and Realtime XSS payloads.
 */
export function sanitizeNoteHtml(dirty: string): string {
  if (!dirty) return "";
  return sanitizeHtmlLib(dirty, NOTE_SANITIZE_OPTIONS);
}
