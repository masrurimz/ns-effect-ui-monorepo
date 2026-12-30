import { definePlugin, defineRule } from "@oxlint/plugins";
import type { ESTree } from "@oxlint/plugins";

const isNamed = (node: ESTree.Node, name: string) =>
  node.type === "Identifier" && node.name === name;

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

export default definePlugin({
  meta: { name: "views" },
  rules: { "match-query-result": matchQueryResult },
});
