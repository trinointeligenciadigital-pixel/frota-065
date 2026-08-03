import { useState } from "react";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { Botao, Cartao } from "../../ui/primitives";
import { LinhaAuditoria, rotuloTabela } from "../Auditoria";

// A trilha de auditoria, inteira.
//
// É a peça que sustenta o posicionamento do produto: prova, não anotação. Toda
// mutation do sistema escreve aqui, a tabela é append-only, e agora ela pode
// ser lida — que era o que faltava para a promessa valer alguma coisa.
export function Auditoria() {
  const [tabela, setTabela] = useState<string | undefined>(undefined);
  const registros = useQuery(api.auditoria.listar, { tabela, limite: 150 });
  const tabelas = useQuery(api.auditoria.tabelasComRegistro);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Auditoria</h1>
        <p className="text-sm text-muted-ink">
          Tudo que foi criado, alterado ou encerrado, com autor e hora. O
          registro não pode ser editado nem apagado por ninguém — nem por
          administrador.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <Botao
          variante={tabela === undefined ? "primario" : "secundario"}
          onClick={() => setTabela(undefined)}
        >
          Tudo
        </Botao>
        {(tabelas ?? []).map((t) => (
          <Botao
            key={t}
            variante={tabela === t ? "primario" : "secundario"}
            onClick={() => setTabela(t)}
          >
            {rotuloTabela[t] ?? t}
          </Botao>
        ))}
      </div>

      {registros === undefined ? (
        <div className="space-y-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl bg-chip" />
          ))}
        </div>
      ) : registros.length === 0 ? (
        <Cartao className="p-8 text-center text-sm text-muted-ink">
          Nenhum registro ainda. A trilha começa no primeiro cadastro.
        </Cartao>
      ) : (
        <ul className="space-y-2">
          {registros.map((r) => (
            <LinhaAuditoria key={r._id} registro={r} mostrarTabela />
          ))}
        </ul>
      )}
    </div>
  );
}
