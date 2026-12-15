import { createClient } from '@supabase/supabase-js';
import './style.css';

const envUrl = String(import.meta.env.VITE_SUPABASE_URL || '').trim();
const envKey = String(import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();
let supabase = null;
let configError = '';
if (envUrl && envKey) {
  try {
    supabase = createClient(envUrl, envKey);
  } catch (error) {
    configError = error?.message || 'Configuração inválida do Supabase.';
    console.error('Configuração do Supabase:', error);
  }
}
const configured = Boolean(supabase);
const app = document.querySelector('#app');
let session = null;
let stores = [];
let activeView = 'home';
let authListenerRegistered = false;

const money = value => new Intl.NumberFormat('pt-AO', { style: 'currency', currency: 'AOA', maximumFractionDigits: 0 }).format(Number(value || 0));
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function shell(content) {
  app.innerHTML = `
    <header class="topbar"><a class="brand" href="#home"><span class="brand-mark">JM</span><span>JO-MARC<span class="brand-light">-EXPRESS</span><small>O teu mercado, num só lugar.</small></span></a>
      <nav><a href="#home">Início</a><a href="#stores">Lojas</a><a href="#seller">Vender</a></nav>
      <div class="top-actions">${session ? `<span class="user-email">${esc(session.user.email)}</span><button class="btn btn-outline" id="logout">Sair</button>` : `<button class="btn btn-outline" id="login-open">Entrar</button><button class="btn btn-primary" id="signup-open">Criar conta</button>`}</div>
    </header>
    <main>${content}</main>
    <footer><b>JO-MARC-EXPRESS</b><span>Marketplace angolano · Preços em Kz (AOA)</span><span>© ${new Date().getFullYear()} Todos os direitos reservados.</span></footer>
    <div id="modal-root"></div><div id="toast" class="toast" role="status"></div>`;
  document.querySelector('#login-open')?.addEventListener('click', () => authModal('login'));
  document.querySelector('#signup-open')?.addEventListener('click', () => authModal('signup'));
  document.querySelector('#logout')?.addEventListener('click', logout);
  document.querySelectorAll('[data-view]').forEach(el => el.addEventListener('click', () => { activeView = el.dataset.view; render(); }));
}

function homeView() {
  return `<section class="hero"><div class="hero-copy"><span class="eyebrow">COMÉRCIO DIGITAL EM ANGOLA</span><h1>Descobre. Compra.<br><em>Faz crescer.</em></h1><p>Encontra lojas, descobre produtos e faz as tuas encomendas num marketplace feito para aproximar vendedores e clientes.</p><div class="hero-actions"><button class="btn btn-primary btn-large" data-view="stores">Explorar lojas <span>→</span></button><button class="btn btn-glass btn-large" data-view="seller">Quero vender</button></div><div class="hero-note"><span class="pulse"></span> Plataforma preparada para vendedores de todo o país</div></div><div class="hero-art"><div class="art-orbit orbit-one"></div><div class="art-orbit orbit-two"></div><div class="shop-card"><div class="shop-top"><span>JM MARKET</span><span class="live-dot">● ONLINE</span></div><div class="shop-bag">🛍️</div><div class="shop-lines"><i></i><i></i><i></i></div><div class="shop-bottom"><b>O teu negócio</b><span>começa aqui</span></div></div><div class="float-tag tag-one">🇦🇴 Feito para Angola</div><div class="float-tag tag-two">Kz · AOA</div></div></section>
  <section class="stats"><div><b>Várias lojas</b><span>Num só marketplace</span></div><div><b>Compra simples</b><span>Experiência fácil no telemóvel</span></div><div><b>Oportunidades</b><span>Para vendedores e afiliados</span></div></section>
  <section class="section" id="featured"><div class="section-head"><div><span class="eyebrow dark">COMEÇA A EXPLORAR</span><h2>Lojas em destaque</h2><p>Descobre os negócios que fazem parte da comunidade.</p></div><button class="text-link" data-view="stores">Ver todas as lojas →</button></div><div id="featured-stores" class="store-grid"><div class="empty-card">A carregar lojas…</div></div></section>
  <section class="seller-banner"><div><span class="eyebrow">TEM UM NEGÓCIO?</span><h2>Abre a tua loja no JO-MARC-EXPRESS.</h2><p>Cria a tua presença online e prepara-te para chegar a novos clientes.</p></div><button class="btn btn-light btn-large" data-view="seller">Criar a minha loja →</button></section>`;
}

function storesView() {
  return `<section class="page-heading"><span class="eyebrow dark">MARKETPLACE</span><h1>Explora as lojas</h1><p>Encontra negócios e acompanha as novidades.</p></section><section class="section compact"><div id="all-stores" class="store-grid"><div class="empty-card">A carregar lojas…</div></div></section>`;
}

function sellerView() {
  if (!session) return `<section class="page-heading"><span class="eyebrow dark">ÁREA DO VENDEDOR</span><h1>O teu negócio merece uma loja online.</h1><p>Entra ou cria uma conta para registar a tua loja no marketplace.</p><button class="btn btn-primary btn-large" id="seller-login">Entrar ou criar conta</button></section>`;
  return `<section class="page-heading"><span class="eyebrow dark">ÁREA DO VENDEDOR</span><h1>Cria a tua loja</h1><p>Preenche os dados iniciais. A loja ficará pendente de aprovação.</p></section><section class="form-panel"><form id="store-form"><label>Nome da loja<input name="name" required maxlength="80" placeholder="Ex.: Loja do Joaquim"></label><label>Endereço da loja (slug)<input name="slug" required maxlength="80" pattern="[a-z0-9-]+" placeholder="loja-do-joaquim"><small>Usa letras minúsculas, números e hífen.</small></label><label>Descrição<textarea name="description" rows="4" placeholder="Conta aos clientes o que a tua loja vende."></textarea></label><button class="btn btn-primary btn-large" type="submit">Enviar loja para aprovação</button><p class="form-note">A criação depende das políticas de segurança (RLS) configuradas no Supabase.</p></form></section><section class="section compact"><h2>As minhas lojas</h2><div id="my-stores" class="store-grid">A carregar…</div></section>`;
}

function render() {
  const content = activeView === 'stores' ? storesView() : activeView === 'seller' ? sellerView() : homeView();
  shell(content);
  if (activeView === 'seller' && !session) document.querySelector('#seller-login')?.addEventListener('click', () => authModal('login'));
  if (activeView === 'seller' && session) {
    document.querySelector('#store-form')?.addEventListener('submit', createStore);
    loadMyStores();
  }
  if (activeView === 'stores') loadStores('#all-stores');
  if (activeView === 'home') loadStores('#featured-stores', true);
}

function toast(message, error = false) {
  const el = document.querySelector('#toast'); if (!el) return;
  el.textContent = message; el.className = `toast show ${error ? 'error' : ''}`;
  setTimeout(() => el.classList.remove('show'), 4000);
}

function authModal(mode) {
  if (!configured) return toast('Configura primeiro o URL e a chave pública do Supabase no ficheiro .env.', true);
  const signup = mode === 'signup';
  document.querySelector('#modal-root').innerHTML = `<div class="modal-backdrop"><section class="modal"><button class="modal-close" id="modal-close">×</button><span class="eyebrow dark">JO-MARC-EXPRESS</span><h2>${signup ? 'Criar conta' : 'Bem-vindo de volta'}</h2><p>${signup ? 'Regista-te para abrir a tua loja ou comprar.' : 'Entra na tua conta para continuar.'}</p><form id="auth-form"><label>Email<input type="email" name="email" required autocomplete="email" placeholder="teuemail@exemplo.com"></label><label>Palavra-passe<input type="password" name="password" required minlength="6" autocomplete="${signup ? 'new-password' : 'current-password'}" placeholder="Mínimo de 6 caracteres"></label><button class="btn btn-primary btn-large" type="submit">${signup ? 'Criar conta' : 'Entrar'}</button></form><button class="switch-auth" id="switch-auth">${signup ? 'Já tens conta? Entrar' : 'Ainda não tens conta? Criar conta'}</button></section></div>`;
  document.querySelector('#modal-close').onclick = () => document.querySelector('#modal-root').innerHTML = '';
  document.querySelector('#switch-auth').onclick = () => authModal(signup ? 'login' : 'signup');
  document.querySelector('#auth-form').onsubmit = async e => {
    e.preventDefault(); const data = new FormData(e.currentTarget); const email = data.get('email'); const password = data.get('password');
    let result;
    try {
      result = signup ? await supabase.auth.signUp({ email, password }) : await supabase.auth.signInWithPassword({ email, password });
    } catch (error) {
      return toast(error?.message || 'Não foi possível contactar o Supabase.', true);
    }
    if (result.error) return toast(result.error.message, true);
    document.querySelector('#modal-root').innerHTML = '';
    if (signup && !result.data.session) toast('Conta criada. Confirma o teu email para ativar o acesso.'); else toast(signup ? 'Conta criada com sucesso.' : 'Sessão iniciada.');
    await refreshSession();
  };
}

async function refreshSession() {
  // Mostra a página imediatamente; a ligação ao Supabase não deve bloquear o ecrã.
  render();
  if (!configured) {
    if (configError) toast('A configuração do Supabase está inválida. Confirma as variáveis no Vercel.', true);
    return;
  }
  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    session = data?.session || null;
    if (!authListenerRegistered) {
      supabase.auth.onAuthStateChange((_event, newSession) => {
        session = newSession;
        render();
      });
      authListenerRegistered = true;
    }
    render();
  } catch (error) {
    console.error('Erro ao iniciar sessão:', error);
    session = null;
    render();
    toast('A página abriu, mas não foi possível ligar a autenticação. Verifica o Supabase.', true);
  }
}
async function logout() { const { error } = await supabase.auth.signOut(); if (error) toast(error.message, true); else { session = null; activeView = 'home'; render(); } }

function storeCard(store) {
  const status = store.status === 'active' ? 'Loja ativa' : 'Em aprovação';
  return `<article class="store-card"><div class="store-icon">${esc((store.name || 'L').slice(0,1).toUpperCase())}</div><div class="store-info"><span class="store-status ${store.status === 'active' ? 'active' : ''}">${status}</span><h3>${esc(store.name)}</h3><p>${esc(store.description || 'Conhece esta loja no JO-MARC-EXPRESS.')}</p><small>/${esc(store.slug || '')}</small></div></article>`;
}
async function loadStores(selector, featured = false) {
  const target = document.querySelector(selector); if (!target) return;
  if (!configured) { target.innerHTML = `<div class="empty-card">Liga o projeto ao Supabase para carregar as lojas.</div>`; return; }
  let data, error;
  try {
    ({ data, error } = await supabase.from('stores').select('id,name,slug,description,status').eq('status','active').order('created_at',{ascending:false}).limit(featured ? 3 : 60));
  } catch (requestError) {
    console.error('Erro ao carregar lojas:', requestError);
    target.innerHTML = `<div class="empty-card">Não foi possível contactar o Supabase. Tenta novamente mais tarde.</div>`;
    return;
  }
  if (error) { console.error('Erro da tabela stores:', error); target.innerHTML = `<div class="empty-card">Não foi possível carregar as lojas. Verifica a Data API e as políticas RLS no Supabase.</div>`; return; }
  stores = data || [];
  target.innerHTML = stores.length ? stores.map(storeCard).join('') : `<div class="empty-card">Ainda não há lojas públicas. Sê o primeiro vendedor a criar uma loja.</div>`;
}
async function loadMyStores() {
  const target = document.querySelector('#my-stores'); if (!target || !configured) return;
  let data, error;
  try {
    ({ data, error } = await supabase.from('stores').select('id,name,slug,description,status').eq('owner_id', session.user.id).order('created_at',{ascending:false}));
  } catch (requestError) {
    console.error('Erro ao consultar as lojas do vendedor:', requestError);
    target.innerHTML = `<div class="empty-card">Não foi possível contactar o Supabase.</div>`;
    return;
  }
  target.innerHTML = error ? `<div class="empty-card">Não foi possível consultar as tuas lojas. Verifica a política SELECT para o proprietário.</div>` : data?.length ? data.map(storeCard).join('') : `<div class="empty-card">Ainda não criaste nenhuma loja.</div>`;
}
async function createStore(e) {
  e.preventDefault(); const form = new FormData(e.currentTarget);
  const name = String(form.get('name')).trim(); const slug = String(form.get('slug')).trim().toLowerCase(); const description = String(form.get('description') || '').trim();
  const button = e.currentTarget.querySelector('button[type="submit"]'); button.disabled = true; button.textContent = 'A enviar…';
  const { error } = await supabase.from('stores').insert({ owner_id: session.user.id, name, slug, description });
  button.disabled = false; button.textContent = 'Enviar loja para aprovação';
  if (error) return toast(`Não foi possível criar a loja: ${error.message}`, true);
  toast('Loja enviada! Aguarda aprovação do administrador.'); e.currentTarget.reset(); loadMyStores();
}

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
refreshSession();
