import { test, expect } from "@playwright/test";

// Caminho crítico: QR do veículo → CPF + PIN → painel (`docs/00-decisoes-v1.2.md`
// chama isso de maior risco de abandono do projeto). Roda contra o deployment
// dev real (não um mock) — é o mesmo veículo/motorista que `seed:popular`
// cria, então precisa que o seed já tenha rodado uma vez no ambiente.
//
// O PIN do João foi redefinido pelo gestor em 12/10/2026 para o valor abaixo
// (pelo painel, `motoristas:redefinirPin`). Rodar `seed:popular` de novo volta
// o PIN dele para 159753 (PIN_DEV do seed) — aí este valor precisa voltar
// junto. Se o PIN mudar, só o teste de caminho feliz quebra; os outros não
// dependem dele.
const TOKEN_VEICULO = "220817049a0cc3a50d1e5ed99c23ec2d"; // QBX2A18, do seed
const CPF_SEED = "52998224725"; // João Batista da Silva, do seed
const PIN_SEED = "280912";

test.describe("login do motorista", () => {
  test("QR de veículo desconhecido mostra aviso, não a tela de senha", async ({
    page,
  }) => {
    await page.goto("/v/token-que-nao-existe-em-nenhum-veiculo");

    await expect(page.getByText("QR não reconhecido")).toBeVisible();
    await expect(
      page.getByText("Este código não corresponde a nenhum veículo ativo."),
    ).toBeVisible();
  });

  test("formulário carrega e mantém o envio bloqueado até CPF e PIN completos", async ({
    page,
  }) => {
    await page.goto(`/v/${TOKEN_VEICULO}`);

    await expect(
      page.getByText("Identifique-se para usar este veículo."),
    ).toBeVisible();

    const botaoEntrar = page.getByRole("button", { name: "Entrar" });
    await expect(botaoEntrar).toBeDisabled();

    await page.getByPlaceholder("000.000.000-00").fill(CPF_SEED);
    await expect(botaoEntrar).toBeDisabled(); // CPF completo, PIN ainda não

    await page.getByPlaceholder("······").fill("12345"); // só 5 dígitos
    await expect(botaoEntrar).toBeDisabled();

    await page.getByPlaceholder("······").fill("123456");
    await expect(botaoEntrar).toBeEnabled();
  });

  test("PIN incorreto é recusado pelo backend e mostra o erro, sem travar a tela", async ({
    page,
  }) => {
    await page.goto(`/v/${TOKEN_VEICULO}`);

    await page.getByPlaceholder("000.000.000-00").fill(CPF_SEED);
    await page.getByPlaceholder("······").fill("000000");
    await page.getByRole("button", { name: "Entrar" }).click();

    const alerta = page.getByRole("alert");
    await expect(alerta).toContainText("CPF ou PIN incorreto.");
    // O bloqueio de 15 min é dito já no 1º erro, não descoberto no 5º.
    await expect(alerta).toContainText(
      "Depois de 5 erros seguidos, o acesso fica bloqueado por 15 minutos.",
    );
    // O PIN sai da tela depois da falha — não fica lembrado nem visível.
    await expect(page.getByPlaceholder("······")).toHaveValue("");
    await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
  });

  test("PIN correto entra no painel do motorista", async ({ page }) => {
    await page.goto(`/v/${TOKEN_VEICULO}`);

    await page.getByPlaceholder("000.000.000-00").fill(CPF_SEED);
    await page.getByPlaceholder("······").fill(PIN_SEED);
    await page.getByRole("button", { name: "Entrar" }).click();

    await expect(page.getByText("João Batista da Silva")).toBeVisible();
    // A placa é o título do painel; ela também aparece nos registros do mês.
    await expect(page.getByRole("heading", { name: "QBX2A18" })).toBeVisible();
  });
});
