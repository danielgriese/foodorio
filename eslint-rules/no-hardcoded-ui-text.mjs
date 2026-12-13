/**
 * Flags interface text written in a component instead of the i18n JSON
 * files (src/i18n/locales, see docs/i18n.md):
 * - text between JSX tags;
 * - a text in an attribute a member reads or hears (aria-label, title, alt, placeholder, …);
 * - a string in a JSX expression: {"Save"}, {saving ? "Saving…" : "Save"}.
 *
 * A text that must stay as it is (a brand name, a code sample) goes in
 * `allow`, or gets an eslint-disable comment with the reason.
 */
const TEXT_ATTRIBUTES = new Set([
  "aria-label",
  "aria-description",
  "aria-placeholder",
  "aria-roledescription",
  "aria-valuetext",
  "alt",
  "title",
  "placeholder",
  "label",
  "description",
]);

/** Two letters in a row: a word, not a symbol or a number. */
const WORD = /\p{L}{2,}/u;

function isText(value, allow) {
  if (typeof value !== "string") {
    return false;
  }
  const text = value.replace(/\s+/g, " ").trim();

  if (!WORD.test(text) || allow.includes(text)) {
    return false;
  }
  // A link or path is data, not wording.
  return !/^(https?:\/\/|\/|#|mailto:)\S*$/.test(text);
}

/** The string texts an expression can render: literals, template texts, both branches of ?: and of && || ??. */
function textsOf(node) {
  if (!node) {
    return [];
  }
  switch (node.type) {
    case "Literal":
      return typeof node.value === "string" ? [node.value] : [];
    case "TemplateLiteral":
      return node.quasis.map((quasi) => quasi.value.cooked ?? "");
    case "ConditionalExpression":
      return [...textsOf(node.consequent), ...textsOf(node.alternate)];
    case "LogicalExpression":
      return [...textsOf(node.left), ...textsOf(node.right)];
    case "TSAsExpression":
    case "TSNonNullExpression":
      return textsOf(node.expression);
    default:
      return [];
  }
}

const rule = {
  meta: {
    type: "problem",
    docs: { description: "Interface text belongs in src/i18n/locales, not in the component." },
    schema: [
      {
        type: "object",
        properties: { allow: { type: "array", items: { type: "string" } } },
        additionalProperties: false,
      },
    ],
    messages: {
      text: 'Hard-coded interface text "{{text}}". Move it to src/i18n/locales (docs/i18n.md).',
    },
  },
  create(context) {
    const allow = context.options[0]?.allow ?? [];
    const report = (node, value) => {
      const text = value.replace(/\s+/g, " ").trim();
      context.report({
        node,
        messageId: "text",
        data: { text: text.length > 60 ? `${text.slice(0, 57)}…` : text },
      });
    };
    const check = (node, expression) => {
      const found = textsOf(expression).find((value) => isText(value, allow));
      if (found !== undefined) {
        report(node, found);
      }
    };

    return {
      JSXText(node) {
        if (isText(node.value, allow)) {
          report(node, node.value);
        }
      },
      JSXAttribute(node) {
        const name = node.name.type === "JSXIdentifier" ? node.name.name : null;
        if (!name || !TEXT_ATTRIBUTES.has(name) || !node.value) {
          return;
        }
        check(node, node.value.type === "JSXExpressionContainer" ? node.value.expression : node.value);
      },
      JSXExpressionContainer(node) {
        // Only a child of an element or fragment renders as text.
        if (node.parent.type === "JSXElement" || node.parent.type === "JSXFragment") {
          check(node, node.expression);
        }
      },
    };
  },
};

const plugin = { rules: { "no-hardcoded-ui-text": rule } };

export default plugin;
