import {
  Chip,
  errorHandler,
  PanelBase,
  RHFRadioGroupInput,
  RHFTextAreaInput,
  Scrollable,
  toast,
  useForm,
  zodResolver,
} from '@fluxu-labs/lib';
import {
  Alert,
  AlertTitle,
  Button,
  Stack,
  Typography,
  useTheme,
} from '@mui/material';
import { format } from 'date-fns';
import { useMemo, useState } from 'react';
import { DataItem } from 'src/components/DataItem';
import { useAuthContext } from 'src/hooks/useAuthContext';
import {
  Comparacao,
  COMPARACAO_COLORS,
  COMPARACAO_LABELS,
  Decisao,
  DECISAO_COLORS,
  DECISAO_LABELS,
  formatNumero,
  gravadoComAlerta,
  Liberacao,
  LIBERACAO_COLORS,
  LIBERACAO_LABELS,
  liberacaoService,
  LiberacaoStatus,
  LiberarExcecaoFormData,
  makeLiberarExcecaoSchema,
  MOTIVO_LABELS,
  O_QUE_FALTA,
  Opcao,
  parseOpcoes,
  podeLiberar,
  podeLiberarExcecao,
  precisaJustificativa,
  Vinculo,
} from './utils';

// ----------------------------------------------------------------------

const formatData = (value: string | null) =>
  value ? format(new Date(value), 'dd/MM/yyyy HH:mm') : null;

/** The fueling as the operator finds it on the legacy screen (not its id). */
const descreverAbastecimento = (vinculo: Vinculo) =>
  `${formatData(vinculo.data_abastecimento) ?? '-'} · ${formatNumero(vinculo.litros_realizado, 'L')} · odômetro ${formatNumero(vinculo.odometro_realizado, 'km')}`;

const descreverOpcao = (opcao: Opcao) =>
  `${formatData(opcao.data) ?? '-'} · ${formatNumero(opcao.litros, 'L')} (${formatNumero(opcao.difLitros, 'L', { sinal: true })}) · odômetro ${formatNumero(opcao.odometro, 'km')} (${formatNumero(opcao.difKm, 'km', { sinal: true })})`;

/** What may be released: the candidates, or the one fueling the bot points to. */
const getOpcoesLiberacao = (vinculo: Vinculo): Opcao[] => {
  if (vinculo.motivo === 'varios_candidatos') {
    return parseOpcoes(vinculo.opcoes);
  }
  if (vinculo.id_abaposto === null) return [];
  return [
    {
      id: vinculo.id_abaposto,
      data: vinculo.data_abastecimento ?? '',
      litros: vinculo.litros_realizado ?? 0,
      odometro: vinculo.odometro_realizado,
      difKm: vinculo.dif_km,
      difLitros: vinculo.dif_litros,
    },
  ];
};

// ----------------------------------------------------------------------

export function VinculoView({
  vinculo,
  liberacao,
  onChanged,
  onClose,
}: {
  vinculo: Vinculo;
  liberacao: Liberacao | undefined;
  /** a release was made or cancelled */
  onChanged: () => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const decisao = vinculo.decisao as Decisao;
  const comparacao = vinculo.comparacao as Comparacao;
  // on an exception the bot points to the closest fueling, not a chosen one
  const tituloRealizado =
    decisao === 'vincular'
      ? 'Abastecimento escolhido pelo bot'
      : 'Abastecimento mais próximo';

  return (
    <PanelBase.Container floating size="lg">
      <PanelBase.Header
        content={`${vinculo.placa} · Viagem ${vinculo.numviag}`}
        bottomComponent={
          <Typography sx={{ color: 'text.secondary' }}>
            Previsto {vinculo.viagem_abastecimento_id}
          </Typography>
        }
        actions={<PanelBase.Button.Close onClick={onClose} />}
      />

      <Scrollable sx={{ p: 1, gap: 1.5, pt: 0 }}>
        {comparacao === 'errou' && (
          <Alert severity="error">
            <AlertTitle>O operador vinculou outro abastecimento</AlertTitle>O
            bot escolheu o {vinculo.id_abaposto} e o operador vinculou o{' '}
            {vinculo.id_abaposto_legado}.
          </Alert>
        )}

        {(!!liberacao ||
          podeLiberar(vinculo, liberacao) ||
          podeLiberarExcecao(vinculo, liberacao)) && (
          <LiberacaoSection
            vinculo={vinculo}
            liberacao={liberacao}
            onChanged={onChanged}
          />
        )}

        {/* the exceptions the bot cannot write: what to do on the screen */}
        {decisao === 'excecao' &&
          comparacao === 'pendente' &&
          !!O_QUE_FALTA[vinculo.motivo ?? ''] && (
            <Alert
              severity="info"
              sx={{
                '& .MuiAlert-message': {
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                },
              }}
            >
              <AlertTitle>Ajustar no sistema de viagens</AlertTitle>
              {O_QUE_FALTA[vinculo.motivo ?? '']}
            </Alert>
          )}

        <PanelBase.Section title="Decisão do bot">
          <Stack sx={{ gap: 1 }}>
            <Stack sx={{ flexDirection: 'row', gap: 1, flexWrap: 'wrap' }}>
              <Chip color={theme.palette[DECISAO_COLORS[decisao]].main}>
                {DECISAO_LABELS[decisao]}
              </Chip>
              <Chip color={theme.palette[COMPARACAO_COLORS[comparacao]].main}>
                {COMPARACAO_LABELS[comparacao]}
              </Chip>
            </Stack>
            {!!vinculo.motivo && (
              <DataItem
                label="Motivo"
                value={MOTIVO_LABELS[vinculo.motivo] ?? vinculo.motivo}
              />
            )}
            <Stack sx={{ flexDirection: 'row', gap: 1 }}>
              <DataItem
                label="Candidatos"
                value={vinculo.candidatos}
                sx={{ flex: 1 }}
              />
              <DataItem
                label="Viagens abertas da placa"
                value={vinculo.viagens_abertas}
                sx={{ flex: 1 }}
              />
            </Stack>
            <Stack sx={{ flexDirection: 'row', gap: 1 }}>
              <DataItem
                label="Primeira verificação"
                value={formatData(vinculo.created_at)}
                sx={{ flex: 1 }}
              />
              <DataItem
                label="Última verificação"
                value={formatData(vinculo.verificado_em)}
                sx={{ flex: 1 }}
              />
            </Stack>
          </Stack>
        </PanelBase.Section>

        <PanelBase.Section title="Previsto">
          <Stack sx={{ gap: 1 }}>
            <DataItem label="Posto" value={vinculo.nome_posto} />
            <Stack sx={{ flexDirection: 'row', gap: 1 }}>
              <DataItem
                label="Litros"
                value={formatNumero(vinculo.litros_previsto, 'L')}
                sx={{ flex: 1 }}
              />
              <DataItem
                label="Sequência"
                value={vinculo.sequencia}
                sx={{ flex: 1 }}
              />
            </Stack>
            <Stack sx={{ flexDirection: 'row', gap: 1 }}>
              <DataItem
                label="Odômetro previsto"
                value={formatNumero(vinculo.odometro_previsto, 'km')}
                sx={{ flex: 1 }}
              />
              <DataItem
                label="Odômetro ajustado"
                value={formatNumero(vinculo.odometro_ajustado, 'km')}
                sx={{ flex: 1 }}
              />
            </Stack>
          </Stack>
        </PanelBase.Section>

        {vinculo.id_abaposto !== null && (
          <PanelBase.Section title={tituloRealizado}>
            <Stack sx={{ gap: 1 }}>
              <Stack sx={{ flexDirection: 'row', gap: 1 }}>
                <DataItem
                  label="Data"
                  value={formatData(vinculo.data_abastecimento)}
                  sx={{ flex: 1 }}
                />
                <DataItem
                  label="Código interno"
                  value={vinculo.id_abaposto}
                  sx={{ flex: 1 }}
                />
              </Stack>
              <Stack sx={{ flexDirection: 'row', gap: 1 }}>
                <DataItem
                  label="Litros"
                  value={formatNumero(vinculo.litros_realizado, 'L')}
                  sx={{ flex: 1 }}
                />
                <DataItem
                  label="Diferença de litros"
                  value={formatNumero(vinculo.dif_litros, 'L', { sinal: true })}
                  sx={{ flex: 1 }}
                />
              </Stack>
              <Stack sx={{ flexDirection: 'row', gap: 1 }}>
                <DataItem
                  label="Odômetro"
                  value={formatNumero(vinculo.odometro_realizado, 'km')}
                  sx={{ flex: 1 }}
                />
                <DataItem
                  label="Diferença de odômetro"
                  value={formatNumero(vinculo.dif_km, 'km', { sinal: true })}
                  sx={{ flex: 1 }}
                />
              </Stack>
              {vinculo.posto_id_realizado !== vinculo.posto_id && (
                <DataItem
                  label="Posto do abastecimento"
                  value={`Outro posto (${vinculo.posto_id_realizado ?? '-'})`}
                />
              )}
            </Stack>
          </PanelBase.Section>
        )}

        <PanelBase.Section title="No sistema de viagens">
          <Stack sx={{ flexDirection: 'row', gap: 1 }}>
            <DataItem
              label="Situação do previsto"
              value={vinculo.status_legado}
              sx={{ flex: 1 }}
            />
            <DataItem
              label="Abastecimento vinculado"
              value={
                vinculo.id_abaposto_legado !== null &&
                vinculo.id_abaposto_legado === vinculo.id_abaposto
                  ? 'O escolhido pelo bot'
                  : vinculo.id_abaposto_legado
              }
              sx={{ flex: 1 }}
            />
          </Stack>
        </PanelBase.Section>
      </Scrollable>
    </PanelBase.Container>
  );
}

// ----------------------------------------------------------------------

function LiberacaoSection({
  vinculo,
  liberacao,
  onChanged,
}: {
  vinculo: Vinculo;
  liberacao: Liberacao | undefined;
  onChanged: () => void;
}) {
  const theme = useTheme();
  const { user } = useAuthContext();
  const [isProcessing, setIsProcessing] = useState(false);

  const executar = async (acao: () => Promise<void>, mensagem: string) => {
    setIsProcessing(true);
    try {
      await acao();
      toast.success(mensagem);
    } catch (error) {
      errorHandler({ error });
    }
    onChanged();
    setIsProcessing(false);
  };

  const liberar = () =>
    executar(
      () => liberacaoService.liberar({ vinculo, user_name: user?.name ?? '' }),
      'Lançamento autorizado.',
    );

  const liberarDeNovo = () =>
    executar(
      () =>
        liberacaoService.liberarDeNovo({
          vinculo,
          user_name: user?.name ?? '',
        }),
      'Lançamento autorizado de novo.',
    );

  const cancelar = () =>
    executar(
      () => liberacaoService.cancelar(vinculo.viagem_abastecimento_id),
      'Autorização cancelada.',
    );

  if (!liberacao && podeLiberarExcecao(vinculo, liberacao)) {
    return (
      <PanelBase.Section title="Autorizar exceção">
        <LiberarExcecaoForm vinculo={vinculo} onChanged={onChanged} />
      </PanelBase.Section>
    );
  }

  if (!liberacao) {
    return (
      <PanelBase.Section title="Autorizar lançamento">
        <Stack sx={{ gap: 1, alignItems: 'flex-start' }}>
          <Typography sx={{ color: 'text.secondary' }}>
            O bot vincula o abastecimento de {descreverAbastecimento(vinculo)}.
          </Typography>
          <Button
            variant="contained"
            size="small"
            loading={isProcessing}
            onClick={() => void liberar()}
          >
            Autorizar lançamento
          </Button>
        </Stack>
      </PanelBase.Section>
    );
  }

  const status = liberacao.status as LiberacaoStatus;

  return (
    <PanelBase.Section title="Autorização">
      <Stack sx={{ gap: 1 }}>
        <Stack sx={{ flexDirection: 'row', gap: 1, alignItems: 'center' }}>
          <Chip color={theme.palette[LIBERACAO_COLORS[status]].main}>
            {LIBERACAO_LABELS[status]}
          </Chip>
          {podeLiberar(vinculo, liberacao) && (
            <Button
              variant="contained"
              size="small"
              loading={isProcessing}
              onClick={() => void liberarDeNovo()}
            >
              Autorizar de novo
            </Button>
          )}
          {status === 'liberado' && (
            <Button
              variant="contained"
              size="small"
              color="error"
              loading={isProcessing}
              onClick={() => void cancelar()}
            >
              Cancelar autorização
            </Button>
          )}
        </Stack>
        {!!liberacao.erro && (
          <Alert
            severity={
              status === 'erro' || gravadoComAlerta(liberacao)
                ? 'error'
                : 'warning'
            }
          >
            {liberacao.erro}
          </Alert>
        )}
        {/* ended without writing: the exception can be released again */}
        {podeLiberarExcecao(vinculo, liberacao) && (
          <LiberarExcecaoForm vinculo={vinculo} onChanged={onChanged} />
        )}
        <Stack sx={{ flexDirection: 'row', gap: 1 }}>
          <DataItem
            label="Autorizado por"
            value={liberacao.user_name}
            sx={{ flex: 1 }}
          />
          <DataItem
            label="Autorizado em"
            value={formatData(liberacao.liberado_em)}
            sx={{ flex: 1 }}
          />
        </Stack>
        <Stack sx={{ flexDirection: 'row', gap: 1 }}>
          <DataItem
            label="Abastecimento autorizado"
            value={
              liberacao.id_abaposto === vinculo.id_abaposto
                ? descreverAbastecimento(vinculo)
                : liberacao.id_abaposto
            }
            sx={{ flex: 1 }}
          />
          <DataItem
            label="Processado em"
            value={formatData(liberacao.processado_em)}
            sx={{ flex: 1 }}
          />
        </Stack>
        {!!liberacao.justificativa && (
          <DataItem label="Justificativa" value={liberacao.justificativa} />
        )}
        {liberacao.lancamento_id !== null && (
          <DataItem label="Lançamento" value={liberacao.lancamento_id} />
        )}
      </Stack>
    </PanelBase.Section>
  );
}

// ----------------------------------------------------------------------

/**
 * Releases an exception: the bot writes it as the screen would, checking
 * again before writing. With more than one candidate the person picks the
 * fueling; above the liters' tolerance the screen asks for a justification.
 */
function LiberarExcecaoForm({
  vinculo,
  onChanged,
}: {
  vinculo: Vinculo;
  onChanged: () => void;
}) {
  const { user } = useAuthContext();
  const opcoes = useMemo(() => getOpcoesLiberacao(vinculo), [vinculo]);

  const methods = useForm<LiberarExcecaoFormData>({
    resolver: zodResolver(makeLiberarExcecaoSchema(opcoes)),
    defaultValues: {
      id_abaposto: opcoes.length === 1 ? String(opcoes[0].id) : '',
      justificativa: '',
    },
  });
  const {
    control,
    handleSubmit,
    watch,
    formState: { isSubmitting },
  } = methods;

  const escolhida = opcoes.find((o) => String(o.id) === watch('id_abaposto'));

  const onSubmit = async (data: LiberarExcecaoFormData) => {
    try {
      await liberacaoService.liberarExcecao({
        vinculo,
        id_abaposto: Number(data.id_abaposto),
        justificativa: precisaJustificativa(escolhida?.difLitros ?? null)
          ? data.justificativa
          : null,
        user_name: user?.name ?? '',
      });
      toast.success('Exceção autorizada.');
    } catch (error) {
      errorHandler({ error });
    }
    onChanged();
  };

  if (opcoes.length === 0) {
    return (
      <Alert severity="warning">
        O bot não guardou os abastecimentos candidatos ainda: espere a próxima
        execução.
      </Alert>
    );
  }

  return (
    <Stack sx={{ gap: 1.5, alignItems: 'flex-start' }}>
      <Typography sx={{ color: 'text.secondary' }}>
        {opcoes.length === 1
          ? `O bot vincula o abastecimento de ${descreverOpcao(opcoes[0])}, mesmo fora da regra.`
          : 'Escolha qual abastecimento o bot vincula.'}{' '}
        Antes de gravar ele confere de novo; se o previsto mudar, a autorização
        é recusada.
        {vinculo.motivo === 'odometro_fora' &&
          ' O odômetro dos próximos previstos da viagem é ajustado pela diferença, como o sistema de viagens faz.'}
      </Typography>

      {opcoes.length > 1 && (
        <RHFRadioGroupInput
          control={control}
          name="id_abaposto"
          label="Abastecimento"
          options={opcoes.map((o) => ({
            value: String(o.id),
            label: descreverOpcao(o),
          }))}
        />
      )}

      {precisaJustificativa(escolhida?.difLitros ?? null) && (
        <RHFTextAreaInput
          control={control}
          name="justificativa"
          label="Justificativa (vai para o previsto, como no sistema de viagens)"
          placeholder="Ex.: lavou o tanque"
          sx={{ width: '100%' }}
        />
      )}

      <Button
        variant="contained"
        size="small"
        loading={isSubmitting}
        onClick={() => void handleSubmit(onSubmit)()}
      >
        Autorizar lançamento
      </Button>
    </Stack>
  );
}
