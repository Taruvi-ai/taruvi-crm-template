import type { ReactNode } from "react";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import CardHeader from "@mui/material/CardHeader";

/**
 * A side-rail card. The theme already styles the card and its header
 * (Quicksand 600 12px uppercase), so nothing here restyles it — the only job
 * is fixing the heading level so the record page keeps a clean h1 → h2 → h3
 * outline.
 */
export type RailPanelProps = {
  title: string;
  action?: ReactNode;
  children: ReactNode;
};

export const RailPanel = ({ title, action, children }: RailPanelProps) => (
  <Card>
    <CardHeader
      title={title}
      action={action}
      slotProps={{ title: { component: "h2" } }}
    />
    <CardContent>{children}</CardContent>
  </Card>
);
