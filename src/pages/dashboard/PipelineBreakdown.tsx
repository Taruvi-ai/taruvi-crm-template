import { useEffect, useMemo, useState } from "react";
import { Link as RouterLink } from "react-router";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import MenuItem from "@mui/material/MenuItem";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { taruviTokens } from "../../theme/themeOptions";
import { Panel, PanelEmpty, PanelError, PanelSkeleton } from "./Panel";
import { DEALS_PATH, dealsBoardPath } from "./constants";
import { EM_DASH, formatMoney, formatNumber, safeHex } from "./format";
import { usePipelines, useStageRollup } from "./hooks";

/**
 * Deal count and value per stage, for one pipeline.
 *
 * Rendered as a real `<table>`, not a chart. Every number a reader needs is in
 * text in its own cell, so the proportional bar is redundant decoration
 * (`aria-hidden`) rather than the sole encoding of a value — which keeps this out
 * of `UI_Guidelines.md` §7 territory and means it degrades to a plain, complete
 * table on a screen reader.
 */
export const PipelineBreakdown = () => {
  const { pipelines, isLoading: pipelinesLoading, isError: pipelinesError, refetch } =
    usePipelines();

  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Default to the first pipeline once they land, and recover if the selected
  // one disappears (deleted in another tab).
  useEffect(() => {
    if (pipelines.length === 0) {
      if (selectedId !== null) setSelectedId(null);
      return;
    }
    if (!selectedId || !pipelines.some((pipeline) => pipeline.id === selectedId)) {
      setSelectedId(pipelines[0].id);
    }
  }, [pipelines, selectedId]);

  const { rollups, isLoading: rollupLoading, isError: rollupError, countsFailed } =
    useStageRollup(selectedId);

  const totals = useMemo(() => {
    const count = rollups.reduce((sum, row) => sum + row.count, 0);
    const anyAmountFailed = rollups.some((row) => row.amount === null);
    const amount = anyAmountFailed
      ? null
      : rollups.reduce((sum, row) => sum + (row.amount ?? 0), 0);
    const maxCount = rollups.reduce((max, row) => Math.max(max, row.count), 0);
    return { count, amount, maxCount };
  }, [rollups]);

  const selector =
    pipelines.length > 0 ? (
      <TextField
        select
        size="small"
        label="Pipeline"
        value={selectedId ?? ""}
        onChange={(event) => setSelectedId(event.target.value || null)}
        sx={{ minWidth: 200 }}
      >
        {pipelines.map((pipeline) => (
          <MenuItem key={pipeline.id} value={pipeline.id}>
            {pipeline.name}
          </MenuItem>
        ))}
      </TextField>
    ) : null;

  const renderBody = () => {
    if (pipelinesError) {
      return (
        <PanelError
          body="The pipeline list couldn't be fetched."
          onRetry={() => refetch()}
        />
      );
    }

    if (pipelinesLoading) return <PanelSkeleton rows={4} />;

    if (pipelines.length === 0) {
      return (
        <PanelEmpty
          heading="No pipelines yet"
          body="A pipeline holds the stages a deal moves through. Create one to start tracking deals on a board."
          cta={
            <Button variant="contained" component={RouterLink} to={DEALS_PATH}>
              Go to Deals
            </Button>
          }
        />
      );
    }

    if (rollupLoading) return <PanelSkeleton rows={5} />;

    if (rollupError) {
      return <PanelError body="This pipeline's stages couldn't be fetched." />;
    }

    if (rollups.length === 0) {
      return (
        <PanelEmpty
          heading="No stages in this pipeline"
          body="Add stages on the Deals board and this breakdown fills in."
          cta={
            <Button
              variant="outlined"
              component={RouterLink}
              to={selectedId ? dealsBoardPath(selectedId) : DEALS_PATH}
            >
              Open board
            </Button>
          }
        />
      );
    }

    return (
      <Box sx={{ overflowX: "auto" }}>
        <Table size="small" aria-label="Deals by stage">
          <TableHead>
            <TableRow>
              <TableCell>Stage</TableCell>
              <TableCell
                aria-hidden="true"
                sx={{ width: "30%", display: { xs: "none", sm: "table-cell" } }}
              />
              <TableCell align="right">Deals</TableCell>
              <TableCell align="right">Value</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rollups.map(({ stage, count, amount }) => {
              const share =
                totals.maxCount > 0 ? Math.round((count / totals.maxCount) * 100) : 0;
              const color = safeHex(stage.color, taruviTokens.status.inProgress);

              return (
                <TableRow key={stage.id} hover>
                  <TableCell>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                      <Box
                        aria-hidden="true"
                        sx={{
                          width: 10,
                          height: 10,
                          borderRadius: "50%",
                          bgcolor: color,
                          flexShrink: 0,
                        }}
                      />
                      <Typography
                        noWrap
                        variant="body2"
                        title={stage.name}
                        sx={{ minWidth: 0 }}
                      >
                        {stage.name}
                      </Typography>
                    </Box>
                  </TableCell>

                  {/* Redundant visual encoding of the "Deals" cell beside it. */}
                  <TableCell
                    aria-hidden="true"
                    sx={{ display: { xs: "none", sm: "table-cell" } }}
                  >
                    <Box
                      sx={{
                        height: 8,
                        borderRadius: 1,
                        bgcolor: "action.hover",
                        overflow: "hidden",
                      }}
                    >
                      <Box sx={{ width: `${share}%`, height: "100%", bgcolor: color }} />
                    </Box>
                  </TableCell>

                  <TableCell align="right">
                    {countsFailed ? EM_DASH : formatNumber(count)}
                  </TableCell>
                  <TableCell align="right">
                    {amount === null ? EM_DASH : formatMoney(amount)}
                  </TableCell>
                </TableRow>
              );
            })}

            <TableRow>
              <TableCell sx={{ fontWeight: 700 }}>Total</TableCell>
              <TableCell
                aria-hidden="true"
                sx={{ display: { xs: "none", sm: "table-cell" } }}
              />
              <TableCell align="right" sx={{ fontWeight: 700 }}>
                {countsFailed ? EM_DASH : formatNumber(totals.count)}
              </TableCell>
              <TableCell align="right" sx={{ fontWeight: 700 }}>
                {totals.amount === null ? EM_DASH : formatMoney(totals.amount)}
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>

        {countsFailed ? (
          <Typography
            role="alert"
            variant="body2"
            color="text.secondary"
            sx={{ mt: 1.5 }}
          >
            Deal counts are unavailable right now, so this breakdown shows stages
            only.
          </Typography>
        ) : null}
      </Box>
    );
  };

  return (
    <Panel title="Deals by stage" action={selector}>
      {renderBody()}
    </Panel>
  );
};
