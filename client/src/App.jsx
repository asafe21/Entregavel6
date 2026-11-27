import { useState, useEffect, useCallback } from 'react';
import { api, setSession, getUser } from './api';

const brl = n => Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const CORES = { Preto: '#1c2229', Branco: '#f2f2ee', Azul: '#2f5d9e', Verde: '#2e7d5b', Vermelho: '#b3342b', Cinza: '#8a9099' };
const PAG = { pix: 'Pix', cartao: 'Cartão', dinheiro: 'Dinheiro' };

function useLoad(path) {
  const [data, setData] = useState(null);
  const load = useCallback(() => api(path).then(setData).catch(() => setData([])), [path]);
  useEffect(() => { load(); }, [load]);
  return [data, load];
}
function useAct() {
  const [erro, setErro] = useState('');
  return [erro, async fn => { setErro(''); try { await fn(); } catch (e) { setErro(e.message); } }];
}
const Erro = ({ msg }) => (msg ? <p className="erro" role="alert">{msg}</p> : null);
const Tag = ({ p }) => <span className="tag"><i style={{ background: CORES[p.cor] || '#999' }} />{p.tamanho}</span>;

function Login({ onLogin }) {
  const [f, setF] = useState({ email: 'admin@loja.com', senha: 'admin123' });
  const [erro, act] = useAct();
  const set = k => e => setF({ ...f, [k]: e.target.value });
  const entrar = e => { e.preventDefault(); act(async () => { const d = await api('/login', 'POST', f); setSession(d); onLogin(d.usuario); }); };
  return (
    <main className="login">
      <form onSubmit={entrar}>
        <h1>Malha</h1>
        <p>Gestão de vendas de camisas</p>
        <label>E-mail<input type="email" value={f.email} onChange={set('email')} required /></label>
        <label>Senha<input type="password" value={f.senha} onChange={set('senha')} required /></label>
        <Erro msg={erro} />
        <button className="primario">Entrar</button>
        <small>Demonstração: admin@loja.com / admin123 ou vendedor@loja.com / vendedor123</small>
      </form>
    </main>
  );
}

function Painel() {
  const [r] = useLoad('/relatorio');
  if (!r || !r.top) return null;
  return (
    <>
      <h2>Painel</h2>
      <div className="kpis">
        <div><span>Faturamento</span><strong>{brl(r.faturamento)}</strong></div>
        <div><span>Vendas concluídas</span><strong>{r.vendas}</strong></div>
        <div><span>Ticket médio</span><strong>{brl(r.vendas ? r.faturamento / r.vendas : 0)}</strong></div>
      </div>
      <div className="duas">
        <section>
          <h3>Mais vendidas</h3>
          {r.top.length ? r.top.map(t => <p className="linha" key={t.nome}>{t.nome}<b>{t.qtd} un.</b></p>) : <p className="vazio">Nenhuma venda ainda. Registre a primeira em Nova venda.</p>}
        </section>
        <section>
          <h3>Estoque baixo</h3>
          {r.baixo.length ? r.baixo.map(p => <p className="linha" key={p.id}>{p.nome} {p.tamanho}/{p.cor}<b className="alerta">{p.estoque} un.</b></p>) : <p className="vazio">Todas as camisas estão abastecidas.</p>}
        </section>
      </div>
    </>
  );
}

function NovaVenda({ goto }) {
  const [produtos, reload] = useLoad('/produtos');
  const [clientes] = useLoad('/clientes');
  const [cart, setCart] = useState({});
  const [cliente, setCliente] = useState('');
  const [pag, setPag] = useState('pix');
  const [erro, act] = useAct();
  const lista = produtos || [];
  const linhas = lista.filter(p => cart[p.id]);
  const total = linhas.reduce((s, p) => s + p.preco * cart[p.id], 0);
  const mudar = (p, d) => setCart(c => {
    const q = (c[p.id] || 0) + d, n = { ...c };
    if (q <= 0) delete n[p.id]; else if (q <= p.estoque) n[p.id] = q;
    return n;
  });
  const finalizar = () => act(async () => {
    await api('/vendas', 'POST', { cliente_id: cliente ? Number(cliente) : null, pagamento: pag, itens: linhas.map(p => ({ produto_id: p.id, qtd: cart[p.id] })) });
    setCart({}); setCliente(''); reload(); goto('vendas');
  });
  return (
    <>
      <h2>Nova venda</h2>
      <div className="pdv">
        <div className="grade">
          {lista.map(p => (
            <button key={p.id} className="peca" disabled={!p.estoque} onClick={() => mudar(p, 1)}>
              <Tag p={p} />
              <b>{p.nome}</b>
              <span>{p.cor}</span>
              <span>{brl(p.preco)} · {p.estoque ? `${p.estoque} em estoque` : 'Esgotada'}</span>
            </button>
          ))}
        </div>
        <aside className="carrinho">
          <h3>Itens da venda</h3>
          {linhas.length ? linhas.map(p => (
            <div className="item" key={p.id}>
              <span>{p.nome} <Tag p={p} /></span>
              <span className="qtd">
                <button onClick={() => mudar(p, -1)} aria-label="Remover uma unidade">−</button>{cart[p.id]}
                <button onClick={() => mudar(p, 1)} aria-label="Adicionar uma unidade">+</button>
              </span>
            </div>
          )) : <p className="vazio">Toque em uma camisa para adicioná-la.</p>}
          <label>Cliente (opcional)
            <select value={cliente} onChange={e => setCliente(e.target.value)}>
              <option value="">Consumidor final</option>
              {(clientes || []).map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </label>
          <label>Pagamento
            <select value={pag} onChange={e => setPag(e.target.value)}>
              {Object.entries(PAG).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <p className="total">Total <strong>{brl(total)}</strong></p>
          <Erro msg={erro} />
          <button className="primario" disabled={!linhas.length} onClick={finalizar}>Finalizar venda</button>
        </aside>
      </div>
    </>
  );
}

function Vendas({ user }) {
  const [vendas, load] = useLoad('/vendas');
  const [erro, act] = useAct();
  const cancelar = id => act(async () => { await api(`/vendas/${id}/cancelar`, 'POST'); load(); });
  return (
    <>
      <h2>Vendas</h2>
      <Erro msg={erro} />
      <table>
        <thead><tr><th>Nº</th><th>Data</th><th>Cliente</th><th>Vendedor</th><th>Pagamento</th><th className="n">Total</th><th>Situação</th><th /></tr></thead>
        <tbody>
          {(vendas || []).map(v => (
            <tr key={v.id}>
              <td>#{v.id}</td>
              <td>{new Date(v.criada_em.replace(' ', 'T') + 'Z').toLocaleString('pt-BR')}</td>
              <td>{v.cliente || 'Consumidor final'}</td>
              <td>{v.vendedor}</td>
              <td>{PAG[v.pagamento]}</td>
              <td className="n">{brl(v.total)}</td>
              <td><span className={`status ${v.status}`}>{v.status === 'concluida' ? 'Concluída' : 'Cancelada'}</span></td>
              <td>{user.perfil === 'admin' && v.status === 'concluida' && <button className="link" onClick={() => cancelar(v.id)}>Cancelar</button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {vendas && !vendas.length && <p className="vazio">Nenhuma venda registrada.</p>}
    </>
  );
}

function Camisas({ user }) {
  const [produtos, load] = useLoad('/produtos');
  const vazio = { nome: '', tamanho: 'M', cor: 'Preto', preco: '', estoque: 0 };
  const [f, setF] = useState(vazio);
  const [rep, setRep] = useState({});
  const [erro, act] = useAct();
  const adm = user.perfil === 'admin';
  const set = k => e => setF({ ...f, [k]: e.target.value });
  const add = e => { e.preventDefault(); act(async () => { await api('/produtos', 'POST', { ...f, preco: Number(f.preco), estoque: Number(f.estoque) }); setF({ ...f, nome: '', preco: '', estoque: 0 }); load(); }); };
  const repor = p => act(async () => { await api(`/produtos/${p.id}/estoque`, 'POST', { quantidade: Number(rep[p.id]) }); setRep({ ...rep, [p.id]: '' }); load(); });
  return (
    <>
      <h2>Camisas</h2>
      {adm && (
        <form className="form" onSubmit={add}>
          <label>Modelo<input value={f.nome} onChange={set('nome')} required /></label>
          <label>Tamanho<select value={f.tamanho} onChange={set('tamanho')}>{['PP', 'P', 'M', 'G', 'GG'].map(t => <option key={t}>{t}</option>)}</select></label>
          <label>Cor<select value={f.cor} onChange={set('cor')}>{Object.keys(CORES).map(c => <option key={c}>{c}</option>)}</select></label>
          <label>Preço (R$)<input type="number" step="0.01" min="0.01" value={f.preco} onChange={set('preco')} required /></label>
          <label>Estoque inicial<input type="number" min="0" value={f.estoque} onChange={set('estoque')} /></label>
          <button className="primario">Cadastrar camisa</button>
        </form>
      )}
      <Erro msg={erro} />
      <table>
        <thead><tr><th>Modelo</th><th>Tamanho</th><th>Cor</th><th className="n">Preço</th><th className="n">Estoque</th>{adm && <th>Repor estoque</th>}</tr></thead>
        <tbody>
          {(produtos || []).map(p => (
            <tr key={p.id}>
              <td>{p.nome}</td><td><Tag p={p} /></td><td>{p.cor}</td>
              <td className="n">{brl(p.preco)}</td>
              <td className={`n ${p.estoque <= 5 ? 'alerta' : ''}`}>{p.estoque}</td>
              {adm && (
                <td><span className="repor">
                  <input type="number" min="1" placeholder="Qtd." aria-label="Quantidade recebida" value={rep[p.id] || ''} onChange={e => setRep({ ...rep, [p.id]: e.target.value })} />
                  <button className="link" disabled={!rep[p.id]} onClick={() => repor(p)}>Repor</button>
                </span></td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function Clientes() {
  const [clientes, load] = useLoad('/clientes');
  const vazio = { nome: '', email: '', telefone: '', cidade: '' };
  const [f, setF] = useState(vazio);
  const [erro, act] = useAct();
  const set = k => e => setF({ ...f, [k]: e.target.value });
  const add = e => { e.preventDefault(); act(async () => { await api('/clientes', 'POST', f); setF(vazio); load(); }); };
  return (
    <>
      <h2>Clientes</h2>
      <form className="form" onSubmit={add}>
        <label>Nome<input value={f.nome} onChange={set('nome')} required /></label>
        <label>E-mail<input type="email" value={f.email} onChange={set('email')} /></label>
        <label>Telefone<input value={f.telefone} onChange={set('telefone')} /></label>
        <label>Cidade<input value={f.cidade} onChange={set('cidade')} /></label>
        <button className="primario">Salvar cliente</button>
      </form>
      <Erro msg={erro} />
      <table>
        <thead><tr><th>Nome</th><th>E-mail</th><th>Telefone</th><th>Cidade</th></tr></thead>
        <tbody>{(clientes || []).map(c => <tr key={c.id}><td>{c.nome}</td><td>{c.email}</td><td>{c.telefone}</td><td>{c.cidade}</td></tr>)}</tbody>
      </table>
    </>
  );
}

const MENU = [['painel', 'Painel'], ['venda', 'Nova venda'], ['vendas', 'Vendas'], ['camisas', 'Camisas'], ['clientes', 'Clientes']];
const PAGES = { painel: Painel, venda: NovaVenda, vendas: Vendas, camisas: Camisas, clientes: Clientes };

export default function App() {
  const [user, setUser] = useState(getUser());
  const [page, setPage] = useState('painel');
  if (!user) return <Login onLogin={setUser} />;
  const Page = PAGES[page];
  return (
    <div className="app">
      <nav>
        <div className="marca">Malha</div>
        {MENU.map(([k, t]) => <button key={k} className={page === k ? 'ativo' : ''} onClick={() => setPage(k)}>{t}</button>)}
        <div className="usuario">
          <b>{user.nome}</b>
          <span>{user.perfil === 'admin' ? 'Administrador' : 'Vendedor'}</span>
          <button onClick={() => { setSession(null); setUser(null); }}>Sair</button>
        </div>
      </nav>
      <main className="conteudo"><Page user={user} goto={setPage} /></main>
    </div>
  );
}
