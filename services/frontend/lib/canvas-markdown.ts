import { TRANSFORMERS, type Transformer } from "@lexical/markdown"
import {
  HorizontalRuleNode,
  $createHorizontalRuleNode,
  $isHorizontalRuleNode,
} from "@lexical/react/LexicalHorizontalRuleNode"
export const transformers: Transformer[] = [
  {
    type: "element",
    dependencies: [HorizontalRuleNode],
    regExp: /^(?:---+|\*\*\*+|___+)\s*$/,
    export: (node) => ($isHorizontalRuleNode(node) ? "---" : null),
    replace: (parent) => {
      parent.replace($createHorizontalRuleNode())
    },
  },
  ...TRANSFORMERS,
]
