import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { cpfValido, formatarCpf } from "../../../convex/lib/cpf";
import { Botao, Campo, CampoData, Cartao, Selecao } from "../../ui/primitives";
import {
  PageHeader,
  AlertaCard,
} from "@/components/patterns";
import { mensagemErro, rotuloTipoMotorista } from "../../ui/labels";
import { inputParaTimestamp, timestampParaInput } from "../../ui/datas";
import {
  apenasDigitos,
  mascararCategoriaCnh,
  mascararCnh,
  mascararCpf,
  mascararTelefone,
} from "../../ui/mascaras";
import { PinProvisorio } from "../PinProvisorio";
import { EnvioArquivo } from "../EnvioArquivo";

type Tipo = "motorista" | "revendedor";

export function MotoristaForm() {
  const { id } = useParams<{ id: string }>();
  const editando = Boolean(id);
  const motoristaId = id as Id<"motoristas"> | undefined;
  const navigate = useNavigate();

  const existente = useQuery(
    api.motoristas.obter,
    motoristaId ? { motoristaId } : "skip",
  );
  const perfis = useQuery(api.perfis.listar, {});
  const criar = useMutation(api.motoristas.criar);
  const atualizar = useMutation(api.motoristas.atualizar);

  const [form, setForm] = useState({
    nome: "",
    cpf: "",
    telefone: "",
    email: "",
    cidade: "",
    tipo: "motorista" as Tipo,
    perfilId: "",
    cnhNumero: "",
    cnhCategoria: "",
    cnhValidade: "",
    observacoes: "",
  });
  // Foto ou PDF da CNH: vai para o documento CNH que o cadastro mantém.
  const [cnhArquivoId, setCnhArquivoId] = useState<Id<"_storage"> | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  // PIN provisório do cadastro recém-criado. Existe só nesta tela, uma vez.
  const [criado, setCriado] = useState<{
    motoristaId: Id<"motoristas">;
    pin: string;
  } | null>(null);

  useEffect(() => {
    if (existente) {
      const m = existente.motorista;
      setForm({
        nome: m.nome,
        cpf: formatarCpf(m.cpf),
        telefone: mascararTelefone(m.telefone),
        email: m.email ?? "",
        cidade: m.cidade ?? "",
        tipo: m.tipo,
        perfilId: m.perfilId,
        cnhNumero: m.cnhNumero ?? "",
        cnhCategoria: m.cnhCategoria ?? "",
        cnhValidade: timestampParaInput(m.cnhValidade),
        observacoes: m.observacoes ?? "",
      });
    }
  }, [existente]);

  function set<K extends keyof typeof form>(campo: K, valor: (typeof form)[K]) {
    setForm((f) => ({ ...f, [campo]: valor }));
  }

  // Perfis do tipo escolhido primeiro, mas sem esconder os outros: um
  // revendedor pode legitimamente receber um perfil sob medida.
  const perfisDisponiveis = perfis ?? [];

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    if (!editando && !cpfValido(form.cpf)) {
      setErro("CPF inválido — confira os dígitos.");
      return;
    }
    setEnviando(true);
    try {
      const comuns = {
        nome: form.nome,
        // O banco guarda só dígitos; a máscara é da tela. Assim o telefone de
        // um cadastro antigo e o de hoje comparam igual.
        telefone: apenasDigitos(form.telefone),
        email: form.email || undefined,
        cidade: form.cidade || undefined,
        tipo: form.tipo,
        cnhNumero: form.cnhNumero || undefined,
        cnhCategoria: form.cnhCategoria || undefined,
        cnhValidade: inputParaTimestamp(form.cnhValidade),
        cnhArquivoId: cnhArquivoId ?? undefined,
        observacoes: form.observacoes || undefined,
      };
      if (editando && motoristaId) {
        if (!form.perfilId) {
          setErro("Escolha um perfil de permissão.");
          setEnviando(false);
          return;
        }
        await atualizar({
          motoristaId,
          perfilId: form.perfilId as Id<"perfisPermissao">,
          ...comuns,
        });
        navigate(`/motoristas/${motoristaId}`);
      } else {
        const resultado = await criar({
          cpf: form.cpf,
          perfilId: form.perfilId
            ? (form.perfilId as Id<"perfisPermissao">)
            : undefined,
          ...comuns,
        });
        setCriado(resultado);
      }
    } catch (err) {
      setErro(mensagemErro(err));
    } finally {
      setEnviando(false);
    }
  }

  if (criado) {
    return (
      <div className="mx-auto max-w-2xl space-y-8">
        <PageHeader title="Motorista cadastrado" />
        <PinProvisorio
          pin={criado.pin}
          nome={form.nome}
          telefone={form.telefone}
        />
        <div className="flex gap-3">
          <Botao onClick={() => navigate(`/motoristas/${criado.motoristaId}`)}>
            Liberar veículos agora
          </Botao>
          <Botao variante="secundario" onClick={() => navigate("/motoristas")}>
            Voltar à lista
          </Botao>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <PageHeader title={editando ? "Editar motorista" : "Novo motorista"} />

      <Cartao className="p-6">
        <form onSubmit={enviar} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo
              label="Nome completo"
              value={form.nome}
              onChange={(e) => set("nome", e.target.value)}
              required
              className="sm:col-span-2"
            />
            <Campo
              label="CPF"
              value={form.cpf}
              onChange={(e) => set("cpf", mascararCpf(e.target.value))}
              disabled={editando}
              hint={
                editando
                  ? "O CPF é a chave de login e não é editável."
                  : "É com ele que o motorista entra."
              }
              placeholder="000.000.000-00"
              inputMode="numeric"
              required
            />
            <Campo
              label="Telefone"
              value={form.telefone}
              onChange={(e) => set("telefone", mascararTelefone(e.target.value))}
              inputMode="tel"
              placeholder="(65) 99999-9999"
              required
            />
            <Selecao
              label="Tipo"
              value={form.tipo}
              onChange={(e) => set("tipo", e.target.value as Tipo)}
            >
              {(["motorista", "revendedor"] as Tipo[]).map((t) => (
                <option key={t} value={t}>
                  {rotuloTipoMotorista[t]}
                </option>
              ))}
            </Selecao>
            <Selecao
              label="Perfil de permissão"
              value={form.perfilId}
              onChange={(e) => set("perfilId", e.target.value)}
            >
              {!editando && <option value="">Padrão do tipo</option>}
              {perfisDisponiveis.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.nome}
                </option>
              ))}
            </Selecao>
            <Campo
              label="E-mail (opcional)"
              type="email"
              value={form.email}
              onChange={(e) => set("email", e.target.value)}
            />
            <Campo
              label="Cidade (opcional)"
              value={form.cidade}
              onChange={(e) => set("cidade", e.target.value)}
            />
            <Campo
              label="CNH — número (opcional)"
              value={form.cnhNumero}
              onChange={(e) => set("cnhNumero", mascararCnh(e.target.value))}
              inputMode="numeric"
              placeholder="11 dígitos"
            />
            <Campo
              label="CNH — categoria (opcional)"
              value={form.cnhCategoria}
              onChange={(e) =>
                set("cnhCategoria", mascararCategoriaCnh(e.target.value))
              }
              placeholder="B, D, AE…"
            />
            <CampoData
              label="CNH — validade (opcional)"
              value={form.cnhValidade}
              onChange={(e) => set("cnhValidade", e.target.value)}
              hint="É a data que recusa a saída quando vence. Salvar cria ou renova o documento CNH em Documentos."
            />
          </div>
          {form.cnhValidade && (
            <EnvioArquivo
              rotulo="Foto ou PDF da CNH (opcional)"
              aceita="image/*,application/pdf"
              storageId={cnhArquivoId}
              aoEnviar={setCnhArquivoId}
            />
          )}
          <Campo
            label="Observações (opcional)"
            value={form.observacoes}
            onChange={(e) => set("observacoes", e.target.value)}
          />

          {!editando && (
            <p className="rounded-lg bg-chip px-3 py-2 text-xs text-chip-ink">
              O sistema sorteia um PIN provisório de 6 dígitos e mostra uma única
              vez, na próxima tela. Anote antes de sair.
            </p>
          )}

          {erro && (
            <AlertaCard severidade="critico">{erro}</AlertaCard>
          )}

          <div className="flex gap-3 pt-2">
            <Botao type="submit" disabled={enviando}>
              {enviando ? "Salvando…" : editando ? "Salvar" : "Cadastrar"}
            </Botao>
            <Botao
              type="button"
              variante="secundario"
              onClick={() => navigate(-1)}
            >
              Cancelar
            </Botao>
          </div>
        </form>
      </Cartao>
    </div>
  );
}
