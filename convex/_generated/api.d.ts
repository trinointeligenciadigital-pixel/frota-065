/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as abastecimentos from "../abastecimentos.js";
import type * as acessoMotorista from "../acessoMotorista.js";
import type * as acessos from "../acessos.js";
import type * as acoesMotorista from "../acoesMotorista.js";
import type * as alertas from "../alertas.js";
import type * as arquivos from "../arquivos.js";
import type * as auditoria from "../auditoria.js";
import type * as avarias from "../avarias.js";
import type * as checkIns from "../checkIns.js";
import type * as checklists from "../checklists.js";
import type * as comodatos from "../comodatos.js";
import type * as crons from "../crons.js";
import type * as despesas from "../despesas.js";
import type * as documentos from "../documentos.js";
import type * as empresas from "../empresas.js";
import type * as lib_acoesDoMotorista from "../lib/acoesDoMotorista.js";
import type * as lib_alertas from "../lib/alertas.js";
import type * as lib_auditoria from "../lib/auditoria.js";
import type * as lib_auth from "../lib/auth.js";
import type * as lib_checklist from "../lib/checklist.js";
import type * as lib_comodato from "../lib/comodato.js";
import type * as lib_cpf from "../lib/cpf.js";
import type * as lib_fila from "../lib/fila.js";
import type * as lib_hodometro from "../lib/hodometro.js";
import type * as lib_manutencao from "../lib/manutencao.js";
import type * as lib_movimentacao from "../lib/movimentacao.js";
import type * as lib_multas from "../lib/multas.js";
import type * as lib_perfis from "../lib/perfis.js";
import type * as lib_pin from "../lib/pin.js";
import type * as lib_plural from "../lib/plural.js";
import type * as lib_statusVeiculo from "../lib/statusVeiculo.js";
import type * as lib_token from "../lib/token.js";
import type * as manutencoes from "../manutencoes.js";
import type * as motoristas from "../motoristas.js";
import type * as movimentacoes from "../movimentacoes.js";
import type * as multas from "../multas.js";
import type * as perfis from "../perfis.js";
import type * as push from "../push.js";
import type * as pushEnvio from "../pushEnvio.js";
import type * as relatorios from "../relatorios.js";
import type * as seed from "../seed.js";
import type * as usuarios from "../usuarios.js";
import type * as veiculos from "../veiculos.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  abastecimentos: typeof abastecimentos;
  acessoMotorista: typeof acessoMotorista;
  acessos: typeof acessos;
  acoesMotorista: typeof acoesMotorista;
  alertas: typeof alertas;
  arquivos: typeof arquivos;
  auditoria: typeof auditoria;
  avarias: typeof avarias;
  checkIns: typeof checkIns;
  checklists: typeof checklists;
  comodatos: typeof comodatos;
  crons: typeof crons;
  despesas: typeof despesas;
  documentos: typeof documentos;
  empresas: typeof empresas;
  "lib/acoesDoMotorista": typeof lib_acoesDoMotorista;
  "lib/alertas": typeof lib_alertas;
  "lib/auditoria": typeof lib_auditoria;
  "lib/auth": typeof lib_auth;
  "lib/checklist": typeof lib_checklist;
  "lib/comodato": typeof lib_comodato;
  "lib/cpf": typeof lib_cpf;
  "lib/fila": typeof lib_fila;
  "lib/hodometro": typeof lib_hodometro;
  "lib/manutencao": typeof lib_manutencao;
  "lib/movimentacao": typeof lib_movimentacao;
  "lib/multas": typeof lib_multas;
  "lib/perfis": typeof lib_perfis;
  "lib/pin": typeof lib_pin;
  "lib/plural": typeof lib_plural;
  "lib/statusVeiculo": typeof lib_statusVeiculo;
  "lib/token": typeof lib_token;
  manutencoes: typeof manutencoes;
  motoristas: typeof motoristas;
  movimentacoes: typeof movimentacoes;
  multas: typeof multas;
  perfis: typeof perfis;
  push: typeof push;
  pushEnvio: typeof pushEnvio;
  relatorios: typeof relatorios;
  seed: typeof seed;
  usuarios: typeof usuarios;
  veiculos: typeof veiculos;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
