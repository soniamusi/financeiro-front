import { useState, useEffect, useCallback } from "react";
import "./App.css";

function App() {
  const [despesas, setDespesas] = useState([]);
  const [descricao, setDescricao] = useState("");
  const [valor, setValor] = useState("");
  const [categoria, setCategoria] = useState("Alimentação");
  const [data, setData] = useState(new Date().toISOString().split("T")[0]);
  const [filtroMes, setFiltroMes] = useState("Todos");
  const [idEditando, setIdEditando] = useState(null);

  const [token, setToken] = useState(localStorage.getItem("token")); // Tenta pegar o token já salvo
  const [isRegistro, setIsRegistro] = useState(false);
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [nome, setNome] = useState(""); // Novo campo para o nome no registro
  const [usuarioNome, setUsuarioNome] = useState(
    localStorage.getItem("usuarioNome") || "",
  );

  const deslogar = useCallback(() => {
    localStorage.removeItem("token");
    localStorage.removeItem("usuarioNome"); // Limpa o nome ao sair
    setToken(null);
    setUsuarioNome("");
    setDespesas([]);
  }, []);

  // 1. Função para buscar dados (ATUALIZADA com Header de Autorização)
  const buscarDespesas = useCallback(async () => {
    if (!token) return;
    try {
      const resposta = await fetch(
        "https://financeiro-api-tnzy.onrender.com/api/despesas",
        {
          headers: {
            Authorization: `Bearer ${token}`, // Crachá para o servidor
          },
        },
      );
      const dados = await resposta.json();

      // Se o token for inválido ou expirado, desloga o usuário
      if (resposta.status === 401 || resposta.status === 403) {
        deslogar();
        return;
      }

      setDespesas(Array.isArray(dados) ? dados : []);
    } catch (erro) {
      console.error("Erro ao buscar dados:", erro);
    }
  }, [token, deslogar]);

  // 2. Carregamento inicial e verificação de token
  useEffect(() => {
    if (token) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      buscarDespesas();
    }
  }, [token, buscarDespesas]);

  const handleAuth = async (e) => {
    e.preventDefault();
    const rota = isRegistro ? "registrar" : "login";
    const corpo = isRegistro ? { nome, email, senha } : { email, senha };

    try {
      const resposta = await fetch(
        `https://financeiro-api-tnzy.onrender.com/api/auth/${rota}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(corpo),
        },
      );

      const dados = await resposta.json();

      if (!resposta.ok) {
        alert(dados.erro || "Ocorreu um erro");
        return;
      }

      if (isRegistro) {
        alert("Conta criada! Agora faça o login.");
        setIsRegistro(false);
      } else {
        setToken(dados.token);
        setUsuarioNome(dados.nome); // Guarda o nome no estado
        localStorage.setItem("token", dados.token);
        localStorage.setItem("usuarioNome", dados.nome); // Guarda no navegador
      }
    } catch {
      alert("Erro ao conectar com o servidor.");
    }
  };

  const salvarDespesa = async (e) => {
    e.preventDefault();
    if (!descricao || !valor) return alert("Preencha descrição e valor!");

    const valorNumerico = parseFloat(valor) || 0;
    const dados = { descricao, valor: valorNumerico, categoria, data };

    try {
      let resposta;

      if (idEditando) {
        // MODO EDIÇÃO (PUT)
        resposta = await fetch(
          `https://financeiro-api-tnzy.onrender.com/api/despesas/${idEditando}`,
          {
            method: "PUT",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`, // <--- O "crachá" é obrigatório aqui!
            },
            body: JSON.stringify(dados),
          },
        );
      } else {
        // MODO CRIAÇÃO (POST)
        resposta = await fetch(
          "https://financeiro-api-tnzy.onrender.com/api/despesas",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`, // <--- E aqui também!
            },
            body: JSON.stringify(dados),
          },
        );
      }

      if (resposta.ok) {
        // Limpa os campos e o estado de edição
        setIdEditando(null);
        setDescricao("");
        setValor("");
        setCategoria("Alimentação");
        setData(new Date().toISOString().split("T")[0]);

        // Atualiza a lista para mostrar a alteração
        buscarDespesas();
      } else {
        const erroDados = await resposta.json();
        alert("Erro do servidor: " + erroDados.erro);
      }
    } catch (error) {
      console.error("Erro ao salvar despesa:", error);
      alert("Erro ao conectar com o servidor.");
    }
  };

  const excluirDespesa = async (id) => {
    if (!id)
      return alert("Erro: Esta despesa não possui um ID válido no banco.");

    console.log("Solicitando exclusão da despesa:", id);

    if (window.confirm("Deseja realmente excluir?")) {
      try {
        const resposta = await fetch(
          `https://financeiro-api-tnzy.onrender.com/api/despesas/${id}`,
          {
            method: "DELETE",
            headers: {
              Authorization: `Bearer ${token}`,
            },
          },
        );

        if (resposta.ok) {
          console.log("Excluído com sucesso no servidor");
          buscarDespesas();
        } else {
          const erroSvr = await resposta.json();
          console.error("Erro retornado pelo servidor:", erroSvr);
        }
      } catch (err) {
        console.error("Falha total na requisição:", err);
      }
    }
  };

  const iniciarEdicao = (despesa) => {
    setIdEditando(despesa.id);
    setDescricao(despesa.descricao);
    setValor(despesa.valor);
    setCategoria(despesa.categoria);
    setData(despesa.data);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const despesasFiltradas = (despesas || []).filter((d) =>
    filtroMes === "Todos" ? true : d.data && d.data.split("-")[1] === filtroMes,
  );

  const totalFiltrado = despesasFiltradas.reduce(
    (acc, item) => acc + (item.valor || 0),
    0,
  );

  // Limites mensais por categoria para o relatório (pode ser ajustado conforme necessidade)
  const LIMITES = {
    Alimentação: 500,
    Transporte: 100,
    Lazer: 150,
    Casa: 500,
    Outros: 150,
  };

  // Agrupa os gastos por categoria para o relatório
  const resumoPorCategoria = despesasFiltradas.reduce((acc, item) => {
    const cat = item.categoria || "Outros";
    acc[cat] = (acc[cat] || 0) + (item.valor || 0);
    return acc;
  }, {});

  // Função para disparar a impressão do navegador (PDF)
  const imprimirRelatorio = () => {
    // Dá 100ms para o navegador processar o clique antes de abrir a janela de impressão
    setTimeout(() => {
      window.print();
    }, 100);
  };

  // Conta quantas despesas existem no filtro atual
  const quantidadeDespesas = despesasFiltradas.length;
  // Opcional: Calcular a maior despesa do mês para dar um destaque
  const maiorDespesa =
    despesasFiltradas.length > 0
      ? Math.max(...despesasFiltradas.map((d) => d.valor || 0))
      : 0;

  // Função auxiliar para calcular total de um mês específico
  const calcularTotalMes = (mes) => {
    return despesas
      .filter((d) => d.data && d.data.split("-")[1] === mes)
      .reduce((acc, item) => acc + (item.valor || 0), 0);
  };

  // Descobrir qual é o mês anterior ao selecionado
  const obterMesAnterior = (mesAtual) => {
    if (mesAtual === "Todos" || mesAtual === "01") return "12";
    const mesNum = parseInt(mesAtual) - 1;
    return mesNum < 10 ? `0${mesNum}` : `${mesNum}`;
  };

  const totalMesSelecionado = totalFiltrado; // Já temos essa variável
  const mesAnteriorNum = obterMesAnterior(filtroMes);
  const totalMesAnterior = calcularTotalMes(mesAnteriorNum);

  // Cálculo da Diferença (Variância)
  const diferenca = totalMesSelecionado - totalMesAnterior;
  const percentualMudanca =
    totalMesAnterior > 0 ? (diferenca / totalMesAnterior) * 100 : 0;

  // TELA DE LOGIN
  if (!token) {
    return (
      <div className="container-login">
        <div className="card-login">
          <h1>{isRegistro ? "📝 Criar Conta" : "🔐 Entrar"}</h1>
          <form onSubmit={handleAuth} className="formulario">
            {isRegistro && (
              <input
                type="text"
                placeholder="Nome"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                required
              />
            )}
            <input
              type="email"
              placeholder="E-mail"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <input
              type="password"
              placeholder="Senha"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              required
            />
            <button type="submit" className="btn-adicionar">
              {isRegistro ? "Cadastrar" : "Entrar"}
            </button>
          </form>
          <p
            onClick={() => setIsRegistro(!isRegistro)}
            className="link-alternar"
          >
            {isRegistro
              ? "Já tem conta? Entre aqui"
              : "Não tem conta? Cadastre-se"}
          </p>
        </div>
      </div>
    );
  }

  // TELA DO APP (DASHBOARD)
  return (
    <div className="container">
      <header className="header-app">
        <div className="usuario-info">
          <span className="boas-vindas">
            Olá, <strong>{usuarioNome}</strong>! 👋
          </span>
          <div className="mini-stats">
            <span>{quantidadeDespesas} lançamentos</span>
            <span className="separador">|</span>
            <span>Maior gasto: R$ {maiorDespesa.toFixed(2)}</span>
          </div>
        </div>
        <button onClick={deslogar} className="btn-sair" title="Sair da conta">
          Sair 🚪
        </button>
      </header>

      <h1>💰 Minhas Despesas</h1>

      <form onSubmit={salvarDespesa} className="formulario">
        <input
          placeholder="Descrição"
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
        />
        <select
          value={categoria}
          onChange={(e) => setCategoria(e.target.value)}
        >
          <option value="Alimentação">🍕 Alimentação</option>
          <option value="Transporte">🚗 Transporte</option>
          <option value="Lazer">🎈 Lazer</option>
          <option value="Casa">🏠 Casa</option>
          <option value="Outros">⚙️ Outros</option>
        </select>
        <input
          type="number"
          step="0.01"
          placeholder="Valor"
          value={valor}
          onChange={(e) => setValor(e.target.value)}
        />
        <input
          type="date"
          value={data}
          onChange={(e) => setData(e.target.value)}
        />

        <div className="botoes-form">
          <button
            type="submit"
            className={idEditando ? "btn-salvar" : "btn-adicionar"}
          >
            {idEditando ? "💾 Salvar Alterações" : "➕ Adicionar"}
          </button>
          {idEditando && (
            <button
              type="button"
              className="btn-cancelar"
              onClick={() => setIdEditando(null)}
            >
              Cancelar
            </button>
          )}
        </div>
      </form>

      <div className="card-total">
        <span>Total:</span>
        <strong className={totalFiltrado > 500 ? "alerta" : ""}>
          R${" "}
          {totalFiltrado.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
        </strong>
      </div>
      {filtroMes !== "Todos" && (
        <div className="card-comparativo no-print">
          <div className="comparativo-info">
            <span>
              Mês Anterior ({mesAnteriorNum}):{" "}
              <strong>R$ {totalMesAnterior.toFixed(2)}</strong>
            </span>
            <div
              className={`status-variacao ${diferenca > 0 ? "gasto-maior" : "gasto-menor"}`}
            >
              {diferenca > 0 ? "▲" : "▼"}{" "}
              {Math.abs(percentualMudanca).toFixed(1)}% (
              {diferenca > 0 ? "mais" : "menos"} que mês passado)
            </div>
          </div>
        </div>
      )}

      {/* Seção de Relatório com Limites (Apenas uma vez aqui) */}
      <div className="secao-relatorio no-print">
        <div className="titulo-relatorio">
          <h3>📊 Resumo por Categoria</h3>
          <button onClick={imprimirRelatorio} className="btn-imprimir">
            🖨️ Gerar PDF
          </button>
        </div>

        <div className="grid-categorias">
          {Object.entries(resumoPorCategoria).map(([cat, total]) => {
            const limite = LIMITES[cat] || 0;
            const ultrapassou = total > limite;
            const percentagemDoLimite = (total / limite) * 100;

            return (
              <div
                key={cat}
                className={`card-categoria ${ultrapassou ? "alerta-limite" : ""}`}
              >
                <div className="label-categoria">
                  <span className="nome-cat">{cat}</span>
                  {ultrapassou && (
                    <span className="icone-alerta" title="Limite excedido!">
                      ⚠️
                    </span>
                  )}
                </div>

                <span className="valor-cat">
                  R$ {total.toFixed(2)}
                  <small className="texto-limite"> / R$ {limite}</small>
                </span>

                <div className="barra-progresso">
                  <div
                    className={`preenchimento ${cat} ${ultrapassou ? "barra-critica" : ""}`}
                    style={{ width: `${Math.min(percentagemDoLimite, 100)}%` }}
                  ></div>
                </div>

                {ultrapassou && (
                  <span className="mensagem-erro">
                    Excedeu em R$ {(total - limite).toFixed(2)}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="filtro-secao">
        <label>Mês: </label>
        <select
          value={filtroMes}
          onChange={(e) => setFiltroMes(e.target.value)}
        >
          <option value="Todos">Todos</option>
          <option value="01">Janeiro</option>
          <option value="02">Fevereiro</option>
          <option value="03">Março</option>
          <option value="04">Abril</option>
          <option value="05">Maio</option>
          <option value="06">Junho</option>
          <option value="07">Julho</option>
          <option value="08">Agosto</option>
          <option value="09">Setembro</option>
          <option value="10">Outubro</option>
          <option value="11">Novembro</option>
          <option value="12">Dezembro</option>
        </select>
      </div>

      <div className="lista">
        {despesasFiltradas.map((d) => (
          <div key={d.id} className="item">
            <div className="info-item">
              <span className="data-tag">
                {new Date(d.data + "T00:00:00").toLocaleDateString("pt-BR")}
              </span>
              <span className={`tag ${d.categoria}`}>{d.categoria}</span>
              <span>
                {d.descricao} - <strong>R$ {(d.valor || 0).toFixed(2)}</strong>
              </span>
            </div>
            <div className="acoes">
              <button onClick={() => iniciarEdicao(d)} className="btn-editar">
                ✏️
              </button>
              <button
                onClick={() => excluirDespesa(d.id)}
                className="btn-excluir"
              >
                🗑️
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default App;
