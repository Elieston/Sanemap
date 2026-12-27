'use strict';

// Cores por diâmetro da rede
const REDES = [
  { id: '60', nome: '60 mm', cor: '#0a7bd0' },
  { id: '75', nome: '75 mm', cor: '#0f9d7a' },
  { id: '100', nome: '100 mm', cor: '#8254d1' },
  { id: '150', nome: '150 mm', cor: '#e0821f' },
  { id: '200', nome: '200 mm ou mais', cor: '#d13a4c' },
  { id: 'outra', nome: 'Outra ou sem dado', cor: '#687883' }
];
const CAMPOS = [['rede(tipo)', 'Rede'], ['profundidade', 'Profundidade'], ['distância', 'Distância'],
  ['lado', 'Lado'], ['observações', 'Observações'], ['data de inclusão', 'Incluída em']];
const CHAVE = 'sanemap:pendentes';

const $ = id => document.getElementById(id);
const texto = v => String(v ?? '').trim();
const escapar = v => texto(v).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const normalizar = v => texto(v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function classificar(valor) {
  const n = Number((texto(valor).match(/\d+/g) || []).find(x => +x >= 32));
  const id = n >= 200 ? '200' : String(n);
  return REDES.find(r => r.id === id) || REDES[REDES.length - 1];
}

// ---------- Mapa ----------
const map = L.map('map', { maxZoom: 20 }).setView([-18.45, -50.45], 13);
const ruas = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 20, maxNativeZoom: 19, attribution: '© OpenStreetMap'
}).addTo(map);
const satelite = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
  maxZoom: 20, maxNativeZoom: 18, attribution: 'Imagens © Esri'
});

const grupo = L.markerClusterGroup({
  chunkedLoading: true,
  showCoverageOnHover: false,
  maxClusterRadius: zoom => (zoom >= 18 ? 16 : 55),
  iconCreateFunction: c => {
    const n = c.getChildCount();
    const t = n < 10 ? 32 : n < 100 ? 40 : 48;
    return L.divIcon({ html: n, className: 'grupo', iconSize: [t, t] });
  }
}).addTo(map);

let itens = [];
let original = null;
const inativas = new Set();

function ficha(item) {
  const [lng, lat] = item.coords;
  const linhas = CAMPOS.filter(([k]) => texto(item.props[k]))
    .map(([k, nome]) => `<dt>${nome}</dt><dd>${escapar(item.props[k])}</dd>`).join('');
  const div = document.createElement('div');
  div.className = 'ficha';
  div.innerHTML = `<h3>${escapar(item.props['endereço']) || 'Sem endereço'}</h3><dl>${linhas}</dl>
    <a class="primario" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}">Traçar rota</a>
    <button type="button" data-acao="copiar">Copiar coordenadas</button>
    ${item.pendente ? '<button type="button" data-acao="excluir">Excluir</button>' : ''}`;
  div.addEventListener('click', e => {
    const acao = e.target.dataset.acao;
    if (acao === 'copiar') {
      navigator.clipboard.writeText(`${lat}, ${lng}`)
        .then(() => avisar('Coordenadas copiadas'), () => avisar(`${lat}, ${lng}`));
    }
    if (acao === 'excluir') excluir(item);
  });
  return div;
}

function criarItem(feature, pendente = false) {
  const coords = feature.geometry?.coordinates;
  if (feature.geometry?.type !== 'Point' || !Number.isFinite(coords?.[0]) || !Number.isFinite(coords?.[1])) return null;
  const props = feature.properties || {};
  const rede = classificar(props['rede(tipo)']);
  const item = { feature, props, coords, rede, pendente,
    busca: normalizar([props['endereço'], props['observações'], props['rede(tipo)']].join(' ')) };
  item.marcador = L.marker([coords[1], coords[0]], {
    title: texto(props['endereço']),
    icon: L.divIcon({ className: `ponto${pendente ? ' novo' : ''}`, iconSize: [20, 20], html: '' })
  }).bindPopup(() => ficha(item), { maxWidth: 300 });
  item.marcador.on('add', () => item.marcador.getElement().style.setProperty('--cor', rede.cor));
  return item;
}

// ---------- Busca e filtros ----------
function visiveis() {
  const termos = normalizar($('busca').value).split(/\s+/).filter(Boolean);
  return itens.filter(i => !inativas.has(i.rede.id) && termos.every(t => i.busca.includes(t)));
}

function atualizar() {
  const lista = visiveis();
  grupo.clearLayers();
  grupo.addLayers(lista.map(i => i.marcador));
  $('status').textContent = lista.length === itens.length
    ? `${itens.length} marcações` : `${lista.length} de ${itens.length} marcações`;

  const ul = $('resultados');
  ul.replaceChildren();
  const mostrar = lista.slice(0, 60);
  for (const item of mostrar) {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.style.setProperty('--cor', item.rede.cor);
    b.innerHTML = `${escapar(item.props['endereço']) || 'Sem endereço'}<small>${escapar(item.props['rede(tipo)']) || 'Rede não informada'}${item.pendente ? ', ainda não publicada' : ''}</small>`;
    b.onclick = () => {
      abrirPainel(false);
      map.invalidateSize();
      grupo.zoomToShowLayer(item.marcador, () => item.marcador.openPopup());
    };
    li.append(b);
    ul.append(li);
  }
  if (!lista.length || lista.length > mostrar.length) {
    const li = document.createElement('li');
    li.className = 'vazio';
    li.textContent = lista.length
      ? `Mostrando 60 de ${lista.length}. Digite na busca para refinar.`
      : 'Nada encontrado. Tente outra rua ou reative os filtros.';
    ul.append(li);
  }
}

for (const rede of REDES) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = rede.nome;
  b.style.setProperty('--cor', rede.cor);
  b.setAttribute('aria-pressed', 'true');
  b.onclick = () => {
    inativas.has(rede.id) ? inativas.delete(rede.id) : inativas.add(rede.id);
    b.setAttribute('aria-pressed', String(!inativas.has(rede.id)));
    atualizar();
  };
  $('filtros').append(b);
}

function abrirPainel(abrir) {
  $('painel').classList.toggle('aberto', abrir);
  $('alternar').setAttribute('aria-expanded', String(abrir));
  $('alternar').textContent = abrir ? 'Fechar' : 'Filtros';
}
$('alternar').onclick = () => abrirPainel(!$('painel').classList.contains('aberto'));
$('busca').addEventListener('focus', () => abrirPainel(true));
$('busca').addEventListener('input', atualizar);

// ---------- Botões do mapa ----------
let temporizador;
function avisar(msg, ms = 3500) {
  $('aviso').textContent = msg;
  $('aviso').hidden = false;
  clearTimeout(temporizador);
  temporizador = setTimeout(() => ($('aviso').hidden = true), ms);
}

function enquadrar() {
  const lista = visiveis();
  if (lista.length) map.fitBounds(L.latLngBounds(lista.map(i => i.marcador.getLatLng())), { padding: [30, 30], maxZoom: 17 });
}
$('enquadrar').onclick = enquadrar;

// Abre na região com mais marcações, sem deixar pontos isolados afastarem o zoom
function centralizar() {
  if (!itens.length) return;
  const meio = k => itens.map(i => i.coords[k]).sort((a, b) => a - b)[itens.length >> 1];
  const [lng, lat] = [meio(0), meio(1)];
  const perto = itens.filter(i => Math.abs(i.coords[0] - lng) < .05 && Math.abs(i.coords[1] - lat) < .05);
  map.fitBounds(L.latLngBounds(perto.map(i => [i.coords[1], i.coords[0]])), { padding: [30, 30], maxZoom: 17 });
}

$('base').onclick = () => {
  const usarSatelite = map.hasLayer(ruas);
  map.removeLayer(usarSatelite ? ruas : satelite);
  map.addLayer(usarSatelite ? satelite : ruas);
  $('base').textContent = usarSatelite ? 'Mapa de ruas' : 'Satélite';
};

let eu;
$('localizar').onclick = () => map.locate({ setView: true, maxZoom: 18, enableHighAccuracy: true, timeout: 10000 });
map.on('locationfound', e => {
  eu?.remove();
  eu = L.marker(e.latlng, { icon: L.divIcon({ className: 'eu', iconSize: [18, 18] }), title: 'Você está aqui' }).addTo(map);
});
map.on('locationerror', () => avisar('Não foi possível obter sua localização. Verifique a permissão do navegador.'));

// ---------- Setores de registros ----------
let setores;
$('registros').onchange = async e => {
  if (!e.target.checked) return setores?.remove();
  try {
    if (!setores) {
      const resp = await fetch('data/regset.geojson');
      if (!resp.ok) throw new Error(resp.status);
      const dados = await resp.json();
      const pontos = L.layerGroup();
      const poligonos = L.geoJSON(dados, {
        style: f => {
          const i = dados.features.indexOf(f);
          return { color: `hsl(${(i * 137) % 360} 65% 42%)`, weight: 2, fillOpacity: .2 };
        },
        onEachFeature: (f, camada) => {
          camada.bindPopup(`<div class="ficha"><h3>${escapar(f.properties['endereço'])}</h3>${escapar(f.properties['observações'])}</div>`);
          camada.on('click', () => {
            pontos.clearLayers();
            for (const p of f.properties.markerCoordinates || []) {
              const [lng, lat] = p.geometry.coordinates;
              L.circleMarker([lat, lng], { radius: 8, color: '#fff', weight: 3, fillColor: '#102a3a', fillOpacity: 1 })
                .bindPopup(`<div class="ficha"><h3>${escapar(p.properties['endereço'])}</h3><p>${escapar(p.properties['observações'])}</p>
                  <a class="primario" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}">Traçar rota</a></div>`)
                .addTo(pontos);
            }
          });
        }
      });
      setores = L.featureGroup([poligonos, pontos]);
    }
    if (!e.target.checked) return;
    setores.addTo(map);
    abrirPainel(false);
    map.invalidateSize();
    map.fitBounds(setores.getBounds(), { padding: [30, 30] });
  } catch (erro) {
    console.error(erro);
    e.target.checked = false;
    avisar('Não foi possível carregar os setores de registros.');
  }
};

// ---------- Novas marcações (salvas no navegador) ----------
let marcando = false;
let ponto = null;

function lerPendentes() {
  try { return JSON.parse(localStorage.getItem(CHAVE)) || []; } catch { return []; }
}
function gravarPendentes(lista) {
  try { localStorage.setItem(CHAVE, JSON.stringify(lista)); return true; } catch { return false; }
}
function mostrarDownload() {
  const n = itens.filter(i => i.pendente).length;
  $('baixar').hidden = !n || !original;
  $('baixar').textContent = `Baixar map.geojson (+${n})`;
}

function marcar(ativo) {
  marcando = ativo;
  map.getContainer().classList.toggle('marcando', ativo);
  $('nova').textContent = ativo ? 'Cancelar marcação' : 'Nova marcação';
  if (ativo) {
    map.closePopup();
    abrirPainel(false);
    avisar('Toque no mapa no local exato da rede', 6000);
  }
}
$('nova').onclick = () => marcar(!marcando);
map.on('click', e => {
  if (!marcando) return;
  ponto = e.latlng.wrap();
  marcar(false);
  $('aviso').hidden = true;
  $('formulario').reset();
  $('coord').textContent = `${ponto.lat.toFixed(6)}, ${ponto.lng.toFixed(6)}`;
  $('dialogo').showModal();
});
$('cancelar').onclick = () => $('dialogo').close();

$('formulario').addEventListener('submit', () => {
  const properties = Object.fromEntries(new FormData($('formulario')));
  properties['data de inclusão'] = new Date().toLocaleString('sv-SE');
  const feature = { type: 'Feature', properties, geometry: { type: 'Point', coordinates: [ponto.lng, ponto.lat] } };
  const salvo = gravarPendentes([...lerPendentes(), feature]);
  itens.unshift(criarItem(feature, true));
  atualizar();
  mostrarDownload();
  avisar(salvo ? 'Marcação salva neste aparelho' : 'O navegador não permitiu salvar. Baixe o arquivo antes de sair.', 5000);
});

function excluir(item) {
  const alvo = JSON.stringify(item.feature);
  gravarPendentes(lerPendentes().filter(f => JSON.stringify(f) !== alvo));
  itens = itens.filter(i => i !== item);
  atualizar();
  mostrarDownload();
}

$('baixar').onclick = () => {
  const completo = { ...original, features: [...original.features, ...itens.filter(i => i.pendente).map(i => i.feature).reverse()] };
  const url = URL.createObjectURL(new Blob([JSON.stringify(completo, null, 4)], { type: 'application/geo+json' }));
  Object.assign(document.createElement('a'), { href: url, download: 'map.geojson' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

// ---------- Carga inicial ----------
async function carregar() {
  try {
    const resp = await fetch('data/map.geojson', { cache: 'no-cache' });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    original = await resp.json();
    itens = original.features.map(f => criarItem(f)).filter(Boolean);
    // Descarta pendentes que já foram publicadas no arquivo
    const chave = f => `${f.geometry.coordinates}|${f.properties['data de inclusão']}`;
    const publicadas = new Set(itens.map(i => chave(i.feature)));
    const pendentes = lerPendentes().filter(f => !publicadas.has(chave(f)));
    gravarPendentes(pendentes);
    itens.unshift(...pendentes.map(f => criarItem(f, true)).filter(Boolean).reverse());
    atualizar();
    centralizar();
    mostrarDownload();
  } catch (erro) {
    console.error(erro);
    $('status').textContent = 'Falha ao carregar';
    avisar('Não foi possível ler data/map.geojson. Abra a página pelo GitHub Pages ou por um servidor local.', 15000);
  }
}
carregar();
