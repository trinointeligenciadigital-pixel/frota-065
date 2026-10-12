import { useState } from "react";
import { History } from "lucide-react";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { PageHeader, FilterBar, EmptyState, LoadingSkeleton } from "@/components/patterns";
import { Button } from "@/components/ui/button";
import { LinhaAuditoria, rotuloTabela } from "../Auditoria";

// A trilha de auditoria, inteira.
//
// É a peça que sustenta o posicionamento do produto: prova, não anotação. Toda
// mutation do sistema escreve aqui, a tabela é append-only, e agora ela pode
// ser lida — que era o que faltava para a promessa valer alguma coisa.
//
// Fica como lista, não <table>: cada linha é um registro de log de largura
// variável (quem, o quê, antes/depois) — o mesmo <LinhaAuditoria> que a aba
// de histórico do veículo já usa. Forçar em colunas fixas cortaria o "antes →
// depois" que é o motivo da tela existir.
export function Auditoria() {
  const [tabela, setTabela] = useState<string | undefined>(undefined);
  const registros = useQuery(api.auditoria.listar, { tabela, limite: 150 });
  const tabelas = useQuery(api.auditoria.tabelasComRegistro);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Auditoria"
        description="Tudo que foi criado, alterado ou encerrado, com autor e hora. O registro não pode ser editado nem apagado por ninguém — nem por administrador."
      />

      <FilterBar>
        <Button
          variant={tabela === undefined ? "default" : "outline"}
          size="sm"
          onClick={() => setTabela(undefined)}
        >
          Tudo
        </Button>
        {(tabelas ?? []).map((t) => (
          <Button
            key={t}
            variant={tabela === t ? "default" : "outline"}
            size="sm"
            onClick={() => setTabela(t)}
          >
            {rotuloTabela[t] ?? t}
          </Button>
        ))}
      </FilterBar>

      {registros === undefined ? (
        <LoadingSkeleton variant="block" count={4} />
      ) : registros.length === 0 ? (
        <EmptyState
          icon={History}
          title="Nenhum registro ainda."
          description="A trilha começa no primeiro cadastro."
        />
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
