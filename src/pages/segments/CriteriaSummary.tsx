import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import { taruviTokens } from "../../theme/themeOptions";
import { isGroup, pathKey } from "./criteria";
import { describeCondition } from "./describeCriteria";
import type { FieldCatalog } from "./useFieldCatalog";
import {
  OBJECT_LABELS,
  type CriteriaNode,
  type GroupNode,
  type SegmentModule,
} from "./types";

/**
 * Read-only rendering of a segment criteria tree — the show page's answer to "what
 * does this segment actually select?". It mirrors the builder's structure
 * (nesting, AND/OR joins, quantifiers) so a user recognises the same shape they
 * edited, without any editable controls.
 */

type NodeViewProps = {
  node: CriteriaNode;
  path: number[];
  parentOp: GroupNode["op"];
  index: number;
  catalog: FieldCatalog;
  module: SegmentModule;
};

const NodeView = ({ node, path, parentOp, index, catalog, module }: NodeViewProps) => (
  <Box>
    {index > 0 ? (
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, my: 1 }}>
        <Typography variant="body2" sx={{ fontWeight: 700 }} color="text.secondary">
          {parentOp === "AND" ? "And" : "Or"}
        </Typography>
        <Box sx={{ flex: 1, borderTop: `1px solid ${taruviTokens.surface.borderLight}` }} />
      </Box>
    ) : null}

    {isGroup(node) ? (
      <Paper
        variant="outlined"
        sx={{ p: 2, borderLeft: `3px solid ${taruviTokens.button.primaryDefault}` }}
      >
        <Chip variant="tagBlue" size="small" label="Condition group" sx={{ mb: 1.5 }} />
        {node.conditions.map((child, childIndex) => (
          <NodeView
            key={pathKey([...path, childIndex])}
            node={child}
            path={[...path, childIndex]}
            parentOp={node.op}
            index={childIndex}
            catalog={catalog}
            module={module}
          />
        ))}
      </Paper>
    ) : (
      <Box sx={{ display: "flex", gap: 1, alignItems: "baseline", flexWrap: "wrap" }}>
        <Chip
          size="small"
          variant="outlined"
          label={OBJECT_LABELS[node.object]}
          sx={{ textTransform: "none" }}
        />
        <Typography variant="body2">{describeCondition(node, catalog, module)}</Typography>
      </Box>
    )}
  </Box>
);

export type CriteriaSummaryProps = {
  criteria: GroupNode | null;
  catalog: FieldCatalog;
  module: SegmentModule;
  /** Shown when the tree has no conditions. */
  emptyText: string;
};

export const CriteriaSummary = ({
  criteria,
  catalog,
  module,
  emptyText,
}: CriteriaSummaryProps) => {
  if (!criteria || criteria.conditions.length === 0) {
    return (
      <Typography variant="body2" color="text.secondary">
        {emptyText}
      </Typography>
    );
  }

  return (
    <Box>
      {criteria.conditions.map((child, index) => (
        <NodeView
          key={pathKey([index])}
          node={child}
          path={[index]}
          parentOp={criteria.op}
          index={index}
          catalog={catalog}
          module={module}
        />
      ))}
    </Box>
  );
};
