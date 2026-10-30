import Box from "@mui/material/Box";
import Skeleton from "@mui/material/Skeleton";
import Typography from "@mui/material/Typography";
import { EM_DASH } from "../constants";
import type { FieldSection } from "../hooks/useDealFieldSchema";
import type { Deal } from "../types";
import { formatFieldValue, readFieldValue } from "../utils";

export type DealFieldsSectionProps = {
  sections: FieldSection[];
  deal: Deal | undefined;
  isLoading: boolean;
  hideEmpty: boolean;
  /** Turns an FK id into a name — pipeline, stage, account, contact, owner. */
  resolveRelation: (columnName: string, id: string) => string;
};

/**
 * The deal record's fields, rendered from `field_definitions` (module = `deal`)
 * grouped by `field_groups` in `position ASC` order. Nothing here is hardcoded:
 * an admin who renames "Amount" to "Contract Value", hides a field or adds a
 * custom one changes this page without a code change.
 */
export const DealFieldsSection = ({
  sections,
  deal,
  isLoading,
  hideEmpty,
  resolveRelation,
}: DealFieldsSectionProps) => {
  if (isLoading) {
    return (
      <Box aria-busy="true">
        {[0, 1].map((section) => (
          <Box key={section} sx={{ mb: 4 }}>
            <Skeleton variant="text" width={180} height={28} />
            <Skeleton variant="rounded" height={120} sx={{ mt: 1 }} />
          </Box>
        ))}
      </Box>
    );
  }

  if (sections.length === 0) {
    return (
      <Typography variant="body2" color="text.secondary" role="status">
        No fields are configured for deals yet.
      </Typography>
    );
  }

  return (
    <Box>
      {sections.map((section) => {
        const rows = section.fields
          .map((definition) => ({
            definition,
            display: formatFieldValue(
              definition,
              readFieldValue(deal, definition),
              resolveRelation,
            ),
          }))
          .filter((row) => (hideEmpty ? row.display !== EM_DASH : true));

        if (rows.length === 0) return null;

        return (
          <Box key={section.id} sx={{ mb: 4 }}>
            <Typography
              variant="subtitle2"
              component="h2"
              sx={{
                textTransform: "none",
                letterSpacing: "0.05em",
                color: "text.secondary",
                mb: 1.75,
              }}
            >
              {section.name}
            </Typography>

            <Box
              component="dl"
              sx={{
                m: 0,
                display: "grid",
                gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", lg: "1fr 1fr 1fr" },
                columnGap: 3,
                rowGap: 2,
              }}
            >
              {rows.map(({ definition, display }) => (
                <Box key={definition.id}>
                  <Typography
                    component="dt"
                    variant="body2"
                    color="text.secondary"
                  >
                    {definition.label}
                    {definition.is_required ? " (Required)" : ""}
                  </Typography>
                  <Typography component="dd" variant="body1" sx={{ m: 0 }}>
                    {display}
                  </Typography>
                </Box>
              ))}
            </Box>
          </Box>
        );
      })}
    </Box>
  );
};
