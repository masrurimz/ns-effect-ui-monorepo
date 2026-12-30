import { definePlugin, defineRule } from "@oxlint/plugins";
import type { Context, ESTree, Scope, Variable } from "@oxlint/plugins";

type RuleContext = Context;

type StructProperty = ESTree.ObjectExpression["properties"][number];

const isNamed = (node: ESTree.Node, name: string) =>
  node.type === "Identifier" && node.name === name;

const variableOf = (name: string, scope: Scope | null): Variable | undefined =>
  scope === null
    ? undefined
    : (scope.set.get(name) ?? variableOf(name, scope.upper));

const structFields = (
  node: ESTree.Node | null | undefined
): StructProperty[] | null => {
  if (
    node?.type !== "CallExpression" ||
    node.callee.type !== "MemberExpression" ||
    !isNamed(node.callee.object, "Schema") ||
    !isNamed(node.callee.property, "Struct")
  ) {
    return null;
  }

  const [fields] = node.arguments;

  return fields?.type === "ObjectExpression" ? fields.properties : null;
};

const modelFields = (
  node: ESTree.Expression,
  context: RuleContext
): StructProperty[] | null => {
  const direct = structFields(node);

  if (direct !== null || node.type !== "Identifier") {
    return direct;
  }

  const scope = context.sourceCode.getScope(node);
  const definition = variableOf(node.name, scope)?.defs[0];

  const init =
    definition?.type === "Variable" &&
    definition.node.type === "VariableDeclarator"
      ? definition.node.init
      : null;

  return structFields(init);
};

const modelOf = (node: ESTree.CallExpression): ESTree.Expression | null => {
  const { callee } = node;

  if (
    callee.type !== "MemberExpression" ||
    !(
      (isNamed(callee.object, "Html") &&
        isNamed(callee.property, "component")) ||
      (isNamed(callee.object, "Component") &&
        isNamed(callee.property, "define"))
    )
  ) {
    return null;
  }

  const [options] = node.arguments;

  if (options?.type !== "ObjectExpression") {
    return null;
  }

  const model = options.properties.find(
    (property) =>
      property.type === "Property" &&
      property.key.type === "Identifier" &&
      property.key.name === "model"
  );

  return model?.type === "Property" ? model.value : null;
};

const isViewQuery = (node: ESTree.Node | undefined) =>
  node?.type === "MemberExpression" &&
  node.object.type === "MemberExpression" &&
  isNamed(node.object.object, "h") &&
  isNamed(node.object.property, "queries");

const checksQuerySuccess = (node: ESTree.Expression): boolean => {
  if (node.type === "UnaryExpression" && node.operator === "!") {
    return checksQuerySuccess(node.argument);
  }

  return (
    node.type === "CallExpression" &&
    node.callee.type === "MemberExpression" &&
    isNamed(node.callee.object, "AsyncResult") &&
    isNamed(node.callee.property, "isSuccess") &&
    isViewQuery(node.arguments[0])
  );
};

export const matchQueryResult = defineRule({
  create(context) {
    return {
      ConditionalExpression(node) {
        if (checksQuerySuccess(node.test)) {
          context.report({ messageId: "match", node });
        }
      },
    };
  },
  meta: {
    docs: {
      description: "Require views to handle every state of a query result.",
    },
    messages: {
      match:
        "This ternary treats a failed query like one that is still loading. Use AsyncResult.match with onInitial, onFailure and onSuccess.",
    },
    type: "problem",
  },
});

export const maxModelFields = defineRule({
  create(context) {
    const [configured] = context.options;
    const max = Number(configured);

    return {
      CallExpression(node) {
        const model = modelOf(node);

        if (model === null) {
          return;
        }

        const fields = modelFields(model, context);

        if (fields === null) {
          return;
        }

        const count = fields.filter(
          (property) =>
            property.type === "Property" && property.key.type === "Identifier"
        ).length;

        if (count > max) {
          context.report({
            data: { count, max },
            messageId: "too-many-fields",
            node: model,
          });
        }
      },
    };
  },
  meta: {
    defaultOptions: [12],
    docs: {
      description:
        "Limit the fields in a component model so state keeps a single owner.",
    },
    messages: {
      "too-many-fields":
        "This model has {{count}} fields, more than the maximum of {{max}}. Give the state another owner: move fields into a child component's Model, or host them with Component.provide in a provider.",
    },
    schema: [{ minimum: 1, type: "number" }],
    type: "problem",
  },
});

export default definePlugin({
  meta: { name: "views" },
  rules: {
    "match-query-result": matchQueryResult,
    "max-model-fields": maxModelFields,
  },
});
