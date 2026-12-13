import { useEffect, useState } from "react";
import { Store, ShoppingBag, LogIn, LogOut, Search, Menu, CircleUserRound } from "lucide-react";
import { supabase, isSupabaseConfigured } from "./supabase";

export default function App() {
  const [session, setSession] = useState(null);
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [authOpen, setAuthOpen] = useState(false);

  useEffect(() => {
    if (!supabase) { setLoading(false); return; }
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    loadStores();
    return () => listener.subscription.unsubscribe();
  }, []);

  async function loadStores() {
    if (!supabase) return;
    setLoading(true);
    const { data, error } = await supabase.from("stores")
      .select("id,name,slug,description,status")
      .eq("status", "active")
      .order("name");
    if (error) setMessage("Não foi possível carregar as lojas. Verifique a Data API e as políticas RLS no Supabase.");
    else setStores(data || []);
    setLoading(false);
  }

  async function signIn(e) {
    e.preventDefault(); setMessage("");
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setMessage(error ? error.message : "Sessão iniciada.");
  }

  async function signUp(e) {
    e.preventDefault(); setMessage("");
    const { error } = await supabase.auth.signUp({ email, password });
    setMessage(error ? error.message : "Conta criada. Verifique o seu e-mail para confirmar o registo.");
  }

  async function signOut() { await supabase.auth.signOut(); setMessage("Sessão terminada."); }

  return <div className="app">
    <header className="topbar">
      <a className="brand" href="#"><span className="brand-mark">JM</span><span>JO-MARC<span className="gold">-EXPRESS</span><small>MARKETPLACE ANGOLANO</small></span></a>
      <nav><a href="#lojas">Lojas</a><a href="#sobre">Sobre</a></nav>
      <button className="outline" onClick={() => session ? signOut() : setAuthOpen(!authOpen)}>
        {session ? <><LogOut size={16}/> Sair</> : <><LogIn size={16}/> Entrar</>}
      </button>
    </header>

    <main>
      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow">COMPRE • VENDA • CRESÇA</span>
          <h1>O comércio de Angola, <em>num só lugar.</em></h1>
          <p>Descubra lojas, encontre produtos e faça as suas compras com praticidade no JO-MARC-EXPRESS.</p>
          <a className="primary" href="#lojas"><ShoppingBag size={18}/> Explorar lojas</a>
          <div className="currency">Preços em <b>kwanzas (Kz)</b></div>
        </div>
        <div className="hero-art"><div className="art-circle"><ShoppingBag size={82}/></div><span className="floating f1">LOJAS LOCAIS</span><span className="floating f2">KZ • AOA</span></div>
      </section>

      {authOpen && <section className="auth panel">
        <div><h2>Aceder à plataforma</h2><p>Entre na sua conta ou crie uma conta de cliente.</p></div>
        <form onSubmit={signIn}>
          <label>E-mail<input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="teuemail@exemplo.com"/></label>
          <label>Palavra-passe<input type="password" minLength="6" required value={password} onChange={e=>setPassword(e.target.value)} placeholder="Mínimo 6 caracteres"/></label>
          <div className="form-actions"><button className="primary" type="submit">Entrar</button><button className="outline" type="button" onClick={signUp}>Criar conta</button></div>
        </form>
      </section>}

      {message && <div className="notice">{message}</div>}

      <section id="lojas" className="stores-section">
        <div className="section-heading"><div><span className="eyebrow">DESCUBRA</span><h2>Lojas em destaque</h2></div><span className="muted">Marketplace • Angola</span></div>
        {!isSupabaseConfigured ? <div className="empty panel"><Store size={34}/><h3>Estamos a preparar o marketplace</h3><p>O site já está pronto para receber a ligação segura ao Supabase. Falta configurar as variáveis públicas do projeto.</p></div>
        : loading ? <p className="muted">A carregar lojas...</p>
        : stores.length ? <div className="store-grid">{stores.map(s=><article className="store-card" key={s.id}><div className="store-icon"><Store/></div><h3>{s.name}</h3><p>{s.description || "Conheça esta loja no JO-MARC-EXPRESS."}</p><span className="status">Loja ativa</span></article>)}</div>
        : <div className="empty panel"><Store size={34}/><h3>Novas lojas em breve</h3><p>Ainda não existem lojas públicas aprovadas. Volte em breve para descobrir os vendedores.</p></div>}
      </section>

      <section id="sobre" className="about panel"><div><span className="eyebrow">JO-MARC-EXPRESS</span><h2>Uma nova forma de comprar e vender.</h2><p>Uma plataforma para aproximar vendedores e clientes em Angola.</p></div><div className="about-icon"><CircleUserRound size={42}/></div></section>
    </main>
    <footer><span>© {new Date().getFullYear()} JO-MARC-EXPRESS</span><span>Feito para Angola <b>•</b> AOA (Kz)</span></footer>
  </div>;
}
