#!/usr/bin/env node
/**
 * Diagnostico de deploy: descobre onde o frontend publicado perde a conexao com a API.
 *
 *   node scripts/check-deploy.mjs https://seu-projeto.vercel.app
 *   node scripts/check-deploy.mjs https://seu-gateway.onrender.com --backend
 *
 * Sem dependencias externas (Node 18+).
 */

const RESET = "\u001b[0m";
const GREEN = "\u001b[32m";
const RED = "\u001b[31m";
const YELLOW = "\u001b[33m";
const DIM = "\u001b[2m";

const args = process.argv.slice(2);
const backendOnly = args.includes("--backend");
const target = args.find((arg) => !arg.startsWith("--"));

if (!target) {
  console.error("Uso: node scripts/check-deploy.mjs https://seu-site.vercel.app [--backend]");
  process.exit(2);
}

const base = target.replace(/\/+$/, "");
const prefix = backendOnly ? "" : "/api";
const results = [];

async function call(path, options = {}, usePrefix = true) {
  const url = `${base}${usePrefix ? prefix : ""}${path}`;
  const started = Date.now();
  try {
    const response = await fetch(url, {
      ...options,
      redirect: "manual",
      signal: AbortSignal.timeout(20000),
    });
    const text = await response.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    return { url, status: response.status, type: response.headers.get("content-type") || "", text, json, ms: Date.now() - started };
  } catch (error) {
    return { url, status: 0, type: "", text: String(error?.message || error), json: null, ms: Date.now() - started, failed: true };
  }
}

function record(nome, result, expected, note = "") {
  const ok = expected(result);
  results.push({ nome, ok, result, note });
  const status = result.failed ? "sem resposta" : result.status;
  console.log(
    `${ok ? `${GREEN}OK  ` : `${RED}FALHA`}${RESET} ${nome} ${DIM}(${status}, ${result.ms}ms)${RESET}${note ? ` ${DIM}${note}${RESET}` : ""}`,
  );
  return ok;
}

console.log(`\nAlvo: ${base}`);
console.log(`Prefixo da API: ${prefix || "(nenhum)"}\n`);

if (!backendOnly) {
  const home = await call("/", {}, false);
  record("Pagina inicial responde HTML", home, (r) => r.status === 200 && r.text.includes("id=\"root\""), "SPA carregou");
  const spa = await call("/quartos", {}, false);
  record("Rota /quartos cai no index.html", spa, (r) => r.status === 200 && r.text.includes("id=\"root\""), "fallback de SPA ativo");
}

const health = await call("/actuator/health", {});
record("Actuator responde JSON", health, (r) => r.status === 200 && r.json?.status === "UP", health.json?.status || "esperado {\"status\":\"UP\"}");

const register = await call("/auth/register", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: "{}",
});
record(
  "POST /auth/register chega no auth-service",
  register,
  (r) => r.status === 400 || r.status === 422,
  register.status === 200 || register.status === 201 ? "criou usuario! use dados validos no teste" : "400 = validacao do Spring = caminho correto",
);

const me = await call("/auth/me", {});
record("GET /auth/me sem sessao devolve 401", me, (r) => r.status === 401, "auth-service alcancavel");

console.log("");
const falhas = results.filter((item) => !item.ok);

if (!falhas.length) {
  console.log(`${GREEN}Tudo certo:${RESET} o frontend encontra o backend e o registro deve funcionar.\n`);
  process.exit(0);
}

console.log(`${YELLOW}Diagnostico:${RESET}`);

const primeira = falhas[0];
const corpo = primeira.result.text.slice(0, 160).replace(/\s+/g, " ");

if (primeira.result.failed) {
  console.log("- A URL nao respondeu. Confira se o deploy terminou e se o dominio esta correto.");
} else if (primeira.result.status === 404 && primeira.result.json?.error?.code === "DEPLOYMENT_NOT_FOUND") {
  console.log("- Destino do rewrite invalido (DEPLOYMENT_NOT_FOUND): a URL dentro de front/vercel.json nao existe.");
} else if (primeira.nome.includes("Pagina inicial")) {
  console.log("- O dominio nao serve o frontend. Deploy da Vercel incompleto ou dominio de outro projeto.");
} else if (primeira.nome.includes("Actuator") && primeira.result.status === 404) {
  console.log("- O /api nao esta chegando no gateway. Causas comuns:");
  console.log("  1. front/vercel.json aponta para uma URL de backend inexistente (placeholder);");
  console.log("  2. Root Directory da Vercel nao e `front`, entao o vercel.json nem e lido;");
  console.log("  3. o gateway do Render foi criado com outro nome.");
  console.log("  Teste a URL do backend direto: node scripts/check-deploy.mjs <URL_DO_BACKEND> --backend");
} else if (primeira.nome.includes("register") && primeira.result.status === 404) {
  console.log("- O gateway responde em /actuator/health, mas nao em /auth/**. Verifique AUTH_SERVICE_HOST no gateway.");
} else if (primeira.result.status === 502 || primeira.result.status === 503 || primeira.result.status === 504) {
  console.log("- O backend esta fora do ar ou hibernando (plano gratuito). Aguarde ~1 minuto e tente novamente.");
} else {
  console.log(`- Resposta inesperada (${primeira.result.status}). Corpo: ${corpo}`);
}

console.log(`\nCorpo da primeira falha (${primeira.result.url}):\n${DIM}${corpo}${RESET}\n`);
process.exit(1);
