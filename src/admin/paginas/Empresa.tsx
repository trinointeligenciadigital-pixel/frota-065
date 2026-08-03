import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Botao, Campo, Cartao, Selecao } from "../../ui/primitives";
import { mensagemErro } from "../../ui/labels";
import {
  apenasDigitos,
  mascararCep,
  mascararCnpj,
  mascararTelefone,
} from "../../ui/mascaras";
import { EnvioArquivo } from "../EnvioArquivo";

const UFS = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS",
  "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC",
  "SP", "SE", "TO",
];

const VAZIO = {
  nome: "",
  razaoSocial: "",
  cnpj: "",
  inscricaoEstadual: "",
  telefone: "",
  email: "",
  site: "",
  logradouro: "",
  numero: "",
  complemento: "",
  bairro: "",
  cidade: "",
  uf: "",
  cep: "",
};

type Form = typeof VAZIO;
type EmpresaAtual = NonNullable<
  ReturnType<typeof useQuery<typeof api.empresas.atual>>
>;

function formDaEmpresa(empresa: EmpresaAtual): Form {
  return {
    nome: empresa.nome,
    razaoSocial: empresa.razaoSocial ?? "",
    cnpj: mascararCnpj(empresa.cnpj ?? ""),
    inscricaoEstadual: empresa.inscricaoEstadual ?? "",
    telefone: mascararTelefone(empresa.telefone ?? ""),
    email: empresa.email ?? "",
    site: empresa.site ?? "",
    logradouro: empresa.logradouro ?? "",
    numero: empresa.numero ?? "",
    complemento: empresa.complemento ?? "",
    bairro: empresa.bairro ?? "",
    cidade: empresa.cidade ?? "",
    uf: empresa.uf ?? "",
    cep: mascararCep(empresa.cep ?? ""),
  };
}

// O cadastro da empresa não é tela de vaidade: estes campos saem impressos no
// termo de comodato, que é o documento que a 065 leva para assinatura. Endereço
// incompleto ali significa termo redigitado à mão na hora.
export function Empresa({ papel }: { papel: "admin" | "gestor" }) {
  const empresa = useQuery(api.empresas.atual);
  const atualizar = useMutation(api.empresas.atualizar);
  const definirImagem = useMutation(api.empresas.definirImagem);
  const podeEditar = papel === "admin";

  const [form, setForm] = useState(VAZIO);
  // A tela abre em modo leitura: o cadastro raramente muda, e mostrar um
  // formulário editável o tempo todo convida a edições acidentais. "Editar"
  // é uma decisão explícita, não o estado padrão.
  const [editando, setEditando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [salvo, setSalvo] = useState(false);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (!empresa) return;
    setForm(formDaEmpresa(empresa));
  }, [empresa]);

  function set<K extends keyof Form>(campo: K, valor: string) {
    setForm((f) => ({ ...f, [campo]: valor }));
  }

  function editar() {
    setErro(null);
    setSalvo(false);
    setEditando(true);
  }

  function cancelar() {
    if (empresa) setForm(formDaEmpresa(empresa));
    setErro(null);
    setEditando(false);
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      await atualizar({
        ...form,
        cnpj: apenasDigitos(form.cnpj) || undefined,
        telefone: apenasDigitos(form.telefone) || undefined,
        cep: apenasDigitos(form.cep) || undefined,
      });
      // Volta para o modo leitura mostrando o que acabou de ser salvo — não
      // some com os dados nem deixa o formulário aberto depois de concluído.
      setEditando(false);
      setSalvo(true);
    } catch (err) {
      setErro(mensagemErro(err));
    } finally {
      setEnviando(false);
    }
  }

  // A imagem salva sozinha, no momento em que sobe: ela já está no storage, e
  // fazer o gestor lembrar de apertar "salvar" depois de ver a logo na tela é
  // pedir para perder a logo.
  async function trocarImagem(
    campo: "logo" | "icone",
    storageId: Id<"_storage"> | null,
  ) {
    try {
      await definirImagem({ campo, storageId });
    } catch (err) {
      setErro(mensagemErro(err));
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Empresa</h1>
        <p className="text-sm text-muted-ink">
          Estes dados imprimem no termo de comodato e na etiqueta do QR.
        </p>
      </div>

      {!empresa ? (
        <Cartao className="p-6 text-sm text-muted-ink">Carregando…</Cartao>
      ) : (
        <>
          <Cartao className="p-6">
            {editando ? (
              <form onSubmit={enviar} className="space-y-5">
                <div className="space-y-4">
                  <h2 className="text-sm font-medium text-ink">Identificação</h2>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Campo
                      label="Nome"
                      value={form.nome}
                      onChange={(e) => set("nome", e.target.value)}
                      hint="Como a empresa é chamada no dia a dia"
                      required
                    />
                    <Campo
                      label="Razão social"
                      value={form.razaoSocial}
                      onChange={(e) => set("razaoSocial", e.target.value)}
                      hint="Como ela assina contrato"
                    />
                    <Campo
                      label="CNPJ"
                      placeholder="00.000.000/0000-00"
                      inputMode="numeric"
                      value={form.cnpj}
                      onChange={(e) => set("cnpj", mascararCnpj(e.target.value))}
                    />
                    <Campo
                      label="Inscrição estadual"
                      value={form.inscricaoEstadual}
                      onChange={(e) => set("inscricaoEstadual", e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-4 border-t border-line pt-5">
                  <h2 className="text-sm font-medium text-ink">Contato</h2>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Campo
                      label="Telefone"
                      placeholder="(65) 99999-0000"
                      inputMode="tel"
                      value={form.telefone}
                      onChange={(e) =>
                        set("telefone", mascararTelefone(e.target.value))
                      }
                    />
                    <Campo
                      label="E-mail"
                      type="email"
                      value={form.email}
                      onChange={(e) => set("email", e.target.value)}
                    />
                    <Campo
                      label="Site"
                      placeholder="065gelo.com.br"
                      value={form.site}
                      onChange={(e) => set("site", e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-4 border-t border-line pt-5">
                  <h2 className="text-sm font-medium text-ink">Endereço</h2>
                  <div className="grid gap-4 sm:grid-cols-6">
                    <div className="sm:col-span-4">
                      <Campo
                        label="Logradouro"
                        value={form.logradouro}
                        onChange={(e) => set("logradouro", e.target.value)}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <Campo
                        label="Número"
                        value={form.numero}
                        onChange={(e) => set("numero", e.target.value)}
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <Campo
                        label="Complemento"
                        value={form.complemento}
                        onChange={(e) => set("complemento", e.target.value)}
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <Campo
                        label="Bairro"
                        value={form.bairro}
                        onChange={(e) => set("bairro", e.target.value)}
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <Campo
                        label="Cidade"
                        value={form.cidade}
                        onChange={(e) => set("cidade", e.target.value)}
                      />
                    </div>
                    <div className="sm:col-span-1">
                      <Selecao
                        label="UF"
                        value={form.uf}
                        onChange={(e) => set("uf", e.target.value)}
                      >
                        <option value="">—</option>
                        {UFS.map((uf) => (
                          <option key={uf} value={uf}>
                            {uf}
                          </option>
                        ))}
                      </Selecao>
                    </div>
                    <div className="sm:col-span-2">
                      <Campo
                        label="CEP"
                        placeholder="00000-000"
                        inputMode="numeric"
                        value={form.cep}
                        onChange={(e) => set("cep", mascararCep(e.target.value))}
                      />
                    </div>
                  </div>
                </div>

                {erro && <p className="text-sm text-crit">{erro}</p>}

                <div className="flex items-center gap-3">
                  <Botao type="submit" disabled={enviando}>
                    {enviando ? "Salvando…" : "Salvar"}
                  </Botao>
                  <Botao
                    type="button"
                    variante="secundario"
                    onClick={cancelar}
                    disabled={enviando}
                  >
                    Cancelar
                  </Botao>
                </div>
              </form>
            ) : (
              <div className="space-y-5">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="text-sm font-medium text-ink">Dados cadastrais</h2>
                  {podeEditar && (
                    <Botao type="button" variante="secundario" onClick={editar}>
                      Editar
                    </Botao>
                  )}
                </div>

                {salvo && <p className="text-sm text-ok">Dados atualizados.</p>}

                <div className="space-y-4">
                  <h3 className="text-xs font-medium uppercase tracking-wide text-muted-ink">
                    Identificação
                  </h3>
                  <dl className="grid gap-4 text-sm sm:grid-cols-2">
                    <Dado rotulo="Nome" valor={empresa.nome} />
                    <Dado rotulo="Razão social" valor={empresa.razaoSocial} />
                    <Dado
                      rotulo="CNPJ"
                      valor={empresa.cnpj ? mascararCnpj(empresa.cnpj) : undefined}
                    />
                    <Dado
                      rotulo="Inscrição estadual"
                      valor={empresa.inscricaoEstadual}
                    />
                  </dl>
                </div>

                <div className="space-y-4 border-t border-line pt-5">
                  <h3 className="text-xs font-medium uppercase tracking-wide text-muted-ink">
                    Contato
                  </h3>
                  <dl className="grid gap-4 text-sm sm:grid-cols-2">
                    <Dado
                      rotulo="Telefone"
                      valor={
                        empresa.telefone
                          ? mascararTelefone(empresa.telefone)
                          : undefined
                      }
                    />
                    <Dado rotulo="E-mail" valor={empresa.email} />
                    <Dado rotulo="Site" valor={empresa.site} />
                  </dl>
                </div>

                <div className="space-y-4 border-t border-line pt-5">
                  <h3 className="text-xs font-medium uppercase tracking-wide text-muted-ink">
                    Endereço
                  </h3>
                  <dl className="grid gap-4 text-sm sm:grid-cols-2">
                    <Dado
                      rotulo="Logradouro"
                      valor={
                        [empresa.logradouro, empresa.numero]
                          .filter(Boolean)
                          .join(", ") || undefined
                      }
                    />
                    <Dado rotulo="Complemento" valor={empresa.complemento} />
                    <Dado rotulo="Bairro" valor={empresa.bairro} />
                    <Dado
                      rotulo="Cidade/UF"
                      valor={
                        [empresa.cidade, empresa.uf]
                          .filter(Boolean)
                          .join(" / ") || undefined
                      }
                    />
                    <Dado
                      rotulo="CEP"
                      valor={empresa.cep ? mascararCep(empresa.cep) : undefined}
                    />
                  </dl>
                </div>

                {!podeEditar && (
                  <p className="text-xs text-muted-ink">
                    Somente administradores editam os dados da empresa.
                  </p>
                )}
              </div>
            )}
          </Cartao>

          <Cartao className="space-y-4 p-6">
            <div>
              <h2 className="text-sm font-medium text-ink">Identidade visual</h2>
              <p className="text-xs text-muted-ink">
                Duas imagens com trabalhos diferentes. Salvam sozinhas, ao
                enviar.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                {empresa.logoUrl && (
                  <div className="flex h-20 items-center justify-center rounded-lg border border-line bg-surface p-2">
                    <img
                      src={empresa.logoUrl}
                      alt="Logotipo da empresa"
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                )}
                <EnvioArquivo
                  rotulo="Logotipo (deitado)"
                  aceita="image/png,image/jpeg,image/svg+xml,image/webp"
                  storageId={empresa.logoId ?? null}
                  aoEnviar={(id) => void trocarImagem("logo", id)}
                />
                <p className="text-xs text-muted-ink">
                  Vai no cabeçalho do termo de comodato e na etiqueta do QR.
                </p>
              </div>

              <div className="space-y-2">
                {empresa.iconeUrl && (
                  <div className="flex h-20 items-center justify-center rounded-lg border border-line bg-rail p-2">
                    <img
                      src={empresa.iconeUrl}
                      alt="Ícone do aplicativo"
                      className="size-14 rounded-xl object-cover"
                    />
                  </div>
                )}
                <EnvioArquivo
                  rotulo="Ícone (quadrado)"
                  aceita="image/png,image/jpeg,image/svg+xml,image/webp"
                  storageId={empresa.iconeId ?? null}
                  aoEnviar={(id) => void trocarImagem("icone", id)}
                />
                <p className="text-xs text-muted-ink">
                  Vira o ícone da aba e o atalho na tela inicial do celular.
                  Quadrado, 512×512, com margem interna — o sistema arredonda as
                  bordas por conta.
                </p>
              </div>
            </div>
          </Cartao>
        </>
      )}
    </div>
  );
}

function Dado({ rotulo, valor }: { rotulo: string; valor?: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-ink">{rotulo}</dt>
      <dd className="text-ink">{valor || "—"}</dd>
    </div>
  );
}
