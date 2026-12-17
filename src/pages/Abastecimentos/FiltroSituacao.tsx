import { IconButton, Menu, MenuItem, Tooltip, useTheme } from '@mui/material';
import { useState } from 'react';
import { FAIcon } from 'src/components/FAIcon';
import { Situacao, SITUACAO_LABELS } from './utils';

// ----------------------------------------------------------------------

/** The filter button next to the sort one: narrows the list of the tab. */
export function FiltroSituacao({
  value,
  onChange,
}: {
  value: Situacao;
  onChange: (value: Situacao) => void;
}) {
  const theme = useTheme();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const isAtivo = value !== 'todas';

  return (
    <>
      <Tooltip title={isAtivo ? SITUACAO_LABELS[value] : 'Filtrar'}>
        <IconButton onClick={(event) => setAnchor(event.currentTarget)}>
          <FAIcon
            icon="filter"
            color={isAtivo ? theme.palette.primary.main : undefined}
          />
        </IconButton>
      </Tooltip>
      <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)}>
        {(Object.keys(SITUACAO_LABELS) as Situacao[]).map((situacao) => (
          <MenuItem
            key={situacao}
            selected={situacao === value}
            onClick={() => {
              onChange(situacao);
              setAnchor(null);
            }}
            sx={{ gap: 1 }}
          >
            <FAIcon
              icon="check"
              sx={{ visibility: situacao === value ? 'visible' : 'hidden' }}
            />
            {SITUACAO_LABELS[situacao]}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
