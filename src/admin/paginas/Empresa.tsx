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

// O cadastro da empresa não é tela de vaidade: estes campos saem impressos no
// termo de comodato, que é o documento que a 065 leva para assinatura. Endereço
// incompleto ali significa termo redigitado à mão na hora.
export function Empresa({ papel }: { papel: "admin" | "gestor" }) {
  const empresa = useQuery(api.empresas.atual);
  const atualizar = useMutation(api.empresas.atualizar);
  const definirImagem = useMutation(api.empresas.definirImagem);
  const podeEditar = papel === "admin";

  const [form, setForm] = useState(VAZIO);
  const [erro, setErro] = useState<string | null>(null);
  const [salvo, setSalvo] = useState(false);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (!empresa) return;
    setForm({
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
    });
  }, [empresa]);

  function set<K extends keyof typeof form>(campo: K, valor: string) {
    setForm((f) => ({ ...f, [campo]: valor }));
    setSalvo(false);
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setSalvo(false);
    setEnviando(true);
    try {
      await atualizar({
        ...form,
        cnpj: apenasDigitos(form.cnpj) || undefined,
        telefone: apenasDigitos(form.telefone) || undefined,
        cep: apenasDigitos(form.cep) || undefined,
      });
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
        <p className="text-sm text-muted">
          Estes dados imprimem no termo de comodato e na etiqueta do QR.
        </p>
      </div>

      {empresa === undefined ? (
        <Cartao className="p-6 text-sm text-muted">Carregando…</Cartao>
      ) : (
        <>
          <Cartao className="p-6">
            <form onSubmit={enviar} className="space-y-5">
              <fieldset disabled={!podeEditar} className="space-y-5">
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
              </fieldset>

              {erro && <p className="text-sm text-crit">{erro}</p>}
              {salvo && <p className="text-sm text-ok">Salvo.</p>}

              {podeEditar ? (
                <Botao type="submit" disabled={enviando}>
                  {enviando ? "Salvando…" : "Salvar"}
                </Botao>
              ) : (
                <p className="text-xs text-muted">
                  Somente administradores editam os dados da empresa.
                </p>
              )}
            </form>
          </Cartao>

          {/* Sem empresa criada ainda não há onde pendurar imagem: o bootstrap
              acontece antes desta tela. */}
          {empresa && (
          <Cartao className="space-y-4 p-6">
            <div>
              <h2 className="text-sm font-medium text-ink">Identidade visual</h2>
              <p className="text-xs text-muted">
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
                <p className="text-xs text-muted">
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
                <p className="text-xs text-muted">
                  Vira o ícone da aba e o atalho na tela inicial do celular.
                  Quadrado, 512×512, com margem interna — o sistema arredonda as
                  bordas por conta.
                </p>
              </div>
            </div>
          </Cartao>
          )}
        </>
      )}
    </div>
  );
}
