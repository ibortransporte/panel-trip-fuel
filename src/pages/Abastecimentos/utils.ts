import { DateRange } from '@fluxu-labs/lib';
import { z } from 'zod/v4';
import { endOfDay, startOfDay, subDays } from 'date-fns';
import {
  DeleteLiberacaoArlaDocument,
  DeleteLiberacaoArlaMutation,
  DeleteLiberacaoArlaMutationVariables,
  DeleteLiberacaoDocument,
  DeleteLiberacaoMutation,
  DeleteLiberacaoMutationVariables,
  GetLiberacoesArlaQuery,
  GetLiberacoesQuery,
  GetVinculosAbastecimentoQuery,
  GetVinculosArlaQuery,
  InsertLiberacaoArlaDocument,
  InsertLiberacaoArlaMutation,
  InsertLiberacaoArlaMutationVariables,
  InsertLiberacaoDocument,
  InsertLiberacaoMutation,
  InsertLiberacaoMutationVariables,
} from 'src/@types/generated/types';
import { apolloClient } from 'src/utils/apollo';

// ----------------------------------------------------------------------

// the bot runs every 15 min: a minute is enough to follow it
export const POLL_MS = 60_000;

/**
 * What the person has to look at, first. The bot releases its own "vincular"
 * decisions (automatic mode, trip_fuel.bot_controle.automatico): people only
 * look at the exceptions.
 */
export type Filtro = 'excecoes' | 'lancados' | 'excecoes_liberadas' | 'todos';

export const FILTRO_LABELS: Record<Filtro, string> = {
  excecoes: 'Exceções',
  lancados: 'Lançados',
  excecoes_liberadas: 'Exceções autorizadas',
  todos: 'Todos',
};

/** The filter button: narrows the list of the tab picked. */
export type Situacao = 'todas' | 'erro_recusado';

export const SITUACAO_LABELS: Record<Situacao, string> = {
  todas: 'Todos',
  erro_recusado: 'Erro ou recusado',
};

export const naSituacao = (
  liberacao: { status: string } | undefined,
  situacao: Situacao,
): boolean =>
  situacao === 'todas' ||
  liberacao?.status === 'erro' ||
  liberacao?.status === 'recusado';

/** How many the bot linked on its own (automatic mode) in the period. */
export const contarVinculadosPeloBot = (
  liberacoes: Iterable<{ origem: string; status: string }>,
): number =>
  [...liberacoes].filter(
    (l) => l.origem === 'automatico' && l.status === 'gravado',
  ).length;

/** trip_fuel.vinculo_liberado.origem / arla_liberado.origem */
export type LiberacaoOrigem = 'manual' | 'automatico' | 'excecao';

/** Where a release goes: written by the bot on its own, or an exception. */
export const liberacaoDeExcecao = (
  liberacao: { origem: string } | undefined,
): boolean => liberacao?.origem === 'excecao';

export const ultimos7Dias = (): DateRange => ({
  start: startOfDay(subDays(new Date(), 6)),
  end: endOfDay(new Date()),
});

// ----------------------------------------------------------------------

export type Vinculo =
  GetVinculosAbastecimentoQuery['trip_fuel_view_vinculos'][number];

export type Liberacao =
  GetLiberacoesQuery['trip_fuel_vinculo_liberado'][number];

export type Decisao = 'vincular' | 'excecao' | 'aguardando';

/** The bot's decision against what the operator did (view_vinculos). */
export type Comparacao = 'acertou' | 'errou' | 'operador_vinculou' | 'pendente';

type Cor = 'success' | 'warning' | 'error' | 'info';

export const DECISAO_LABELS: Record<Decisao, string> = {
  vincular: 'Vincular',
  excecao: 'Exceção',
  aguardando: 'Aguardando',
};

export const DECISAO_COLORS: Record<Decisao, Cor> = {
  vincular: 'success',
  excecao: 'warning',
  aguardando: 'info',
};

export const COMPARACAO_LABELS: Record<Comparacao, string> = {
  acertou: 'Confere',
  errou: 'Errou',
  operador_vinculou: 'Operador',
  pendente: 'Pendente',
};

export const COMPARACAO_COLORS: Record<Comparacao, Cor> = {
  acertou: 'success',
  errou: 'error',
  operador_vinculou: 'info',
  pendente: 'warning',
};

// the same texts as frota-automacao-api/sql/view_excecoes.sql, plus the
// reasons to wait
export const MOTIVO_LABELS: Record<string, string> = {
  litros_acima:
    'Diferença de litros acima da tolerância: precisa de justificativa',
  acima_tanque: 'Litros acima da capacidade do tanque do veículo',
  odometro_fora:
    'Abastecimento no posto previsto, mas odômetro fora da tolerância',
  posto_diferente: 'Abastecimento com odômetro compatível em outro posto',
  varios_candidatos: 'Mais de um abastecimento compatível (venda duplicada?)',
  sem_odometro_previsto: 'Previsto sem odômetro',
  sem_abastecimento: 'O abastecimento ainda não aconteceu',
  viagem_anterior_aberta: 'A placa tem uma viagem aberta mais antiga',
};

/**
 * The exceptions someone may release to the bot, as MOTIVOS_LIBERAVEIS in
 * frota-automacao-api/src/services/vinculo/liberacao.ts: all have a fueling
 * at the forecast's station, written as the screen writes it.
 */
export const MOTIVOS_LIBERAVEIS = [
  'odometro_fora',
  'litros_acima',
  'acima_tanque',
  'varios_candidatos',
];

/** What is missing for the other exceptions: fixed on the legacy screen. */
export const O_QUE_FALTA: Record<string, string> = {
  posto_diferente:
    'O abastecimento foi em outro posto. Troque o posto do previsto; na próxima execução o bot decide de novo.',
  sem_odometro_previsto:
    'O previsto está sem odômetro. Corrija o previsto ou faça o vínculo por lá.',
};

/**
 * Above this difference of liters the screen asks for a justification
 * (frota-automacao-api TOLERANCIA_LITROS; the screen rounds the difference).
 */
export const TOLERANCIA_LITROS = 30;

export const precisaJustificativa = (difLitros: number | null): boolean =>
  difLitros !== null && Math.round(Math.abs(difLitros)) >= TOLERANCIA_LITROS;

/** A fueling the person may pick when there is more than one candidate. */
export type Opcao = {
  id: number;
  data: string;
  litros: number;
  odometro: number | null;
  difKm: number | null;
  difLitros: number | null;
};

/** trip_fuel.vinculo.opcoes: JSON, filled only for varios_candidatos. */
export const parseOpcoes = (opcoes: string | null | undefined): Opcao[] => {
  if (!opcoes) return [];
  try {
    return JSON.parse(opcoes) as Opcao[];
  } catch {
    return [];
  }
};

/** trip_fuel.vinculo_liberado.status, set by the bot. */
export type LiberacaoStatus =
  | 'liberado'
  | 'gravado'
  | 'recusado'
  | 'erro'
  | 'desfeito';

export const LIBERACAO_LABELS: Record<LiberacaoStatus, string> = {
  liberado: 'Autorizado',
  gravado: 'Gravado',
  recusado: 'Recusado',
  erro: 'Erro',
  desfeito: 'Desfeito',
};

export const LIBERACAO_COLORS: Record<LiberacaoStatus, Cor> = {
  liberado: 'info',
  gravado: 'success',
  recusado: 'warning',
  erro: 'error',
  desfeito: 'warning',
};

/**
 * Whether the bot writes to the legacy system (BOT_DRY_RUN in the bot's
 * compose). The panel cannot read it: switch it by hand with the bot.
 */
export const MODO_OBSERVACAO = false;

/**
 * Written, but the bot's check after the run found it changed in the legacy
 * system (e.g. linked again through the screen: a double expense, which the
 * Protheus does not undo). The bot keeps the alert in `erro`.
 */
export const gravadoComAlerta = (
  liberacao: Pick<Liberacao, 'status' | 'erro'> | undefined,
) => liberacao?.status === 'gravado' && !!liberacao.erro;

/** A release that ended without writing, and can be made again. */
export const liberacaoEncerrada = (
  liberacao: Pick<Liberacao, 'status'> | undefined,
) => liberacao?.status === 'erro' || liberacao?.status === 'recusado';

/**
 * A link the bot would write and nobody released yet (or again). With the
 * automatic mode the bot releases it itself; the button stays for when the
 * mode is off.
 */
export const podeLiberar = (
  vinculo: Vinculo,
  liberacao: Liberacao | undefined,
): boolean =>
  (!liberacao || liberacaoEncerrada(liberacao)) &&
  vinculo.decisao === 'vincular' &&
  vinculo.comparacao === 'pendente' &&
  vinculo.id_abaposto !== null;

/** An exception the person may release to the bot (or again). */
export const podeLiberarExcecao = (
  vinculo: Vinculo,
  liberacao: Liberacao | undefined,
): boolean =>
  (!liberacao || liberacaoEncerrada(liberacao)) &&
  vinculo.decisao === 'excecao' &&
  vinculo.comparacao === 'pendente' &&
  MOTIVOS_LIBERAVEIS.includes(vinculo.motivo ?? '') &&
  vinculo.id_abaposto !== null;

/** The form to release an exception: the fueling and, if needed, why. */
export const makeLiberarExcecaoSchema = (opcoes: Opcao[]) =>
  z
    .object({
      id_abaposto: z.string().nonempty('Escolha o abastecimento'),
      justificativa: z.string().nullable(),
    })
    .superRefine((data, ctx) => {
      const opcao = opcoes.find((o) => String(o.id) === data.id_abaposto);
      if (
        opcao &&
        precisaJustificativa(opcao.difLitros) &&
        !data.justificativa?.trim()
      ) {
        ctx.addIssue({
          code: 'custom',
          path: ['justificativa'],
          message: `A diferença passa de ${TOLERANCIA_LITROS} L: o sistema de viagens pede justificativa`,
        });
      }
    });

export type LiberarExcecaoFormData = z.infer<
  ReturnType<typeof makeLiberarExcecaoSchema>
>;

// ----------------------------------------------------------------------

export const liberacaoService = {
  /** the fueling shown is what the bot may write: it checks it again */
  liberar: async ({
    vinculo,
    user_name,
  }: {
    vinculo: Vinculo;
    user_name: string;
  }) => {
    if (vinculo.id_abaposto === null) throw new Error();
    // status and liberado_em take the table's defaults, and user_uuid is set
    // by Hasura from the session
    await apolloClient.mutate<
      InsertLiberacaoMutation,
      InsertLiberacaoMutationVariables
    >({
      mutation: InsertLiberacaoDocument,
      variables: {
        data: {
          viagem_abastecimento_id: vinculo.viagem_abastecimento_id,
          id_abaposto: vinculo.id_abaposto,
          user_name,
        },
      },
    });
  },

  /**
   * releases an exception: the fueling picked (the one the bot points to, or
   * one of the candidates) and the justification typed. A release that ended
   * in error or refused is dropped first
   */
  liberarExcecao: async ({
    vinculo,
    id_abaposto,
    justificativa,
    user_name,
  }: {
    vinculo: Vinculo;
    id_abaposto: number;
    justificativa: string | null;
    user_name: string;
  }) => {
    await apolloClient.mutate<
      DeleteLiberacaoMutation,
      DeleteLiberacaoMutationVariables
    >({
      mutation: DeleteLiberacaoDocument,
      variables: {
        id: vinculo.viagem_abastecimento_id,
        status: ['erro', 'recusado'],
      },
    });
    await apolloClient.mutate<
      InsertLiberacaoMutation,
      InsertLiberacaoMutationVariables
    >({
      mutation: InsertLiberacaoDocument,
      variables: {
        data: {
          viagem_abastecimento_id: vinculo.viagem_abastecimento_id,
          id_abaposto,
          justificativa: justificativa?.trim() || null,
          origem: 'excecao',
          user_name,
        },
      },
    });
  },

  cancelar: async (viagem_abastecimento_id: number) => {
    const result = await apolloClient.mutate<
      DeleteLiberacaoMutation,
      DeleteLiberacaoMutationVariables
    >({
      mutation: DeleteLiberacaoDocument,
      variables: { id: viagem_abastecimento_id, status: ['liberado'] },
    });
    // the bot took it in between
    if (!result.data?.delete_trip_fuel_vinculo_liberado?.affected_rows) {
      throw new Error('O bot já processou esta autorização.');
    }
  },

  /** drops the release that ended in error or refused, and makes a new one */
  liberarDeNovo: async ({
    vinculo,
    user_name,
  }: {
    vinculo: Vinculo;
    user_name: string;
  }) => {
    await apolloClient.mutate<
      DeleteLiberacaoMutation,
      DeleteLiberacaoMutationVariables
    >({
      mutation: DeleteLiberacaoDocument,
      variables: {
        id: vinculo.viagem_abastecimento_id,
        status: ['erro', 'recusado'],
      },
    });
    await liberacaoService.liberar({ vinculo, user_name });
  },
};

// ----------------------------------------------------------------------

export type Arla = GetVinculosArlaQuery['trip_fuel_vinculo_arla'][number];

export type LiberacaoArla =
  GetLiberacoesArlaQuery['trip_fuel_arla_liberado'][number];

// the bot's reasons to wait or to leave an ARLA to the operator
export const MOTIVO_ARLA_LABELS: Record<string, string> = {
  diesel_pendente: 'Aguardando o diesel da mesma parada ser vinculado',
  sem_viagem_diesel:
    'O diesel da mesma parada está vinculado, mas a viagem dele não foi encontrada',
  sem_viagem_periodo: 'Nenhuma viagem da placa começou antes do abastecimento',
  litros_acima: 'ARLA acima de 100 L: conferir',
  // regra anterior do bot; some das pendentes na primeira execução nova
  sem_diesel_mesma_parada: 'Nenhum diesel com o mesmo odômetro',
  odometro_menor: 'Odômetro menor que o do último abastecimento vinculado',
  varios_arla: 'Mais de um ARLA no mesmo odômetro (venda duplicada?)',
  sem_odometro: 'Abastecimento sem odômetro',
  sem_valor: 'Abastecimento sem valor',
};

/**
 * The ARLA exceptions someone may release to the bot, as
 * MOTIVOS_ARLA_LIBERAVEIS in frota-automacao-api/src/services/arla/gravacao.ts:
 * the bot only reaches them once the ARLA has a trip, odometer and value.
 */
export const MOTIVOS_ARLA_LIBERAVEIS = [
  'varios_arla',
  'litros_acima',
  'odometro_menor',
];

/** What is missing for the other ARLA exceptions. */
export const O_QUE_FALTA_ARLA: Record<string, string> = {
  sem_odometro: 'O abastecimento está sem odômetro. Lance o ARLA por lá.',
  sem_valor: 'O abastecimento está sem valor. Lance o ARLA por lá.',
  sem_viagem_diesel:
    'O bot não achou a viagem do diesel da mesma parada. Lance o ARLA por lá, escolhendo a viagem.',
  sem_viagem_periodo:
    'Nenhuma viagem da placa começou antes do abastecimento. Lance o ARLA por lá, escolhendo a viagem.',
};

/** An ARLA exception the person may release to the bot (or again). */
export const podeLiberarExcecaoArla = (
  arla: Arla,
  liberacao: LiberacaoArla | undefined,
): boolean =>
  (!liberacao || liberacaoEncerrada(liberacao)) &&
  arla.decisao === 'excecao' &&
  MOTIVOS_ARLA_LIBERAVEIS.includes(arla.motivo ?? '');

/** An ARLA the bot would write and nobody released yet (or again). */
export const podeLiberarArla = (
  arla: Arla,
  liberacao: LiberacaoArla | undefined,
): boolean =>
  (!liberacao || liberacaoEncerrada(liberacao)) && arla.decisao === 'vincular';

export const liberacaoArlaService = {
  // status and liberado_em take the table's defaults, and user_uuid is set by
  // Hasura from the session
  liberar: async ({
    arla,
    user_name,
    origem = 'manual',
  }: {
    arla: Arla;
    user_name: string;
    origem?: Exclude<LiberacaoOrigem, 'automatico'>;
  }) => {
    await apolloClient.mutate<
      InsertLiberacaoArlaMutation,
      InsertLiberacaoArlaMutationVariables
    >({
      mutation: InsertLiberacaoArlaDocument,
      variables: { data: { id_abaposto: arla.id_abaposto, user_name, origem } },
    });
  },

  cancelar: async (id_abaposto: number) => {
    const result = await apolloClient.mutate<
      DeleteLiberacaoArlaMutation,
      DeleteLiberacaoArlaMutationVariables
    >({
      mutation: DeleteLiberacaoArlaDocument,
      variables: { id: id_abaposto, status: ['liberado'] },
    });
    // the bot took it in between
    if (!result.data?.delete_trip_fuel_arla_liberado?.affected_rows) {
      throw new Error('O bot já processou esta autorização.');
    }
  },

  /** drops the release that ended in error or refused, and makes a new one */
  liberarDeNovo: async ({
    arla,
    user_name,
    origem = 'manual',
  }: {
    arla: Arla;
    user_name: string;
    origem?: Exclude<LiberacaoOrigem, 'automatico'>;
  }) => {
    await apolloClient.mutate<
      DeleteLiberacaoArlaMutation,
      DeleteLiberacaoArlaMutationVariables
    >({
      mutation: DeleteLiberacaoArlaDocument,
      variables: { id: arla.id_abaposto, status: ['erro', 'recusado'] },
    });
    await liberacaoArlaService.liberar({ arla, user_name, origem });
  },
};

// ----------------------------------------------------------------------

export const formatNumero = (
  value: number | null | undefined,
  sufixo: string,
  { sinal }: { sinal?: boolean } = {},
): string => {
  if (value === null || value === undefined) return '-';
  const texto = value.toLocaleString('pt-br', { maximumFractionDigits: 1 });
  return `${sinal && value > 0 ? '+' : ''}${texto} ${sufixo}`;
};

export const formatMoeda = (value: number | null | undefined): string =>
  value === null || value === undefined
    ? '-'
    : value.toLocaleString('pt-br', { style: 'currency', currency: 'BRL' });
